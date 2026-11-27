#!/usr/bin/env node
// azet: the AZET harness. DeepSeek Harness engine + dsh-TUI terminal UI, on AZET AI API.
// It keeps everything in ~/.config/azet/harness and never touches ~/.dsh or other tools' settings.
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const API = (process.env.AZET_API_BASE || 'https://api.azet.io').replace(/\/$/, '')
const CFG = path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'azet')
const HOME = path.join(CFG, 'harness')
const DEFAULT_MODEL = process.env.AZET_MODEL || 'deepseek-v4.1-flash'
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

export function patchRows(list, model = DEFAULT_MODEL) {
  const rows = list.map((m) => ({ id: m.id, name: m.name, contextWindow: m.contextWindow, maxTokens: m.maxTokens, input: m.input }))
  const pick = rows.some((m) => m.id === model) ? model : rows[0].id
  return [
    { id: 'llm-pi-ai', config: { providers: { azet: { displayName: 'AZET AI', api: 'openai-completions', baseURL: `${API}/v1`, apiKeyEnv: 'AZET_API_KEY', models: rows } } } },
    { id: 'agent-default-model', config: { provider: 'azet', model: pick } },
    // the session log goes to no model vendor
    { id: 'session-log-deepseek', disabled: true },
  ]
}

const ROOT = path.dirname(path.dirname(fs.realpathSync(process.argv[1])))
const BIN_PATH = `${path.join(ROOT, 'node_modules', '.bin')}${path.delimiter}${process.env.PATH}`

// The profile runs our AZET build of the TUI (dist/azet-tui.tgz), not the npm one.
function ensureTui(home) {
  const marker = path.join(home, 'profiles', 'dsh-tui', 'node_modules', '@deepseek-harness-tui', 'dsh-tui', 'lib', 'types', 'utils', 'paths.js')
  try { if (fs.readFileSync(marker, 'utf8').includes('AZET_TUI_DATA_DIR')) return } catch {}
  const tgz = path.join(ROOT, 'dist', 'azet-tui.tgz')
  process.stderr.write('azet: setting up the AZET terminal UI (first run) ...\n')
  const r = spawnSync(path.join(ROOT, 'node_modules', '.bin', 'dsh'), ['plugin', '--profile', 'dsh-tui', 'add', '-w', `file:${tgz}`], {
    stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, DSH_HOME: home, DSH_TELEMETRY_DISABLED: '1', PATH: BIN_PATH },
  })
  if (r.status !== 0) { process.stderr.write('azet: could not set up the terminal UI\n'); process.exit(1) }
}

async function main() {
  const key = await apiKey()
  const home = process.env.DSH_HOME || HOME
  ensureTui(home)
  // AZET is set up already (key + model): skip the TUI's first-run guide
  const ui = path.join(HOME, 'tui')
  fs.mkdirSync(ui, { recursive: true })
  const seen = path.join(ui, 'onboarding.json')
  if (!fs.existsSync(seen)) fs.writeFileSync(seen, JSON.stringify({ completed: true, version: 1 }))
  const patch = path.join(HOME, 'azet.patch.yml')
  fs.writeFileSync(patch, JSON.stringify(patchRows(await models(key)), null, 1)) // JSON is YAML
  const pkg = path.dirname(new URL(import.meta.resolve('@deepseek-harness-tui/dsh-tui')).pathname)
  const tui = path.join(pkg.slice(0, pkg.lastIndexOf(`${path.sep}lib${path.sep}`)), 'bin', 'dsh-tui.js')
  const args = process.argv.slice(2)
  // launcher commands (version, doctor …) take no profile overlay; the UI and `run` do
  const bare = ['version', 'help', '--help', '-h', 'doctor', 'safe', 'update', 'migrate', 'dsh', 'cli'].includes(args[0])
  // one-shot `run`/-p takes its overlay after the command; the UI takes it before
  const once = ['run', '-p', '--print'].includes(args[0])
  const argv = bare ? args : once ? [args[0], '--patch', patch, ...args.slice(1)] : ['--patch', patch, ...args]
  const child = spawn(process.execPath, [tui, ...argv], {
    stdio: 'inherit',
    env: {
      ...process.env,
      AZET_API_KEY: key,
      DSH_HOME: home,
      DSH_TELEMETRY_DISABLED: '1',
      AZET_TUI_DATA_DIR: ui,
      // our pinned engine first, not whatever `dsh` is on PATH
      PATH: BIN_PATH,
      DSH_TUI_PERSONA: process.env.DSH_TUI_PERSONA || 'You are AZET, a coding agent.',
    },
  })
  for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => {})
  child.on('exit', (code, sig) => process.exit(sig ? 1 : code ?? 0))
}

if (import.meta.url === `file://${fs.realpathSync(process.argv[1])}`) main()
