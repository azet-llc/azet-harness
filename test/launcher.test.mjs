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

import { ownProviders, patchName } from '../bin/azet.mjs'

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
