// Command fc-tsnet joins the user's tailnet as its own device (via tsnet, an
// in-process Tailscale node — no Tailscale install needed on the PC) and
// forwards HTTPS requests from the tailnet to fc-downloader's remote API on
// 127.0.0.1. It is started and stopped by the Electron main process
// (src/main/remote/tailscale.ts).
//
// Protocol with the parent:
//   - stdout: one JSON object per line, {"type":"status", ...} whenever the
//     node's state changes (see statusMsg).
//   - stdin: one JSON object per line, {"cmd":"login"} or {"cmd":"logout"}.
//     EOF on stdin (the app quit or crashed) shuts the node down.
//
// The first start has no credentials, so the node asks for an interactive
// login: the parent shows statusMsg.AuthURL as a "approve in the browser"
// button. The node's state (keys) lives in --dir.
package main

import (
	"bufio"
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"log"
	"net/http"
	"net/http/httputil"
	"net/url"
	"os"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"tailscale.com/client/local"
	"tailscale.com/tsnet"
)

// statusMsg is what the parent sees. State is the Tailscale backend state
// (NeedsLogin, NeedsMachineAuth, Starting, Running, ...).
type statusMsg struct {
	Type    string `json:"type"`
	State   string `json:"state"`
	AuthURL string `json:"authURL,omitempty"`
	// DNSName is this node's MagicDNS name without the trailing dot.
	DNSName string `json:"dnsName,omitempty"`
	// MagicDNS / HTTPS: whether the tailnet allows this node an HTTPS
	// certificate (both must be on in the admin console's DNS page).
	MagicDNS bool `json:"magicDNS"`
	HTTPS    bool `json:"https"`
	// Serving: the HTTPS listener on :443 is up.
	Serving bool `json:"serving"`
	// Owner is the Tailscale login that approved this device; only that
	// account's devices are let through.
	Owner string `json:"owner,omitempty"`
	Error string `json:"error,omitempty"`
}

type loginKey struct{}

// identityHeaders are dropped from every incoming request: only this program
// sets them, from WhoIs on the tailnet connection itself.
const identityPrefix = "tailscale-"

// rewriteIdentity removes any client-supplied identity headers and sets the
// verified Tailscale login.
func rewriteIdentity(h http.Header, login string) {
	for k := range h {
		if strings.HasPrefix(strings.ToLower(k), identityPrefix) {
			h.Del(k)
		}
	}
	h.Set("Tailscale-User-Login", login)
}

func newProxy(backend *url.URL) *httputil.ReverseProxy {
	return &httputil.ReverseProxy{
		Rewrite: func(r *httputil.ProxyRequest) {
			r.SetURL(backend)
			// Keep the tailnet name (the API checks Host).
			r.Out.Host = r.In.Host
			login, _ := r.In.Context().Value(loginKey{}).(string)
			rewriteIdentity(r.Out.Header, login)
		},
		ErrorHandler: func(w http.ResponseWriter, _ *http.Request, _ error) {
			http.Error(w, "fc-downloader is not reachable", http.StatusBadGateway)
		},
	}
}

// allowed reports whether a caller's login may use the app: only the account
// that owns (approved) this device, compared case-insensitively. An unknown
// owner allows nobody.
func allowed(owner, login string) bool {
	return owner != "" && login != "" && strings.EqualFold(owner, login)
}

// handler resolves the caller's Tailscale identity and forwards the request.
// Tagged devices (servers, not people) are refused, like `tailscale serve`, and
// so is every account other than this device's owner.
func handler(lc *local.Client, owner func() string, proxy http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		who, err := lc.WhoIs(r.Context(), r.RemoteAddr)
		if err != nil || who == nil || who.UserProfile == nil || who.Node == nil || who.Node.IsTagged() ||
			who.UserProfile.LoginName == "" {
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}
		if !allowed(owner(), who.UserProfile.LoginName) {
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusForbidden)
			_, _ = w.Write([]byte(`{"error":"account not allowed"}`))
			return
		}
		ctx := context.WithValue(r.Context(), loginKey{}, who.UserProfile.LoginName)
		proxy.ServeHTTP(w, r.WithContext(ctx))
	})
}

type emitter struct {
	mu   sync.Mutex
	last string
	out  *json.Encoder
}

