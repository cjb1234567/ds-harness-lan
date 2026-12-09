# DSH Desktop Remote

[中文](<README.zh.md>) · [日本語](<README.ja.md>) · [Documentation](<docs/README.md>)

**Open a remote computer's complete native DeepSeek Harness UI and working environment from your own Harness installation.**

DSH Desktop Remote (`dsh-desktop-remote`) connects two computers over a trusted LAN using the official Typert Remote carrier. Select a Host and workspace, then continue working in the native DSH interface. Workspaces, sessions, tools, model configuration and execution stay on the Host.

## IP + port, without intermediaries

The plugin connects directly to the Host's **IP address and listening port**. It does not route through a relay service, require an account or cloud login, or use P2P discovery, hole punching or WebRTC negotiation. A shorter connection path means fewer service dependencies and fewer moving parts when diagnosing reliability problems.

**You choose the network; the plugin connects the endpoints.** Use your existing trusted LAN, or a trusted private network/VPN you configure separately to make the Host address reachable. Routing, firewall rules and any underlying network service are managed outside the plugin. The plugin neither selects nor guarantees those channels; connection stability depends on the computers and network you use. Do not expose the listener directly to the public Internet.

No account login does **not** mean unauthenticated access: the connection still checks a shared token, performs Noise IK identity verification and encryption, and preserves native Host permissions. First-contact HTTP risks are described under [Security](<#security>).

Repository: [cjb1234567/dsh-desktop-remote](<https://github.com/cjb1234567/dsh-desktop-remote>) · Installation source: `github:cjb1234567/dsh-desktop-remote`

## Project name and version

The product is **DSH Desktop Remote**; the repository, plugin identifier and npm package all use **`dsh-desktop-remote`**. The published beta is **`0.1.0`**: [GitHub prerelease `v0.1.0`](<https://github.com/cjb1234567/dsh-desktop-remote/releases/tag/v0.1.0>) and [npm `dsh-desktop-remote@0.1.0`](<https://www.npmjs.com/package/dsh-desktop-remote/v/0.1.0>), available through the `beta` channel.

Earlier plugin names are not aliases: remove any earlier installation through its original profile's plugin manager, then explicitly install and configure `dsh-desktop-remote`. Existing settings are not automatically migrated. Historical changelog entries retain their original names and versions.

## Features

- **Native remote workspace:** enter the Host's Harness environment without a separate chat client.
- **Sessions and tools:** continue conversations, send prompts, select models and use native permissions and approvals.
- **Workspace access:** use supported native file browsing, read-only previews and interactive terminals.
- **Agent-assisted remote work:** native Harness Agents can discover Hosts and workspaces, read and manage remote sessions, and transfer authorized workspace files through scoped tools.
- **Development previews:** access Host-local HTTP/WebSocket services through explicitly authorized loopback ports.
- **Direct connection:** import a private connection URL or enter the Host address, port and token manually; save connections for later use.
- **Encrypted business traffic:** shared-token authentication and Noise IK identity checks protect the remote channel after initial contact.

This plugin is for **native Harness**. Available UI features depend on the Host's capabilities and the plugin's fixed access boundaries. It is not an OS remote desktop, an external Agent gateway or an unrestricted filesystem/tool RPC service.

## Install

You need an existing, compatible DeepSeek Harness installation on **both computers**. Install the same plugin revision on each:

1. Open **Plugin management → Install from GitHub**.
2. Enter **`github:cjb1234567/dsh-desktop-remote`** (or **`cjb1234567/dsh-desktop-remote`** in a repository field).
3. For the v0.1.0 Beta, select tag **`v0.1.0`**, install and restart Harness. Use the same tag or full commit ID on both computers.

For an existing CLI `web` profile:

```sh
dsh plugin --profile web add -w github:cjb1234567/dsh-desktop-remote
```

GitHub is the primary installation source. You can alternatively pin the v0.1.0 Beta in an existing CLI `web` profile:

```sh
dsh plugin --profile web add -w dsh-desktop-remote@0.1.0
```

Install the same version on both computers and restart Harness. The exact version avoids depending on the npm `latest` tag.

Use Desktop's own plugin manager or official launcher for its reserved `desktop` profile. DSH Desktop Remote runs inside Harness, not as a standalone application. See [installation](<docs/installation.md>) and [Host compatibility](<docs/compatibility.md>) for details.

## Connect two computers

1. **On the Host**, open the plugin's local LAN settings. Listening is **off by default**.
2. Select a trusted IPv4 interface and port (default **`59290`**). A private random token is generated automatically.
3. Edit the parameters while listening is stopped, then enable listening to save and start. Parameters are read-only while it is running.
4. Copy the connection URL shown in the local Host card and share it privately with the other computer.
5. **On the client**, open the remote workspace entry, paste the URL into **Connection URL** and connect. Manual address, port and token entry is also available.
6. Select the Host's native Harness workspace to enter its UI and continue your work.

The connection URL imports plugin settings; it is **not a remote website to open in a browser**. The client does not need its own LAN listener enabled just to connect to another Host. Keep Harness running on the Host and allow the selected listener port only on a trusted network.

## Security

- **First contact is plain HTTP on the LAN.** The initial Host descriptor and token exchange is not protected by Noise. Noise IK encrypts subsequent business traffic; it does not make an untrusted network safe for pairing.
- **Treat the token and full connection URL as credentials.** The URL fragment reduces accidental HTTP leakage but does not make sharing safe. Keep them out of logs, screenshots, public messages and version control; rotate the Host token if exposed.
- **Use a trusted network and firewall.** Do not expose the LAN listener through public port forwarding or a public tunnel. Prefer a specific trusted interface over listening on all interfaces.
- **Native permissions remain in force.** Host-validated workspace/session authority and fixed endpoint allowlists apply to remote access; a LAN connection does not grant unrestricted access.
- **Terminals run as the Host OS user**, independently of Agent approvals. They are enabled by default; disable them in Host-local access settings if unnecessary.
- **Development previews are opt-in.** The `loopback.ports` allowlist is empty by default and limits access to approved Host loopback services. Remote clients cannot change the plugin's own access settings.

Read the [plugin guide](<packages/plugin/README.md>), [encryption documentation](<docs/end-to-end-encryption.md>) and [privacy notice](<docs/PRIVACY.md>) before sharing access.

## Documentation

- [Documentation index](<docs/README.md>)
- [Plugin usage and configuration](<packages/plugin/README.md>)
- [Installation](<docs/installation.md>) · [Compatibility](<docs/compatibility.md>)
- [Networking](<docs/network.md>) · [Encryption](<docs/end-to-end-encryption.md>)
- [Protocol](<docs/protocol.md>) · [Privacy](<docs/PRIVACY.md>)
- [Changelog](<docs/CHANGELOG.md>) · [Development roadmap](<docs/TODO.md>)

## Acknowledgments and license

Thanks to [liguobao/ds-harness-remote](<https://github.com/liguobao/ds-harness-remote>) for the original project. Original author **liguobao** and **DSH Remote contributors** retain their attribution. Licensed under [MIT](<packages/plugin/LICENSE>).

DSH Desktop Remote is not an official DeepSeek product. DeepSeek and related names and marks belong to their respective owners.
