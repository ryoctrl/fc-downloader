package main

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"net/url"
	"testing"
	"time"
)

func TestRewriteIdentityDropsClientSuppliedHeaders(t *testing.T) {
	h := http.Header{}
	h.Set("Tailscale-User-Login", "attacker@example.invalid")
	h.Set("Tailscale-User-Name", "Attacker")
	h.Set("tailscale-app-capabilities", "{}")
	h.Set("Authorization", "Bearer keep-me")
	rewriteIdentity(h, "owner@example.invalid")
	if got := h.Get("Tailscale-User-Login"); got != "owner@example.invalid" {
		t.Fatalf("login = %q", got)
	}
	if h.Get("Tailscale-User-Name") != "" || h.Get("Tailscale-App-Capabilities") != "" {
		t.Fatalf("client identity headers kept: %v", h)
	}
	if h.Get("Authorization") != "Bearer keep-me" {
		t.Fatal("Authorization must pass through")
	}
}

func TestProxyForwardsWithVerifiedLoginAndHost(t *testing.T) {
	var gotLogin, gotHost, gotAuth string
	backend := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotLogin = r.Header.Get("Tailscale-User-Login")
		gotHost = r.Host
		gotAuth = r.Header.Get("Authorization")
		w.WriteHeader(204)
	}))
	defer backend.Close()
	target, _ := url.Parse(backend.URL)

	req := httptest.NewRequest("GET", "https://fc-downloader.example.ts.net/api/v1/ping", nil)
	req.Header.Set("Tailscale-User-Login", "attacker@example.invalid")
	req.Header.Set("Authorization", "Bearer token")
	req = req.WithContext(context.WithValue(req.Context(), loginKey{}, "owner@example.invalid"))
	rec := httptest.NewRecorder()
	newProxy(target).ServeHTTP(rec, req)

	if rec.Code != 204 {
		t.Fatalf("status = %d", rec.Code)
	}
	if gotLogin != "owner@example.invalid" {
		t.Fatalf("backend saw login %q", gotLogin)
	}
	if gotHost != "fc-downloader.example.ts.net" {
		t.Fatalf("backend saw host %q", gotHost)
	}
	if gotAuth != "Bearer token" {
		t.Fatalf("backend saw auth %q", gotAuth)
	}
}

func TestAllowedOnlyTheOwner(t *testing.T) {
	cases := []struct {
		owner, login string
		want         bool
	}{
		{"owner@example.invalid", "owner@example.invalid", true},
		{"Owner@Example.invalid", "owner@example.invalid", true},
		{"owner@example.invalid", "other@example.invalid", false},
		{"", "owner@example.invalid", false},
		{"owner@example.invalid", "", false},
	}
	for _, c := range cases {
		if got := allowed(c.owner, c.login); got != c.want {
			t.Errorf("allowed(%q, %q) = %v, want %v", c.owner, c.login, got, c.want)
		}
	}
}

func TestPrefetchCertGetsTheFirstDomain(t *testing.T) {
	var got string
	ok := prefetchCert(context.Background(),
		func(context.Context) ([]string, error) {
			return []string{"fc-downloader.example.ts.net", "other.example.ts.net"}, nil
		},
		func(_ context.Context, d string) error { got = d; return nil },
		func(err error) { t.Fatalf("unexpected error: %v", err) },
	)
	if !ok || got != "fc-downloader.example.ts.net" {
		t.Fatalf("ok=%v domain=%q", ok, got)
	}
}

func TestPrefetchCertRetriesAfterAFailure(t *testing.T) {
	old := certRetry
	certRetry = time.Millisecond
	defer func() { certRetry = old }()
	calls, errs := 0, 0
	ok := prefetchCert(context.Background(),
		func(context.Context) ([]string, error) { return []string{"fc-downloader.example.ts.net"}, nil },
		func(context.Context, string) error {
			calls++
			if calls == 1 {
				return errors.New("acme: try again")
			}
			return nil
		},
		func(error) { errs++ },
	)
	if !ok || calls != 2 || errs != 1 {
		t.Fatalf("ok=%v calls=%d errs=%d", ok, calls, errs)
	}
}

func TestPrefetchCertStopsWhenCancelled(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	var reported error
	ok := prefetchCert(ctx,
		// HTTPS is off in the tailnet: no certificate domain.
		func(context.Context) ([]string, error) { return nil, nil },
		func(context.Context, string) error { t.Fatal("no domain to fetch"); return nil },
		func(err error) { reported = err; cancel() },
	)
	if ok || reported == nil {
		t.Fatalf("ok=%v reported=%v", ok, reported)
	}
}
