# DSH Desktop Remote 文档

DSH Desktop Remote 在已有 DeepSeek Harness 中提供远程工作环境入口。通过可信局域网连接另一台电脑，选择 Host 工作区后进入原生 DSH UI；会话、项目、工具执行与权限由 Host 管理。

产品名为 **DSH Desktop Remote**；仓库、插件标识与 npm 包统一使用 `dsh-desktop-remote`。当前目标版本为 `0.1.0` 测试版，GitHub 使用 `v0.1.0` tag，npm 使用 `beta` 渠道；安装前确认对应版本实际可用。旧名称仅见于历史记录，不提供旧名别名或设置自动迁移。

项目仓库：[cjb1234567/dsh-desktop-remote](<https://github.com/cjb1234567/dsh-desktop-remote>)。

## 开始使用

- [项目介绍](<../README.zh.md>)（[English](<../README.md>)）：产品能力与快速开始。
- [安装与连接](<installation.zh.md>)（[English](<installation.md>)）：两端安装、Host 监听、URL 导入、更新、卸载与排障。
- [插件使用指南](<../packages/plugin/README.md>)：连接面板、配置示例、远程工具、文件、终端和预览权限。
- [兼容性说明](<compatibility.zh.md>)（[English](<compatibility.md>)）：Host carrier、版本要求和实际能力边界。
- [dsh-TUI](<dsh-tui.md>)：终端环境入口与当前限制。

## 安全与隐私

- [网络与传输](<network.md>)：LAN 监听、连接流程、可达性及恢复边界。
- [端到端加密](<end-to-end-encryption.md>)：Noise IK、身份固定、令牌与首次明文交换风险。
- [隐私说明](<PRIVACY.md>)：连接设置、身份、传输数据和删除边界。

**首次 descriptor/token 交换为局域网明文 HTTP，Noise IK 保护后续业务流量。** 连接 URL 是秘密凭据；仅在可信网络使用，不做公网端口转发或公共隧道暴露。监听默认关闭，终端以 Host 系统用户权限运行，开发预览默认不放行任何端口。

## 实现与维护

- [产品与设计](<design/README.md>)：定位、连接界面及共享模块职责。
- [Host 插件接入](<plugin-integration.md>)：插件运行时、官方 carrier 与权限边界。
- [线协议](<protocol.md>)：连接认证、加密、RPC、能力协商及受限文件/终端契约。
- [服务边界](<server.md>)：LAN 连接与独立服务组件的关系。
- [开发任务](<TODO.md>)：当前插件后续工作与待验收项。
- [更新记录](<CHANGELOG.md>)：版本记录。
- [开发约束](<../AGENTS.md>)：仓库构建、核心测试与安全约束。

使用指南以当前插件行为为准；线协议字段与安全约束以[协议](<protocol.md>)为准。历史版本记录不作为当前功能或兼容性承诺。
