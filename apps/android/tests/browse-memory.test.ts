import { encryptFrame, decryptFrame, fromBase64Url } from '@dsh-remote/crypto'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { RemoteSession, WorkspaceView } from '../src/types'

const {files, keys} = vi.hoisted(() => ({files: new Map<string, string>(), keys: new Map<string, string>()}))
vi.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///app/', getInfoAsync: async (p: string) => ({exists: files.has(p)}),
  readAsStringAsync: async (p: string) => files.get(p),
  writeAsStringAsync: async (p: string, value: string) => {files.set(p, value)},
  moveAsync: async ({from, to}: {from: string; to: string}) => {files.set(to, files.get(from)!); files.delete(from)},
}))
vi.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 1,
  getItemAsync: async (key: string) => keys.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => {keys.set(key, value)},
}))
vi.mock('expo-crypto', () => ({getRandomBytes: (n: number) => globalThis.crypto.getRandomValues(new Uint8Array(n))}))
const load = async () => {vi.resetModules(); const memory = await import('../src/services/browse-memory'); await memory.hydrateBrowseMemory(); return memory}
const session = (updatedAt: number): RemoteSession => ({sessionId:'s',nativeId:'s',backend:'harness',running:true,blank:false,updatedAt,
  projections:{values:{permissions:{currentValue:'danger-full-access'},remoteStatusKnown:true}}})
beforeEach(() => {vi.useFakeTimers(); files.clear(); keys.clear()})
afterEach(() => {vi.clearAllTimers(); vi.useRealTimers()})

it('rejects tampered browsing-state ciphertext and leaves online history independent', async () => {
  const a = await load(); a.updateBrowseEntry('host','s',{draft:'secret'}); await a.flushBrowseMemory()
  const name='file:///app/remote-browse.enc', frame=JSON.parse(files.get(name)!)
  frame.ciphertext=frame.ciphertext.slice(0,-3)+'abc'; files.set(name,JSON.stringify(frame))
  const b=await load(); expect(b.useBrowseMemory.getState().error).toBeTruthy(); expect(b.useBrowseMemory.getState().entries).toEqual({})
})
