**正式版 / Stable**：npm `latest` 现指向 `0.2.1`。

## 中文

- 优化 OpenCode 会话打开速度：会话列表加载后预热历史读取进程，60 秒内复用最近一次回放，并缓存 CLI 原生 API 探测。
- 直接打开或恢复 OpenCode 会话时只解析目标会话的工作区，不再对整个会话目录逐条执行 `realpath`/`stat`。
- ACP 历史日志新增 `durationMs` 与 `catalogMs`，便于区分工作区查找与历史回放耗时。
- 修复 Host 向客户端上报的插件版本仍为旧字符串 `0.5.23-lan.3`。
- 补充「开发初衷与分层取舍」文档。
- 兼容性：与 `0.2.0` 无协议或传输变化，可混用；建议两端保持同一版本。

## English

- Speed up opening OpenCode Sessions: prewarm the history reader after the session list loads, reuse the latest replay for 60 seconds, and cache the CLI native-API probe.
- Resolve only the target Session's workspace when opening or restoring a Session directly, instead of running `realpath`/`stat` for every catalog entry.
- Log `durationMs` and `catalogMs` for ACP history reads to separate workspace lookup from replay.
- Fix the Host reporting the stale plugin version `0.5.23-lan.3`.
- Add the design rationale explaining the intentional split between the plugin-owned application path and the user-owned network path.
- Compatibility: no protocol or transport changes from `0.2.0`; either version can connect, but matching versions are recommended.

## 安装 / Install

通过 DSH 官方插件管理安装 `dsh-desktop-remote`（npm `latest` = `0.2.1`），或使用本仓库 tag `v0.2.1`。两端保持同一版本。

Install `dsh-desktop-remote` through DSH plugin management (npm `latest` = `0.2.1`), or use this repository tag `v0.2.1`. Keep the same version on both computers.
