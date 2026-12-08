<p align="center">
  <img src="build/icon.png" alt="" width="112">
</p>

<h1 align="center">fc-downloader</h1>

<p align="center">
  把你支持的创作者内容批量保存到自己的电脑，随时回看。<br>
  支持 Fantia、pixiv FANBOX、Patreon、ci-en，也可以在 iPhone 上浏览。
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

---

## 主要功能

- 🔒 **在本机处理**：下载的文件保存在自己的电脑上，不会由应用上传到外部服务器。
- 🧩 **使用常规登录方式**：在应用内置浏览器中登录各站点，无须复杂配置。无法在应用内完成登录时，也可以粘贴普通浏览器中的 Cookie 值登录。
- ⬇️ **批量保存**：选择创作者、文件类型和时间范围（最近 N 天 / 指定日期 / 上次下载后），即可批量下载。已下载内容会跳过，失败的文件会自动重试。
- 🛒 **Fantia 已购商品**：除支持中的帖子外，也会保存在商店购买的商品文件。
- 🆕 **新帖提示**：有尚未下载的新帖子的创作者会显示「有更新」（pixiv FANBOX、ci-en）。
- 🖼️ **直接浏览**：在应用内预览图片、视频和音频。支持解压 ZIP（包括带密码的 ZIP），以及查看 PSD 图层和导出图片。
- 📁 **自定义保存文件夹**：可以用创作者名、帖子标题等设置文件夹名称格式。
- ⚙️ **自动执行**：支持所有站点一键批量下载，以及每天定时下载。
- 📱 **也可以从 iPhone 使用**：通过 iPhone 版浏览电脑中的资料库，并开始或停止下载。收藏在电脑和 iPhone 之间共享（通过 Tailscale 连接，可选）。
- 🌐 **日本語 / English / 简体中文**：可以切换界面语言。

---

## 支持的站点

| 站点         | 状态                                        |
| ------------ | ------------------------------------------- |
| pixiv FANBOX | ✅ 可用                                     |
| Fantia       | ✅ 可用（包括已购买的商店商品）             |
| ci-en        | ✅ 可用                                     |
| Patreon      | ⚠️ 可以登录并获取支持的创作者列表（付费与免费会员）；尚未用付费支持中的账号验证帖子获取 |

---

## 安装

### 电脑版（Windows / macOS）

