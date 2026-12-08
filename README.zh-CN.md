<p align="center">
  <img src="build/icon.png" alt="" width="112">
</p>

<h1 align="center">fc-downloader</h1>

<p align="center">
  把你在 Fantia、pixiv FANBOX、Patreon、ci-en 上支持的创作者帖子，<br>
  批量保存到自己的电脑，并在应用中浏览。
</p>

<p align="center">
  <a href="README.md">日本語</a> | <a href="README.en.md">English</a> | 简体中文
</p>

<p align="center">
  <a href="https://github.com/ryoctrl/fc-downloader/releases/latest"><img src="docs/images/download-desktop-zh-cn.svg" alt="下载 Windows / macOS 版" height="48"></a>
</p>

<p align="center">
  <a href="https://apps.apple.com/app/fc-downloader/id6841430901"><img src="site/app-store/badge-zh-cn.svg" alt="从 App Store 下载" width="131"></a>
</p>

<p align="center">
  <sub>中国大陆地区的 App Store 暂未提供 iPhone 版。</sub>
</p>

<p align="center">
  <img src="docs/images/library.png" alt="媒体库界面示例" width="860"><br>
  <sub>上图使用模拟数据，截图中的界面语言以示例为准。</sub>
</p>

## 工作方式

你在应用内置的浏览器中照常登录各站点。fc-downloader 使用这一登录状态读取你所支持创作者的帖子，把其中的图片、视频、音频和附件保存到电脑上。应用不会把这些文件上传到外部服务器。

已保存的帖子在下次下载时不会重复获取；下载失败的文件会自动重试。

电脑版支持 Windows 和 macOS，免费使用。安装 iPhone 版后，可以在 iPhone 上浏览电脑中的资料库。

## 支持的站点

| 站点 | 可保存的内容 |
| --- | --- |
| pixiv FANBOX | 支持中的创作者的帖子 |
| Fantia | 支持中的创作者的帖子，以及在商店购买的商品文件 |
| ci-en | 支持中的创作者的帖子 |
| Patreon | 已确认可以登录并获取支持的创作者列表（付费与免费会员）；尚未用付费支持中的账号验证帖子保存 |

## 安装

