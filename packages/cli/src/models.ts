import type { TableColumn } from '@archdraw/core'

interface Table {
  id: string
  columns: TableColumn[]
}
interface Relation {
  from: string
  to: string
  fields: string[]
  references: string[]
}
type Flag = 'primaryKey' | 'unique' | 'index'

function list(text: string) {
  const names = text.split(',').map((s) => s.trim())
  if (!names.every((name) => /^[A-Za-z_]\w*$/.test(name)))
    throw new Error('Expected a list of column names: ' + text)
  return names
}

function columnOf(table: Table, name: string) {
  const c = table.columns.find((c) => c.name === name)
  if (!c) throw new Error('Unknown column ' + table.id + '.' + name)
  return c
}
function mark(table: Table, names: string[], flag: Flag) {
  if (names.length > 1 && flag !== 'primaryKey')
    throw new Error('Only composite primary keys are supported.')
  for (const name of names) {
    const c = columnOf(table, name)
    c[flag] = true
    if (flag === 'primaryKey') c.nullable = false
  }
}

function splitSql(text: string, separator: string) {
  const parts: string[] = []
  let depth = 0,
    start = 0
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '(') depth++
    if (text[i] === ')') depth--
    if (depth < 0) throw new Error('Unmatched closing parenthesis.')
    if (!depth && text[i] === separator) {
      parts.push(text.slice(start, i).trim())
      start = i + 1
    }
  }
  if (depth) throw new Error('Unclosed SQL parentheses.')
  if (text.slice(start).trim()) parts.push(text.slice(start).trim())
  return parts
}

function sql(source: string, links: Relation[]): Table[] {
  const cleaned = source
    .replace(/--[^\n]*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (/['"`]/.test(cleaned)) throw new Error('Use unquoted identifiers and omit SQL literals.')
  return splitSql(cleaned, ';').map((statement) => {
    const table = /^create table (?:if not exists )?([a-z_]\w*)\s*\((.*)\)$/i.exec(statement)
    if (!table) throw new Error('Expected CREATE TABLE name (...).')
    const id = table[1]!
    const result: Table = { id, columns: [] }
    const flags: [string[], Flag][] = []
    for (const item of splitSql(table[2]!, ',')) {
      const definition = item.replace(/^constraint \w+ /i, '')
      const key = /^(primary key|unique)\s*\(([^)]+)\)$/i.exec(definition)
      if (key) {
        flags.push([list(key[2]!), key[1]!.toLowerCase() === 'unique' ? 'unique' : 'primaryKey'])
        continue
      }
      const fk = /^foreign key\s*\(([^)]+)\) references (\w+)\s*\(([^)]+)\)$/i.exec(definition)
      if (fk) {
        links.push({ from: id, to: fk[2]!, fields: list(fk[1]!), references: list(fk[3]!) })
        continue
      }
      const match = /^([a-z_]\w*) ([a-z_]\w*(?:\(\d+(?:, ?\d+)?\))?)(.*)$/i.exec(definition)
      if (!match) throw new Error('Unsupported column in ' + id + ': ' + definition)
      const name = match[1]!,
        type = match[2]!,
        tail = match[3]!
      const ref = / references (\w+)\s*\((\w+)\)/i.exec(tail)
      if (ref) links.push({ from: id, to: ref[1]!, fields: [name], references: [ref[2]!] })
      if (
        tail
          .replace(/ references \w+\s*\(\w+\)/i, '')
          .replace(/ (?:not null|primary key|unique|null)/gi, '')
          .trim()
      )
        throw new Error('Unsupported SQL constraint or type in ' + id + '.' + name)
      const primaryKey = / primary key/i.test(tail)
      result.columns.push({
        name,
        type,
        primaryKey,
        unique: / unique/i.test(tail),
        nullable: !primaryKey && !/ not null/i.test(tail),
      })
    }
    for (const [names, flag] of flags) mark(result, names, flag)
    return result
  })
}

function prisma(source: string, links: Relation[]): Table[] {
  const input = source.replace(/\/\/[^\n]*/g, '')
  const blocks = [...input.matchAll(/\b(model|generator|datasource|enum)\s+(\w+)\s*\{([^{}]*)\}/g)]
  if (input.replace(/\b(model|generator|datasource|enum)\s+\w+\s*\{[^{}]*\}/g, '').trim())
    throw new Error('Expected Prisma model blocks with one field per line.')
  const models = blocks.filter((m) => m[1] === 'model')
  const names = new Set(models.map((m) => m[2]))
  return models.map((block) => {
    const id = block[2]!
    const table: Table = { id, columns: [] }
    const flags: [string[], Flag][] = []
    for (const line of block[3]!
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)) {
      const key = /^@@(id|unique|index)\(\s*\[([^\]]+)\]/.exec(line)
      if (key) {
        flags.push([
          list(key[2]!),
          key[1] === 'id' ? 'primaryKey' : key[1] === 'unique' ? 'unique' : 'index',
        ])
        continue
      }
      if (line.startsWith('@@map(')) continue
      const field = /^(\w+)\s+(\w+)(\[\]|\?)?(?:\s+(@.*))?$/.exec(line)
      if (!field) throw new Error('Unsupported Prisma field in ' + id + ': ' + line)
      const name = field[1]!,
        type = field[2]!,
        attrs = field[4] ?? ''
      if (names.has(type)) {
        const fields = /\bfields\s*:\s*\[([^\]]+)\]/.exec(attrs)
        const refs = /\breferences\s*:\s*\[([^\]]+)\]/.exec(attrs)
        if (fields && refs)
          links.push({ from: id, to: type, fields: list(fields[1]!), references: list(refs[1]!) })
        else if (fields || refs) throw new Error('Incomplete relation ' + id + '.' + name)
        continue
      }
      table.columns.push({
        name,
        type: type + (field[3] === '[]' ? '[]' : ''),
        primaryKey: /@id\b/.test(attrs),
        unique: /@unique\b/.test(attrs),
        nullable: field[3] === '?',
      })
    }
    for (const [columns, flag] of flags) mark(table, columns, flag)
    return table
  })
}

export function modelDiagram(source: string, format: 'sql' | 'prisma') {
  const links: Relation[] = []
  const nodes = format === 'sql' ? sql(source, links) : prisma(source, links)
  if (!nodes.length) throw new Error('No tables or models found.')
  const tables = new Map(nodes.map((n) => [n.id, n]))
  const edges = links.flatMap(({ from, to, fields, references }) => {
    const table = tables.get(from)!
    const target = tables.get(to)
    if (!target) throw new Error('Unknown referenced table ' + to)
    if (fields.length !== references.length)
      throw new Error('Mismatched foreign key columns in ' + from)
    const unique =
      fields.some((f) => columnOf(table, f).unique) ||
      (table.columns.some((c) => c.primaryKey) &&
        table.columns.filter((c) => c.primaryKey).every((c) => fields.includes(c.name)))
    return fields.map((fromColumn, i) => {
      const column = columnOf(table, fromColumn)
      column.foreignKey = true
      const toColumn = columnOf(target, references[i]!).name
      return {
        from,
        to,
        fromColumn,
        toColumn,
        cardinality: unique ? '1:1' : 'N:1',
        fromOptional: true,
        toOptional: fields.some((f) => columnOf(table, f).nullable),
      }
    })
  })
  return { diagram: 'erd', nodes, edges }
}