func (e *emitter) send(m statusMsg) {
	m.Type = "status"
	b, _ := json.Marshal(m)
	e.mu.Lock()
	defer e.mu.Unlock()
	if string(b) == e.last {
		return
	}
	e.last = string(b)
	_ = e.out.Encode(m)
}

func main() {
	dir := flag.String("dir", "", "state directory (keys); required")
	hostname := flag.String("hostname", "fc-downloader", "device name in the tailnet")
	backend := flag.String("backend", "127.0.0.1:47823", "fc-downloader remote API address")
	flag.Parse()
	if *dir == "" {
		log.Fatal("--dir is required")
	}
	if err := os.MkdirAll(*dir, 0o700); err != nil {
		log.Fatalf("state dir: %v", err)
	}
	target, err := url.Parse("http://" + *backend)
	if err != nil || target.Host == "" {
		log.Fatalf("bad --backend %q", *backend)
	}

	emit := &emitter{out: json.NewEncoder(os.Stdout)}
	srv := &tsnet.Server{
		Dir:      *dir,
		Hostname: *hostname,
		// The backend's own logs are noisy; the parent only needs statusMsg.
		Logf:     func(string, ...any) {},
		UserLogf: func(string, ...any) {},
	}
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	if err := srv.Start(); err != nil {
		emit.send(statusMsg{State: "Error", Error: err.Error()})
		os.Exit(1)
	}
	lc, err := srv.LocalClient()
	if err != nil {
		emit.send(statusMsg{State: "Error", Error: err.Error()})
		os.Exit(1)
	}

	var serving sync.Map // "serving" -> bool
	var listenErr sync.Map
	var ownerLogin atomic.Value // string
	ownerLogin.Store("")
	owner := func() string { return ownerLogin.Load().(string) }

	// Commands from the parent; EOF means it went away.
	go func() {
		sc := bufio.NewScanner(os.Stdin)
		for sc.Scan() {
			var c struct {
				Cmd string `json:"cmd"`
			}
			if json.Unmarshal(sc.Bytes(), &c) != nil {
				continue
			}
			switch c.Cmd {
			case "login":
				_ = lc.StartLoginInteractive(ctx)
			case "logout":
				_ = lc.Logout(ctx)
			}
		}
		cancel()
	}()

	// Serve HTTPS on the tailnet. ListenTLS waits until the node is logged in
	// and fails while MagicDNS/HTTPS are off in the tailnet, so keep retrying.
	go func() {
		proxy := newProxy(target)
		for ctx.Err() == nil {
			ln, err := srv.ListenTLS("tcp", ":443")
			if err != nil {
				listenErr.Store("err", err.Error())
				select {
				case <-ctx.Done():
					return
				case <-time.After(10 * time.Second):
				}
				continue
			}
			listenErr.Delete("err")
			serving.Store("serving", true)
			hs := &http.Server{Handler: handler(lc, owner, proxy), ReadHeaderTimeout: 15 * time.Second}
			go func() {
				<-ctx.Done()
				_ = hs.Close()
			}()
			err = hs.Serve(ln)
			serving.Delete("serving")
			if errors.Is(err, http.ErrServerClosed) {
				return
			}
		}
	}()

	// Report state changes until the parent goes away.
	for ctx.Err() == nil {
		st, err := lc.StatusWithoutPeers(ctx)
		m := statusMsg{}
		if err != nil {
			m.State = "Starting"
		} else {
			m.State = st.BackendState
			m.AuthURL = st.AuthURL
			if st.Self != nil {
				m.DNSName = strings.TrimSuffix(st.Self.DNSName, ".")
			}
			if st.CurrentTailnet != nil {
				m.MagicDNS = st.CurrentTailnet.MagicDNSEnabled
			}
			// The self user's profile is always included, even without peers.
			if st.Self != nil {
				if up, ok := st.User[st.Self.UserID]; ok {
					m.Owner = up.LoginName
				}
			}
			ownerLogin.Store(m.Owner)
			m.HTTPS = len(st.CertDomains) > 0
		}
		_, m.Serving = serving.Load("serving")
		if e, ok := listenErr.Load("err"); ok && m.State == "Running" && !m.Serving {
			m.Error = fmt.Sprint(e)
		}
		emit.send(m)
		wait := time.Second
		if m.State == "Running" && m.Serving {
			wait = 5 * time.Second
		}
		select {
		case <-ctx.Done():
		case <-time.After(wait):
		}
	}
	_ = srv.Close()
}
