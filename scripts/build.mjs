#!/usr/bin/env node
// Cross-platform host build for dsh-prompt-tags.
// Replaces the bash-only build.sh path on Windows: creates the same
// node_modules junctions into a DSH checkout, then runs that checkout's tsc.
import { spawnSync } from 'node:child_process'
import { existsSync, lstatSync, mkdirSync, readdirSync, rmSync, symlinkSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
process.chdir(root)

const candidates = [
  process.env.DSH_CHECKOUT,
  join(homedir(), 'dsh-harness'),
  join(homedir(), 'dsh'),
  join(homedir(), '.dsh', 'dsh-harness'),
].filter(Boolean)

const checkout = candidates.find((dir) => existsSync(join(dir, 'packages')))
if (!checkout) {
  console.error('build: cannot locate the dsh checkout (set DSH_CHECKOUT)')
  process.exit(1)
}

const tsc = join(checkout, 'node_modules', 'typescript', 'bin', 'tsc')
if (!existsSync(tsc)) {
  console.error(`build: tsc not found at ${tsc}`)
  process.exit(1)
}

const link = (name, target) => {
  const linkPath = join(root, 'node_modules', name)
  const absTarget = resolve(checkout, target)
  if (!existsSync(absTarget)) {
    console.error(`build: dependency target missing: ${absTarget}`)
    process.exit(1)
  }
  const parent = dirname(linkPath)
  if (existsSync(parent)) {
    const parentStat = lstatSync(parent)
    if (parentStat.isSymbolicLink()) rmSync(parent, { recursive: true, force: true })
  }
  rmSync(linkPath, { recursive: true, force: true })
  mkdirSync(parent, { recursive: true })
  symlinkSync(absTarget, linkPath, process.platform === 'win32' ? 'junction' : 'dir')
}

console.log(`=== Linking build dependencies (checkout: ${checkout}) ===`)
mkdirSync(join(root, 'node_modules', '@deepseek-ai'), { recursive: true })
rmSync(join(root, 'node_modules', '@standard-schema'), { recursive: true, force: true })
link('cordis', 'vendor/cordis')
link('cosmokit', 'vendor/cosmokit')
link('schemastery', 'vendor/schemastery')
link('@deepseek-ai/dsh-tools', 'packages/core/tools')
link('@deepseek-ai/dsh-llm', 'packages/llm/llm')
link('@deepseek-ai/dsh-system-prompt', 'packages/core/system-prompt')
link('@types/node', 'node_modules/@types/node')

const pnpmDir = join(checkout, 'node_modules', '.pnpm')
let stdSchema
try {
  stdSchema = readdirSync(pnpmDir).find((dir) => dir.toLowerCase().startsWith('@standard-schema+spec@'))
} catch {
  stdSchema = undefined
}
if (stdSchema) {
  const specTarget = join(pnpmDir, stdSchema, 'node_modules', '@standard-schema', 'spec')
  rmSync(join(root, 'node_modules', '@standard-schema'), { recursive: true, force: true })
  mkdirSync(join(root, 'node_modules', '@standard-schema'), { recursive: true })
  symlinkSync(specTarget, join(root, 'node_modules', '@standard-schema', 'spec'), process.platform === 'win32' ? 'junction' : 'dir')
}

console.log('=== Compiling src → lib ===')
const result = spawnSync(process.execPath, [tsc, '-p', 'tsconfig.json'], { stdio: 'inherit', cwd: root })
if (result.status !== 0) process.exit(result.status ?? 1)
console.log('=== Build complete ===')
