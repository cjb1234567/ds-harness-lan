# DSH Desktop Remote 端到端加密

DSH Desktop Remote 在本机插件与 Host 插件之间建立 Noise 安全通道。Host 解密后，通过官方 Typert Remote carrier 访问原生 Harness；会话、Agent、工具和工作目录保留在 Host。

## 保护范围

业务通道使用固定密码套件 `Noise_IK_25519_ChaChaPoly_SHA256`：X25519 密钥协商、ChaCha20-Poly1305 认证加密与 SHA-256 transcript。握手 prologue 绑定协议版本、connectionId 和双方 deviceId，双方校验静态公钥。

通过认证后，Prompt、历史、工具输出、原生 RPC/事件/流、文件读取及受限上传的业务 payload 都在 Noise 中传输。每条连接拥有独立密钥和收发状态；认证失败、篡改、错误顺序或非法分片关闭安全通道。重连重新握手，不复用已关闭通道的状态。

## LAN token 与首次信任

LAN 使用**共享 token 加固定的 Noise identity**授权，不依赖账号 membership。

1. 本机插件以 Bearer token 请求 Host 信息。
2. 通过带 token 的 WebSocket upgrade 建立连接，双方交换设备标识与握手信息。
3. Client 核对 Host key，在 Noise 身份证明和加密 capability 探测成功后固定新 Host key；Host 在 Noise 身份证明成功后才固定新 Client key。
4. 已知设备的 key 改变时拒绝，不以设备名或在线状态替代信任。

**初始 HTTP 请求与 WS upgrade 没有 TLS，token 以明文 HTTP header 发送。Host 描述及首次公钥交换也没有独立的安全带外认证。** 因此不能宣称不可信网络上的首次配对能抵御主动中间人；能窃听 token 的人也可能获得连接授权。Noise 不补救 token 泄漏或已被攻击者影响的首次信任。

请在可信网络使用，通过可信渠道交换 token，限制 listener 防火墙范围，不将端口暴露公网。连接 URL 包含 token，即使 token 位于 fragment，整个链接仍应作为秘密处理。

## 加密不等于无限权限

Host 仅向认证连接开放固定 allowlist，不开放任意 Cordis service、通用工具 RPC、远程桌面或通用文件系统接口。

- Agent 的工具和审批仍遵循 Host 原生 Harness 权限。
- 原生交互终端默认开启、以 Host 用户权限运行，**独立于 Agent 审批**；Host 可本地关闭，设备归属和连接输入权分别校验。
- 文件树与预览通过官方 scope 或已授权 provider 只读访问。
- 独立工作区上传只能写到 Host 验证的当前会话工作区根，不接受 Client 任意 cwd/path，不覆盖已有文件。
- Loopback 仅允许 Host 本地白名单中的 `127.0.0.1` HTTP/WS 端口，默认无授权端口。
- Remote 不能修改本插件自身的 LAN、终端与 loopback 访问设置。

## 不能保护的内容

- Host 或本机操作系统、插件进程被入侵时，加密前或解密后的内容仍可能暴露。
- 已授权远端可以在 Host 所允许的范围内操作，终端尤其具有真实 Host 用户权限。
- IP、通信时间、消息大小、流量特征和初始 Host 信息不是匿名的。
- 断线不代表 mutation 未执行。不得自动重放结果未知的消息、审批、上传提交或终端输入。
- 不宣称已完成独立密码审计、长期连接 rekey 或所有跨设备网络条件的安全验收。

token、私钥、完整连接 URL、Noise secret、Prompt、源码和工具输出不得写入诊断日志。

## 实现依据

- [Noise 实现](<../packages/crypto/src/noise.ts>)
- [Host 握手、证明后 pin 与连接隔离](<../packages/plugin/src/lan-host.ts>)
- [Client HTTP/WS transport](<../packages/plugin/src/lan-transport.ts>)
- [Client 安全通道](<../packages/plugin/src/client-secure-transport.ts>)
- [官方 Harness allowlist](<../packages/plugin/src/harness-remote-bridge.ts>)

网络配置见[网络连接](<network.md>)，线协议见[协议文档](<protocol.md>)。
