# DSH Desktop Remote 插件功能设计

## 1. 装配与数据流

```text
原生 DSH UI → 本机 Remote carrier → LAN transport + Noise → Host 固定 allowlist → 官方 Typert Gateway / owner Peer
```

[入口装配](<../../../packages/plugin/src/index.ts>)捕获未切换的本地 dispatcher，避免 Remote 请求递归。当前 runtime 不启用账号服务连接；LAN 失败不回落公共服务。电脑 UI 等待官方 carrier，终端 profile 的命令可用性不能替代 stream carrier 就绪。

[配置](<../../../packages/plugin/src/config.ts>)及[本地控制](<../../../packages/plugin/src/control-runtime.ts>)持久保存访问设置，使用实际 settings 能力处理注册与热更新。Remote 不得修改本插件自身 LAN、终端或 loopback 设置。

## 2. LAN 与身份

[listener](<../../../packages/plugin/src/lan-host.ts>)默认关闭，启用时默认 `0.0.0.0:59290`。HTTP Host 信息接口与 WebSocket upgrade 都不校验凭据，只返回/接受未认证元数据；拒绝浏览器 Origin，并核对 socket authority。只探测已保存端点，不扫描网络。

共享 token 只在 Noise IK 第一条消息的加密 payload 中提交，Host 在 pin 与开放业务之前校验。已知 key 改变拒绝，Host 在身份证明与 token 证明都成功后才持久 pin 新 peer。连接 URL 可携带 Host 身份公钥的 SHA-256，导入后先核对 discovery 公钥再连接；手动输入或不带指纹的旧链接仍属 TOFU。连接级限额、超时、心跳及有界发送/接收队列独立生效。

详见[网络](<../../network.md>)、[加密](<../../end-to-end-encryption.md>)。

## 3. 官方业务桥

[Harness bridge](<../../../packages/plugin/src/harness-remote-bridge.ts>)仅放行固定 endpoint、stream 与事件回复。每条认证连接独立官方 owner Peer，RPC、stream 和允许插件 Fetch 路由共用该 Peer，断线释放。不能借用另一连接审批事件。

[能力发现](<../../../packages/plugin/src/client-capabilities.ts>)在加密通道中调用 `harness.transport.describe`，检查原生格式与工具能力。缺失、冲突或不支持的 carrier 在 UI target 切换与 mutation 前失败。会话仍由官方 Harness 管理，不读取内部 SessionStore 或建立平行数据库。

图片、大历史和附件使用有界 transfer；方法过滤和 Host 权限仍然生效。设置写入只允许受支持的注册 namespace，命令仅使用官方已注册 handler，未知 service 和 endpoint 不开放。

## 4. 文件、上传与终端

- Files 使用官方 `workspaceFiles` / `officeToPdf` scope 或已授权 file-viewer provider，只读。
- `workspace.upload.v1` 独立 open/chunk/commit/abort，不接受任意 Client cwd/path；Host 解析当前会话根、检查范围、限额和归属，以无覆盖方式发布。
- 官方 `workspace/create` 可按允许流程创建缺失工作区目录，不扩展为通用文件操作。
- 显式下载通过官方 stat/readBytes，检查文件版本和分块，保存到运行本机插件的电脑 Downloads，失败清理临时文件。
- 原生终端默认开启，由 Host 本地开关控制；[终端策略](<../../../packages/plugin/src/terminal-policy.ts>)校验设备归属和连接输入权。其命令以 Host 用户权限执行，独立于 Agent 审批。
- [终端 carrier 兼容](<../../../packages/plugin/src/terminal-carrier-compat.ts>)对接官方 duplex attach，输入有界并等待 Host ack；断线不重放输入。

## 5. Loopback 与插件路由

[Loopback Host](<../../../packages/plugin/src/loopback-host.ts>)只出站访问明确白名单中的 `127.0.0.1` HTTP/WS 端口，默认无端口，禁止任意目标、CONNECT 和通用 TCP 隧道。Client 预览服务仅监听本机并使用独立 origin，不是任意远程浏览器可直接访问的地址。

插件路由必须经固定 bridge allowlist，并绑定同一认证 Peer；“Host 安装了插件”不能自动授予所有路由权限。

## 6. Agent 工具与结果不确定性

[工具注册](<../../../packages/plugin/src/remote-tools.ts>)提供受限 `lan_*` 发现、原生会话操作与文件传输。修改操作须用户授权并提供 operationId；accepted 表示请求被接受，不代表任务完成。

receipt 只存在本机 runtime 内存中。结果 unknown 或超时后先读 receipt 与远端会话，不自动重发。重启或配置改变后 not_found 不能证明远端未执行。等待只观察状态，不替代原生审批或问题 UI。

## 7. 断线与恢复

本机 status SSE 提供快照与变化推送。断线清理所属 pending RPC、stream、transfer、follow/retain 与输入权；保留 Remote 目标，离线请求失败，不回落 Local。

恢复按允许的错误与配置重建 transport、Noise 和订阅，不重放 Prompt、审批、文件提交或终端输入。安全拒绝不通过无限重试绕过；用户退出、切换目标或停用插件取消旧连接与在途恢复。

## 8. 验证边界

协议 schema、加密、身份、allowlist、事件关联、输入权、连接隔离和恢复状态机属于核心契约。展示与静态文案以必要人工检查为准，不增加布局断言。

本机源码或自动化检查不等于跨电脑、跨平台、防火墙、长时间运行、文件预览或复杂 HMR 验收。兼容范围见[兼容说明](<../../compatibility.zh.md>)，线契约见[协议](<../../protocol.md>)。
