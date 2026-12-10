# DSH Desktop Remote：Server 与 LAN 连接边界

## 当前插件不依赖协调服务

DSH Desktop Remote（`dsh-desktop-remote`）通过用户显式配置的 IP、端口与共享 token 连接远程 Host，在 Noise 加密通道中复用官方 Typert Remote carrier，进入 Host 的完整原生 DSH UI 与工作环境。当前插件 LAN 路径不需要账号站点、设备注册、协调 Server、TURN 或 Relay 服务，也不会在 LAN 连接失败时回退公共站点。

这不是“Server 默认没配置但可从设置打开”的说明：当前[插件入口](<../packages/plugin/src/index.ts>)在组合运行时时明确把 `serverUrl` 置为 `undefined`；[本机控制运行时](<../packages/plugin/src/control-runtime.ts>)同样不让账号配置或 `DSH_DESKTOP_REMOTE_SERVER` 启用 Server，账号/注册及 Server 设置入口返回拒绝。底层仍存在的 Server 类型、旧实现文件或共享协议不能作为当前产品能力承诺。

```text
本机 DSH + DSH Desktop Remote
  → Host LAN listener（HTTP / WebSocket，无凭据元数据）
  → Noise IK 加密业务通道
  → Host 官方 Typert Remote / 原生 DSH 服务
```

Host LAN listener 只提供 discovery 与连接入口，不托管可直接浏览的远程 UI 站点。连接 URL 是供插件导入的秘密连接资料，不是网页地址。discovery 与连接入口只暴露公开元数据、不携带 token；共享 token 在 Noise 握手内提交。连接 URL 可携带 Host 身份指纹并在导入时核对，手动输入仍属 TOFU；仅应在可信网络中使用，不应将 listener 暴露公网。路由、身份固定、文件/终端、上传和 loopback 限制见[当前协议](<protocol.md>)，配置操作见[插件指南](<../packages/plugin/README.md>)。

## 仓库中的独立服务

仓库仍保留 [apps/server](<../apps/server/README.md>)，它是**单独构建、单独部署的服务**，不在当前插件 LAN 连接链路中，也不是安装插件时必须运行的组件。

该目录实际实现环境变量单账号、设备凭据持久化/刷新、设备发现、Control 与 Noise 握手转发及加密 Relay，并有登录/设备状态页面。它不等于 Host 完整原生 DSH UI，也不应被表述为本插件已经接入的完整账号站点、Admin 或外部 Remote Web 平台。

其能力、环境变量、Docker/本地运行方式、单进程边界与验证状态统一以目录内说明为准，不在本页复制另一份部署文档：

- [Independent Server README（English）](<../apps/server/README.md>)
- [独立服务说明（中文）](<../apps/server/README.zh.md>)

运行该服务不会自动让当前 DSH Desktop Remote 使用它；本页不提供启用旧协调链路、恢复旧 namespace、外部 Agent 接入或连接降级的步骤。

## 致谢

感谢 [liguobao/ds-harness-remote](<https://github.com/liguobao/ds-harness-remote>) 的 MIT 开源基础，以及 DeepSeek Harness 官方 Remote carrier。保留上游作者与许可。
