# DSH Desktop Remote 电脑界面设计

## 原生界面与插件增量

工作区、会话、历史、对话、模型和权限 UI 复用 DSH 原生组件与主题。插件负责 Remote 入口、LAN 连接管理、Host 状态及 carrier 切换，不另建聊天界面或独立设计系统。

样式使用当前 DSH 主题变量，保持浅色/深色一致；状态同时使用文字与可访问名称，不仅依赖颜色。具体布局以[客户端装配](<../../packages/plugin/src/client.ts>)、[样式](<../../packages/plugin/src/client/styles.ts>)及[侧栏入口](<../../packages/plugin/src/client/shell.ts>)为准。

## Remote 入口与面板

侧栏提供 Remote 入口。面板同时处理两类本地配置，避免把它们混为一项：

- **连接其他电脑**：导入连接 URL，或输入名称、IP、端口、token；列出已保存 Host，支持连接、编辑和删除。
- **允许其他电脑连接本机**：listener 开关、绑定 IP、端口、token 和实际监听状态；从已保存监听配置生成连接 URL。

打开面板可生成缺失 token，但不能自动启用 listener。保存后分别显示地址保存结果与 listener 运行结果；连接按钮触发的操作另有进度和错误。加载失败保留重试入口，不能展示未确认配置为可用状态。

连接 URL 导入与手动输入为不同入口。导入不导航浏览器；生成 URL 后，修改草稿应隐藏旧链接。剪贴板失败时保留手动选择复制路径。token 默认隐藏，完整链接与显示后的 token 均是秘密。

## 连接与工作区

连接进度区分目标可达、认证、安全握手和原生 carrier 准备。Host 名称与版本信息只在实际返回时展示，不把缺失字段伪造成兼容结论。

成功后选择 Host 的原生 Harness 工作区，继续使用原生会话 UI。不支持的 carrier 必须在切换目标或执行 mutation 前拒绝；不能用本地工作区数据填充远程空态。

## Remote 状态与退出

会话 Header 显示当前远程 Host、网络在线/离线、加密状态及退出入口；连接详情展示实际链路信息。LAN 不显示不存在的 WebRTC candidate 信息。

断线时保留远程目标与离线状态，不把旧网络信息当作新连接，也不静默返回本地。退出是明确操作，完成本地模式切换后重新加载原生界面。

实现依据：[Header](<../../packages/plugin/src/client/header.ts>)、[工作区面板](<../../packages/plugin/src/client/workspaces.ts>)、[连接流程](<../../packages/plugin/src/client-connection.ts>)。

## 文件、终端与开发预览

原生 Files/Terminal UI 遵循 Host capability。文件只读预览与显式上传/下载分别呈现，不能暗示浏览文件授予通用写权限。终端关闭、进程退出与失去输入权须区分；断线后不重放输入。

开发预览仅使用 Host 本地授权端口与 Client 本机独立 preview origin。其 URL 属于运行插件的电脑，不能展示为任意浏览器设备均可访问的远端网页。

## 设置与安全反馈

LAN、终端和 loopback 访问设置仅在 Host 本地可写。终端开关即时保存并更新拦截，loopback 保存只提交明确白名单。discovery 与 WebSocket upgrade 不携带 token；生成的连接 URL 带 Host 身份指纹，界面不能只展示“加密”而掩盖手动输入或不带指纹的旧链接仍属 TOFU 的风险。

对错误提供与当前阶段匹配的恢复动作：检查 listener、防火墙、IP/端口、token、identity 或 carrier。不要在错误、日志或反馈中显示完整 token、连接 URL、Prompt 或文件内容。

## 验证边界

键盘焦点、窄窗口、长名称、浅色/深色、剪贴板失败和错误恢复需要实际界面检查。源码与类型检查不等于完成这些人工检查，也不证明跨电脑与复杂 HMR 已验收。纯文案和布局不增加安全协议测试。
