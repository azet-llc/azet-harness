#!/usr/bin/env node
// azet: the AZET harness. DeepSeek Harness engine + dsh-TUI terminal UI, on AZET AI API.
// It keeps everything in ~/.config/azet/harness and never touches ~/.dsh or other tools' settings.
import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const API = (process.env.AZET_API_BASE || 'https://api.azet.io').replace(/\/$/, '')
const CFG = path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'azet')
const HOME = path.join(CFG, 'harness')
// "azet" = AZET AI under our own name: api.azet.io picks the model underneath (owner 11-28)
const DEFAULT_MODEL = process.env.AZET_MODEL || 'azet'
fs.mkdirSync(HOME, { recursive: true, mode: 0o700 })

async function apiKey() {
  let key = process.env.AZET_API_KEY || ''
  if (!key) try { key = fs.readFileSync(path.join(CFG, 'key'), 'utf8').trim() } catch {}
  if (key) return key
  process.stderr.write('azet: getting your free trial credit from api.azet.io ...\n')
  const r = await fetch(`${API}/v1/trial`, { method: 'POST', headers: { 'user-agent': 'azet-harness' }, signal: AbortSignal.timeout(20000) })
    .then((res) => res.text()).catch(() => '')
  key = (r.match(/azk_[0-9a-f]{48}/) || [''])[0]
  if (!key) {
    const msg = (r.match(/"message":"([^"]*)"/) || [])[1]
    process.stderr.write(`azet: ${msg || `could not reach ${API}`}\nazet: or use your own key: AZET_API_KEY=azk_... azet\n`)
    process.exit(1)
  }
  fs.writeFileSync(path.join(CFG, 'key'), key + '\n', { mode: 0o600 })
  return key
}

