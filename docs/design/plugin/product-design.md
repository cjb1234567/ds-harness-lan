# DSH Desktop Remote 插件产品设计

## 定位与组成

电脑插件同时提供 Host runtime 与本机 Remote 入口。连接后复用完整原生 DSH UI，操作 Host 原生工作区、会话、工具和权限；不复制工作环境到本机。

| 组成 | 职责 |
| --- | --- |
| Host listener | 显式 LAN 入站、token 校验、Noise 与每连接业务桥 |
| 本机 Remote 面板 | 保存目标 IP/端口/token，探测、连接、选择原生工作区 |
| Remote Header | 显示实际 Host、连接、加密状态与明确退出 |
| Host 本地设置 | listener、终端开关、loopback 白名单与工具开关 |
| Agent 工具 | 显式授权的原生远程任务操作和受限传输 |

## 用户路径

1. 两台电脑在各自实际运行的 profile 中，通过官方插件管理安装 `github:cjb1234567/dsh-desktop-remote`。
2. Host 本地保存 LAN 配置并启用 listener。默认 listener 关闭，启用后的默认地址为 `0.0.0.0:59290`。
3. 安全交付 Host 连接 URL 或 IP/端口/token；本机面板导入或手动保存。
4. 连接时校验 token、Noise identity 与加密 capability，确认官方 carrier 可用。
5. 选择 Host 工作区，进入原生会话，使用 Host 实际支持的功能。
6. 断线保留 Remote authority；恢复不重放操作。明确退出才返回本地。

保存地址、Host 可达、listener 正常和原生环境可用分别反馈，不将其中任何一项作为其他项的证明。

## 权限与安全

- discovery 与 WebSocket upgrade 不携带 token，只暴露公开元数据；token 在 Noise 握手内提交。生成的连接 URL 带 Host 身份指纹，导入时先核对；手动输入仍属 TOFU。只在可信网络使用并带外核对指纹；Noise 不替代首次带外信任。
- 文件浏览与预览只读，独立上传只到 Host 验证的当前会话工作区根，已有文件不覆盖。
- 终端默认开启，以 Host 用户权限运行，独立于 Agent 审批；Host 可本地关闭。
- Loopback 默认无端口，仅访问 `127.0.0.1` 明确白名单中的 HTTP/WS 服务。
- Remote 不得修改本插件自身访问设置；固定 allowlist 不开放任意系统、工具或 service RPC。
- operationId receipt 仅在内存中，超时后先检查结果，不自动重试 mutation。

## 非目标与验收

不提供远程桌面、任意文件系统协议、任意目标代理或独立聊天产品。完整原生 UI 不代表所有插件路由和本机桌面动作均可远程执行。

实现存在不等于两台电脑、全部操作系统、终端、长连接或复杂开发预览已通过实际验收。

[功能设计](<functional-design.md>) · [集成指南](<../../plugin-integration.md>) · [加密边界](<../../end-to-end-encryption.md>)
