**正式版 / Stable**：npm `latest` 现指向 `0.2.0`。

## 中文

- LAN 认证安全加固：共享 token 不再经明文 HTTP/WS 传输，改为 Noise IK 握手内的加密证明，并绑定 Noise 实际证明的客户端静态公钥；Host 在固定身份、开放业务前校验。
- 连接 URL 支持 Host 身份指纹（SHA-256）：客户端在出示 token 证明前核对，导入可信 URL 时首次配对即由程序自动校验主机身份。
- 远程工作区新增 Host 上的 CodeX 与 ACP Agent（Cursor、Claude、Antigravity、Pi、OpenCode）工作区：可浏览会话、继续对话、处理审批，并使用其支持的文件与终端。
- 插件设置新增「更多 Coding Agent」，可逐后端检测可用性并启用/停用；缺失的后端不影响 Harness、LAN 或其他后端。
- 修复与 `ds-harness-remote` 同时启用时左下角入口消失或闪现后消失：对方运行时本插件挂起并保留入口，对方停用后自动恢复。
- 修复 CodeX 会话历史分页被 Host 上限拒绝的问题；OpenCode 历史读取改为串行排队，ACP 历史失败保留安全错误码。
- Android 客户端同步支持上述 Agent 工作区与会话。
- 兼容性：LAN 认证为破坏性变更，两端需同时升级。

## English

- LAN authentication hardening: the shared token no longer travels over plain HTTP/WS; it is proved inside the Noise IK handshake and bound to the client key Noise actually verified. The Host checks it before pinning or opening business routing.
- Connection URLs can carry the Host identity fingerprint (SHA-256); the client verifies it before revealing the token proof, so a URL from a trusted channel anchors first contact and the program verifies the Host identity automatically.
- Remote workspaces now include CodeX and ACP agent workspaces on the Host (Cursor, Claude, Antigravity, Pi and OpenCode): browse sessions, continue conversations, handle approvals, and use supported files/terminals.
- Plugin settings gain More Coding Agents with per-backend availability checks and enable/disable controls; missing backends do not block Harness, LAN or other backends.
- Fix the bottom-left entry disappearing, or flashing and then disappearing, when `ds-harness-remote` is also enabled; this plugin suspends with its entry kept and resumes automatically once the other plugin stops.
- Fix CodeX session history paging rejected by the Host page cap; serialize OpenCode history reads and preserve safe ACP error codes.
- The Android client supports the same agent workspaces and sessions.
- Compatibility: this LAN authentication change is breaking; upgrade both ends together.

## 安装 / Install

通过 DSH 官方插件管理安装 `dsh-desktop-remote`（npm `latest` = `0.2.0`），或使用本仓库 tag `v0.2.0`。两端保持同一版本。

Install `dsh-desktop-remote` through DSH plugin management (npm `latest` = `0.2.0`), or use this repository tag `v0.2.0`. Keep the same version on both computers.
