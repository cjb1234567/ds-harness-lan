

import type { ChatItem,RemoteSession } from '../types'
import { applyMuxFrameToMessages,sessionRunningForMuxFrame } from './event-reducer'
import { inboxRpcIds } from './message-helpers'
import type { SessionAccess } from './session-runtime'
import { isHarnessPromptStarted,isRecord } from './session-state'
import type { AppState } from './store-state'

/** SessionEvent actions use the store's single connection/session runtime. */
export function createSessionEventActions({ set }: SessionAccess): Pick<AppState,
  'handleMuxFrame'> {
  return {
    handleMuxFrame(frame) {
      set(state => {
        const sessionId = frame.payload.sessionId
        if (frame.payload.type === 'session/projection' && sessionId !== undefined && typeof frame.payload.key === 'string') {
          const { key, value, seq } = frame.payload
          const previous = state.sessionProjectionSeqs[sessionId]?.[key]
          if (seq !== undefined && previous !== undefined && seq < previous) return {}
          const update = (session: RemoteSession): RemoteSession => session.sessionId !== sessionId ? session : {
            ...session,
            projections: { ...session.projections, values: { ...session.projections?.values, [key]: value } },
          }
          // Only local pending rows follow the inbox. A durable user/message
          // echo is stronger evidence than a delayed control-stream projection.
          // Leaving the inbox may mean execution, steering, or removal; keep the
          // row visible as unconfirmed until an echo/history or explicit action
          // settles it. No second projection or timer is needed for visibility.
          const settle = key === 'inbox' ? (items: ChatItem[]): ChatItem[] => {
            const queued = inboxRpcIds(value)
            return items.map(item => {
              if (item.kind !== 'message' || item.role !== 'user' || !item.id.startsWith('local:')
                || item.nativeSeq !== undefined || item.requestRpcId === undefined || item.sendState === 'canceled') return item
              if (queued.has(item.requestRpcId)) {
                return { ...item, sendState: 'queued', queuedAdopted: true, sendError: undefined }
              }
              if (item.queuedAdopted === true && (item.sendState === 'queued' || item.sendState === undefined)) {
                return { ...item, sendState: 'unconfirmed', sendError: undefined }
              }
              return item
            })
          } : undefined
          return {
            sessions: state.sessions.map(update),
            selectedSession: state.selectedSession === undefined ? undefined : update(state.selectedSession),
            ...(settle === undefined ? {} : {
              messages: {
                ...state.messages,
                [sessionId]: settle(state.messages[sessionId] ?? []),
              },
            }),
            ...(seq === undefined ? {} : {
              sessionProjectionSeqs: {
                ...state.sessionProjectionSeqs,
                [sessionId]: { ...state.sessionProjectionSeqs[sessionId], [key]: seq },
              }
            }),
          }
        }
        const running = sessionRunningForMuxFrame(frame)
        const seq = frame.payload.event?.seq
        const previousLifecycle = sessionId === undefined ? undefined : state.sessionLifecycles[sessionId]
        if (running !== undefined && seq !== undefined && previousLifecycle !== undefined && seq < previousLifecycle.seq) return {}
        const releasePrompt = state.busyAction === 'send-message'
          && sessionId !== undefined
          && state.selectedSession?.sessionId === sessionId
          && (isHarnessPromptStarted(frame) || running !== undefined)
        // Row status marks mirror the official session dots: a finished turn
        // leaves a "done" reminder (green) until the session is opened; a failed
        // turn leaves the red mark instead.
        const turnReason = running === false && frame.payload.event?.type === 'turn/end'
          ? frame.payload.event.data.reason
          : undefined
        const finishedMark = running === undefined ? undefined
          : running ? undefined
            : isRecord(turnReason) && (turnReason.kind === 'failed' || turnReason.kind === 'error') ? 'failed' as const
              : turnReason === undefined ? undefined : 'completed' as const
        const updateRunning = (session: RemoteSession): RemoteSession => (
          sessionId !== undefined && running !== undefined && session.sessionId === sessionId
            ? { ...session, running }
            : session
        )
        return {
          messages: applyMuxFrameToMessages(state.messages, frame),
          ...(sessionId === undefined || running === undefined ? {} : {
            sessions: state.sessions.map(updateRunning),
            selectedSession: state.selectedSession === undefined ? undefined : updateRunning(state.selectedSession),
            ...(seq === undefined ? {} : {
              sessionLifecycles: {
                ...state.sessionLifecycles,
                [sessionId]: {
                  seq,
                  running,
                  ...(frame.payload.event?.data.turn === undefined ? {} : { turn: String(frame.payload.event.data.turn) }),
                  ...(finishedMark === undefined ? {} : { finished: finishedMark }),
                },
              }
            }),
          }),
          ...(releasePrompt ? { busyAction: undefined } : {}),
        }
      })
    },

  }
}
