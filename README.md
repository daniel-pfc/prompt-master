# Prompt Master

A Claude Code mod that adds a **✨ Prompt Master** button just above the message box. Type a rough prompt, click the button, and a clearer version replaces your draft. Nothing is sent until you send it, and **Undo** brings back your original.

## Install

In the desktop app: click **+** next to the prompt box, then **Plugins**, **Add marketplace** with `daniel-pfc/prompt-master`, then **Add plugin**.

At the prompt of a terminal session (answer `y` to add the marketplace, then choose a scope):

```
/plugin install prompt-master --marketplace daniel-pfc/prompt-master
```

From a shell:

```bash
claude plugin install prompt-master --marketplace daniel-pfc/prompt-master
```

## How it works

- Each click sends your draft and up to six recent messages (each cut to 1,500 characters) to Claude Sonnet through your own Claude session. It counts toward your usage.
- The rewriter is told to keep your facts and limits, and to add no requirements of its own. If something essential is missing, it adds a line telling Claude what to ask you.
- Your draft is left alone if the rewrite fails, drops a link, @mention or attachment, or if you type while it runs.
- Drafts that start with `/` or `!` are not rewritten.

Read each rewrite before you send it. Clearer prompts reduce misunderstandings, but they do not guarantee an error-free answer.

## Test

```bash
claude plugin test .
```