在[发布页面](https://github.com/ryoctrl/fc-downloader/releases/latest)下载与你的操作系统对应的文件。

### Windows

一般使用安装版（`fc-downloader-x.x.x-x64.exe`）。

1. 运行下载的 `.exe`。
2. 如果系统显示「Windows 已保护你的电脑」，在核对来源后，点击「更多信息」，再点击「仍要运行」。
3. 安装完成后，从安装位置启动应用。

不想安装时，可以使用便携版（`fc-downloader-x.x.x-portable.zip`）。

1. 在核对来源后右键 ZIP 文件，打开「属性」，勾选「解除锁定」（系统显示名称可能不同），然后确认。
2. 解压 ZIP 文件，运行其中的 `.exe`。

出现这一提示，是因为发布的文件没有进行代码签名。未签名提示本身不能证明文件安全，请只使用从本仓库发布页面下载的文件。

### macOS

1. 打开 `fc-downloader-x.x.x-universal.dmg`，将 `fc-downloader` 拖入「应用程序」文件夹。
2. 如果系统提示无法打开，在核对来源后，右键应用并选择「打开」。

有新版本发布时，应用启动后会在界面上方提示。新版本需要自行从发布页面下载。

### iPhone

iPhone 版可在 App Store 下载（免费，需要 iOS 18 或更高版本；中国大陆地区的 App Store 暂未提供）。在电脑上阅读本文时，用 iPhone 相机扫描此二维码即可打开 App Store 页面。

<p><img src="site/app-store/qr.svg" alt="打开 App Store 中 fc-downloader 页面的二维码" width="128"></p>

iPhone 版通过 Tailscale 连接电脑上运行的 fc-downloader 使用，无法单独使用。请先安装电脑版，再按「[从 iPhone 使用](#从-iphone-使用)」中的步骤登记 iPhone。

## 使用方法

### 保存帖子

在左侧列表中选择站点，在应用内置的浏览器中登录。然后勾选要保存的创作者和文件类型，点击「开始批量下载」。下载过程中会显示进度、速度、预计剩余时间，以及当前正在执行的操作。

<p align="center">
  <img src="docs/images/progress.png" alt="下载进度界面示例" width="820">
</p>

时间范围可以选择「全部」「最近」（最近 N 天）「指定日期」或「上次下载后」。选择「上次下载后」时，会按创作者只保存上次完整下载之后的帖子。

在 pixiv FANBOX 和 ci-en 上，有尚未保存的新帖子的创作者会显示「有更新」。Patreon 列表中没有的创作者，可以打开该创作者的页面，点击「添加当前页面的创作者」加入列表。

默认保存位置为「文档 / fc-downloader」。保存位置和文件夹名称格式（可组合创作者名、帖子标题等）都可以在设置中修改。

### 浏览已保存的帖子

已保存的帖子会显示在「媒体库」中。通过缩略图打开帖子后，可以在应用中查看图片、播放视频和音频，也可以加入收藏。

点击「解压」可以解压 ZIP 文件，包括带密码的 ZIP；输入过的密码按帖子记住。点击「打开 PSD」可以切换图层显示并导出图片。

点击「网格／列表」旁的图片按钮，可以集中浏览当前筛选帖子中的图片和视频。打开后可用左右方向键跨帖子切换，视频直接在其中播放。按 Esc 关闭后，列表的筛选条件和滚动位置保持不变。下载进行中打开时，新保存的帖子只会追加进来，不会重置列表。

### 自动下载

在「设置」中，可以执行所有站点的批量下载，并设置每天在固定时间自动下载。自动下载只在应用运行时执行。也可以设置登录电脑后自动启动应用。

开启「关闭后保留在托盘」后，关闭窗口时应用仍保留在系统托盘中，下载和每天的自动下载会继续进行。点击托盘图标可以重新打开窗口。要退出应用，请在托盘菜单中选择「退出」。

### 从 iPhone 使用

可以从通过 [Tailscale](https://tailscale.com/) 连接的自己的 iPhone 浏览电脑中的资料库，并开始或停止下载。收藏在电脑和 iPhone 之间共享。iPhone 应用打开期间，下载结束时会发送通知。此功能默认关闭，开启后也不会公开到互联网。

1. 在 iPhone 上安装 [fc-downloader](https://apps.apple.com/app/fc-downloader/id6841430901) 和 [Tailscale](https://apps.apple.com/app/tailscale/id1470499037)，并登录 Tailscale。电脑无需安装 Tailscale。
2. 在电脑的「设置 → 从手机使用（Tailscale）」中开启「启用远程连接」。
3. 点击「在浏览器中批准」，在打开的页面中用与 iPhone 相同的账号登录，并批准添加设备「fc-downloader」。如果提示需要启用 MagicDNS 和 HTTPS 证书，请通过「打开管理控制台」在 DNS 页面中启用这两项。
4. 点击「登记设备」后会显示二维码。在 iPhone 上的 fc-downloader 中点击「扫描二维码」，或用 iPhone 相机扫描即可完成登记。二维码在 5 分钟内仅可使用一次。

获取 HTTPS 证书后，设备名「fc-downloader」会出现在公开的证书记录中。不再使用的 iPhone 可以通过「取消登记」使其无法再连接。要让应用本身离开 Tailscale，请点击「断开 Tailscale」。

## 常见问题

### 无法在应用内登录

在 Fantia、pixiv FANBOX、Patreon 上，可以粘贴在普通浏览器登录后得到的 Cookie 值来登录。请打开「设置 → 账号 / Cookie → 粘贴 Cookie」。该值仅作为此站点的登录信息保存。

### iPhone 无法连接

请确认以下几点：

- iPhone 上的 Tailscale 已开启
- 电脑已开机且未进入睡眠
- 电脑上的 fc-downloader 正在运行（开启「关闭后保留在托盘」后，关闭窗口也可以使用）

更多检查项见 [iPhone 版支持页面](https://ryoctrl.github.io/fc-downloader/ios/support.html)。

### 如何切换为简体中文界面

在左侧进入 Settings / 設定 → General / 一般 → Language / 言語，选择「简体中文」即可立即切换。语言选择保存在本机，重启后继续生效。

首次使用时，应用根据系统首选语言选择界面语言：中文系统使用简体中文；已保存日语或英语选择的用户会保留原选择。目前暂未提供繁体中文译文，中文地区的系统语言统一使用简体中文。

界面翻译覆盖导航、下载设置、创作者筛选、下载状态、媒体库、收藏、ZIP / PSD 查看器、Cookie 导入、定时下载及常规设置。站点内嵌网页、创作者姓名、帖子正文、文件名和原始服务端诊断消息保留原文。

### 报告问题

请提交到 [GitHub Issues](https://github.com/ryoctrl/fc-downloader/issues)。Issues 是公开的，请勿填写个人信息、账号或作品名称。

## 免责声明

- 本应用用于对自己已支持、具有访问权限的内容进行个人备份和浏览。请遵守各站点的使用条款，不要再次分发、共享或转载已下载的内容。
- 本应用按现状（AS IS）提供，不对运行的准确性、完整性或特定用途的适用性作出任何明示或默示保证。
- **对于使用本应用或无法使用本应用所造成的任何损害或损失，作者均不承担责任。** 这包括但不限于数据丢失或损坏、账号受到限制或停用、目标站点变更导致的故障，以及其他直接或间接损害。
- 使用本应用，以及遵守相关站点条款和适用法律，均由使用者自行负责。

## 许可证

本应用的源代码采用 [MIT License](LICENSE) 开源。MIT 许可证仅适用于本应用的代码。通过应用下载的内容，其权利仍归各创作者或服务提供方所有；本许可证不授予再次分发或使用这些内容的权利（参见[免责声明](#免责声明)）。

发行包中所含第三方软件（库、字体、Tailscale 辅助程序的 Go 模块、Electron）的版权声明与许可条款，见随应用附带的 `THIRD_PARTY_NOTICES.txt`，可在「设置 → 关于 → 第三方许可」中打开。

---

<sub>
iPhone 版：<a href="https://ryoctrl.github.io/fc-downloader/ios/support.html">支持</a> · <a href="https://ryoctrl.github.io/fc-downloader/ios/privacy.html">隐私政策</a><br>
从源码构建、参与开发与翻译维护请阅读<a href="CONTRIBUTING.zh-CN.md">中文贡献指南</a>（<a href="CONTRIBUTING.md">日文原文</a>）；报告安全漏洞请阅读 <a href="SECURITY.md">SECURITY.md</a>。开发环境与设计资料见 <a href="CLAUDE.md">CLAUDE.md</a> 和 <a href="docs/">docs/</a>。<br>
README 中的示例截图使用模拟数据，由 <a href="scripts/gen-mock-screenshots.cjs"><code>scripts/gen-mock-screenshots.cjs</code></a> 生成。<br>
Apple、Apple 标志和 iPhone 是 Apple Inc. 在美国和其他国家和地区注册的商标。App Store 是 Apple Inc. 在美国和其他国家和地区注册的服务商标。
</sub>
