# BiliSkip 共享缓存 · Workers Free + D1

无需购买域名。请确认当前账户使用 Workers Free。部署工具不会购买套餐，也不能替你检查账单。使用专用的新 Worker 和空 D1，避免覆盖已有服务。需要 Node.js 22.12+、npm 及可联网的终端。首次在 Cloudflare 控制台的 Workers & Pages 设置一个免费的 workers.dev 子域名。

## 部署

从项目根目录执行 `bash server/setup.sh`。在浏览器登录并授权本机 Wrangler，核对账户，再按提示输入 FREE 和新数据库的 database_id。不要向项目提交凭据。脚本生成本地配置、初始化表、部署 Worker，并在 D1 内通过 randomblob 生成服务端 HMAC 密钥。切勿导出或公开 server_secret 表。部署前若有同名 Worker 请换名，多个账户请先设 CLOUDFLARE_ACCOUNT_ID。重新部署沿用 wrangler.local.toml，不要轮换密钥，除非原密钥失效。

也可在 server 目录手动执行：
1. npx wrangler@4 login
2. npx wrangler@4 d1 create biliskip-cache
3. 复制 wrangler.toml 为 wrangler.local.toml，将占位符改为返回的数据库 UUID，确认 DB 仅绑定一次。
4. npx wrangler@4 d1 execute DB --remote --file=schema.sql --config wrangler.local.toml
5. npx wrangler@4 deploy --config wrangler.local.toml
6. 访问 /health 确认部署成功。

## 接入与验证

访问 https://你的服务.你的子域.workers.dev/health 检查绑定状态。GET /v2/BV1bY4y1v7Mb/123/679 检查空库应返回 miss。官方版本固定使用 https://biliskip-cache.tentac1on.workers.dev 。自部署时同步修改 modules/storage/cloud.ts 的 CACHE_ORIGIN、manifest.json 的主机权限和 tests/flow.cjs 的测试地址，运行 npm test 后加载 dist。启用后优先使用本地结果，未命中自动查询。无密钥时只查缓存，有密钥且未达共识时独立分析，可能计费。上传默认关闭，勾选并保存后只贡献新分析结果。

## v0.5.2 升级

沿用现有 D1 和本地绑定配置重新部署 Worker，无需重建数据库。v2 使用独立的投票键，支持 paid、recommend、integrated 和 sponsored，仅已核验的 paid 可以自动跳过。v1 保留旧投票和原有两种类别。两版均校验时间边界、排序和格式，不再限制广告长度或总占比。部署后分别检查 /health 和 /v2/ 查询。

## 信任边界

仅发送 BV、CID、时长与限定的时间区间和类型。IP 在边缘限流，D1 保存按视频加盐的网络前缀 HMAC，不保存原始 IP。Cloudflare 仍处理网络请求。无公开 SQL、删除或更新接口。每个视频和网络前缀仅采纳一次，最多七票。三个以上且过半时间与类别一致才视为共识，边界容差两秒。未达共识仅允许手动跳过，争议结果不下发。共识缓存一小时，候选五分钟。D1 投票保留 30 天，每小时清理最多 500 条。每个 IP 每分钟读 90 次、写 10 次，边缘限流按节点近似生效。全局每天最多新增 3000 票。免费单库 500 MB，注意监控容量和每日读写、请求额度，达到上限时服务可能不可用。

客户端可伪造视频标识和模型结果。共享网络会合并投票，多网络串通仍可能误导共识或抢占名额。只连接可信服务，服务端运营者可以控制返回值。遇到恶意流量先停用 Worker 或关闭共享。严禁将 API Key、Cookie 或字幕放进反馈。服务端不要求大模型密钥。

## Developer notes

Run npm test from the repository root with Node.js and Python 3 available. Tests use local SQLite and simulated Cloudflare bindings. The API accepts only GET and POST on /v2/{bvid}/{cid}/{durationSeconds}. POST a JSON array of start, end and kind fields. Successful submission does not guarantee acceptance. Never embed Cloudflare credentials in the extension.
