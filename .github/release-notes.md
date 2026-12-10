**测试版 / Beta**：`latest` 仍为 `0.1.1`；这是独立的 beta 构建。

## 中文

- 共享 token 不再经明文 HTTP/WS 传输，改为在 Noise 握手内提交，并绑定 Noise 实际证明的客户端静态公钥；Host 在固定身份与开放业务前校验。
- 连接 URL 可携带 Host 身份指纹（SHA-256）；客户端在出示 token 证明前核对，导入可信 URL 时首次配对可抵御冒充，中间人只剩 DoS。手动输入或不带指纹的旧链接仍为 TOFU。
- 与上游 `ds-harness-remote` 共存：对方运行时本插件挂起而非退出，保留入口并自动恢复。
- 移除仓库中过时的 Android 截图（本地文件保留）。
- 兼容性：LAN 认证为破坏性变更，两端需同时升级。

## English

- The shared token no longer travels over plain HTTP/WS; it is proved inside the Noise handshake and bound to the client key Noise actually verified. The Host checks it before pinning or opening business routing.
- Connection URLs can carry the Host key fingerprint (SHA-256); the client verifies it before revealing the token proof, so a URL from a trusted channel anchors first contact and an on-path attacker can only cause DoS. Manual entry or older URLs without the fingerprint remain TOFU.
- Coexist with upstream `ds-harness-remote`: suspend instead of failing activation, keep the entry and resume automatically.
- Remove outdated Android screenshots from the repository (local files are kept).
- Compatibility: this LAN authentication change is breaking; upgrade both ends together.

## 安装 / Install

在 DSH 插件管理中选择 `dsh-desktop-remote@beta`（npm beta tag），或使用本仓库 tag `v0.2.0-beta.2`。两端保持同一版本。

Install `dsh-desktop-remote@beta` from npm (beta dist-tag), or use this repository tag `v0.2.0-beta.2`. Keep the same version on both computers.
