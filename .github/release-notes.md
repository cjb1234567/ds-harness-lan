**测试版 / Beta**：npm `beta` dist-tag 现指向 `0.2.2-beta.1`，`latest` 仍为 `0.2.1`。

## 中文

- 手动连接新增「主机身份指纹」可选输入框：从主机分享的连接 URL 复制该值，首次连接就固定主机身份；留空仍为首次信任。
- 手动连接端口默认填入 59290（Host 默认监听端口），只需填地址和令牌即可保存。
- 移除「连接名称」：保存的连接直接以 `地址:端口` 显示，少填一项。
- 连接 URL、主机令牌与本机监听令牌的显示/隐藏改为眼睛图标按钮，方便核对粘贴的长链接和令牌。
- 与 `0.2.1` 无协议或传输变化，可混用；建议两端保持同一版本。

## English

- Manual connection gains an optional Host identity fingerprint field: copy it from a Host share URL to pin that Host on first contact; leave it empty to trust the first Host that answers.
- Prefill the manual connection port with 59290, the default Host listener port, so an address and a token are enough to save.
- Drop the connection name: saved connections show `address:port`, with one less field to fill.
- Use eye-icon toggles instead of text buttons for revealing the connection URL, Host token and local listener token.
- No protocol or transport changes from `0.2.1`; either version can connect, but matching versions are recommended.

## 安装 / Install

测试版可通过 DSH 官方插件管理安装 `dsh-desktop-remote@beta`（npm `beta` = `0.2.2-beta.1`），或使用本仓库 tag `v0.2.2-beta.1`。两端保持同一版本。

Install the beta through DSH plugin management with `dsh-desktop-remote@beta` (npm `beta` = `0.2.2-beta.1`), or use this repository tag `v0.2.2-beta.1`. Keep the same version on both computers.
