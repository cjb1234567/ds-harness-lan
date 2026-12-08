import type { AgentBackend } from '../types';

/** Normalize a host directory path for stable cross-platform comparison. */
export function normalizeWorkspacePath(path: string, platform?: string): string {
  const normalized = path.replace(/\\/gu, '/').replace(/\/+$/u, '') || '/'
  return platform === 'win32' ? normalized.toLocaleLowerCase() : normalized
}

/** Stable native Harness workspace identity. */
export function workspaceStableKey(
  workspace: { workspaceId: string; backend?: AgentBackend; path: string },
  platform?: string,
): string {
  return workspace.workspaceId
}
