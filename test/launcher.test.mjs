import assert from 'node:assert/strict'
import test from 'node:test'
import { permission } from '../bin/azet.mjs'

test('Pi permission words and flags map to engine presets; flags are removed', () => {
  assert.deepEqual(permission([], {}), { rest: [], mode: '' })
  assert.deepEqual(permission(['--ask', '-p', 'x'], {}), { rest: ['-p', 'x'], mode: 'workspace-write' })
  assert.deepEqual(permission(['--sandbox'], {}), { rest: [], mode: 'workspace-write' })
  assert.deepEqual(permission(['--read-only'], {}), { rest: [], mode: 'read-only' })
  assert.deepEqual(permission([], { AZET_PERMISSION: 'full-access' }), { rest: [], mode: 'danger-full-access' })
  assert.deepEqual(permission([], { AZET_SANDBOX: '1' }), { rest: [], mode: 'workspace-write' })
  assert.deepEqual(permission(['--ask'], { DSH_PERMISSION_MODE: 'read-only' }), { rest: [], mode: 'read-only' })
  assert.deepEqual(permission([], { AZET_PERMISSION: 'bogus' }), { rest: [], mode: '' })
})

import { route, patchRows } from '../bin/azet.mjs'

test('--provider/--model are taken off; after -- they are prompt text', () => {
  assert.deepEqual(route(['--provider', 'anthropic', '--model=claude-haiku-4-5', '-p', 'hi'], {}), { provider: 'anthropic', model: 'claude-haiku-4-5', rest: ['-p', 'hi'] })
  assert.deepEqual(route(['-p', '--', '--model', 'x'], {}).rest, ['-p', '--', '--model', 'x'])
  assert.equal(route([], {}).provider, 'azet')
  assert.equal(route(['--provider', 'openai'], {}).model, '')
})

test('another provider gets its own route and becomes the default; AZET AI stays listed', () => {
  const rows = patchRows([{ id: 'deepseek-v4.1-flash' }], 'claude-haiku-4-5', 'anthropic')
  assert.deepEqual(Object.keys(rows[0].config.providers), ['azet', 'anthropic'])
  assert.deepEqual(rows[1].config, { provider: 'anthropic', model: 'claude-haiku-4-5' })
  assert.deepEqual(patchRows([{ id: 'a' }], 'missing')[1].config, { provider: 'azet', model: 'a' })
})

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { userFiles, linkPrompts } from '../bin/azet.mjs'

test("the person's SYSTEM.md, prompts and extensions are read from the harness folder, as in Pi", () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'azet-own-'))
  const legacy = path.join(home, 'legacy-prompts')
  fs.mkdirSync(path.join(home, 'prompts')); fs.mkdirSync(path.join(home, 'extensions')); fs.mkdirSync(legacy)
  fs.writeFileSync(path.join(home, 'SYSTEM.md'), 'Answer in one line.\n')
  fs.writeFileSync(path.join(home, 'prompts', 'ship.md'), 'Ship it')
  fs.writeFileSync(path.join(legacy, 'old.md'), 'Old prompt')
  fs.writeFileSync(path.join(home, 'extensions', 'mine.mjs'), 'export const name = "mine"')
  fs.writeFileSync(path.join(home, 'extensions', 'notes.txt'), 'not a plugin')
  const own = userFiles(home, legacy)
  assert.equal(own.system, 'Answer in one line.')
  assert.deepEqual(own.prompts.map((f) => path.basename(f)), ['old.md', 'ship.md'])
  assert.deepEqual(own.extensions.map((f) => path.basename(f)), ['mine.mjs'])
  const rows = patchRows([{ id: 'a' }], 'a', 'azet', [], own)
  assert.match(rows.find((r) => r.id === 'system-prompt').config.personaPrefix, /Answer in one line\.$/)
  assert.deepEqual(rows.find((r) => r.insert).insert.map((p) => p.id), ['azet-policy', 'azet-memory', 'azet-browser', 'user-mine'])
  // a prompt is linked as a flat skill; a file the person already has under that name is left alone
  fs.mkdirSync(path.join(home, 'skills')); fs.writeFileSync(path.join(home, 'skills', 'old.md'), 'mine')
  linkPrompts(own.prompts, home)
  assert.equal(fs.readFileSync(path.join(home, 'skills', 'ship.md'), 'utf8'), 'Ship it')
  assert.equal(fs.readFileSync(path.join(home, 'skills', 'old.md'), 'utf8'), 'mine')
  assert.equal(userFiles(path.join(home, 'nothing'), path.join(home, 'nope')).system, '')
})

import { ownProviders, patchName, vaultKeys } from '../bin/azet.mjs'

test('a company whose key is in the environment joins the model list, on an overlay of its own set', () => {
  assert.deepEqual(ownProviders({ GEMINI_API_KEY: 'k', OPENAI_API_KEY: '' }), ['google'])
  assert.deepEqual(ownProviders({}), [])
  const rows = patchRows([{ id: 'a' }], 'a', 'azet', ['google', 'openrouter'])
  assert.deepEqual(Object.keys(rows[0].config.providers), ['azet', 'google', 'openrouter'])
  assert.deepEqual(rows[1].config, { provider: 'azet', model: 'a' })
  assert.equal(patchName('azet'), 'azet.patch.yml')
  assert.equal(patchName('azet', ['openrouter', 'google']), 'azet.google-openrouter.patch.yml')
  assert.equal(patchName('google', ['google']), 'azet.google.patch.yml')
})

test('keys in the vault file join the environment (never over one already set); our own models lead the list', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'azet-keys-')), 'k.env')
  fs.writeFileSync(file, '# c\nANTHROPIC_API_KEY="abc"\nOPENAI_API_KEY=x\nexport GEMINI_API_KEY=g=1\nPATH=/bad\nXAI_API_KEY=\n')
  const env = { OPENAI_API_KEY: 'mine' }
  vaultKeys(env, file)
  assert.deepEqual(env, { OPENAI_API_KEY: 'mine', ANTHROPIC_API_KEY: 'abc', GEMINI_API_KEY: 'g=1' })
  assert.deepEqual(ownProviders(env), ['anthropic', 'openai', 'google'])
  const none = {}
  vaultKeys(none, path.join(file, 'missing'))
  assert.deepEqual(none, {})
  const rows = patchRows([{ id: 'deepseek-v4' }, { id: 'azet' }, { id: 'glm-5' }, { id: 'azet/nunchi-1' }], 'azet')
  assert.deepEqual(rows[0].config.providers.azet.models.map((m) => m.id), ['azet', 'azet/nunchi-1'])
  const cat = [{ id: 'deepseek-v4' }, { id: 'azet' }, { id: 'glm-5' }, { id: 'azet/nunchi-1' }]
  assert.deepEqual(patchRows(cat, 'glm-5')[0].config.providers.azet.models.map((m) => m.id), ['azet', 'glm-5', 'azet/nunchi-1'])
  assert.deepEqual(patchRows(cat, 'azet', 'azet', [], undefined, true)[0].config.providers.azet.models.map((m) => m.id), ['azet', 'azet/nunchi-1', 'deepseek-v4', 'glm-5'])
})
