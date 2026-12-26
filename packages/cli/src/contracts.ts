function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Expected a mapping in the API contract.')
  return value as Record<string, unknown>
}

const combinations = ['allOf', 'oneOf', 'anyOf']

export function contractDiagram(input: unknown, models: boolean) {
  const doc = object(input)
  if (typeof doc.openapi !== 'string' || !doc.openapi.startsWith('3.'))
    throw new Error('Expected an OpenAPI 3 document.')
  const title = String(object(doc.info).title ?? 'API')
  const components = object(doc.components ?? {})
  const schemas = Object.entries(object(components.schemas ?? {}))
  const ids = new Map(
    schemas.map(([key], i) => [
      '#/components/schemas/' + key.replaceAll('~', '~0').replaceAll('/', '~1'),
      'model' + i,
    ]),
  )
  const edges: { from: string; to: string; label: string }[] = []
  function describe(raw: unknown, depth = 0, link?: (ref: string) => void): string {
    if (depth > 16) throw new Error('Schema nesting exceeds 16 levels.')
    const field = object(raw)
    const child = (value: unknown) => describe(value, depth + 1, link)
    const parts: string[] = []
    if (field.$ref !== undefined) {
      const ref = String(field.$ref)
      if (!ids.has(ref)) throw new Error('Unresolved local model reference ' + ref)
      link?.(ref)
      parts.push(
        ref.slice('#/components/schemas/'.length).replaceAll('~1', '/').replaceAll('~0', '~'),
      )
    }
    for (const key of combinations) {
      const options = field[key]
      if (options === undefined) continue
      if (!Array.isArray(options) || !options.length)
        throw new Error('Expected a nonempty array for ' + key)
      parts.push(key + '(' + options.map(child).join(', ') + ')')
    }
    if (field.properties)
      parts.push(
        '{' +
          Object.entries(object(field.properties))
            .map(([key, value]) => key + ': ' + child(value))
            .join(', ') +
          '}',
      )
    if (field.type === 'array') parts.push(child(field.items) + '[]')
    if (!parts.length)
      parts.push(Array.isArray(field.type) ? field.type.join(' | ') : String(field.type ?? 'any'))
    return parts.join(' & ')
  }
  if (models) {
    const nodes = schemas.map(([label, raw], i) => {
      const id = 'model' + i
      const schema = object(raw)
      const column = (name: string, value: unknown) => {
        const refs = new Set<string>()
        const type = describe(value, 0, (ref) => refs.add(ref))
        for (const ref of refs) {
          const to = ids.get(ref)
          if (to) edges.push({ from: id, to, label: name + (type.endsWith('[]') ? '[]' : '') })
        }
        return { name, type }
      }
      const columns = Object.entries(object(schema.properties ?? {})).map(([name, value]) =>
        column(name, value),
      )
      for (const key of combinations)
        if (schema[key] !== undefined) columns.push(column('«' + key + '»', { [key]: schema[key] }))
      if (!columns.length) columns.push(column('«value»', schema))
      return { id, label, columns }
    })
    if (!nodes.length) throw new Error('No component models found.')
    return { title: title + ' · Models', diagram: 'erd', nodes, edges }
  }
  function body(value: unknown, kind: 'responses' | 'requestBodies') {
    if (value === undefined) return ''
    let item = object(value)
    const visited = new Set<string>()
    while (item.$ref !== undefined) {
      const ref = String(item.$ref)
      const prefix = '#/components/' + kind + '/'
      const key = ref.slice(prefix.length).replaceAll('~1', '/').replaceAll('~0', '~')
      const group = object(components[kind] ?? {})
      if (visited.has(ref) || !ref.startsWith(prefix) || !Object.hasOwn(group, key))
        throw new Error('Invalid local body reference ' + ref)
      visited.add(ref)
      item = object(group[key])
    }
    return Object.entries(object(item.content ?? {}))
      .map(([format, media]) => {
        const schema = object(media).schema
        return schema === undefined ? format : format + ' · ' + describe(schema)
      })
      .join(' / ')
  }
  const rows: string[][] = []
  for (const [path, item] of Object.entries(object(doc.paths))) {
    if (!path.startsWith('/')) continue
    const methods = object(item)
    if (methods.$ref) throw new Error('Inline path operations before importing.')
    for (const [method, value] of Object.entries(methods)) {
      if (!['get', 'post', 'put', 'patch', 'delete', 'head', 'options', 'trace'].includes(method))
        continue
      const operation = object(value)
      const request = body(operation.requestBody, 'requestBodies')
      for (const [code, response] of Object.entries(object(operation.responses))) {
        rows.push([
          method.toUpperCase(),
          path,
          String(operation.summary ?? operation.operationId ?? '').replace(/\s+/g, ' '),
          request,
          code,
          body(response, 'responses'),
        ])
      }
    }
  }
  if (!rows.length) throw new Error('No HTTP operations found under paths.')
  return {
    title,
    nodes: [
      {
        id: 'api',
        label: 'HTTP',
        table: { headers: ['Method', 'Path', 'Operation', 'Request', 'Status', 'Response'], rows },
      },
    ],
  }
}
