// The engine's tool builder, found next to our pinned engine (plugins here are loaded from outside its node_modules).
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'

const root = path.dirname(path.dirname(new URL(import.meta.url).pathname))
const engine = fs.realpathSync(path.join(root, 'node_modules', '@deepseek-ai', 'dsh'))
const require = createRequire(path.join(engine, 'package.json'))
export const { defineTool } = await import(pathToFileURL(require.resolve('@deepseek-ai/dsh-tools')).href)
