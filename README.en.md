<p align="center">
  <img src="build/icon.png" alt="" width="112">
</p>

<h1 align="center">fc-downloader</h1>

<p align="center">
  Save the posts of the creators you support on Fantia, pixiv FANBOX, Patreon and ci-en<br>
  to your own PC, and read them there.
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

## How it works

You sign in to each site in the app’s built-in browser, the same way you would in any browser. fc-downloader uses that session to read the posts of the creators you support and saves their images, videos, audio and attachments to your PC. It never uploads your files anywhere.

Posts you already saved are not downloaded again, and files that fail are retried automatically.

The desktop app runs on Windows and macOS and is free. With the iPhone app, you can browse the library on your PC from your iPhone.

## Supported sites

| Site | What it saves |
| --- | --- |
| pixiv FANBOX | Posts from creators you support |
| Fantia | Posts from creators you support, and files of shop products you bought |
| ci-en | Posts from creators you support |
| Patreon | Sign-in and the list of creators you support (paid and free memberships) are confirmed to work. Saving posts hasn’t been checked yet with an account that has an active paid pledge |

## Install

Download the file for your OS from the [releases page](https://github.com/ryoctrl/fc-downloader/releases/latest).

### Windows

Most people should use the installer (`fc-downloader-x.x.x-x64.exe`).

1. Run the `.exe` you downloaded.
2. If Windows shows “Windows protected your PC”, click “More info”, then “Run anyway”.
3. Once installed, the app starts without the warning.

To use it without installing, take the portable build (`fc-downloader-x.x.x-portable.zip`).

1. Right-click the zip, open “Properties”, check “Unblock” and click OK.
2. Extract the zip and run the `.exe` inside.

The warning doesn’t mean a virus was found. It appears because the builds aren’t code-signed. Only use files downloaded from this repository’s releases page.

### macOS

1. Open `fc-downloader-x.x.x-universal.dmg` and drag `fc-downloader` into the Applications folder.
2. If macOS says it can’t be opened, right-click `fc-downloader` and choose “Open”.

When a new version is out, the app tells you at the top of the window on startup. Download the new file from the releases page yourself.

### iPhone

fc-downloader for iPhone is available on the App Store (free, iOS 18 or later). If you’re reading this on a computer, scan this QR code with your iPhone camera to open the App Store page.

<p><img src="site/app-store/qr.svg" alt="QR code that opens fc-downloader on the App Store" width="128"></p>

fc-downloader for iPhone connects over Tailscale to fc-downloader running on your PC; it can’t be used on its own. Install the desktop app first, then pair your iPhone as described in “[Use it from your iPhone](#use-it-from-your-iphone)”.

## Usage

### Save posts

Pick a site from the list on the left and sign in in the app’s built-in browser. Then choose the creators and file types you want and click “Start bulk download”. While it runs, the app shows progress, speed, time remaining and what it’s working on.

<p align="center">
  <img src="docs/images/progress.png" alt="Download screen" width="820">
</p>

For the period, choose “All”, “Recent” (last N days), “Range” or “Since last”. “Since last” saves, per creator, only the posts after the last download that finished completely.

On pixiv FANBOX and ci-en, creators with new posts you haven’t saved yet are marked “New”. If a Patreon creator is missing from the list, open their page and click “Add the creator shown”.

Files go to “Documents / fc-downloader” at first. You can change that folder, and the pattern for folder names (built from the creator name, post title and so on), in Settings.

### Browse what you saved

Saved posts appear in the “Library”. Open a post from its thumbnail to view its images and play its video and audio in the app. You can add posts to your favorites.

“Extract” unpacks zip files, including password-protected ones; the password you enter is remembered per post. “Open PSD” lets you toggle layers and export images.

The Images button next to Grid / List shows the images and videos of all filtered posts. Use the arrow keys to move across posts; videos play in place. Esc closes it and keeps the gallery’s filters and scroll position. If a download is running, newly saved posts are added without resetting the view.

### Download automatically

Settings lets you download from all sites at once and run a daily download at a set time. The daily download runs only while the app is running. You can also have the app start when you log in to your PC.

With “Keep running in the tray” on, closing the window leaves the app in the system tray, and downloads, including the daily one, keep running. Reopen the window from the tray icon. To quit, choose “Quit” from the tray menu.

### Use it from your iPhone

From your own iPhone connected with [Tailscale](https://tailscale.com/), you can browse the library on your PC and start or stop downloads. Favorites are shared between the PC and the iPhone. While the iPhone app is open, it notifies you when a download finishes. This is off by default, and turning it on doesn’t expose anything to the internet.

1. Install [fc-downloader](https://apps.apple.com/app/fc-downloader/id6841430901) and [Tailscale](https://apps.apple.com/app/tailscale/id1470499037) on your iPhone and sign in to Tailscale. You don’t need Tailscale on the PC.
2. On the PC, go to Settings → “Use from your phone (Tailscale)” and turn on “Enable remote access”.
3. Click “Approve in browser”, sign in with the same account as on the iPhone, and approve adding the device “fc-downloader”. If you’re asked to turn on MagicDNS and HTTPS certificates, do both on the DNS page via “Open admin console”.
4. Click “Pair device” to show a QR code. Tap “Scan QR code” in fc-downloader on your iPhone, or scan it with the iPhone camera. The code works once, for 5 minutes.

Getting an HTTPS certificate puts the device name “fc-downloader” in public certificate logs. “Unpair” stops an iPhone you no longer use from connecting. To take the app itself off Tailscale, click “Disconnect from Tailscale”.

## Troubleshooting

### I can’t sign in inside the app

On Fantia, pixiv FANBOX and Patreon, you can sign in by pasting the cookie value from a regular browser where you’re signed in. Go to Settings → “Accounts / Cookies” → “Paste cookie”. The value is stored only as that site’s login.

### My iPhone can’t connect

Check that:

- Tailscale is on on the iPhone
- the PC is on and not asleep
- fc-downloader is running on the PC (with “Keep running in the tray” on, it stays available after you close the window)

More checks are on the [iPhone app’s support page](https://ryoctrl.github.io/fc-downloader/ios/support.html).

### I want a different language

Choose 日本語, English or 简体中文 in Settings → “General” → “Language”.

### I found a bug

Open an issue on [GitHub](https://github.com/ryoctrl/fc-downloader/issues). Issues are public, so leave out personal information, account details and the names of works.

## Disclaimer

- This app is a tool for personally backing up and viewing content you support.
  Follow each site’s terms of service and do not redistribute, share or repost downloaded content.
- The app is provided “AS IS”, without warranty of any kind, express or implied, including accuracy,
  completeness or fitness for a particular purpose.
- **The author accepts no liability for any damage or loss arising from the use of, or inability to use,
  this app.** This includes, without limitation, loss or corruption of data, restriction or suspension of
  accounts, malfunctions caused by changes to the target sites, and any other direct or indirect damage.
- Using this app, and complying with each site’s terms and applicable laws while doing so, is
  entirely your own responsibility.

The [Japanese README](README.md) is the original text; if the translations differ, the Japanese version prevails.

## License

The source code of this app is released under the [MIT License](LICENSE). The MIT License covers only the code of this app. Rights to the content you download with it belong to the respective creators and services, and this license doesn’t grant any permission to redistribute or use that content (see the disclaimer above).

The copyright notices and licenses of the third-party software in the distributed app (libraries, fonts, the Go modules of the Tailscale helper, Electron) are in `THIRD_PARTY_NOTICES.txt`, shipped with the app. Open it from Settings → “About” → “Third-party licenses”.

---

<sub>
fc-downloader for iPhone: <a href="https://ryoctrl.github.io/fc-downloader/ios/support.html">Support</a> · <a href="https://ryoctrl.github.io/fc-downloader/ios/privacy.html">Privacy Policy</a><br>
To build from source or contribute (translations included), see <a href="CONTRIBUTING.en.md">CONTRIBUTING.en.md</a>. To report a vulnerability, see <a href="SECURITY.md">SECURITY.md</a>. Developer docs (setup, design) are in <a href="CLAUDE.md">CLAUDE.md</a> and <a href="docs/">docs/</a>, mostly in Japanese.<br>
The screenshots use mock data generated by <a href="scripts/gen-mock-screenshots.cjs"><code>scripts/gen-mock-screenshots.cjs</code></a>.<br>
Apple, the Apple logo and iPhone are trademarks of Apple Inc., registered in the U.S. and other countries. App Store is a service mark of Apple Inc., registered in the U.S. and other countries.
</sub>
