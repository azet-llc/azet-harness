// azet browser (as in azet 0.9): the agent drives AZET Desktop's own browser through the azet-desktop CLI.
// Registered only where that CLI is installed; logins are typed from AZET Pass by reference, never as values.
import { execFile, execFileSync } from 'node:child_process'
import { defineTool } from './engine.mjs'

export const name = 'azet-browser'
export const inject = ['tools']

const CLI = 'azet-desktop'
// Only the CLI's browser commands: this tool is not a general way into the app (terminals, settings, Pass values).
export const ALLOWED = new Set(['tab', 'snapshot', 'goto', 'click', 'fill', 'type', 'select', 'hover', 'keypress', 'scroll', 'back', 'forward', 'reload', 'screenshot', 'eval', 'wait', 'check', 'uncheck', 'focus', 'clear', 'drag', 'upload', 'dblclick', 'scrollintoview', 'get', 'is', 'inserttext', 'find', 'do'])
export const allowed = (args) => Array.isArray(args) && args.length > 0 && args.every((a) => typeof a === 'string') && ALLOWED.has(args[0])
export function installed() { try { execFileSync(CLI, ['--version'], { stdio: 'ignore', timeout: 5000 }); return true } catch { return false } }

export function apply(ctx) {
  if (!installed()) return
  ctx.effect(function* () {
    yield ctx.tools.register(defineTool({
      name: 'browser',
      description: 'Drive the user\'s AZET Desktop browser. args = azet-desktop command words, e.g. ["tab","create","--url","https://example.com"], ["snapshot"] (page as a tree with @refs), ["click","--element","@e3"], ["fill","--element","@e2","--value","hello"], ["keypress","--key","Enter"], ["get","--what","text"], ["eval","--expression","document.title"], ["screenshot"], ["scroll","--direction","down","--amount","800"], ["tab","list"], ["tab","close"]. A saved login is typed from AZET Pass by reference, without the secret reaching you: ["fill","--element","@e2","--value","{{azet-pass:username:<site>}}"], and {{azet-pass:password:<site>}}, {{azet-pass:totp:<site>}}. It carries the user\'s logins: act only on what the task asks.',
      parameters: { args: { type: 'array', items: { type: 'string' }, required: true, description: 'azet-desktop browser command and its options' } },
      output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] },
      execute(args, exec) {
        if (!allowed(args.args)) return `Not a browser command: ${JSON.stringify(args.args?.[0])}. Allowed: ${[...ALLOWED].join(', ')}`
        return new Promise((resolve) => {
          execFile(CLI, args.args, { timeout: 120000, maxBuffer: 8 * 1024 * 1024, signal: exec?.signal }, (error, stdout, stderr) => {
            const out = `${stdout}${stderr ? `\n${stderr}` : ''}`.trim().slice(0, 60000)
            resolve(error ? `Failed (${error.code ?? error.signal ?? 'error'}): ${out || error.message}` : out || 'OK')
          })
        })
      },
    }))
  }, 'azet browser')
}
