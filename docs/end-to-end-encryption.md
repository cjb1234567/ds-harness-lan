# DSH Desktop Remote 端到端加密

DSH Desktop Remote 在本机插件与 Host 插件之间建立 Noise 安全通道。Host 解密后，通过官方 Typert Remote carrier 访问原生 Harness；会话、Agent、工具和工作目录保留在 Host。

## 保护范围

业务通道使用固定密码套件 `Noise_IK_25519_ChaChaPoly_SHA256`：X25519 密钥协商、ChaCha20-Poly1305 认证加密与 SHA-256 transcript。握手 prologue 绑定协议版本、connectionId 和双方 deviceId，双方校验静态公钥。

通过认证后，Prompt、历史、工具输出、原生 RPC/事件/流、文件读取及受限上传的业务 payload 都在 Noise 中传输。每条连接拥有独立密钥和收发状态；认证失败、篡改、错误顺序或非法分片关闭安全通道。重连重新握手，不复用已关闭通道的状态。

## LAN token 与首次信任

LAN 使用**共享 token 加固定的 Noise identity**授权，不依赖账号 membership。

1. 本机插件请求 Host 公开信息（未认证的 `deviceId`、公钥与版本元数据），HTTP 层不发送 token。若连接 URL 带有 `fingerprint`，先用它核对 discovery 公钥的 SHA-256；不一致立即拒绝。
2. 通过无凭据的 WebSocket upgrade 建立连接，双方交换设备标识并开始 Noise IK。
3. Client 在第一条 Noise 握手消息的加密 payload 中提交共享 token 证明；Host 在固定 Client 身份与接受业务之前校验它。
4. Client 核对 Host 静态公钥，在 Noise 身份证明和加密 capability 探测成功后固定新 Host key；Host 在 Noise 身份证明与 token 证明成功后固定新 Client key。
5. 已知设备的 key 改变时拒绝，不以设备名或在线状态替代信任。

共享 token 不进入 HTTP header 或 WebSocket upgrade，同一局域网的被动监听者看不到它。证明的 HMAC 消息同时绑定 prologue（connectionId 与双方 deviceId）和 **Noise 握手中实际证明的 Client 静态公钥**。这一点是必要的：connectionId 由 Host 侧选择，伪造 Host 的中间人可以把真实 Host 的 connectionId 转给客户端，若证明只绑定 prologue，它就能把客户端算出的 HMAC 移植到自己的 Host 会话。绑定静态公钥后，真实 Host 用 Noise 实际证明的公钥重算 HMAC，中间人无法证明被害客户端的私钥，用自己的 key 又会得到不同 HMAC。若它只转发原始 WS，message 1 加密给中间人自己的 key，真实 Host 也无法解密。因此中间人既不能反推 token，也不能借用客户端身份，token 太弱时仍可能被离线字典攻击。

首次连接的 Host 公钥来自未认证 discovery。**连接 URL 携带的 `fingerprint` 就是带外锚点**：Host 面板生成链接时写入 Host 公钥的 SHA-256，客户端在出示 token 证明前核对，伪造 discovery 响应的中间人无法通过。因此从可信渠道导入 URL 时，主动中间人只剩 DoS；手动填写地址或不带指纹的旧 URL 仍是 TOFU，需要人工核对指纹。Host 若被入侵或被冒充仍可能泄露数据，token 太弱也可能被离线猜测，因此请使用可信网络、高熵 token 并核对主机指纹。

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
