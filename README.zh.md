# DSH Desktop Remote

[English](<README.md>) · [日本語](<README.ja.md>) · [文档](<docs/README.md>)

**从自己的 Harness 中，进入远程电脑完整的原生 DeepSeek Harness UI 与工作环境。**

DSH Desktop Remote（`dsh-desktop-remote`）通过可信局域网和官方 Typert Remote carrier 连接两台电脑。选择 Host 与工作区，即可在原生 DSH 界面中继续工作。工作区、会话、工具、模型配置和执行环境都保留在 Host。

## IP + 端口，直接连接

插件直接连接 Host 的 **IP 地址和监听端口**，不经过中继服务，不需要注册账号或登录云端，也不使用 P2P 发现、打洞或 WebRTC 协商。连接路径更直接，中间服务依赖更少，也更便于定位影响稳定性的环节。

**网络由你选择，插件负责连接两端。** 可以使用已有的可信局域网，也可以按电脑和网络环境，自行配置可信的专网或 VPN，让 Host 地址可达。路由、防火墙及底层网络服务在插件之外管理；插件不替你选择通道，也不保证这些通道的连通性。实际稳定性取决于两端电脑与所用网络，不要将监听端口直接暴露到公网。

不需要账号登录，**不等于没有连接认证**：共享 token 校验、Noise IK 身份校验与业务加密，以及 Host 原生权限仍然保留。首次 HTTP 交换的风险见[安全说明](<#安全>)。

项目仓库：[cjb1234567/dsh-desktop-remote](<https://github.com/cjb1234567/dsh-desktop-remote>) · 安装源：`github:cjb1234567/dsh-desktop-remote`

## 项目名称与版本

产品名统一为 **DSH Desktop Remote**，仓库名、插件标识与 npm 包名均为 **`dsh-desktop-remote`**。已发布测试版 **`0.1.0`**：[GitHub 预发布版 `v0.1.0`](<https://github.com/cjb1234567/dsh-desktop-remote/releases/tag/v0.1.0>) 与 [npm `dsh-desktop-remote@0.1.0`](<https://www.npmjs.com/package/dsh-desktop-remote/v/0.1.0>)，npm 可通过 `beta` 渠道安装。

旧插件名称不作为别名保留：请通过原 profile 的插件管理移除旧安装，再显式安装和配置 `dsh-desktop-remote`；不自动迁移旧设置。历史更新记录保留当时的名称与版本。

## 核心能力

- **原生远程工作区**：直接进入 Host 的 Harness 环境，无需另一套聊天客户端。
- **会话与工具**：继续对话、发送 Prompt、选择模型，并使用原生权限与审批流程。
- **工作区访问**：使用支持的原生文件浏览、只读预览与交互终端。
- **Agent 协作**：原生 Harness Agent 可通过限定范围的工具发现 Host 与工作区、读取和管理远程会话，以及传输已获授权的工作区文件。
- **开发服务预览**：通过明确授权的 loopback 端口访问 Host 本地 HTTP/WebSocket 服务。
- **直接连接**：导入私密连接 URL，或手动输入 Host 地址、端口与 token；保存连接供下次使用。
- **业务流量加密**：首次接触之后，通过共享 token 认证与 Noise IK 身份校验保护远程通道。

本插件面向**原生 Harness**。界面能力取决于 Host 实际支持的功能和插件固定的访问边界，不是操作系统远程桌面、外部 Agent 网关或无限制文件系统／工具 RPC 服务。

## 安装

**两台电脑**均需已有兼容的 DeepSeek Harness。请在两端安装相同插件修订：

1. 打开 **插件管理 → 从 GitHub 安装**。
2. 输入 **`github:cjb1234567/dsh-desktop-remote`**（仓库字段填写 **`cjb1234567/dsh-desktop-remote`**）。
3. 安装 v0.1.0 测试版时，选择 tag **`v0.1.0`**，安装并重启 Harness。两端使用相同 tag 或完整 commit ID。

已有 CLI 的 `web` profile 可使用：

```sh
dsh plugin --profile web add -w github:cjb1234567/dsh-desktop-remote
```

GitHub 是主要安装入口。也可在已有 CLI 的 `web` profile 中精确安装 v0.1.0 测试版：

```sh
dsh plugin --profile web add -w dsh-desktop-remote@0.1.0
```

两端安装相同版本后重启 Harness。精确版本不依赖 npm 的 `latest` 标签。

Desktop 的保留 `desktop` profile 请使用其自带插件管理或官方 launcher。DSH Desktop Remote 在 Harness 内运行，不是独立应用。详细要求见[安装指南](<docs/installation.zh.md>)与 [Host 兼容性](<docs/compatibility.zh.md>)。

## 连接两台电脑

1. **在 Host 上**打开插件的本地 LAN 设置。监听**默认关闭**。
2. 选择可信 IPv4 网卡与端口（默认 **`59290`**）；私密随机 token 自动生成。
3. 在监听停止时编辑参数，然后开启监听以保存并启动。运行期间参数只读。
4. 复制本机 Host 卡片显示的连接 URL，私下发送给另一台电脑。
5. **在客户端上**打开远程工作区入口，将 URL 粘贴到**连接 URL**并连接。也可以手动填写地址、端口与 token。
6. 选择 Host 的原生 Harness 工作区，进入其 UI 继续工作。

连接 URL 用于导入插件设置，**不是在浏览器中打开的远程网站**。仅连接其他 Host 时，客户端无需开启自己的 LAN 监听。请保持 Host 上的 Harness 运行，并只在可信网络中放行所选监听端口。

## 安全

- **首次接触经过局域网明文 HTTP。** 初始 Host descriptor 与 token 交换不受 Noise 保护。Noise IK 加密后续业务流量，不代表可以在不可信网络中安全配对。
- **token 与完整连接 URL 都是凭据。** URL fragment 可减少误发 HTTP 请求时的泄漏，但不代表可以公开分享。不得写入日志、截图、公开消息或版本库；泄露后请更换 Host token。
- **使用可信网络与防火墙。** 不要通过公网端口转发或公开隧道暴露 LAN 监听。优先绑定具体可信网卡，而非所有网卡。
- **原生权限保持生效。** 远程访问仍受 Host 校验的工作区／会话归属和固定端点白名单约束；LAN 连接不提供无限制访问。
- **终端以 Host 系统用户权限运行**，独立于 Agent 审批。终端默认开启，不需要时请在 Host 本地访问设置中关闭。
- **开发预览需明确授权。** `loopback.ports` 白名单默认为空，仅允许访问已授权的 Host loopback 服务。远程客户端不能修改插件自身访问设置。

共享访问前，请阅读[插件说明](<packages/plugin/README.md>)、[加密文档](<docs/end-to-end-encryption.md>)与[隐私说明](<docs/PRIVACY.md>)。

## 文档导航

- [文档索引](<docs/README.md>)
- [插件使用与配置](<packages/plugin/README.md>)
- [安装指南](<docs/installation.zh.md>) · [兼容性](<docs/compatibility.zh.md>)
- [网络连接](<docs/network.md>) · [加密](<docs/end-to-end-encryption.md>)
- [协议](<docs/protocol.md>) · [隐私](<docs/PRIVACY.md>)
- [更新记录](<docs/CHANGELOG.md>) · [开发路线](<docs/TODO.md>)

## 致谢与许可

感谢 [liguobao/ds-harness-remote](<https://github.com/liguobao/ds-harness-remote>) 原项目。保留原作者 **liguobao** 与 **DSH Remote contributors** 的署名，使用 [MIT 许可](<packages/plugin/LICENSE>)。

DSH Desktop Remote 不是 DeepSeek 官方产品。DeepSeek 及相关名称与商标归各自权利人所有。
