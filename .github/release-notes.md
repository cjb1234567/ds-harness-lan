# DSH Desktop Remote v0.1.1

## 中文

- 修复嵌套 Remote Gateway 包装可能丢失历史流参数，导致历史会话加载出现 `Cannot read properties of undefined (reading 'signal')` 的问题。
- 加强与上游 Remote 插件的接管互斥，检测到同时启用时不再继续争用 Gateway；停用时不覆盖后装插件的处理器。
- 修复本地控制接口停用后，本插件入口和弹窗未及时跟随状态更新的问题，并清理客户端请求包装及在途请求。
- 安装文档默认使用 npm 包名，不固定版本；保留 GitHub 作为可选安装来源。

## 安装 / Install

在 DSH 插件管理中输入 npm 包名 `dsh-desktop-remote`。已有 CLI 的 `web` profile 可使用：

```sh
dsh plugin --profile web add -w dsh-desktop-remote
```

Install `dsh-desktop-remote` from npm using DSH's plugin manager or the CLI command above. Install the same version on both computers and restart Harness. Use Desktop's own plugin manager or official launcher for its reserved profile. GitHub remains an alternative source: `github:cjb1234567/dsh-desktop-remote`.

## English

- Fix nested Remote Gateway wrappers dropping history-stream arguments and causing history loads to fail with `Cannot read properties of undefined (reading 'signal')`.
- Strengthen Gateway ownership checks against the upstream Remote plugin and avoid overwriting a newer owner's handlers during disposal.
- Update this plugin's entry and picker when its local control route becomes unavailable, and clean up client request wrappers and in-flight operations.
- Make npm the default documented installation source without pinning an installation version; retain GitHub as an alternative.

## 安全 / Security

The plugin connects to an explicit IP and port, without an account login, relay service or P2P negotiation. The network path is configured by the user. Shared-token checks, Noise IK and native Host permissions still apply. The initial HTTP descriptor/token exchange is unencrypted; use only trusted private networks and do not publicly expose the listener. Terminals run as the Host OS user independently of Agent approvals.

感谢 / Thanks to [liguobao/ds-harness-remote](https://github.com/liguobao/ds-harness-remote) and its contributors. Original attribution and the MIT license are retained. DSH Desktop Remote is an independent community project, not an official DeepSeek product.
