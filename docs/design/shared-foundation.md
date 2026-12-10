# DSH Desktop Remote 共享基础

## 模块职责

| 模块 | 当前电脑插件使用职责 |
| --- | --- |
| [protocol](<../../packages/protocol/src/index.ts>) | 业务 envelope、capability、分片、transfer 与限额校验 |
| [crypto](<../../packages/crypto/src/noise.ts>) | X25519、Noise IK、认证加密及连接密钥状态 |
| [client-core](<../../packages/client-core/src/index.ts>) | RPC 关联、原生业务流与事件分发 |
| [LAN transport](<../../packages/plugin/src/lan-transport.ts>) | 显式 IP/端点 HTTP 探测、WS 连接及心跳 |
| [Host listener](<../../packages/plugin/src/lan-host.ts>) | token、身份、Noise 与连接生命周期 |
| [插件装配](<../../packages/plugin/src/index.ts>) | 原生 Gateway、UI carrier、受限业务桥与本地设置 |

共享包中存在的其他传输抽象不代表当前电脑入口启用了所有网络路径。当前连接是直接 LAN HTTP/WS，不自动切换公共中继。

## 身份与授权

Host 与 Client 使用各自本地 deviceId 和 X25519 identity。LAN 授权由共享 token 与 pinned Noise identity 组成，不以设备名称、IP 可达或 UI 选中状态作为身份凭据。

Host 只在 Noise 身份证明与握手内 token 证明都成功后固定新 Client key；已知设备 key 改变拒绝。Client 核对目标 Host key。HTTP discovery 只返回未认证公开元数据，token 不经过 HTTP/WS。连接 URL 可携带 Host 身份公钥的 SHA-256，客户端在出示 token 证明前核对；从可信渠道导入时首次信任有带外锚点，手动输入或不带指纹的旧链接仍属 TOFU。

## 加密与有界消息

Noise IK prologue 绑定协议版本、connectionId 和双方设备。业务只在握手完成后进入加密通道，两个方向独立收发状态。错误身份、目标、顺序、篡改、重放、非法分片或超限消息拒绝，不因重试放宽校验。

RPC、stream 和 transfer 按连接隔离，关闭销毁对应状态。大型业务的有界分块不扩大 endpoint authority。

## 原生业务与扩展边界

- `harness.remote.*` 保持官方 Typert 请求、事件与权限语义，固定 allowlist 先于 Gateway 生效。
- `fileviewer.call` 限于 provider 已授权的只读 root/locator。
- `workspace.upload.*` 是独立、连接所有的工作区根无覆盖上传，不是任意 filesystem 写入。
- `loopback.call` 限 Host 本地白名单 HTTP/WS 端口，不是通用网络代理。
- 允许的插件路由绑定认证连接 Peer，不放行任意插件代码或 service 调用。

每条认证连接独立 owner Peer；事件回复不能跨 Peer。Agent 审批、终端归属/输入权和 Host 本地访问设置分别校验。

## Capability 与恢复

加密 capability 探测决定原生 carrier 和工具支持；缺失发现、冲突格式或不支持的 carrier 拒绝。版本范围不是能力证明，功能开关也不是实际就绪证明。

断线清理 pending RPC、stream、transfer 和输入权；保留 Remote authority，离线请求不回落 Local。恢复重建连接和订阅，不重放 mutation。operationId receipt 只在内存中，重启后找不到不能证明远端没有执行。

## 隐私与验收

日志不包含 token、私钥、完整连接 URL、Noise secret、Prompt、源码或工具输出。加密不隐藏 IP、时序与流量规模，也不防止端点系统被入侵后的数据读取。

核心检查覆盖协议、安全与状态机，不以包范围、源码存在或本机测试冒充跨电脑、真实平台、长连接及复杂预览验收。

[网络](<../network.md>) · [加密](<../end-to-end-encryption.md>) · [兼容](<../compatibility.zh.md>) · [协议](<../protocol.md>)
