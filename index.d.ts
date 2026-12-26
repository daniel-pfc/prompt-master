/** `original` is the rough draft, kept so Undo can put it back. */
export type Rewrite =
  | { phase: 'idle' }
  | { phase: 'working' }
  | { phase: 'done'; original: string }

declare module 'claude-code' {
  interface PluginState {
    'prompt-master': { rewrite: Rewrite }
  }
}
