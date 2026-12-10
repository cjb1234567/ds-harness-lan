# DSH Desktop Remote 与终端 profile

DSH Desktop Remote 的主要电脑入口是原生 DSH UI。Host 的原生 Harness 工作区、会话与工具也可以由具有兼容服务的终端 profile 承载，但不能将“存在终端命令”当作完整远程环境已就绪。

## 安装与前提

在实际运行的 profile 中，通过官方 DSH 插件管理安装 `github:cjb1234567/dsh-desktop-remote`。终端 profile 须提供官方 `typertGateway`，并提供可用于远程业务的 stream carrier；仅能加载插件或查询状态不足以远程进入工作区。兼容条件见[兼容说明](<compatibility.zh.md>)。

主机进程须持续运行，LAN listener 须显式启用并允许可信网络访问。另一台电脑通过 DSH Desktop Remote 的本地面板保存 Host IP、端口及 token，完成 Noise 握手后进入原生工作区。配置见[插件集成](<plugin-integration.md>)。

## 当前终端命令边界

当 profile 提供 commands 与 tuiScenes 服务时，插件注册 `/remote` 命令及可选补全、状态界面：

```text
/remote
/remote status
```

源码也保留 `login [provider|list]` 和 `logout` 分支，但当前插件装配不启用账号服务连接；这些分支**不是 LAN token 配置、配对或启用 listener 的方式**。不应按扫码登录提示推断 LAN 已配置或 Host 在线。

没有 `/remote config` LAN 设置流程，也没有终端内 Host/工作区选择 UI。没有本地设置面板的终端 profile，需通过该 profile 官方配置机制设置插件配置，并实际确认 listener 与 carrier 就绪；不要从其他 profile 的成功配置推断已生效。

## 排查

- 找不到 `/remote`：检查是否安装在当前 profile，以及 profile 是否提供终端命令服务。
- 有状态界面但无法进入工作区：检查官方 carrier、stream 支持和加密 capability，不要只看进程启动成功。
- 另一台电脑连接失败：检查 listener、IP、端口、防火墙、token 和固定 identity。
- 不要公开 token 或连接 URL；discovery 与 HTTP/WS upgrade 不携带凭据，token 在 Noise 握手内提交。连接 URL 可携带 Host 身份指纹并在导入时核对，手动输入仍属 TOFU，适用[可信网络限制](<end-to-end-encryption.md>)。

本页描述源码接入条件，不宣称当前终端 profile 已完成跨电脑、跨平台或完整 UI 验收。

## 源码依据

[终端命令注册与分支](<../packages/plugin/src/tui-command.ts>) · [插件装配与运行依赖](<../packages/plugin/src/index.ts>) · [配置](<../packages/plugin/src/config.ts>)
