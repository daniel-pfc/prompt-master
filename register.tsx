import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Rewrite } from '../types'
import { buildPrompt, lostReferences, parseReply, SYSTEM } from './rewrite'

const IDLE: Rewrite = { phase: 'idle' }
const rewrite = atom({ plugin: 'prompt-master', key: 'rewrite' } as const, IDLE)

/** Rewrites the draft in place; resolves what to tell the person, if anything. */
async function improve($: EngineInterface): Promise<string | undefined> {
  const { text: draft } = await $.prompt.read()

  if (draft.trim() === '') return 'Type a rough prompt first, then press Prompt Master.'
  if (/^\s*[/!]/.test(draft)) return 'Commands are left as they are.'

  await update($, rewrite, (): Rewrite => ({ phase: 'working' }))

  const rows = await $.session.messages()
  const reply = await $.model.complete({
    model: 'sonnet',
    system: SYSTEM,
    prompt: buildPrompt(draft, Array.isArray(rows) ? rows : []),
    maxTokens: 8000,
    timeoutMs: 60_000,
  })

  if (!reply.isAnswered) {
    return `Could not rewrite the prompt (${reply.reason}). Your draft is unchanged.`
  }

  const improved = parseReply(reply.text)

  if (improved === null) return 'The rewrite came back incomplete. Your draft is unchanged.'

  const lost = lostReferences(draft, improved)

  if (lost.length > 0) return `The rewrite dropped ${lost[0]}. Your draft is unchanged.`

  // The person may have typed or sent while the model was writing.
  if ((await $.prompt.read()).text !== draft) {
    return 'You changed the draft during the rewrite, so it was left alone.'
  }

  if (improved === draft.trim()) return 'Your prompt is already clear. Nothing changed.'

  const filled = await $.prompt.fill({ text: improved, mode: 'replace' })

  if (!filled.isFilled) return 'Could not update the message box. Try again.'

  await update($, rewrite, (): Rewrite => ({ phase: 'done', original: draft }))

  return undefined
}

let isRunning = false

async function run($: EngineInterface) {
  if (isRunning) return

  isRunning = true

  try {
    const message = await improve($)
    if (message !== undefined) $.ui.toast(message)
  } catch {
    $.ui.toast('Prompt Master hit an error. Your draft was not sent.')
  } finally {
    isRunning = false
    await update($, rewrite, (now): Rewrite => (now.phase === 'working' ? IDLE : now))
  }
}

async function undo($: EngineInterface, original: string) {
  const filled = await $.prompt.fill({ text: original, mode: 'replace' })

  if (filled.isFilled) await update($, rewrite, () => IDLE)
  else $.ui.toast('Could not restore your draft. Try again.')
}

export const register: Register = on => {
  // A reload mid-rewrite would otherwise leave the button stuck on "Rewriting".
  on('session.start', async ($, e, next) => {
    await update($, rewrite, (now): Rewrite => (now.phase === 'working' ? IDLE : now))

    return next(e)
  })

  on('prompt.submit', async ($, e, next) => {
    if (e.origin?.kind !== 'plugin') {
      await update($, rewrite, (now): Rewrite => (now.phase === 'done' ? IDLE : now))
    }

    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)

    const now = await read($, rewrite)
    const { Box, Button, Text } = $.ui.resolve(e)

    if (now.phase === 'working') {
      return (
        <Box>
          <Text dimColor>✨ Rewriting your prompt…</Text>
        </Box>
      )
    }

    return (
      <Box gap={1} alignItems="center">
        <Button key="improve" label="✨ Prompt Master" onPress={() => run($)} />
        {now.phase === 'done' && (
          <Button key="undo" label="Undo" dimColor onPress={() => undo($, now.original)} />
        )}
      </Box>
    )
  })
}
