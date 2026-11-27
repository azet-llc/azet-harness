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
