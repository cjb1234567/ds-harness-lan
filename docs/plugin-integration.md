# DSH Desktop Remote 插件集成

DSH Desktop Remote 是电脑上的 DSH 插件：同一安装提供 Host listener、本机 Remote 入口和官方原生 UI carrier 切换。进入远程工作区后操作的是 Host 的完整原生 DSH UI 与工作环境，而不是另一个聊天产品。

## 安装与运行条件

在参与连接的两台电脑上，通过 DSH 官方插件管理安装 `github:cjb1234567/dsh-desktop-remote`，并在各自实际运行的 profile 中启用。具体步骤见[安装指南](<installation.zh.md>)。GitHub 源是当前安装入口，不以源码版本号推断已有 npm 包或 Release。

运行环境须提供官方 `typertGateway`；电脑 UI 还需要原生 connection 与相应客户端模块。实际可用性由加密后的 capability 探测决定，详见[兼容说明](<compatibility.zh.md>)。

## Host 本地设置

| 设置 | 行为 |
| --- | --- |
| LAN listener | 默认关闭；默认 `0.0.0.0:59290`，可修改绑定 IP 和端口 |
| LAN token | 启用 listener 时至少 16 个非首尾空白字符；面板可在本地生成并持久保存 |
| 已保存 Host | 本机记录目标 IP、端口、名称及 token，只探测明确保存的地址 |
| 远程终端 | 默认开启；Host 本地开关可立即更新拦截 |
| Loopback 端口 | 默认空；最多 16 个、范围 1024–65535，仅用于受限 HTTP/WS 预览 |
| Remote Tools | 默认开启，提供受限 `lan_*` 工具；本地保存开关后更新工具注册 |

打开面板可以生成缺失 token，但不会自动启用 listener。保存配置后应同时检查 listener 实际状态，不能把“已保存”当作监听成功。应用失败会报告错误；仅保存地址也不会证明远端可达。

访问设置只在对应 Host 本地编辑，不能从 Remote 会话放宽。不要将 token 或完整连接 URL 加入仓库、日志或公开截图。

## 用户连接路径

1. Host 保存监听设置并启用，确认防火墙只放行可信网络。
2. 从 Host 本地生成连接 URL（含 Host 身份指纹），安全交给另一台电脑；也可分别填写 IP、端口与 token。
3. 本机 Remote 面板导入连接数据；带指纹的 URL 会先核对 discovery 公钥再连接，面板不会导航浏览器到 Host 地址。
4. Noise 身份证明、握手内 token 证明与 capability 校验通过后，选择 Host 的原生 Harness 工作区。
5. 使用原生会话、历史、模型、权限和工具 UI；退出 Remote 才明确回到本地。

连接 URL 不是 Host 网页。discovery 与 WebSocket upgrade 不携带 token，token 只在 Noise 握手内提交；URL 中的指纹为首次连接提供带外锚点，手动输入或不带指纹的旧链接仍属 TOFU，须阅读[网络](<network.md>)与[加密边界](<end-to-end-encryption.md>)。

## 原生 carrier 与受限业务桥

Host 为每条认证连接创建独立官方 owner Peer。RPC、事件回复、stream 与允许的插件路由绑定同一 Peer，断开时释放。桥只接收固定 endpoint allowlist，不读取内部 SessionStore 或另建会话数据库。

原生 UI 覆盖面仍受 Host 安装模块、carrier 版本和 allowlist 限制：不支持的本机 picker、动态 runtime、未知 endpoint 或插件路由必须明确失败，不能把“完整原生 UI”解释为任意远程系统权限。

文件预览只读；独立工作区上传只到 Host 验证的当前会话根且不覆盖。终端使用 Host 用户权限，独立于 Agent 审批。Loopback 只访问明确授权的 `127.0.0.1` 端口，不提供任意目标、CONNECT 或通用 TCP 隧道。

## Agent 工具

启用时，`lan_*` 工具可列出已配置 Host、工作区与原生会话，读取有界历史、等待状态，以及在用户授权时创建会话、发送任务、中断、上传或下载文件。不改变 UI 当前工作区选择，也不替代审批 UI。

修改操作使用唯一 operationId 与内存 receipt。超时或 unknown 结果须先查 receipt 和会话，不自动重发；重启后 receipt 不存在不能证明远端未执行。上传不覆盖已有文件，下载通过官方只读 scope 校验版本并保存到本机 Downloads。具体限额以工具定义与 Host 为准。

## 生命周期与恢复

状态通过本机 SSE 快照和变化推送更新。断线清理所属 pending call、stream、transfer 与输入权，Remote 目标保持不变，离线请求不回落本地。恢复只重建连接和订阅，不重放用户 mutation。

源码检查不能替代真实两台电脑、操作系统防火墙、文件权限、终端及开发预览的验收。

## 源码入口

[装配](<../packages/plugin/src/index.ts>) · [配置](<../packages/plugin/src/config.ts>) · [本地控制](<../packages/plugin/src/control-runtime.ts>) · [LAN 设置 UI](<../packages/plugin/src/client/settings.ts>) · [Harness 桥](<../packages/plugin/src/harness-remote-bridge.ts>) · [Agent 工具](<../packages/plugin/src/remote-tools.ts>)
