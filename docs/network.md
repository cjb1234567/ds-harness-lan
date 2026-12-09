# DSH Desktop Remote 网络连接

DSH Desktop Remote 让另一台电脑进入 Host 的完整原生 DSH UI 与工作环境。连接由两台电脑各自运行的插件建立，业务仍由 Host 上的原生 Harness 执行；LAN 是连接方式，不是一套独立聊天客户端。

## 连接拓扑

```text
本机 DSH UI → 本机插件 → HTTP / WebSocket + Noise → Host 插件 → 官方 Typert Remote → Host Harness
```

Host 显式启用 LAN listener 后接受入站连接。默认监听地址为 `0.0.0.0`、端口为 `59290`；listener 默认关闭。请按实际网卡、操作系统防火墙和可信网络限制可达范围，不要将端口映射到公网。当前电脑入口不依赖账号登录或公共协调服务，也不自动尝试公网中继。

## 配置与连接

1. 在 Host 的 DSH Desktop Remote 本地面板保存监听 IP、端口和共享 token，并启用 listener。
2. 在另一台电脑安装插件，打开 Remote 入口，导入 Host 生成的连接 URL，或填写 IP、端口和 token。
3. 保存地址后连接，选择 Host 上的原生 Harness 工作区，再进入会话。

地址列表只探测显式保存的 IP/端口，不扫描局域网，也不通过 DNS 或公共目录自动发现设备。保存成功不表示 Host 在线，更不表示原生 carrier 可用。

连接 URL 的形式为 `http://IP:port/#token=…`，IPv6 使用方括号；它是供面板导入的连接数据，**不是可浏览的 Host 网页**。fragment 仅减少误导航时的 token 泄漏，完整 URL 仍是秘密凭据。导入相同 IP/端口可更新已有连接，不会把浏览器导航到该地址。

## 连接阶段

| 阶段 | 传输与校验 |
| --- | --- |
| Host 信息 | `GET /lan/v1/host`，Bearer token，返回设备标识、公钥与可用版本信息 |
| 建立连接 | `GET /lan/v1/connect` 升级为 WebSocket，同样校验 token |
| 安全握手 | 校验目标设备、固定的 peer identity，完成 Noise IK |
| 业务 | 加密 RPC、事件、stream 和受限 transfer，通过官方 Harness 固定 allowlist |

这条直接 LAN 路径使用 HTTP/WS，不是 WebRTC；不需要 ICE、STUN 或 TURN。listener 拒绝带浏览器 Origin 的请求，并检查请求 authority 与实际目标 socket，因此不能把浏览器直接当作 LAN transport 客户端。

**HTTP/WS 初始请求中的 token 和 Host 信息没有 TLS 保护。** Noise 保护握手完成后的业务内容，不能使首次交换变成安全的带外配对。只在可信网络使用，并通过可信渠道交付 token；完整威胁边界见[端到端加密](<end-to-end-encryption.md>)。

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