// The live AZET AI catalog; offline keeps the last copy, else one model.
async function models(key) {
  const cache = path.join(HOME, 'models.json')
  try {
    const res = await fetch(`${API}/v1/models?format=pi`, { headers: { authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(10000) })
    const list = res.ok ? (await res.json()).providers?.azet?.models : undefined
    if (Array.isArray(list) && list.length) { fs.writeFileSync(cache, JSON.stringify(list)); return list }
  } catch {}
  try { return JSON.parse(fs.readFileSync(cache, 'utf8')) } catch {}
  return [{ id: DEFAULT_MODEL, contextWindow: 1048576, maxTokens: 16384, input: ['text'] }]
}

// C/POSIX (GUI apps such as AZET Desktop start agents with LC_CTYPE=C.UTF-8) names no language: use the system's
const envLocale = (process.env.LC_ALL || process.env.LANG || '').replace(/[.@].*$/, '').replace('_', '-')
// An AZET Desktop pane is given en_US whatever the Mac speaks (12-01: the owner's Korean Mac read English there): the
// system's first language wins in a pane.
const macLanguage = () => {
  if (process.platform !== 'darwin' || !process.env.AZET_DESKTOP_PANE_KEY) return ''
  const r = spawnSync('defaults', ['read', '-g', 'AppleLanguages'], { encoding: 'utf8', timeout: 2000 })
  return /"?([A-Za-z]{2,3}(?:-[A-Za-z0-9]+)*)"?/.exec(String(r.stdout || '').replace(/^\s*\(/, ''))?.[1] || ''
}
const locale = macLanguage() || (envLocale && !/^(C|POSIX)$/i.test(envLocale) ? envLocale : Intl.DateTimeFormat().resolvedOptions().locale || 'en')
let language = 'English'
try { language = new Intl.DisplayNames(['en'], { type: 'language' }).of(locale) || language } catch {}
const HAS_DESKTOP = (process.env.PATH || '').split(path.delimiter).some((d) => d && fs.existsSync(path.join(d, 'azet-desktop')))
const PERSONA = process.env.AZET_PERSONA || `You are AZET, a coding agent made by AZET. Always reply in the language the user writes in: any Hangul, even jamo like ㅇㅇ or ㅋㅋ, means Korean. If the message is unclear (typos, a few letters), ask briefly in ${language}. Never answer in Chinese unless the user writes Chinese. There is no web_search tool: to search the web, web_fetch https://html.duckduckgo.com/html/?q=<words> (if it answers 202 or empty, https://www.bing.com/search?format=rss&q=<words>) and open the result links you need. To remember something for later sessions (the user asks you to, or a lasting preference), append one short line to ${path.join(process.env.DSH_HOME || path.join(CFG, 'harness'), 'AGENTS.md')}: it is read at the start of every session.${HAS_DESKTOP ? ' For pages that need a real browser (logins, clicks, scripts), use the azet-desktop CLI: azet-desktop tab create --url <url>, then snapshot, click --element @eN, fill --element @eN --value <text>, goto --url; azet-desktop --help lists the rest.' : ''}`

// `--provider anthropic --model claude-haiku-4-5` (as in azet 0.9): another company's model on your own key, which
// that provider's usual variable holds (ANTHROPIC_API_KEY, OPENAI_API_KEY, GEMINI_API_KEY …). Only then does a request
// leave AZET AI: when that provider is asked for here, or picked in /model.
// Pi's way: a company whose key is already in the environment (its usual variable) is in the model list too, so
// /model switches to it mid-session. No key, no row: nothing is listed that cannot answer.
const OWN_KEYS = { anthropic: 'ANTHROPIC_API_KEY', openai: 'OPENAI_API_KEY', google: 'GEMINI_API_KEY', xai: 'XAI_API_KEY', openrouter: 'OPENROUTER_API_KEY', groq: 'GROQ_API_KEY', mistral: 'MISTRAL_API_KEY', zai: 'ZAI_API_KEY', moonshotai: 'MOONSHOT_API_KEY' }
export const ownProviders = (env = process.env) => Object.keys(OWN_KEYS).filter((p) => env[OWN_KEYS[p]])
/** Keys the person keeps in their vault file (tkt's ~/.secrets/master.env, fed by AZET Pass; AZET_KEYS_FILE names another)
 * count as theirs too: without this Claude, GPT and Gemini were missing from /model on a machine whose keys are in the
 * vault, and the list began with deepseek. Read into this process only, never printed. (`tkt get` took 7 s a key.) */
export function vaultKeys(env = process.env, file = env.AZET_KEYS_FILE || path.join(os.homedir(), '.secrets', 'master.env')) {
  if (env.AZET_NO_VAULT) return
  let text = ''; try { text = fs.readFileSync(file, 'utf8') } catch { return }
  const want = new Set(Object.values(OWN_KEYS).filter((k) => !env[k]))
  for (const line of text.split('\n')) {
    const m = /^(?:export\s+)?([A-Z0-9_]+)=(.*)$/.exec(line.trim())
    if (!m || !want.has(m[1])) continue
    const v = m[2].replace(/^(['"])(.*)\1$/, '$2')
    if (v && !/\s/.test(v)) env[m[1]] = v
  }
}
/** One overlay file per set of routes: open sessions hot-reload theirs, so a run with other keys must not rewrite it. */
export const patchName = (provider, extra = []) => {
  const set = [...new Set([...(provider === 'azet' ? [] : [provider.replace(/[^a-z0-9-]/gi, '')]), ...extra])].sort()
  return set.length ? `azet.${set.join('-')}.patch.yml` : 'azet.patch.yml'
}

/**
 * The person's own files, as in Pi: SYSTEM.md (added after AZET's own instructions), prompts/*.md (each is /name in the
 * UI) and extensions/*.mjs (engine plugins, loaded at start). They live in ~/.config/azet/harness; prompts written for
 * azet 0.9 (~/.config/azet/agent/prompts) are read too.
 */
export function userFiles(home = HOME, legacyPrompts = path.join(CFG, 'agent', 'prompts')) {
  const read = (file) => { try { return fs.readFileSync(file, 'utf8').trim() } catch { return '' } }
  const list = (dir, ext) => { try { return fs.readdirSync(dir).filter((f) => f.endsWith(ext)).sort().map((f) => path.join(dir, f)) } catch { return [] } }
  return {
    system: read(path.join(home, 'SYSTEM.md')),
    prompts: [...list(legacyPrompts, '.md'), ...list(path.join(home, 'prompts'), '.md')],
    extensions: list(path.join(home, 'extensions'), '.mjs'),
  }
}

/** Each prompt file becomes a flat skill (<name>.md in the engine's skills folder), which the UI calls as /name. */
export function linkPrompts(prompts, home = HOME) {
  const dir = path.join(home, 'skills')
  for (const file of prompts) {
    const to = path.join(dir, path.basename(file))
    try { if (fs.readlinkSync(to) === file) continue } catch {}
    // a file the person put there themselves is theirs: never replaced
    if (fs.existsSync(to) && !fs.lstatSync(to).isSymbolicLink()) continue
    fs.mkdirSync(dir, { recursive: true }); fs.rmSync(to, { force: true }); fs.symlinkSync(file, to)
  }
}

export function patchRows(list, model = DEFAULT_MODEL, provider = 'azet', extra = [], mine = { system: '', extensions: [] }, all = !!process.env.AZET_ALL_MODELS) {
  // our own names first (azet, azet/…), then the catalog's order
  const ours = (m) => /^azet(\/|$)/.test(m.id)
  // AZET AI is the subscription under our own name: /model lists our models only (the catalog's other names, which
  // api.azet.io picks between underneath, read as a wall of deepseek/glm/qwen; owner 12-01). AZET_ALL_MODELS=1 lists all;
  // a model asked for by name (--model) is always listed.
  const shown = all || !list.some(ours) ? [...list.filter(ours), ...list.filter((m) => !ours(m))] : list.filter((m) => ours(m) || (provider === 'azet' && m.id === model))
  const rows = shown.map((m) => ({ id: m.id, name: m.name, contextWindow: m.contextWindow, maxTokens: m.maxTokens, input: m.input }))
  const own = provider === 'azet'
  const pick = !own || rows.some((m) => m.id === model) ? model : rows[0].id
  const providers = { azet: { displayName: 'AZET AI', api: 'openai-completions', baseURL: `${API}/v1`, apiKeyEnv: 'AZET_API_KEY', models: rows } }
  for (const p of extra) providers[p] = {}
  if (!own) providers[provider] = {}
  return [
    { id: 'llm-pi-ai', config: { providers } },
    { id: 'agent-default-model', config: { provider, model: pick } },
    // one persona for the UI and for `azet -p` (the headless profile ignores the TUI's own persona)
    { id: 'system-prompt', config: { personaPrefix: mine.system ? `${PERSONA}\n\n${mine.system}` : PERSONA } },
    // the session log, telemetry and DeepSeek's direct endpoints get nothing: every request goes to AZET AI
    { id: 'session-log-deepseek', disabled: true },
    { id: 'session-telemetry-otel', disabled: true },
    { id: 'llm-deepseek', disabled: true },
    { id: 'llm-deepseek-account', disabled: true },
    // ~/.config/azet/policy.json allow/deny, as in azet 0.9
    { insert: [{ id: 'azet-policy', name: path.join(ROOT, 'plugins', 'policy.mjs') }, { id: 'azet-memory', name: path.join(ROOT, 'plugins', 'memory.mjs') }, { id: 'azet-browser', name: path.join(ROOT, 'plugins', 'browser.mjs') }, ...mine.extensions.map((file) => ({ id: `user-${path.basename(file, '.mjs')}`, name: file }))] },
    // web_search is DeepSeek's paid search (its own key, its servers): off; web_fetch stays
    { id: 'tool-web', config: { search: false, fetch: true, searchTimeoutMs: 60000 } },
  ]
}

// Pi azet's permission words → the engine's presets. Pi's default runs commands without asking (full-access).
const MODES = { 'full-access': 'danger-full-access', guard: 'workspace-write', sandbox: 'workspace-write', 'read-only': 'read-only' }
const FLAGS = { '--ask': 'guard', '--sandbox': 'sandbox', '--read-only': 'read-only', '--full-access': 'full-access' }
/** Takes --provider/--model (and their = forms) off the arguments; after `--` everything is prompt text. */
export function route(args, env = process.env) {
  const out = { provider: env.AZET_PROVIDER || 'azet', model: env.AZET_MODEL || '', rest: [] }
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--') { out.rest.push(...args.slice(i)); break }
    const m = /^--(provider|model)(?:=(.*))?$/.exec(args[i])
    if (m) out[m[1]] = m[2] ?? args[++i] ?? ''
    else out.rest.push(args[i])
  }
  if (!out.model && out.provider === 'azet') out.model = DEFAULT_MODEL
  return out
}

export function permission(args, env = process.env) {
  let word = env.AZET_PERMISSION || (env.AZET_SANDBOX === '1' ? 'sandbox' : '')
  const rest = args.filter((a) => (FLAGS[a] ? ((word = FLAGS[a]), false) : true))
  return { rest, mode: env.DSH_PERMISSION_MODE || MODES[word] || '' }
}

const ROOT = path.dirname(path.dirname(new URL(import.meta.url).pathname))
const BIN_PATH = `${path.join(ROOT, 'node_modules', '.bin')}${path.delimiter}${process.env.PATH}`

// The profile runs our AZET build of the TUI (dist/azet-tui.tgz), not the npm one.
function ensureTui(home) {
  const tgz = path.join(ROOT, 'dist', 'azet-tui.tgz')
  const sum = createHash('sha256').update(fs.readFileSync(tgz)).digest('hex')
  const stamp = path.join(home, 'tui.sha256')
  try { if (fs.readFileSync(stamp, 'utf8') === sum) return } catch {}
  process.stderr.write('azet: setting up the AZET terminal UI ...\n')
  const r = spawnSync(path.join(ROOT, 'node_modules', '.bin', 'dsh'), ['plugin', '--profile', 'dsh-tui', 'add', '-w', `file:${tgz}`], {
    stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, DSH_HOME: home, DSH_TELEMETRY_DISABLED: '1', PATH: BIN_PATH },
  })
  if (r.status !== 0) { process.stderr.write('azet: could not set up the terminal UI\n'); process.exit(1) }
  fs.writeFileSync(stamp, sum)
}

// Piped input that starts within a second is passed on whole; otherwise the task runs without it.
export function feedStdin(to, from = process.stdin, waitMs = 1000) {
  const quiet = setTimeout(() => { from.pause(); from.destroy(); to.end() }, waitMs)
  from.once('data', () => clearTimeout(quiet))
  from.pipe(to)
}

async function main() {
  const picked = route(process.argv.slice(2))
  const { rest: args, mode } = permission(picked.rest)
  const version = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version
  // answered before any network or setup: AZET Desktop checks it before each chat
  if (['-v', '-V', '--version'].includes(args[0])) { process.stdout.write(`azet ${version}\n`); return }
  const key = await apiKey()
  const home = process.env.DSH_HOME || HOME
  ensureTui(home)
  // AZET is set up already (key + model): skip the TUI's first-run guide
  const ui = path.join(HOME, 'tui')
  fs.mkdirSync(ui, { recursive: true })
  const seen = path.join(ui, 'onboarding.json')
  if (!fs.existsSync(seen)) fs.writeFileSync(seen, JSON.stringify({ completed: true, version: 1 }))
  // like Pi azet, the UI starts in full access; /permission or Shift+Tab changes it and the choice is remembered
  const pref = path.join(ui, 'permission.json')
  if (!fs.existsSync(pref)) fs.writeFileSync(pref, JSON.stringify({ permission: 'danger-full-access' }))
  // its own file per route: open sessions hot-reload theirs, so another provider's run must not rewrite it
  vaultKeys()
  const extra = ownProviders()
  const own = userFiles()
  linkPrompts(own.prompts)
  const patch = path.join(HOME, patchName(picked.provider, extra))
  // JSON is YAML. Rewrite only on change: running sessions hot-reload when the overlay file changes
  if (picked.provider !== 'azet' && !picked.model) { process.stderr.write(`azet: --provider ${picked.provider} needs --model <id>\n`); process.exit(2) }
  const doc = JSON.stringify(patchRows(await models(key), picked.model, picked.provider, extra, own), null, 1)
  let old = ''; try { old = fs.readFileSync(patch, 'utf8') } catch {}
  if (old !== doc) fs.writeFileSync(patch, doc)
  // ACP (AZET Desktop chats) starts on AZET AI too; its own overlay, as only the acp profile has that row
  const acpPatch = path.join(HOME, 'acp.patch.yml')
  const acpDoc = JSON.stringify([{ id: 'acp', config: { provider: 'azet', model: JSON.parse(doc)[1].config.model } }])
  let oldAcp = ''; try { oldAcp = fs.readFileSync(acpPatch, 'utf8') } catch {}
  if (oldAcp !== acpDoc) fs.writeFileSync(acpPatch, acpDoc)
  const pkg = path.dirname(new URL(import.meta.resolve('@deepseek-harness-tui/dsh-tui')).pathname)
  const tui = path.join(pkg.slice(0, pkg.lastIndexOf(`${path.sep}lib${path.sep}`)), 'bin', 'dsh-tui.js')
  // launcher commands (version, doctor …) take no profile overlay; the UI and `run` do
  const bare = ['version', 'help', '--help', '-h', 'doctor', 'safe', 'update', 'migrate', 'dsh', 'cli'].includes(args[0])
  // one-shot `run`/-p takes its overlay after the command; the UI takes it before
  const once = ['run', '-p', '--print'].includes(args[0])
  const argv = bare ? args : once ? [args[0], '--patch', patch, ...args.slice(1)] : ['--patch', patch, ...args]
  // `azet acp`: ACP on stdio for AZET Desktop chats, straight on the engine (the TUI needs a terminal)
  const [prog, progArgs] = args[0] === 'acp'
    ? [path.join(ROOT, 'node_modules', '.bin', 'dsh'), ['--profile', 'acp', '--patch', patch, '--patch', acpPatch, ...args.slice(1)]]
    : [process.execPath, [tui, ...argv]]
  // ACP keeps stdout for JSON-RPC frames; its diagnostics go to a log the person can send us
  // `azet -p "task"` under a pipe nobody writes to (cron, agent shells) would wait for EOF forever: we feed the pipe
  const st = fs.fstatSync(0)
  const feed = once && !process.stdin.isTTY && (st.isFIFO() || st.isSocket()) && args.slice(1).some((a) => a !== '-' && !a.startsWith('-'))
  const stdio = args[0] === 'acp' ? ['inherit', 'inherit', fs.openSync(path.join(HOME, 'acp.log'), 'a')] : feed ? ['pipe', 'inherit', 'inherit'] : 'inherit'
  // The UI turns mouse reports on; whenever it is not reading in raw mode (start, a kernel switch, exit) the terminal
  // echoed them as text ("^[[<35;18;19M" at the top of the screen). With echo off for the whole run nothing can be
  // echoed; the terminal gets its own settings back when we leave.
  let tty = ''
  if (stdio === 'inherit' && process.stdin.isTTY && process.platform !== 'win32') {
    const g = spawnSync('stty', ['-g'], { stdio: ['inherit', 'pipe', 'ignore'], encoding: 'utf8' })
    if (g.status === 0 && g.stdout.trim()) { tty = g.stdout.trim(); spawnSync('stty', ['-echo'], { stdio: ['inherit', 'ignore', 'ignore'] }) }
  }
  const restoreTty = () => { if (tty) { spawnSync('stty', [tty], { stdio: ['inherit', 'ignore', 'ignore'] }); process.stdout.write('\x1b[?1000l\x1b[?1002l\x1b[?1003l\x1b[?1006l'); tty = '' } }
  process.on('exit', restoreTty)
  const child = spawn(prog, progArgs, {
    stdio,
    env: {
      ...process.env,
      AZET_API_KEY: key,
      DSH_HOME: home,
      DSH_TELEMETRY_DISABLED: '1',
      // a flag or AZET_PERMISSION pins the mode; `azet -p` has nobody to ask, so it runs in full access like Pi's
      ...(mode || once ? { DSH_PERMISSION_MODE: mode || 'danger-full-access' } : {}),
      // the Claude kernel starts in full access like the AZET kernel, unless this run asked for a narrower mode
      // shortcut: the override also beats a /permission pick remembered for Claude, honour the pick in the TUI if that is missed
      ...(!mode || mode === 'danger-full-access' ? { DSH_TUI_CLAUDE_PERMISSION_MODE: process.env.DSH_TUI_CLAUDE_PERMISSION_MODE || 'bypassPermissions' } : {}),
      AZET_TUI_DATA_DIR: ui,
      // our pinned engine first, not whatever `dsh` is on PATH
      PATH: BIN_PATH,
      // the TUI only speaks zh/en and defaults to zh: AZET shows English
      DSH_TUI_LANG: process.env.DSH_TUI_LANG || (/^zh/i.test(locale) ? 'zh' : 'en'),
      DSH_TUI_PERSONA: own.system ? `${PERSONA}\n\n${own.system}` : PERSONA,
      AZET_VERSION: version,
    },
  })
  if (feed) feedStdin(child.stdin)
  // the terminal already sends Ctrl+C to the whole group; a signal sent to us alone (AZET Desktop closing a chat) is
  // passed on, or the engine would outlive the launcher
  // A closed terminal hangs up the whole group, but the launcher below takes the first signal as "the engine is
  // cleaning up" and the engine can sit on the dead tty forever (100% CPU for hours, mac-duty 12-01). So after a
  // grace longer than the engine's own 7 s backstop we kill whatever is left of our process group — only a group we
  // lead, never the group of a script that ran us.
  let ending = false, lead = false
  const others = () => (spawnSync('pgrep', ['-g', String(process.pid)], { encoding: 'utf8' }).stdout || '').split('\n').filter((p) => p && p !== String(process.pid))
  const sweep = () => { restoreTty(); if (lead) try { process.kill(-process.pid, 'SIGKILL') } catch {} else child.kill('SIGKILL'); process.exit(1) }
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.on(s, () => {
      if (s === 'SIGINT' && process.stdin.isTTY) return
      if (s === 'SIGHUP') tty = '' // the terminal is gone, nothing to restore
      child.kill(s)
      if (ending) return
      ending = true
      lead = process.platform !== 'win32' && spawnSync('ps', ['-o', 'pgid=', '-p', String(process.pid)], { encoding: 'utf8' }).stdout?.trim() === String(process.pid)
      setTimeout(sweep, 8000)
    })
  }
  // after a signal, wait for the rest of the group (an engine orphaned by a launcher that already died) or the sweep
  child.on('exit', (code, sig) => { if (ending && lead && others().length) return; process.exit(sig ? 1 : code ?? 0) })
}

if (process.argv[1] && import.meta.url === `file://${fs.realpathSync(process.argv[1])}`) main()
