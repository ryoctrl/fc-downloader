<p align="center">
  <img src="build/icon.png" alt="" width="112">
</p>

<h1 align="center">fc-downloader</h1>

<p align="center">
  Save the content you support to your own PC in one go, and come back to it any time.<br>
  Works with Fantia, pixiv FANBOX, Patreon and ci-en. Browse it from your iPhone, too.
</p>

<p align="center">
  <a href="README.md">日本語</a> | English | <a href="README.zh-CN.md">简体中文</a>
</p>

<p align="center">
  <a href="https://github.com/ryoctrl/fc-downloader/releases/latest"><img src="docs/images/download-desktop-en.svg" alt="Download for Windows / macOS" height="48"></a>
</p>

<p align="center">
  <a href="https://apps.apple.com/app/fc-downloader/id6841430901"><img src="site/app-store/badge-en.svg" alt="Download on the App Store" width="144"></a>
</p>

<p align="center">
  <img src="docs/images/library.png" alt="Library screen" width="860"><br>
  <sub>The screenshot uses sample (mock) data.</sub>
</p>

---

## Features

- 🔒 **Everything stays on your PC** — downloaded files are never sent anywhere.
- 🧩 **Just your usual login** — sign in to each site in the app's built-in browser; no setup needed. If a sign-in
  can't be completed inside the app, you can paste a cookie value from your regular browser instead.
- ⬇️ **Bulk download** — pick creators, file types and a period (last N days / date range / since your last download)
  and click once. Files you already have are skipped and failed files are retried automatically.
- 🛒 **Fantia purchases too** — besides supported posts, files of shop products you bought are saved as well.
- 🆕 **See what's new** — creators with new posts you haven't downloaded yet are marked "New" (pixiv FANBOX, ci-en).
- 🖼️ **View right away** — preview images, video and audio in the app. Extract zip files (including
  password-protected ones), and view PSD layers and export images.
- 📁 **Your folder layout** — set folder-name patterns using the creator name, post title and more.
- ⚙️ **Automation** — download from all sites at once, or automatically every day.
- 📱 **From your iPhone too** — with fc-downloader for iPhone, browse the PC's library and start or stop downloads.
  Favorites are shared with the PC (connected over Tailscale; optional).
- 🌐 **日本語 / English / 简体中文** — switch the UI language.

---

## Supported sites

| Site | Status |
| --- | --- |
| pixiv FANBOX | ✅ Supported |
| Fantia | ✅ Supported (including purchased shop products) |
| ci-en | ✅ Supported |
| Patreon | ⚠️ Sign-in and the creator list (paid and free memberships) work. Downloading posts has not yet been checked with an account that has an active paid pledge |

---

## Install

### Desktop (Windows / macOS)

