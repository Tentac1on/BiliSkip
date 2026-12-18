<div align="center">
  <img src="icons/128.png" width="76" alt="BiliSkip">
  <h1>BiliSkip</h1>
  <p><strong>“Before we start, a quick word from our…”</strong><br>And we're back.</p>
  <p><a href="https://github.com/Tentac1on/BiliSkip/releases/latest">Download</a> · <a href="#custom-api">Custom API</a> · <a href="https://github.com/Tentac1on/BiliSkip/issues">Issues</a> · <a href="README.md">中文</a></p>
</div>

BiliSkip marks sponsorships and recommendations on Bilibili’s own timeline in Chrome. It works with regular BV videos, including multi-part uploads.

![Example timeline with a green sponsor segment and a yellow recommendation](docs/timeline.svg)

**🟢 Green** · Likely sponsorships skip automatically. Click 撤销 (Undo) within eight seconds to jump back.<br>
**🟡 Yellow** · Keep watching or press <kbd>Enter</kbd> to skip. Enter still sends your comment when you’re typing.

## Install

1. Download **BiliSkip-Chrome-x.y.z.zip** from [Releases](https://github.com/Tentac1on/BiliSkip/releases/latest) and extract it somewhere permanent.
2. Open `chrome://extensions/`, enable Developer mode and click **Load unpacked**.
3. Choose the folder containing `manifest.json`. If you downloaded the source archive, choose **dist**.
4. Open BiliSkip, check 自动跳过 (Auto-skip), save and refresh your video.

**Try it without a key.** Leave the default provider selected and the key blank. BiliSkip looks locally first, then checks the community cache. If nobody has analyzed the video yet, you’ll see no markers. For your own analysis, use Gemini, Qwen, DeepSeek or a compatible endpoint.

## Custom API

Starting with v0.5.1, expand 模型与 API 设置 (Model and API settings) and select 自定义 API (Custom API) under 服务商 (Provider). Match the protocol to the request example in your provider’s docs.

| Protocol | Default path | Authentication |
| --- | --- | --- |
| OpenAI Chat Completions | `/v1/chat/completions` | Bearer token |
| Anthropic Messages | `/v1/messages` | `x-api-key` |

Enter a base URL such as `https://api.example.com/v1`. For a nonstandard route, check 使用完整地址 (Use full URL) to keep the exact path. Leave credentials and query parameters out of the URL. Enter the model ID and raw key, check the preview and save. Chrome asks for access to that host. Editing the URL or switching protocols clears the key field.

For a local server, try its base URL, such as `http://127.0.0.1:11434/v1`, and the name of an installed model. Only `localhost` and `127.0.0.1` accept plain HTTP or a blank custom key. Disable Gemini audio fallback to keep audio on your machine.

## What leaves my browser?

- **Community lookup** sends the BV ID, part ID and duration on a local miss. The service sees your IP. Uploads are off by default. Opting in adds new segment timings and categories. Pending results only offer a manual skip. [Backend details](server/README.md)
- **Caption analysis** sends the title, part name and captions directly to your selected endpoint. Keys stay in unencrypted local extension storage. The cache service receives neither the keys nor the media.
- **Audio fallback** is enabled by default. If captions are incomplete, Gemini can receive the title and audio chunks for accessible tracks up to one hour. Other providers require a separate Gemini audio key for this feature.

Model requests can cost money. Saving applies to open video tabs. 重新分析 runs the model again, or refreshes community results in cache-only mode.

## Help improve BiliSkip

Models can mistake a personal recommendation for a sponsorship. [Report a bad skip](https://github.com/Tentac1on/BiliSkip/issues/new) with the BV ID, part, timestamps, model and what you expected. Keep keys out of screenshots. Live streams, serialized shows and visual-only ads are unsupported.

For development, use Node.js 20+ and Python 3. Run `npm install` and `npm test` to build and test without real keys. Run `npm run build` for a build only. Include updated `dist` files in your changes.

[MIT](LICENSE) · Independent project, unaffiliated with Bilibili.
