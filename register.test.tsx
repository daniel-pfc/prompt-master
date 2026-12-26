import { expect, test } from 'claude-code/testing'
import { lostReferences, parseReply } from './rewrite'

const BAND = {
  plugin: 'prompt-master',
  component: 'AbovePrompt',
  props: {
    hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 10, bodyColumns: 80,
    scroll: { offset: 0, bodyRows: 10 }, view: {},
  },
} as const

const usage = { input_tokens: 1, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 }

function world(on: any, draft: string, reply: string, during?: (box: { text: string }) => void) {
  const box = { text: draft }
  const seen = { asked: [] as string[], toasts: [] as string[] }
  on('prompt.read', () => ({ value: { text: box.text, cursor: 0 } }))
  on('prompt.fill', (_: any, e: any) => { box.text = e.text; return { isFilled: true } })
  on('session.messages', () => ({ value: [{ role: 'user', text: 'About sales.csv', toolUses: [] }] }))
  on('model.complete', (_: any, e: any) => {
    seen.asked.push(e.prompt)
    during?.(box)
    return { value: { isAnswered: true, text: reply, usage } }
  })
  on('ui.toast', (_: any, e: any) => { seen.toasts.push(e.text); return { value: undefined } })
  return { box, seen }
}

test('one click rewrites the draft, and Undo restores it, on every surface', async ($, on) => {
  const { box, seen } = world(on, 'fix it pls', '<improved>Fix the totals in sales.csv.</improved>')
  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    box.text = 'fix it pls'
    const ui = await $.ui.mount({ ...BAND, surface })
    await ui.press({ key: 'improve' })
    expect(box.text).toBe('Fix the totals in sales.csv.')
    await ui.press({ key: 'undo' })
    expect(box.text).toBe('fix it pls')
    expect(await ui.find({ key: 'undo' })).toBe(undefined)
    await ui.unmount()
  }
  expect(seen.asked[0]?.includes('About sales.csv')).toBe(true)
  expect(seen.toasts.length).toBe(0)
})

for (const [name, draft, reply] of [
  ['a cut-off reply', 'do x', '<improved>Do'],
  ['a dropped attachment', 'read [Image #1]', '<improved>Read it.</improved>'],
] as const) {
  test(`${name} leaves the draft alone`, async ($, on) => {
    const { box, seen } = world(on, draft, reply)
    const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
    await ui.press({ key: 'improve' })
    expect(box.text).toBe(draft)
    expect(seen.toasts.length).toBe(1)
    expect(await ui.find({ key: 'improve' })).toBeDefined()
    await ui.unmount()
  })
}

test('an empty box or a command calls no model', async ($, on) => {
  const { box, seen } = world(on, '', '')
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'improve' })
  box.text = '/compact'
  await ui.press({ key: 'improve' })
  expect(seen.asked.length).toBe(0)
  expect(seen.toasts.length).toBe(2)
  await ui.unmount()
})

test('typing during the rewrite is kept', async ($, on) => {
  const { box } = world(on, 'do x', '<improved>Do X.</improved>', b => { b.text = 'do x and y' })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.press({ key: 'improve' })
  expect(box.text).toBe('do x and y')
  await ui.unmount()
})

test('replies and references are read strictly', () => {
  expect(parseReply('Sure!')).toBe(null)
  expect(lostReferences('see https://a.co/x. and @src/a.ts', 'https://a.co/x').join()).toBe('@src/a.ts')
})