[**Download the latest release**](https://github.com/ryoctrl/fc-downloader/releases/latest) and pick the file for your OS.

#### 🪟 Windows

**Installer** — recommended

1. Download `fc-downloader-x.x.x-x64.exe` and **run it**.
2. If "Windows protected your PC" appears, choose **"More info" → "Run anyway"** to continue.
3. Once installed, the app starts without the warning.

**Portable (no install)**

1. Download `fc-downloader-x.x.x-portable.zip`.
2. **Right-click the zip → "Properties" → check "Unblock" → OK**.
3. **Extract** the zip and run the `.exe` inside.

> 💡 The warning is not a virus alert: the builds are distributed without a code signature.
> Make sure you downloaded the file from the release page above.

#### 🍎 macOS

1. Download and open `fc-downloader-x.x.x-universal.dmg`.
2. Drag `fc-downloader` into the "Applications" folder.
3. If macOS says it can't be opened, **right-click `fc-downloader` → "Open"**.

> When a new version is released, the app shows a notice at the top on startup (you download it yourself).

### iPhone (optional)

fc-downloader for iPhone is available on the [App Store](https://apps.apple.com/app/fc-downloader/id6841430901) (free, iOS 18 or later).
Reading this on a computer? Scan this QR code with your iPhone camera to open the App Store page.

<p><img src="site/app-store/qr.svg" alt="QR code that opens fc-downloader on the App Store" width="128"></p>

fc-downloader for iPhone connects over Tailscale to fc-downloader running on your PC; it can't be used on its own.
Install the desktop app first, then pair your iPhone as described in "[5. Use from your iPhone](#5-use-from-your-iphone-optional)".

---

## Usage

### 1. Sign in

Pick a site from the menu on the left and sign in as usual in the app's built-in browser.
If you can't sign in, see "[Troubleshooting](#troubleshooting)".

### 2. Download

Choose creators and file types, then press "Download".
Along with progress, speed and time remaining, the app shows **what it is doing right now** in real time.

<p align="center">
  <img src="docs/images/progress.png" alt="Download screen" width="820">
</p>

- **Period**: choose "All", "Recent" (last N days), "Range", or "Since last" (per creator, only posts after the
  last download that finished completely).
- **Creators missing from the list** (Patreon): open the creator's page and use "Add the creator shown".

### 3. Browse your library

Downloads appear in the "Library". Open a post from its thumbnail to view images, video and audio, and add it to
your favorites. Use "Extract" for zip files (the password is remembered per post) and "Open PSD" to toggle layers
and export images.

Use the Images button next to Grid / List to browse the images and videos of all filtered posts. Open one and use the arrow keys to move across posts (videos play in place); Esc closes the lightbox while preserving the gallery’s filters and scroll position. While a download runs, newly saved posts are added without resetting the gallery.

### 4. Settings and automation

In Settings you can hide sites you don't use, run a **download from all sites**, schedule a **daily download**,
**launch the app at login**, and set the **folder-name patterns** and the **UI language**.

With **Keep running in the tray** on, closing the window leaves the app in the system tray, so downloads and the daily download keep running.
Reopen the window from the tray icon. To quit the app, choose "Quit" from the tray menu.

### 5. Use from your iPhone (optional)

From your own iPhone connected with [Tailscale](https://tailscale.com/), you can browse the library and start or stop downloads. Favorites are shared between the PC and the iPhone. While the iPhone app is open, it tells you when a download finishes.
It is off by default and never exposed to the internet.

1. Install [fc-downloader](https://apps.apple.com/app/fc-downloader/id6841430901) and [Tailscale](https://apps.apple.com/app/tailscale/id1470499037) on your iPhone, and sign in to Tailscale (no Tailscale needed on the PC).
2. In the PC's Settings → "Use from your phone (Tailscale)", turn on **Enable remote access**.
3. Click **Approve in browser**, sign in with the same account as the iPhone, and approve adding the device "fc-downloader".
   If asked to turn on MagicDNS and HTTPS certificates, do so on the DNS page via **Open admin console**.
4. Click **Pair device** to show a QR code. Tap **Scan QR code** in fc-downloader on your iPhone, or scan it with the iPhone camera, to pair (the QR works once, for 5 minutes).

> Getting an HTTPS certificate publishes the device name "fc-downloader" in public certificate logs.
> "Unpair" stops an iPhone you no longer use from connecting; "Disconnect from Tailscale" takes the app itself off your tailnet.

---

## Troubleshooting

**Can't sign in inside the app** (Fantia, pixiv FANBOX, Patreon)<br>
In Settings → "Accounts / Cookies" → "Paste cookie", paste the cookie value from a regular browser where you are
signed in. The value is stored only as that site's login.

**The iPhone can't connect**<br>
Check that Tailscale is on on the iPhone, the PC is on and not asleep, and fc-downloader is running on the PC
("Keep running in the tray" keeps it available after you close the window).
More checks are on the [iPhone app's support page](https://ryoctrl.github.io/fc-downloader/ios/support.html).

**Change where files are saved**<br>
Files are saved to "Documents / fc-downloader" by default. You can change it in Settings.

**Change the UI language**<br>
Switch between 日本語, English and 简体中文 in Settings → "General" → "Language".

Report problems or ideas in [GitHub Issues](https://github.com/ryoctrl/fc-downloader/issues)
(public: please don't post personal information, accounts or the names of works).

---

## ⚠️ Disclaimer (please read)

- This app is a tool for **personally backing up and viewing content you support**.
  Follow each site's terms of service and **do not redistribute, share or repost downloaded content**.
- The app is provided **"AS IS"**, without warranty of any kind, express or implied, including accuracy,
  completeness or fitness for a particular purpose.
- **The author accepts no liability for any damage or loss arising from the use of, or inability to use,
  this app.** This includes, without limitation, loss or corruption of data, restriction or suspension of
  accounts, malfunctions caused by changes to the target sites, and any other direct or indirect damage.
- Using this app, and complying with each site's terms and applicable laws while doing so, is
  **entirely your own responsibility**.

The [Japanese README](README.md) is the original text; if the translations differ, the Japanese version prevails.

---

## License

The **source code** of this app is released under the [MIT License](LICENSE).

The copyright notices and licenses of the third-party software in the distributed app (libraries, fonts, the Go modules of
the Tailscale helper, Electron) are in `THIRD_PARTY_NOTICES.txt`, shipped with the app (Settings → About → Third-party
licenses).

> ⚠️ The MIT License covers **only the code of this app**. Rights to the **content you download** with it
> belong to the respective creators / services. This license does not grant any permission to redistribute
> or use that content (see the disclaimer above).

---

<sub>
fc-downloader for iPhone: <a href="https://ryoctrl.github.io/fc-downloader/ios/support.html">Support</a> · <a href="https://ryoctrl.github.io/fc-downloader/ios/privacy.html">Privacy Policy</a><br>
See <a href="CONTRIBUTING.en.md">CONTRIBUTING.en.md</a> to build from source or contribute (translations included) and <a href="SECURITY.md">SECURITY.md</a> to report a vulnerability. Developer docs (setup, design) are in <a href="CLAUDE.md">CLAUDE.md</a> and <a href="docs/">docs/</a> (mostly in Japanese).<br>
The screenshots use mock data generated by <a href="scripts/gen-mock-screenshots.cjs"><code>scripts/gen-mock-screenshots.cjs</code></a>.<br>
Apple, the Apple logo and iPhone are trademarks of Apple Inc., registered in the U.S. and other countries. App Store is a service mark of Apple Inc., registered in the U.S. and other countries.
</sub>
