# DSH Desktop Remote 安装与连接

[English](<installation.md>) · [文档首页](<README.md>)

## 准备条件

- 两台电脑均已有可运行的 DeepSeek Harness；本插件不是独立应用。
- Host 提供官方 Typert Remote carrier。具体版本范围见[兼容性说明](<compatibility.zh.md>)。
- 通过用户自行选择和配置的可信网络访问 Host IP 与可用监听端口，例如同一局域网或自建可信 VPN／专网。插件不配置网络，也不保证兼容某个具体网络产品。
- 两端安装相同插件修订；同一个 profile 不同时运行多个远程网关插件。

## IP + 端口直连，网络通道由你选择

插件直接连接你指定的 **Host IP + 端口**，不提供网络中继、账号登录认证、P2P 协商或自动打洞。请根据两台电脑及其网络环境自行选择网络通道，并先让 Host 地址在该可信网络内可达。

减少中间服务意味着减少账号、协调和中继等依赖，不代表所有环境都能连通或长期稳定；路由、防火墙、网络隔离、休眠和链路质量仍需实际检查。**无需账号登录不等于没有认证**：共享 token、Noise IK 身份校验与业务加密、Host 权限和固定端点白名单仍然生效。不要公开暴露 listener；初始 descriptor/token 交换仍是明文 HTTP。

## 项目标识与旧安装

产品名为 **DSH Desktop Remote**。GitHub 与 npm 分发均使用 `dsh-desktop-remote`，仓库为 `cjb1234567/dsh-desktop-remote`。**`0.1.0` 测试版已发布**：[GitHub 预发行版 `v0.1.0`](<https://github.com/cjb1234567/dsh-desktop-remote/releases/tag/v0.1.0>) 与 [npm 包 `dsh-desktop-remote@0.1.0`](<https://www.npmjs.com/package/dsh-desktop-remote/v/0.1.0>) 均已可用，npm 的 `beta` 标签指向 `0.1.0`。

旧插件名称不作为兼容别名。更换前先退出远程模式、停止旧监听，并在原 profile 的插件管理中移除旧安装，再安装本插件。新安装须显式配置，不自动迁移旧设置或已保存连接；过程中不要公开连接令牌。

## 安装插件

在两台电脑上分别打开 **插件管理 → 从 GitHub 安装**：

- 安装源：`github:cjb1234567/dsh-desktop-remote`
- 如果界面单独要求仓库名，填写 `cjb1234567/dsh-desktop-remote`。
- 安装已发布的 v0.1.0 测试版时，选择 tag **`v0.1.0`**；两端使用相同 tag 或完整 commit ID。

安装后重启对应 Harness 实例。

已有 CLI 的 `web` profile 可使用：

```sh
dsh plugin --profile web add -w github:cjb1234567/dsh-desktop-remote
```

GitHub 仍为主要安装入口。已有 CLI 的 `web` profile 也可从 npm 精确安装已发布的 v0.1.0 测试版：

```sh
dsh plugin --profile web add -w dsh-desktop-remote@0.1.0
```

两端安装相同版本后重启 Harness。固定 `0.1.0` 不依赖 npm 的 `latest` 标签。

Desktop 的保留 `desktop` profile 使用 Desktop 自带插件管理或官方 launcher 管理，不要使用另一个独立 CLI 接管它。确保安装、设置与启动操作针对同一个 profile 和 `DSH_HOME`。

## 配置 Host

1. 点击侧栏 **Remote DSH**，找到本机 DSH 卡片。
2. 保持监听关闭，选择可信 IPv4 网卡。默认所有 IPv4 网卡对应 `0.0.0.0`，推荐选择具体网卡地址。
3. 确认端口可用，默认 `59290`。令牌缺失时面板自动生成并保存随机值；已有令牌不会因打开面板而改变。
4. 打开监听开关，统一校验、保存并启动。开启后参数只读，要更改须先关闭监听。
5. 确认界面显示实际监听成功，再复制本机卡片顶部的连接 URL。多网卡时选择客户端可达的地址。
6. 按系统需要，为该可信网络放行所选 TCP 端口，不要开放公网入站。

插件默认启用，但 **LAN 监听默认关闭**；打开面板不会自动启动监听。生成 URL 不等于网络连通性验证。

## 从另一台电脑连接

1. 打开 **Remote DSH**，将完整链接粘贴到 **连接 URL** 并连接。
2. 在插件配置页操作时，先保存 URL，再选择保存的主机。也可手动填写 IP、端口与令牌。
3. 选择 Host 的原生 Harness 工作区，进入远程界面。
4. 通过远程标题栏确认 Host 与连接状态；退出远程模式返回本机工作环境。

链接示例：

```text
http://192.168.1.10:59290/#token=ENCODED_SECRET
```

这是插件导入链接，**不是远程网页地址**。不要用浏览器访问来判断插件连接是否成功。剪贴板不可用时，可选中链接手动复制。

## 权限与凭据

- 首次描述信息与令牌交换是 **明文 HTTP**；后续业务流量使用 Noise IK。仅在可信网络使用，不做公网映射或公共隧道暴露。
- 完整 URL 含有访问凭据，本机保存的连接也会保留令牌。不要写入对话、截图、日志或版本控制；泄露后更换 Host 令牌。
- 终端以 Host 系统用户身份运行，默认开启，独立于 Agent 工具审批；不需要时在 Host 本地关闭。
- 开发服务预览仅允许 `loopback.ports` 明确放行的端口，默认空列表。
- 原生会话权限、工作区归属和固定端点白名单仍然有效。更多配置见[插件指南](<../packages/plugin/README.md>)。

## 更新与卸载

更新时在两端插件管理中选择相同修订，重启对应 Harness 实例后再连接。升级前先结束需要保持的远程操作。

卸载前退出远程模式并关闭本机监听，再通过同一 profile 的插件管理移除 `dsh-desktop-remote`。已有 CLI `web` profile 可使用：

```sh
dsh plugin --profile web remove -w dsh-desktop-remote
```

卸载插件不等于清理全部本机设置、身份文件或 Host 工作区数据。分享过的令牌应先在 Host 轮换，不要依赖删除客户端连接撤销访问。

## 排障

| 现象 | 检查事项 |
| --- | --- |
| 本机监听启动失败 | 检查所选 IP 是否仍属于本机、端口占用及系统端口保留，关闭监听后修改参数 |
| 另一台电脑连接超时 | 检查网卡地址、网络隔离、VPN 路由和 Host 防火墙，不要使用 `0.0.0.0` 作为目标 |
| 认证失败 | 使用当前 Host 的完整 URL，确认令牌没有被截断、修改或轮换 |
| 提示网关冲突 | 在该 profile 中停用另一个远程网关插件，再启用本插件 |
| Host 可连接但功能不可用 | 对照两端版本与 Host carrier 能力；原生功能仍受权限和固定白名单限制 |

报告问题请使用[本项目 Issues](<https://github.com/cjb1234567/dsh-desktop-remote/issues>)，不要附带令牌、私钥、完整连接 URL 或未经脱敏的配置。
