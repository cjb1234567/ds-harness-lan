# DSH Desktop Remote v0.1.0 — Beta / 测试版

## 中文

在已有 Harness 中进入另一台电脑的完整原生 DSH UI 与工作环境，工作区、会话、模型、工具和任务执行保留在 Host。

- 通过可信局域网直连，支持私密连接 URL 导入与手动 IP、端口、令牌配置。
- 在本机管理已保存连接与 Host 监听，分别展示配置状态和实际连接状态。
- 选择原生 Harness 工作区，继续会话、发送 Prompt、使用工具与处理原生审批。
- 支持受限文件预览、工作区文件传输、Host 本地控制的交互终端，以及明确授权的开发服务预览。
- 为原生 Harness Agent 提供限定范围的远程发现、会话操作和文件工具。

主要安装源：`github:cjb1234567/dsh-desktop-remote`，选择 tag **`v0.1.0`**。npm 发布可用后，已有 CLI 的 `web` profile 也可精确安装测试版：

```sh
dsh plugin --profile web add -w dsh-desktop-remote@0.1.0
```

两端安装相同版本后重启 Harness。精确版本不依赖 npm 的 `latest` 标签；Desktop 使用自带插件管理或官方 launcher。详见[安装指南](<https://github.com/cjb1234567/dsh-desktop-remote/blob/v0.1.0/docs/installation.zh.md>)。

**安全：**LAN 监听默认关闭。首次 descriptor/token 交换使用明文 HTTP，后续业务使用 Noise IK；仅限可信网络，不要做公网端口转发。终端以 Host 系统用户权限运行，独立于 Agent 审批。完整连接 URL 是秘密凭据。

## English

Enter another computer's complete native DSH UI and working environment from an existing Harness installation. Workspaces, sessions, models, tools and execution remain on the Host.

- Direct trusted-LAN connections with private connection-URL import or manual IP, port and token entry.
- Separate saved-connection and local-listener management with actual connection status.
- Native workspace selection, conversations, prompts, tools and approvals.
- Scoped file previews and workspace transfers, Host-controlled interactive terminals, and explicitly authorized development previews.
- Scoped discovery, session operations and file tools for native Harness Agents.

Primary installation source: `github:cjb1234567/dsh-desktop-remote`, selecting tag **`v0.1.0`**. After the npm release is available, an existing CLI `web` profile can alternatively install the exact Beta version:

```sh
dsh plugin --profile web add -w dsh-desktop-remote@0.1.0
```

Install the same version on both computers and restart Harness. The exact version does not depend on the npm `latest` tag; use Desktop's own plugin manager or official launcher for Desktop. See [installation](<https://github.com/cjb1234567/dsh-desktop-remote/blob/v0.1.0/docs/installation.md>).

**Security:** LAN listening is off by default. The initial descriptor/token exchange is plain HTTP; subsequent business traffic uses Noise IK. Use only trusted networks, without public port forwarding. Terminals run as the Host OS user independently of Agent approval. The full connection URL is a credential.

## 致谢 / Acknowledgments

感谢 [liguobao/ds-harness-remote](<https://github.com/liguobao/ds-harness-remote>) 及贡献者提供的基础；保留原作者署名与 [MIT 许可](<https://github.com/cjb1234567/dsh-desktop-remote/blob/v0.1.0/packages/plugin/LICENSE>)。DSH Desktop Remote 是独立社区项目，非 DeepSeek 官方产品。
