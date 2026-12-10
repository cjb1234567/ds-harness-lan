# DSH Desktop Remote 网络连接

DSH Desktop Remote 让另一台电脑进入 Host 的完整原生 DSH UI 与工作环境。插件采用 **IP + 端口直连**：由客户端连接用户明确指定的 Host 地址，业务仍由 Host 上的原生 Harness 执行，不提供另一套聊天客户端。

## 直连与网络选择

- 插件不提供或依赖网络中继、账号登录认证、P2P 协商或自动打洞；不需要协调服务器，也不替用户配置网络通道。
- 用户按两台电脑和网络环境自行建立可信、可达的网络，例如同一局域网，或自行配置的可信 VPN／专网，然后填写该网络内可达的 Host IP 与端口。这些只是外部网络可达性示例，不代表插件集成或保证兼容某个 VPN、专网产品。
- 直连减少账号、协调和中继等中间依赖，但不保证所有网络环境都能连接或持续稳定；路由、网卡、防火墙、网络隔离、休眠及链路质量仍由实际环境决定。
- **不需要账号登录不等于没有认证。** 连接仍使用共享 token、Noise IK 身份校验与业务加密，并保留 Host 原生权限、工作区归属和固定端点白名单。listener 默认关闭，不应公开暴露。

## 连接拓扑

```text
本机 DSH UI → 本机插件 → HTTP / WebSocket + Noise → Host 插件 → 官方 Typert Remote → Host Harness
```

Host 显式启用 LAN listener 后接受入站连接。默认监听地址为 `0.0.0.0`、端口为 `59290`；listener 默认关闭。请按用户所选可信网络的实际网卡、路由和操作系统防火墙限制可达范围，优先绑定具体可信接口，不要通过公网端口映射或公共隧道暴露 listener。

## 配置与连接

1. 在 Host 的 DSH Desktop Remote 本地面板保存监听 IP、端口和共享 token，并启用 listener。
2. 在另一台电脑安装插件，打开 Remote 入口，导入 Host 生成的连接 URL，或填写 IP、端口和 token。
3. 保存地址后连接，选择 Host 上的原生 Harness 工作区，再进入会话。

地址列表只探测显式保存的 IP/端口，不扫描局域网，也不通过 DNS 或公共目录自动发现设备。保存成功不表示 Host 在线，更不表示原生 carrier 可用。

连接 URL 的形式为 `http://IP:port/#token=…&fingerprint=<64 位小写十六进制>`，IPv6 使用方括号；它是供面板导入的连接数据，**不是可浏览的 Host 网页**。`fingerprint` 是 Host 身份公钥的 SHA-256，由 Host 面板生成，用于在首次连接时锚定 Host 身份；没有它时仍按 TOFU 处理。fragment 仅减少误导航时的 token 泄漏，完整 URL 仍是秘密凭据。导入相同 IP/端口可更新已有连接，不会把浏览器导航到该地址。

## 连接阶段

| 阶段 | 传输与校验 |
| --- | --- |
| Host 信息 | `GET /lan/v1/host`，无需凭据，只返回公开设备标识、公钥与可用版本信息 |
| 建立连接 | `GET /lan/v1/connect` 升级为 WebSocket，同样无需凭据 |
| 安全握手 | 校验目标设备与固定的 peer identity，完成 Noise IK；共享 token 证明在第一条握手消息的加密 payload 中提交 |
| 业务 | 加密 RPC、事件、stream 和受限 transfer，通过官方 Harness 固定 allowlist |

这条 IP + 端口直连路径使用 HTTP/WS，不是 WebRTC，也不进行 P2P 连接协商；不需要 ICE、STUN 或 TURN。listener 拒绝带浏览器 Origin 的请求，并检查请求 authority 与实际目标 socket，因此不能把浏览器直接当作 LAN transport 客户端。

**共享 token 不进入 HTTP header 或 WebSocket upgrade**，只在 Noise 握手内提交，因此同一局域网的被动监听者看不到它。discovery 返回的 Host 公钥本身没有独立认证；导入带 `fingerprint` 的 URL 时，客户端会在出示 token 证明前核对公钥摘要，主动中间人因此只能阻断连接（DoS），无法冒充 Host。手动填写地址或不带指纹的旧链接仍属 TOFU，需要人工核对指纹。只在可信网络使用，并通过可信渠道交付 token；完整威胁边界见[端到端加密](<end-to-end-encryption.md>)。

## 超时、状态与恢复

默认连接超时与握手超时各 10 秒，心跳间隔 25 秒，连续约三个心跳间隔未收到消息时关闭连接；默认最多 32 个 listener 连接。限额不代表已经完成相应规模的并发验收。

UI 区分 listener 状态、保存的连接地址、Host 探测结果和实际加密连接状态。业务断线后清理该连接的 pending RPC、stream 与 transfer；保留 Remote 目标，离线请求失败，不静默回落本地 Harness。

恢复机制重建 transport 和 Noise 握手，不重放 Prompt、审批或终端输入。身份、认证和加密异常不会通过重试绕过。网络切换、休眠唤醒及长期稳定性须在实际两台电脑和网络中单独验证。

## 排查顺序

- Host listener 未启动：检查开关、绑定 IP、端口占用及本地面板错误。
- 地址不可达：确认 IP、同网路由、防火墙，以及 Host 进程仍在运行。
- token 错误：在两端本地核对或重新生成 token，勿将其贴入日志。
- identity mismatch：核实设备是否重装或被替换，不能为恢复连接盲目接受变化的公钥。
- 已连接却不能进入工作区：检查官方 Typert Remote carrier 与[兼容条件](<compatibility.zh.md>)，不要仅凭端口可达判断功能可用。

## 源码入口

- [LAN listener](<../packages/plugin/src/lan-host.ts>)
- [LAN transport](<../packages/plugin/src/lan-transport.ts>)
- [显式地址探测](<../packages/plugin/src/lan-discovery.ts>)
- [连接 URL](<../packages/plugin/src/lan-url.ts>)
- [配置默认值](<../packages/plugin/src/config.ts>)

线协议见[协议文档](<protocol.md>)。源码检查与自动化检查不等于跨电脑或跨网络验收。
