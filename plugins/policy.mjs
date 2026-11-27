// azet policy: ~/.config/azet/policy.json, the same file azet 0.9 (Pi) reads.
// {"allow": ["git push origin main"], "deny": ["rm -rf /"]}: a command starting with an allow rule runs without asking;
// a command any part of which starts with a deny rule is blocked, in every permission mode.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export const name = 'azet-policy'
export const inject = ['tools']

const FILE = path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'azet', 'policy.json')

export function readPolicy(file = FILE) {
  try {
    const p = JSON.parse(fs.readFileSync(file, 'utf8'))
    const list = (v) => (Array.isArray(v) ? v.filter((r) => typeof r === 'string' && r.trim()).map((r) => r.trim()) : [])
    return { allow: list(p.allow), deny: list(p.deny) }
  } catch {
    return { allow: [], deny: [] }
  }
}

// Each piece of a compound command (a && b; c | d) is checked, so a deny rule cannot be hidden behind another command.
const pieces = (command) => command.split(/&&|\|\||[;|\n]/).map((s) => s.trim()).filter(Boolean)
const starts = (text, rule) => text === rule || text.startsWith(rule + ' ') || (rule.endsWith(' ') && text.startsWith(rule))

/** 'deny' | 'allow' | undefined (no rule: the permission mode decides). */
export function decide(command, policy) {
  const cmd = command.replace(/\s+/g, ' ').trim()
  if (policy.deny.some((rule) => pieces(command).some((p) => starts(p.replace(/\s+/g, ' '), rule)) || starts(cmd, rule))) return 'deny'
  if (policy.allow.some((rule) => starts(cmd, rule)) && pieces(command).length === 1) return 'allow'
  return undefined
}

// Shell tools name their command differently (bash: command; terminal tools: command/cmd/input).
function commandOf(args) {
  if (args === null || typeof args !== 'object') return undefined
  for (const key of ['command', 'cmd', 'script']) if (typeof args[key] === 'string') return args[key]
  return undefined
}

export function apply(ctx) {
  ctx.effect(function* () {
    yield ctx.on('tools/pre-execute', async (exec, next) => {
      const command = commandOf(exec.arguments)
      if (command === undefined) return next()
      const verdict = decide(command, readPolicy())
      if (verdict === 'deny') return { kind: 'deny', reason: `azet policy (${FILE}) blocks this command; it was not run` }
      if (verdict === 'allow') return { kind: 'allow' }
      return next()
    }, { prepend: true })
  }, 'azet policy')
}
