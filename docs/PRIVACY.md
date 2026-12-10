# DSH Desktop Remote 隐私说明 / Privacy

更新日期 / Updated: 2026-12-09

## 适用范围

本说明适用于 `dsh-desktop-remote` 在已有 DeepSeek Harness 中提供的局域网远程 UI 与工作环境连接功能。

## 处理的数据

为建立连接、显示远程界面和执行用户操作，插件会处理：

- 本机名称、网卡地址、监听端口、保存的 Host 地址及共享令牌。
- 本机身份密钥、连接标识与固定的远端身份信息。
- Host 的版本、能力、工作区与会话元数据。
- 用户主动请求或提交的远程会话内容、Prompt、模型选择、工具结果、审批与问答响应。
- 用户打开的工作区目录、文件预览、上传/下载内容，以及启用后的终端输入输出和明确授权的开发服务流量。

远程工作不意味着只传输设备状态：为在本机展示原生 UI，相关会话、源码、文件与工具内容可能由 Host 传输到客户端。仅连接可信电脑，并注意客户端的屏幕、剪贴板、下载文件和浏览器环境。

## 存储与用途

连接设置与令牌保存在当前 Harness 的本机配置中；身份和信任信息由插件本机身份存储管理。**不要将配置文件或连接 URL 当作无敏感信息的普通文本分享。** 本说明不承诺这些凭据已经使用系统钥匙串加密。

项目与会话的权威数据、模型配置和任务执行保留在 Host。插件传输用于连接、界面展示、状态恢复和用户授权操作，不会把本机展示状态变为额外的 Host 权限。用户主动下载、上传或复制的内容会在相应设备留下副本；不应将关闭界面理解为删除这些副本。

## 网络传输

当前插件直接连接指定 Host，不需要账号发现或协调中继服务。**Host discovery 与 WebSocket upgrade 不携带凭据，只暴露公开设备元数据；共享 token 在 Noise IK 握手内提交。** 连接 URL 可携带 Host 身份公钥的 SHA-256 指纹，客户端在出示 token 证明前核对，从可信渠道导入时首次连接已有锚点；手动输入或不带指纹的旧链接仍属 TOFU。请仅在可信网络使用、带外核对指纹并用防火墙限制访问。

令牌放在连接 URL 的 fragment 中，能减少误用浏览器时被普通 HTTP 请求发送的机会，但完整链接仍然是访问凭据。不要公开链接或将其写入 Issue、日志、截图和对话。泄露后在 Host 更换令牌。

插件连接不替代 DeepSeek Harness 或模型服务自身的数据处理规则：Host Agent 调用模型、工具或其他插件时，数据仍可能发送到其配置的服务。安装与更新还会访问所选 GitHub 安装源及依赖来源。

## 控制与删除

- 在 Host 关闭监听可停止接受该 LAN 入口的连接；不需要时保持关闭。
- 删除客户端保存连接不会撤销另一份已分享令牌，撤销凭据应在 Host 轮换令牌。
- 在 Host 本地关闭远程终端或远程工具；开发预览仅明确放行所需端口。
- 卸载使用官方插件管理。卸载不保证删除所有设置、身份文件、下载副本、Host 工作区和 Harness 会话。
- 需要清理数据时，先断开连接并备份必要项目，再针对实际 profile 的配置、身份存储和用户文件分别处理，避免误删工作区。

隐私或安全问题请通过[本项目 Issues](<https://github.com/cjb1234567/dsh-desktop-remote/issues>)联系维护者，报告中不要包含秘密凭据或私有项目内容。

---

## English

This notice covers the LAN remote UI and working-environment connection provided by `dsh-desktop-remote` inside DeepSeek Harness.

### Data handled

The plugin handles local device/network settings, saved Host addresses and tokens, local identity and pinned peer information, Host capabilities and workspace/session metadata. To display and operate the native interface, it also transports the session content, prompts, tool results, model selections, approvals, file previews/transfers, terminal input/output and explicitly authorized development-service traffic involved in your requests.

Remote UI access is not metadata-only: source code, files and conversations may reach the client. Connect only trusted computers and consider their screen, clipboard, downloads and browser environment.

### Storage and transmission

Connection settings and tokens are stored in the local Harness configuration; identities and trust information use the plugin's local identity storage. This notice does not claim OS-keychain encryption for those credentials. Authoritative project/session data and execution remain on the Host. Files you download, upload or copy may leave persistent copies on the corresponding device.

The current plugin connects directly to the selected Host without an account-discovery or relay service. **Host discovery and the WebSocket upgrade carry no credential and expose only public device metadata; the shared token is proved inside the Noise IK handshake.** A connection URL can carry the SHA-256 fingerprint of the Host identity key; the client verifies it before revealing the token proof, so a URL imported from a trusted channel anchors first contact. Manual entry or older URLs without the fingerprint remain TOFU, so verify the fingerprint out of band and restrict access with a firewall.

The token fragment reduces accidental HTTP-request leakage when a URL is opened in a browser; it does not make the full URL safe to publish. Keep credentials out of issues, logs, screenshots and conversations, and rotate an exposed token on the Host.

Host Agent calls to models, tools or other plugins remain subject to their own configured services and data policies. Installing or updating the plugin also accesses the selected GitHub source and dependency sources.

### Your controls

Stop the Host listener when it is not needed. Rotate the Host token to revoke a shared credential; deleting a saved client connection is not revocation. Control remote terminals and tools locally, and authorize only required preview ports.

Remove the plugin through official plugin management. Removal does not guarantee erasure of configuration, identities, downloaded copies, Host projects or Harness sessions. Back up necessary data before separately cleaning the relevant profile and user files.

Contact maintainers through [project Issues](<https://github.com/cjb1234567/dsh-desktop-remote/issues>) without posting credentials or private project content.
