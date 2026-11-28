// azet memory (as in azet 0.9): lasting facts the agent saves, forgets and searches.
// user scope  = ~/.config/azet/harness/AGENTS.md   (read at the start of every session, any folder)
// project scope = <folder>/AGENTS.local.md          (read with that folder's instructions; not for git)
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { defineTool } from './engine.mjs'

export const name = 'azet-memory'
export const inject = ['tools']

const USER = path.join(process.env.DSH_HOME || path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'azet', 'harness'), 'AGENTS.md')
export const fileOf = (scope, cwd = process.cwd()) => (scope === 'user' ? USER : path.join(cwd, 'AGENTS.local.md'))

// A key, token or password must not be written into a file every later session reads.
const SECRET = /\b(sk|pk|rk|azk|ghp|gho|xox[abp])[-_][A-Za-z0-9_-]{12,}|\b[A-Za-z0-9+/_-]{40,}\b|(password|passwd|비밀번호|secret|token|api[_ -]?key)\s*[:=은는]\s*\S+/i
const facts = (doc) => doc.split('\n').filter((l) => l.startsWith('- ')).map((l) => l.slice(2).trim())

/** Returns the new text and a note; nothing is written here. */
export function save(doc, text) {
  const fact = text.replace(/\s+/g, ' ').trim()
  if (!fact) return { doc, note: 'Nothing to save: text is empty.' }
  if (SECRET.test(fact)) return { doc, note: 'Not saved: this looks like a key or password. Secrets go in AZET Pass, not in memory.' }
  if (facts(doc).some((f) => f.toLowerCase() === fact.toLowerCase())) return { doc, note: 'Already saved.' }
  return { doc: `${doc.replace(/\s+$/, '')}${doc.trim() ? '\n' : ''}- ${fact}\n`, note: 'Saved.' }
}
export function forget(doc, text) {
  const q = text.trim().toLowerCase()
  if (!q) return { doc, removed: 0 }
  const lines = doc.split('\n')
  const kept = lines.filter((l) => !(l.startsWith('- ') && l.toLowerCase().includes(q)))
  return { doc: kept.join('\n'), removed: lines.length - kept.length }
}
export const search = (doc, text) => facts(doc).filter((f) => f.toLowerCase().includes(text.trim().toLowerCase()))

const read = (file) => { try { return fs.readFileSync(file, 'utf8') } catch { return '' } }
const write = (file, doc) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, doc) }

export function apply(ctx) {
  ctx.effect(function* () {
    yield ctx.tools.register(defineTool({
      name: 'memory',
      description: 'Long-term memory across tasks. save: one short fact that will matter later (scope user = about the person, for every folder; project = about this folder). forget: remove facts containing the text. search: find saved facts. list: show them. When the user states a lasting preference or decision, save it; when they say to forget something, forget it. Never save secrets, keys or passwords.',
      parameters: {
        action: { type: 'string', required: true, description: 'save | forget | search | list' },
        scope: { type: 'string', description: 'user (default for facts about the person) or project' },
        text: { type: 'string', description: 'the fact to save, the text to forget, or the search query' },
      },
      output: { schema: { type: 'string' }, render: (_args, value) => [{ type: 'text', text: value }] },
      async execute(args) {
        const scope = args.scope === 'project' ? 'project' : 'user'
        const file = fileOf(scope)
        const text = args.text ?? ''
        if (args.action === 'save') {
          const r = save(read(file), text)
          if (r.note === 'Saved.') write(file, r.doc)
          return `${r.note} (${scope} memory: ${file})`
        }
        if (args.action === 'forget') {
          const r = forget(read(file), text)
          if (r.removed) write(file, r.doc)
          return r.removed ? `Forgot ${r.removed} fact(s) from ${scope} memory.` : `Nothing in ${scope} memory matches "${text}".`
        }
        const all = [['user', read(fileOf('user'))], ['project', read(fileOf('project'))]]
        const rows = all.flatMap(([s, doc]) => (args.action === 'search' ? search(doc, text) : facts(doc)).map((f) => `[${s}] ${f}`))
        return rows.length ? rows.join('\n') : 'No saved facts.'
      },
    }))
  }, 'azet memory')
}
