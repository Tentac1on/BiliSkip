<div align="center">
  <img src="icons/128.png" width="76" alt="BiliSkip">
  <h1>BiliSkip</h1>
  <p><strong>“在开始之前，先感谢本期视频的……”</strong><br>好了，现在可以开始了。</p>
  <a href="https://github.com/Tentac1on/BiliSkip/releases/latest"><img alt="GitHub Release" src="https://img.shields.io/github/v/release/Tentac1on/BiliSkip?style=flat-square&amp;color=009ed8&amp;label=Download"></a>
  <a href="manifest.json"><img alt="Chrome Manifest V3" src="https://img.shields.io/badge/Chrome-MV3-137b66?style=flat-square"></a>
  <a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/License-MIT-536679?style=flat-square"></a>
  <p><a href="#安装">安装</a>　·　<a href="#自定义-api">自定义 API</a>　·　<a href="#常见问题">常见问题</a>　·　<a href="https://github.com/Tentac1on/BiliSkip/issues">反馈</a>　·　<a href="README.en.md">English</a></p>
</div>

BiliSkip 是个给 B 站网页端用的 Chrome 扩展。它会把视频里的推广标在原来的进度条上。遇到可独立跳过的商单自动跳过，UP 主顺口安利的东西，留给你自己选。

![进度条示意，绿色商单自动跳过，黄色推荐按 Enter 跳过](docs/timeline.svg)

**🟢 绿段**　跳早了？点播放器右下角的「撤销」，8 秒内都能回去。<br>
**🟡 黄段**　想听就接着看，想跳就按 <kbd>Enter</kbd>。正在打弹幕时，回车照常发弹幕。

## 安装

1. 从 [Releases](https://github.com/Tentac1on/BiliSkip/releases/latest) 下载 **BiliSkip-Chrome-版本号.zip**，解压到一个不会随手删掉的文件夹。
2. 在 Chrome 地址栏输入 `chrome://extensions/`，打开右上角的「开发者模式」。
3. 点「加载已解压的扩展程序」，选中能直接看到 `manifest.json` 的文件夹。下载的是源码包？选里面的 **dist**。
4. 打开 BiliSkip，勾选「自动跳过」，点「保存并应用到视频页」。已经打开的视频可以刷新一下。

**想先试试？** 保持默认服务商，留空 API Key 就行。插件会先找本地结果，再查社区缓存。没人分析过的视频暂时没有标记。想自己跑一遍，可以填 Gemini、Qwen、DeepSeek 的密钥，或接入自己的服务。

## v0.5.2 如何决定跳不跳

模型先判断有没有商业推广，再判断跳过后会不会漏掉剧情、测评结论或操作步骤。**广告再长也可以标记**。例如，三分钟视频里有两分钟独立口播，仍可自动跳过。两段口播之间哪怕只有几秒正片，也会保留。

- 🟢 **独立商单**自动跳过。点「撤销」可回到跳过前的位置。
- 🟡 **整期商业合作、含正片的植入、个人推荐或存疑片段**默认继续播放。按 Enter 跳过，点「继续看」关闭提示。
- 正常测评、教学或讨论广告本身一般不做标记。模型可能误判，欢迎反馈。

在「模型与 API 设置 → 识别模式」里选择并保存。

| 模式 | 自己调用模型时的行为 |
| --- | --- |
| 智能（默认） | 只复核模型标为存疑的候选 |
| 快速 | 仅初判，存疑片段留给你选择 |
| 深度 | 逐段复核所有候选。有模型可用时跳过社区查询，仍可复用本地深度结果 |

复核每个候选会多调用一次模型，只重发标题、候选和附近的字幕或音频，可能额外计费。复核可修正边界或取消误标。复核失败时该段仅提示手动跳过。想强制重跑，点「重新分析」。

升级后旧的本地识别结果不再复用。社区服务升级至 v2 前，旧版结果只提供手动提示，新结果可能暂时无法上传。无密钥且未配置本机模型时，仍只查询缓存。

## 自定义 API

从 v0.5.1 起，展开「模型与 API 设置」，在「服务商」里选 **自定义 API**。看一下服务商文档的请求示例，按下面这张表选格式。

| 文档里的请求路径 | 接口格式 | 密钥怎么填 |
| --- | --- | --- |
| `/v1/chat/completions` | OpenAI Chat Completions | 只填密钥，插件会加上 `Bearer` |
| `/v1/messages` | Anthropic Messages | 只填密钥，插件放进 `x-api-key` |

比如服务商给的地址是 `https://api.example.com/v1`，选第一种格式后，预览里就会显示 `https://api.example.com/v1/chat/completions`。如果服务商给了特殊路径，勾选「使用完整地址」就能原样使用。地址里别放密钥或查询参数。

填好**模型 ID** 和 **API Key**，核对预览地址后保存。Chrome 会询问是否允许访问该站点。换地址或协议时要重新填密钥。

> **本机跑模型**　假设你的服务监听 `http://127.0.0.1:11434/v1`，填这个地址和本机已安装的模型名即可。仅 `localhost` 和 `127.0.0.1` 允许 HTTP 和空密钥。想让音频留在本机，记得关闭 Gemini 音频分析。

## 常见问题

<details>
<summary><strong>为什么看起来像商单，进度条却是黄色？</strong></summary>

模型会结合前后文判断。比如一期修车视频里，UP 主顺口说哪把扳手好用，通常会保留；如果中途停下来介绍品牌、优惠和购买方式，再接着修车，就更像商单。模型也会猜错。社区里还没达成共识的片段只会提示手动跳过。

</details>

<details>
<summary><strong>没有字幕怎么办？会扣费吗？</strong></summary>

字幕不够时，默认会尝试用 Gemini 分析音频。选了其他服务商，需要单独填 Gemini 音频密钥。音频要能读取，视频最长一小时。模型调用可能收费，保存设置会应用到已打开的 B 站视频页。

右上角的「重新分析」会跳过缓存，再跑一次模型。仅用社区缓存时，这个按钮只刷新社区结果。

</details>

<details>
<summary><strong>不勾选上传，还会发出哪些请求？</strong></summary>

本地没命中时，社区服务会收到 BV 号、分 P 的 CID 和视频时长，也能看到请求 IP。**默认不上传识别结果**。主动勾选后，新分析会额外分享区间和类别。[缓存后端说明](server/README.md)

模型请求由扩展直接发出。字幕分析会发送标题、分 P 名称和字幕，音频分析会发送标题和分段音轨给 Gemini。社区缓存拿不到这些内容和模型密钥。密钥以明文保存在本机扩展存储中，请只使用可信的接口。

</details>

<details>
<summary><strong>哪些视频能用？怎么反馈误跳？</strong></summary>

支持普通 BV 视频和多 P 切换。暂不支持直播、番剧，也看不见只出现在画面里的广告。遇到误跳或漏跳，欢迎[提个 Issue](https://github.com/Tentac1on/BiliSkip/issues/new)，附上 BV 号、分 P、时间段、模型名，以及你希望它怎么处理。截图记得遮住密钥。

</details>

## 一起改进

准备 Node.js 20+ 和 Python 3，在项目根目录运行 `npm install` 和 `npm test`。测试会重新构建扩展，并用模拟播放器、本地 HTTP 服务和 SQLite 验证行为，无需真实密钥。只构建用 `npm run build`。提交时请同步更新 `dist`。

[MIT](LICENSE)
