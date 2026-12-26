import type { DiagramInput, Ir } from '@archdraw/core'

export function designIssues(ir: Ir) {
  const issues: { code: string; id?: string; hint: string }[] = []
  if (!ir.title)
    issues.push({ code: 'missing-title', hint: 'Name the system or decision in title.' })
  const connected = new Set(ir.edges.flatMap((e) => [e.from, e.to]))
  for (const node of ir.nodes) {
    if (!node.isGroup && ir.nodes.length > 1 && !connected.has(node.id))
      issues.push({
        code: 'isolated-node',
        id: node.id,
        hint: 'Check whether this node needs an incoming or outgoing edge.',
      })
    for (const c of node.columns ?? [])
      if (c.foreignKey && !ir.edges.some((e) => e.from === node.id && e.fromColumn === c.name))
        issues.push({
          code: 'unlinked-key',
          id: node.id,
          hint: 'Connect ' + c.name + ' using fromColumn.',
        })
  }
  for (const e of ir.edges) {
    if (!e.label && !e.cardinality)
      issues.push({
        code: 'missing-action',
        id: e.id,
        hint: 'Describe the operation or event in label.',
      })
    if (e.traffic && e.traffic.rate > e.traffic.capacity)
      issues.push({
        code: 'over-capacity',
        id: e.id,
        hint: 'Check admission control or increase processing capacity.',
      })
  }
  return issues
}

export function projectViews(doc: DiagramInput, ir: Ir) {
  const tables = ir.nodes
    .filter((n) => n.columns)
    .map((n) => ({ id: n.id, label: n.label, columns: n.columns }))
  const tableIds = new Set(tables.map((n) => n.id))
  const calls = doc.edges.filter((e) => !e.cardinality && !e.fromColumn && !e.toColumn)
  const participants = new Set(calls.flatMap((e) => [e.from, e.to]))
  const title = doc.title ?? 'System'
  const sequence = {
    diagram: 'sequence',
    title: title + ' · Sequence',
    nodes: ir.nodes
      .filter((n) => participants.has(n.id))
      .map((n) => ({ id: n.id, label: n.label.replace(/\s+/g, ' ') })),
    edges: calls.map(({ id, from, to, label, step, style, role, note, color }) => ({
      id,
      from,
      to,
      label: label?.replace(/\s+/g, ' '),
      step,
      style,
      role,
      note,
      color,
    })),
  }
  const erd = {
    diagram: 'erd',
    title: title + ' · ERD',
    nodes: tables,
    edges: doc.edges
      .filter(
        (e) =>
          tableIds.has(e.from) &&
          tableIds.has(e.to) &&
          (e.cardinality || e.fromColumn || e.toColumn),
      )
      .map(
        ({ id, from, to, label, fromColumn, toColumn, cardinality, fromOptional, toOptional }) => ({
          id,
          from,
          to,
          label,
          fromColumn,
          toColumn,
          cardinality,
          fromOptional,
          toOptional,
        }),
      ),
  }
  if (!tables.length || !calls.length)
    throw new Error(
      'Views require table columns and a message edge. Start with archdraw init system.',
    )
  if (ir.diagram && ir.diagram !== 'architecture')
    throw new Error('Use an architecture document for views.')
  return [
    { label: 'Architecture', document: doc },
    { label: 'Sequence', document: sequence },
    { label: 'ERD', document: erd },
  ]
}