[下载最新版](https://github.com/ryoctrl/fc-downloader/releases/latest)，并选择与你的操作系统对应的文件。

#### 🪟 Windows

**安装版**（推荐）

1. 下载并运行 `fc-downloader-x.x.x-x64.exe`。
2. 如果系统显示「Windows 已保护你的电脑」，在核对来源后，可选择「更多信息 → 仍要运行」继续安装。
3. 安装完成后，从安装位置启动应用。

**便携版**（免安装）

1. 下载 `fc-downloader-x.x.x-portable.zip`。
2. 在核对来源后右键 ZIP 文件，打开「属性」，勾选「解除锁定」（系统显示名称可能不同），然后确认。
3. 解压 ZIP 文件，运行其中的 `.exe`。

> 构建未进行代码签名，因此首次运行时可能出现系统安全提示。未签名提示本身不能证明文件安全，应核对下载来源。

#### 🍎 macOS

1. 下载并打开 `fc-downloader-x.x.x-universal.dmg`。
2. 将 `fc-downloader` 拖入「应用程序」文件夹。
3. 如果系统提示无法打开，在核对来源后，可右键应用并选择「打开」。

> 有新版本发布时，应用启动后会在界面上方提示（需要手动下载）。

### iPhone 版（可选）

iPhone 版可在 [App Store](https://apps.apple.com/app/fc-downloader/id6841430901) 下载（免费，需要 iOS 18 或更高版本；中国大陆地区的 App Store 暂未提供）。
在电脑上阅读本文时，可用 iPhone 相机扫描此二维码打开 App Store 页面。

<p><img src="site/app-store/qr.svg" alt="打开 App Store 中 fc-downloader 页面的二维码" width="128"></p>

iPhone 版通过 Tailscale 连接电脑上运行的 fc-downloader 使用，无法单独使用。
请先安装电脑版，再按「[5. 从 iPhone 使用](#5-从-iphone-使用可选)」的步骤登记 iPhone。

---

## 使用方法

### 1. 登录

在左侧菜单选择站点，在应用内置浏览器中按平常的方式登录。无法登录时，请参阅「[常见问题](#常见问题)」。

### 2. 下载

勾选创作者与文件类型，然后点击「开始批量下载」。

应用会实时显示进度、速度、预计剩余时间，以及当前正在执行的操作。

<p align="center">
  <img src="docs/images/progress.png" alt="下载进度界面示例" width="820">
</p>

下载类型支持图片、视频、音频和附件。可选全部历史帖子、最近若干天、指定日期，或上次完整下载后的新帖子；已下载内容可跳过。

- **列表中没有的创作者**（Patreon）：打开该创作者的页面，点击「添加当前页面的创作者」即可加入列表。

### 3. 在媒体库中浏览

已下载的帖子会显示在「媒体库」。通过缩略图打开帖子后，可以直接查看图片、视频和音频，也可以加入收藏。ZIP 可点击「解压」（密码按帖子记住），PSD 可点击「打开 PSD」切换图层显示并导出图片。

点击「网格／列表」旁的图片按钮，即可集中浏览当前筛选帖子中的图片和视频。打开后，可用左右方向键跨帖子切换（视频直接在其中播放）；按 Esc 关闭后，会保留列表的筛选条件和滚动位置。下载进行中打开时，新保存的帖子只会追加进来，不会重置列表。

### 4. 设置与自动下载

在「设置」中，可以隐藏不用的站点、执行**全部站点批量下载**、设置**每天定时下载**，以及开启**登录电脑后自动启动应用**。

开启**关闭后保留在托盘**后，关闭窗口时应用仍会保留在系统托盘中，下载和每天定时下载会继续进行。
可以点击托盘图标重新打开窗口。要退出应用，请在托盘菜单中选择「退出」。

此外，还可以在「设置」中修改**保存文件夹的名称格式**。

### 5. 从 iPhone 使用（可选）

可以从通过 [Tailscale](https://tailscale.com/) 连接的 iPhone 浏览资料库，并开始或停止下载。收藏在电脑和 iPhone 之间共享。iPhone 应用打开期间，下载结束时会发送通知。
默认关闭，不会公开到互联网。

1. 在 iPhone 上安装 [fc-downloader](https://apps.apple.com/app/fc-downloader/id6841430901) 和 [Tailscale](https://apps.apple.com/app/tailscale/id1470499037)，并登录 Tailscale（电脑无需安装 Tailscale）。
2. 在电脑的「设置 → 从手机使用（Tailscale）」中开启**启用远程连接**。
3. 点击**在浏览器中批准**，在打开的页面中用与 iPhone 相同的账号登录，并批准添加设备「fc-downloader」。
   如果提示需要启用 MagicDNS 和 HTTPS 证书，请通过**打开管理控制台**在 DNS 页面中启用。
4. 点击**登记设备**后会显示二维码。在 iPhone 上的 fc-downloader 中点击**扫描二维码**，或用 iPhone 相机扫描即可完成登记（二维码在 5 分钟内仅可使用一次）。

> 获取 HTTPS 证书后，设备名「fc-downloader」会出现在公开的证书记录中。
> 不再使用的 iPhone 可以通过「取消登记」使其无法再连接；「断开 Tailscale」会让应用本身离开 tailnet。

---

## 常见问题

**无法在应用内登录**（Fantia、pixiv FANBOX、Patreon）<br>
在「设置 → 账号 / Cookie → 粘贴 Cookie」中，粘贴在普通浏览器登录后得到的 Cookie 值即可登录。该值仅作为此站点的登录信息保存。

**iPhone 无法连接**<br>
请确认 iPhone 上的 Tailscale 已开启、电脑已开机且未进入睡眠、电脑上的 fc-downloader 正在运行（开启「关闭后保留在托盘」后，关闭窗口也可以使用）。
更多检查项见 [iPhone 版支持页面](https://ryoctrl.github.io/fc-downloader/ios/support.html)。

**更改保存位置**<br>
默认保存位置为「文档 / fc-downloader」，可在设置中修改。

**切换为简体中文界面**<br>
在左侧进入 **Settings / 設定 → General / 一般 → Language / 言語 → 简体中文**，即可即时切换。语言选择保存在本机，重启后继续生效。

首次使用时，根据系统首选语言选择界面语言。中文系统使用简体中文；已有用户保存的日语或英语选择会保留。目前暂未提供繁体中文译文，中文地区的系统语言统一回退到简体中文。

本地化覆盖导航、下载设置、创作者筛选、下载状态、媒体库、收藏、ZIP / PSD 查看器、Cookie 导入、定时下载及常规设置。站点内嵌网页、创作者姓名、帖子正文、文件名和原始服务端诊断消息保留原文。

问题与建议请提交到 [GitHub Issues](https://github.com/ryoctrl/fc-downloader/issues)（公开场所，请勿填写个人信息、账号或作品名称）。

---

## 免责声明

- 本应用用于**对自己已支持、具有访问权限的内容进行个人备份和浏览**。请遵守各站点的使用条款，**不要再次分发、共享或转载已下载的内容**。
- 本应用按<b>现状（AS IS）</b>提供，不对运行的准确性、完整性或特定用途的适用性作出任何明示或默示保证。
- **对于使用本应用或无法使用本应用所造成的任何损害或损失，作者均不承担责任。** 这包括但不限于数据丢失或损坏、账号受到限制或停用、目标站点变更导致的故障，以及其他直接或间接损害。
- 使用本应用，以及遵守相关站点条款和适用法律，均由**使用者自行负责**。

---

## 许可证

本应用的**源代码**采用 [MIT License](LICENSE) 开源。

发行包中所含第三方软件（库、字体、Tailscale 辅助程序的 Go 模块、Electron）的版权声明与许可条款，见随应用附带的
`THIRD_PARTY_NOTICES.txt`（可在“设置 → 关于 → 第三方许可”中打开）。

> MIT 许可证仅适用于本应用的代码。通过应用下载的内容，其权利仍归各创作者或服务提供方所有；本许可证不授予再次分发或使用这些内容的权利。请同时参阅上方的[免责声明](#免责声明)。

---

<sub>
iPhone 版：<a href="https://ryoctrl.github.io/fc-downloader/ios/support.html">支持</a> · <a href="https://ryoctrl.github.io/fc-downloader/ios/privacy.html">隐私政策</a><br>
从源码构建、参与开发与翻译维护请阅读<a href="CONTRIBUTING.zh-CN.md">中文贡献指南</a>（<a href="CONTRIBUTING.md">日文原文</a>）；报告安全漏洞请阅读 <a href="SECURITY.md">SECURITY.md</a>。开发环境与设计资料见 <a href="CLAUDE.md">CLAUDE.md</a> 和 <a href="docs/">docs/</a>。<br>
README 中的示例截图使用模拟数据，由 <a href="scripts/gen-mock-screenshots.cjs"><code>scripts/gen-mock-screenshots.cjs</code></a> 生成。<br>
Apple、Apple 标志和 iPhone 是 Apple Inc. 在美国和其他国家和地区注册的商标。App Store 是 Apple Inc. 在美国和其他国家和地区注册的服务商标。
</sub>
