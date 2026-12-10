# Install and connect DSH Desktop Remote

[简体中文](<installation.zh.md>) · [Documentation](<README.md>)

## Requirements

- A working DeepSeek Harness installation on both computers. This plugin is not a standalone application.
- A Host with the official Typert Remote carrier. See [compatibility](<compatibility.md>).
- A reachable Host IP and available listening port over a trusted network you choose and configure, such as the same LAN or your own trusted VPN/private network. The plugin does not configure that network or guarantee compatibility with a particular product.
- The same plugin revision on both computers. Do not run multiple remote gateway plugins in one profile.

## Direct connection, with your choice of network

The plugin connects directly to the **Host IP + port** you specify. It does not provide network relays, account-based sign-in/authentication, P2P negotiation or automatic hole punching. Choose the network path according to the two computers and their network environment, then make the Host address reachable over that trusted path yourself.

Fewer intermediary services means fewer account, coordination and relay dependencies—not a guarantee of connectivity or stability in every environment. Routing, firewalls, network isolation, sleep and link quality still matter. No account sign-in does **not** mean no authentication: shared tokens, Noise IK identity checks and business encryption, Host permissions and fixed endpoint allowlists remain in force. Keep the listener private; discovery returns only public metadata, and the shared token is proved inside Noise rather than sent over HTTP.

## Project identity and earlier installations

The product name is **DSH Desktop Remote**. Both GitHub and npm distributions use `dsh-desktop-remote`; the repository is `cjb1234567/dsh-desktop-remote`. Use the [npm package](<https://www.npmjs.com/package/dsh-desktop-remote>) by default, without a version or channel suffix, to follow npm's `latest` release.

Earlier plugin names are not compatibility aliases. Exit remote mode, stop the old listener, and remove the earlier plugin through the same profile's plugin manager before installing this package. Configure the new installation explicitly; settings and saved connections are not automatically migrated. Keep shared tokens private throughout the process.

## Install

On each computer, open **Plugin management → Install**:

1. Choose the npm/package source if prompted.
2. Enter **`dsh-desktop-remote`**, without a version or channel suffix.
3. Install and restart the corresponding Harness instance.

For an existing CLI `web` profile:

```sh
dsh plugin --profile web add -w dsh-desktop-remote
```

Keep the plugin versions aligned on both computers and restart Harness after installation or updates.

### GitHub alternative

If you prefer GitHub, open the GitHub installation source and enter `github:cjb1234567/dsh-desktop-remote` (or `cjb1234567/dsh-desktop-remote` in a repository field), without pinning a tag. For CLI:

```sh
dsh plugin --profile web add -w github:cjb1234567/dsh-desktop-remote
```

Manage Desktop's reserved `desktop` profile through Desktop's plugin manager or official launcher, not an unrelated standalone CLI. Installation, settings and startup must use the same profile and `DSH_HOME`.

## Configure the Host

1. Open **Remote DSH** in the sidebar and find the local DSH card.
2. With listening off, choose a trusted IPv4 interface. The all-interfaces default is `0.0.0.0`; prefer a specific trusted interface.
3. Choose an available port, default `59290`. If no token exists, the panel generates and saves a random one. Opening the panel does not rotate an existing token.
4. Switch listening on to validate, save and start. Active parameters are read-only; stop listening before changing them.
5. Confirm actual listener success, then copy a connection URL from the top of the local card. On multi-interface computers, choose an address reachable from the client.
6. If needed, allow the selected TCP port in the Host firewall only for the trusted network. Do not enable public inbound access.

The plugin is enabled by default, but **LAN listening is off by default**. Opening the panel does not start it. Generating a URL is not a reachability test.

## Connect from the other computer

1. Open **Remote DSH**, paste the complete link into **Connection URL**, and connect.
2. From the plugin settings page, save the URL first, then select the saved Host. Manual IP, port and token entry is also available.
3. Select the Host's native Harness workspace to enter its interface.
4. Check the remote header for the active Host and connection state. Exit remote mode to return to the local environment.

Example:

```text
http://192.168.1.10:59290/#token=ENCODED_SECRET&fingerprint=<64-hex-sha256>
```

This is a plugin-import link, **not a remote website address**. Opening it in a browser is not a connection test. If clipboard access fails, select the link and copy manually.

## Permissions and credentials

- Discovery and the WebSocket upgrade carry **no credential**; the shared token is proved inside the Noise handshake. Generated URLs also carry `&fingerprint=` (SHA-256 of the Host identity key); the client verifies it before revealing the token proof, so a URL from a trusted channel anchors first contact. Manual entry or older URLs without the fingerprint remain TOFU. Never expose the listener through public port forwarding or a public tunnel.
- The full URL is a credential, and saved connections retain tokens locally. Keep these out of conversations, screenshots, logs and version control. Rotate the Host token if exposed.
- Terminals run as the Host OS user, are enabled by default and are independent of Agent tool approvals. Disable remote terminals locally if unnecessary.
- Development previews require an explicit `loopback.ports` allowlist, empty by default.
- Native session permissions, workspace authority and fixed endpoint allowlists remain in force. See the [plugin guide](<../packages/plugin/README.md>).

## Update and remove

Select the same revision in both computers' plugin managers, restart the corresponding instances, then reconnect. Finish any remote operations that need continuity before upgrading.

Before removal, exit remote mode and turn off local listening. Remove `dsh-desktop-remote` through the same profile's plugin manager. For an existing CLI `web` profile:

```sh
dsh plugin --profile web remove -w dsh-desktop-remote
```

Removing the plugin does not necessarily erase all local settings, identity files or Host workspace data. Rotate a shared token on the Host first; deleting a client connection is not revocation.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Listener fails to start | Confirm the selected IP still belongs to the Host; check port conflicts and OS port reservations, then stop listening before editing |
| Client times out | Check interface address, network isolation, VPN routing and Host firewall; never use `0.0.0.0` as the destination |
| Authentication fails | Use the current Host URL; confirm the token was not truncated, changed or rotated |
| Gateway conflict | Disable the other remote gateway plugin in that profile before enabling this one |
| Connected but a feature is unavailable | Check both versions and Host carrier capabilities; native functionality remains subject to permissions and fixed allowlists |

Report problems through [project Issues](<https://github.com/cjb1234567/dsh-desktop-remote/issues>). Do not include tokens, private keys, complete connection URLs or unredacted configuration.
