import { copyFileSync, mkdirSync, readdirSync } from 'node:fs'

const source = new URL('../examples/', import.meta.url)
const dest = new URL('../packages/cli/dist/examples/', import.meta.url)
mkdirSync(dest, { recursive: true })
for (const name of readdirSync(source)) {
  if (/^[a-z0-9-]+\.yaml$/.test(name)) copyFileSync(new URL(name, source), new URL(name, dest))
}
