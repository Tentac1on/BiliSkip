<p align="center"><img src="icons/128.png" width="88" alt="BiliSkip"></p>
<h1 align="center">BiliSkip</h1>
<p align="center">恰饭？跳！<br>基于LLM识别的自动跳过恰饭环节插件。无需依赖用户上传。<br>Skip likely sponsorships on Bilibili. Keep recommendations optional.</p>
<p align="center"><a href="#中文">中文</a> · <a href="#english">English</a> · <a href="LICENSE">MIT</a></p>

## 中文

BiliSkip 是一款独立开发的 Chrome 扩展。它通过你选择的模型分析 B 站视频字幕，在播放器原有进度条上标出推广片段。支持普通 BV 视频和多 P 切换。

| 标记 | 播放时会发生什么 |
| --- | --- |
| 🟩 疑似付费推广 | 自动跳到片段末尾。误跳可在 8 秒内点击右下角的「撤销」。 |
| 🟨 自愿推荐或性质不明 | 默认继续播放。按 Enter 或点击「跳过」可略过，点击「继续看」可收起提示。 |

模型根据上下文推断推广性质，可能误判。相隔不超过 5 秒的同类片段会合并。输入弹幕时，回车键仍用于发送弹幕。

### 安装与使用

1. 点击本页 **Code → Download ZIP**，解压后保留整个项目文件夹。
2. 打开 `chrome://extensions/`，开启「开发者模式」，点击「加载已解压的扩展程序」，选择 **dist** 文件夹。
3. 点击 BiliSkip 图标，仅查询社区缓存可留空 API Key。要自行分析，请选择 Gemini、Qwen（北京）或 DeepSeek 并填入自己的 API Key。检查音频选项，勾选「自动跳过」并保存。
4. 刷新 B 站视频页。识别结束后查看进度条。想重新判断时点击「重新分析当前视频」，有密钥时会重新请求模型，否则只刷新社区结果。

### 数据与费用

- 启用后，已打开的 B 站视频页也会开始分析。标题、分 P 名称和字幕直接发给所选模型服务商。API 调用可能收费。
- **音频后备默认开启。** 字幕不足时，扩展会把视频标题和分段音轨发给 Gemini。其他服务商的用户需另填 Gemini 密钥。只想分析字幕，请在保存前取消音频选项。
- 密钥以明文保存在本机扩展存储中。分析结果按视频、分 P 和模型等信息缓存。模型请求不经过共享缓存服务器。请勿在 Issue、截图或代码中分享密钥。
- 暂不支持直播、番剧和纯画面推广。音频后备限一小时以内且音轨可读取的视频。若分析失败，请检查登录状态、模型 ID 和配额。

### 开发与反馈

使用 Node.js 20 或更新版本，运行 `npm install` 和 `npm test`。测试会先编译，再用模拟播放器和接口验证逻辑，无需真实密钥。单独构建可运行 `npm run build`。提交代码时请同步更新 dist。反馈误判时请附公开 BV 号、分 P、时间段、模型名称和预期分类。

## English

BiliSkip is an independent Chrome extension for standard Bilibili BV videos and multi-part uploads. It analyzes captions with your chosen model and marks the original player timeline.

| Marker | Playback |
| --- | --- |
| 🟩 Likely sponsorship | Skips automatically. Click 撤销 (Undo) within eight seconds to go back. |
| 🟨 Personal or uncertain recommendation | Playback continues. Press Enter or click 跳过 (Skip) to jump ahead. Click 继续看 (Keep watching) to dismiss. |

The model infers intent from context and can make mistakes. Segments of the same type merge across gaps of up to five seconds. Enter still works in text fields.

### Installation

1. Choose **Code → Download ZIP** on GitHub and extract the archive. Keep the extracted folder in place.
2. Open `chrome://extensions/`, enable **Developer mode**, select **Load unpacked**, and choose the **dist** folder.
3. Open BiliSkip. Leave the API key blank for cache-only access. To run your own analysis, choose Gemini, Qwen (Beijing) or DeepSeek and enter your key. Review the audio setting, enable 自动跳过 (Auto-skip) and save.
4. Refresh a video page. Watch for timeline markers once analysis finishes. 重新分析当前视频 (Analyze again) reruns the model with a key or refreshes the community result without one.

### Privacy, costs and limits

- Enabling analysis also applies to open video tabs. Video titles, part names and captions go directly to the selected provider. API charges may apply.
- **Audio fallback is on by default.** When captions are insufficient, Gemini receives the title and audio in chunks. If you use another provider, supply a separate Gemini key or disable fallback before saving.
- Keys are stored unencrypted in local extension storage. Results are cached by video, part, model and settings. Model requests bypass the cache server. Never share keys in issues, screenshots or code.
- Live streams, serialized shows and visual-only promotions are unsupported. Audio fallback requires an accessible audio track and a video of at most one hour. If analysis fails, check your Bilibili session, model ID and API quota.

### Development and feedback

Use Node.js 20 or newer. Run `npm install`, then `npm test` to build and run mocked tests without API keys. Use `npm run build` to rebuild only. Include updated dist files with code changes. For classification issues, include a public BV ID, part number, timestamps, model and expected behavior.

[MIT License](LICENSE) · BiliSkip is not affiliated with Bilibili.

## 社区缓存 / Shared cache · 0.4.0

启用后优先使用本地结果，未命中时自动向[社区缓存](server/README.md)查询 BV 号、CID 和时长，服务端可见 IP。无需密钥即可查询。**默认不上传**。勾选上传并保存后，仅分享新分析的时间区间和类别，密钥、字幕和音频不会发往缓存服务。未经核验的候选仅供手动跳过，社区共识也可能误判。

When enabled, BiliSkip automatically checks the community cache on a local miss using the video ID, part ID and duration. The server sees your IP. No model key is needed for lookup. **Uploads are off by default.** Opt in and save to contribute new segment times and categories. The cache never receives provider keys, captions or audio. Pending suggestions require manual skipping. Community consensus can be wrong. Server integration tests require Python 3.
