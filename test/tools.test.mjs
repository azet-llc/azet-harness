import assert from 'node:assert/strict'
import test from 'node:test'
import { save, forget, search } from '../plugins/memory.mjs'
import { allowed } from '../plugins/browser.mjs'

test('memory saves one fact per line, once, and forgets by text', () => {
  const a = save('', 'The owner wants short answers')
  assert.equal(a.note, 'Saved.')
  assert.equal(a.doc, '- The owner wants short answers\n')
  assert.equal(save(a.doc, 'the owner wants short answers').note, 'Already saved.')
  const b = save(`# Notes\n${a.doc}`, 'Deploy with wrangler')
  assert.deepEqual(search(b.doc, 'deploy'), ['Deploy with wrangler'])
  const c = forget(b.doc, 'short answers')
  assert.equal(c.removed, 1)
  assert.match(c.doc, /^# Notes\n- Deploy with wrangler/)
})

test('memory refuses what looks like a key or password', () => {
  assert.match(save('', 'api key: abcd1234efgh').note, /^Not saved/)
  assert.match(save('', 'use sk-live_0123456789abcdef for billing').note, /^Not saved/)
  assert.equal(save('', 'The password policy is 12 characters').note, 'Saved.')
})

test('browser takes only browser commands of the CLI', () => {
  assert.equal(allowed(['tab', 'list']), true)
  assert.equal(allowed(['fill', '--element', '@e2', '--value', '{{azet-pass:password:site}}']), true)
  assert.equal(allowed(['pass', 'list']), false)
  assert.equal(allowed(['terminal', 'send']), false)
  assert.equal(allowed([]), false)
})
