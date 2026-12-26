import type { Diagram, Edge, Port, Sample, Scenario, Status, TableColumn } from './schema.js'
import { DiagramSchema, type NodeEntry } from './schema.js'

export interface FlatNode {
  id: string
  label: string
  /** Icon slug for a node or container heading. */
  type?: string
  kind?: string
  parent: string | null
  isGroup: boolean
  shape: 'icon' | 'card'
  color?: string
  callout?: string
  cell?: { row: number; column: number }
  annotation?: string
  stage?: number
  table?: Sample
  columns?: TableColumn[]
  domain?: string
  /** Outside the system being drawn — resolved, so a child of an external group carries it too. */
  external: boolean
  /** How much of this is built. A group's own; it does not reach the children. */
  status?: Status
  /** Under `rollup`, how much of what a group holds is finished, counting only what has a status. */
  rollup?: { done: number; total: number }
  /** Scenarios this is alive in; `undefined` means all of them. */
  when?: string[]
  /** Scenarios this is failed in. */
  down?: string[]
  collapsed?: boolean
  direction?: 'RIGHT' | 'DOWN'
  ports?: Port[]
  entry?: string
}

/** An edge once its id is settled — the one it was given, or one named for its ends. */
export type IrEdge = Edge & { id: string }

export interface Ir {
  diagram?: Diagram['diagram']
  grid?: Diagram['grid']
  colorKey?: Diagram['colorKey']
  provider: string
  title?: string
  subtitle?: string
  legend?: string[]
  direction: 'RIGHT' | 'DOWN'
  /** Fold a long chain into several rows instead of letting the canvas run away. */
  wrap: boolean
  entry?: string
  nodes: FlatNode[]
  edges: IrEdge[]
  /** Empty unless the diagram names states to read it in. */
  scenarios: Scenario[]
}

export interface DiagramIssue {
  code: string
  severity: 'error'
  message: string
  hint?: string
  path: (string | number)[]
  elements: { kind: 'node' | 'edge'; id: string }[]
  suggestions?: string[]
  line?: number
  column?: number
}

export class DiagramError extends Error {
  static combine(errors: DiagramError[]): DiagramError {
    const first = errors[0]
    if (!first) throw new Error('Expected a diagram error')
    first.issues = errors.flatMap((error) => error.issues)
    return first
  }

  issues: DiagramIssue[]
  readonly issue: DiagramIssue

  constructor(
    message: string,
    readonly hint?: string,
    details: Partial<Omit<DiagramIssue, 'message' | 'severity' | 'hint'>> = {},
  ) {
    super(hint ? `${message}\n  ${hint}` : message)
    this.name = 'DiagramError'
    this.issue = {
      code: 'invalid-diagram',
      severity: 'error',
      message,
      hint,
      path: [],
      elements: [],
      ...details,
    }
    this.issues = [this.issue]
  }
}

/** Parses either input form into the flat IR. Semantic problems throw `DiagramError`. */
export function normalize(input: unknown): Ir {
  const parsed = DiagramSchema.safeParse(input)
  if (!parsed.success) {
    throw DiagramError.combine(
      parsed.error.issues.map((issue) => {
        const path = issue.path.map((part) => (typeof part === 'number' ? part : String(part)))
        let value = input
        let element: DiagramIssue['elements'][number] | undefined
        for (let depth = 0; depth <= path.length; depth++) {
          if (value && typeof value === 'object') {
            const entry = value as Record<string, unknown>
            const collection = path[depth - 2]
            const id =
              typeof entry.id === 'string'
                ? entry.id
                : typeof entry.from === 'string' && typeof entry.to === 'string'
                  ? `${entry.from}->${entry.to}`
                  : undefined
            if (id && ['nodes', 'groups', 'children', 'edges'].includes(String(collection))) {
              element = { kind: collection === 'edges' ? 'edge' : 'node', id }
            }
            const part = path[depth]
            value = part === undefined ? undefined : entry[part]
          }
        }
        return new DiagramError(
          `Invalid diagram at ${issue.path.join('.') || '<root>'}: ${issue.message}`,
          'Use `archdraw schema` for the input contract.',
          { code: 'invalid-schema', path, elements: element ? [element] : [] },
        )
      }),
    )
  }

  const errors: DiagramError[] = []
  function report(...args: ConstructorParameters<typeof DiagramError>) {
    errors.push(new DiagramError(...args))
  }
  const doc = parsed.data
  const nodes: FlatNode[] = []
  const seen = new Set<string>()
  const paths = new Map<string, (string | number)[]>()
  const nodeDetails = (code: string, id: string, field?: string) => ({
    code,
    path: [...(paths.get(id) ?? []), ...(field ? [field] : [])],
    elements: [{ kind: 'node' as const, id }],
  })
  const edgeDetails = (code: string, edge: Edge, index: number, field?: string) => ({
    code,
    path: ['edges', index, ...(field ? [field] : [])],
    elements: [{ kind: 'edge' as const, id: edge.id ?? `${edge.from}->${edge.to}` }],
  })
  // What each entry said about itself. Inheritance is resolved once the parents are all known,
  // because the flat form names a parent that may be declared further down the file.
  const saidExternal = new Map<string, boolean>()

  const walk = (
    entry: NodeEntry,
    parent: string | null,
    declared: boolean,
    path: (string | number)[],
  ): void => {
    if (seen.has(entry.id)) {
      report(`Duplicate id '${entry.id}'.`, 'Give every node and group a unique id.', {
        code: 'duplicate-node',
        path: [...path, 'id'],
        elements: [{ kind: 'node', id: entry.id }],
      })
    }
    seen.add(entry.id)
    paths.set(entry.id, path)

    // What it holds, not what it calls itself: `kind` names a container but does not make one,
    // so writing it on an ordinary node draws that node rather than an empty box around it.
    // Anything the flat form points `parent` at is promoted below, once every entry is read.
    const isGroup = declared || (entry.children?.length ?? 0) > 0
    nodes.push({
      id: entry.id,
      label: entry.stage
        ? String(entry.stage).padStart(2, '0') + ' · ' + (entry.label ?? entry.id)
        : (entry.label ?? entry.id),
      ...(entry.color ? { color: entry.color } : {}),
      ...(entry.callout ? { callout: entry.callout } : {}),
      ...(entry.cell ? { cell: entry.cell } : {}),
      ...(entry.annotation ? { annotation: entry.annotation } : {}),
      ...(entry.stage ? { stage: entry.stage } : {}),
      ...(entry.table ? { table: entry.table } : {}),
      type: entry.type,
      kind: entry.kind,
      shape: entry.shape ?? parsed.data.shape,
      ...(entry.columns ? { columns: entry.columns } : {}),
      domain: entry.domain,
      parent: entry.parent ?? parent,
      isGroup,
      external: false,
      // Unlike `external`, this is not inherited: a VM that exists does not deploy what is in it.
      status: entry.status,
      when: entry.when,
      down: entry.down,
      collapsed: entry.collapsed,
      direction: entry.direction,
      ports: entry.ports,
      ...(entry.entry !== undefined ? { entry: entry.entry } : {}),
    })
    if (entry.external !== undefined) saidExternal.set(entry.id, entry.external)

    entry.children?.forEach((child, index) =>
      walk(child, entry.id, false, [...path, 'children', index]),
    )
  }

  doc.groups.forEach((entry, index) => walk(entry, null, true, ['groups', index]))
  doc.nodes.forEach((entry, index) => walk(entry, null, false, ['nodes', index]))

  if (errors.length) throw DiagramError.combine(errors)

  // The other half of the flat form: `parent` names a container whether or not it was declared
  // under `groups`. A leaf with children is not built, and the children go with it.
  const claimed = new Set(nodes.map((node) => node.parent).filter((id) => id !== null))
  for (const node of nodes) {
    if (claimed.has(node.id)) node.isGroup = true
  }

  for (const node of nodes) {
    if (
      (node.direction !== undefined || node.ports !== undefined || node.entry !== undefined) &&
      !node.isGroup
    ) {
      report(
        `Node '${node.id}' has group-only direction or ports${node.entry !== undefined ? ' or entry' : ''}.`,
        'Add children or declare it under `groups`.',
        nodeDetails(
          'group-only-field',
          node.id,
          node.direction !== undefined ? 'direction' : node.ports !== undefined ? 'ports' : 'entry',
        ),
      )
    }
    const ports = new Set<string>()
    for (const port of node.ports ?? []) {
      if (ports.has(port.id))
        report(
          `Duplicate port '${port.id}' on group '${node.id}'.`,
          'Give each port on this group a unique id.',
          nodeDetails('duplicate-port', node.id, 'ports'),
        )
      ports.add(port.id)
    }
    if (
      doc.diagram === 'sequence' &&
      (node.isGroup ||
        node.type ||
        node.columns ||
        node.table ||
        node.domain ||
        node.label.includes('\n'))
    )
      report(
        'Sequence participants must be plain boxes.',
        'Use one single-line label per participant.',
        nodeDetails('invalid-participant', node.id),
      )
    if (
      node.callout &&
      (node.type ||
        node.columns ||
        node.table ||
        node.isGroup ||
        ['sequence', 'state', 'use-case'].includes(doc.diagram ?? ''))
    )
      report(
        'Callouts require plain graph nodes.',
        'Use a text box in an architecture or flow.',
        nodeDetails('invalid-callout', node.id, 'callout'),
      )
    if (node.stage && !node.isGroup)
      report(
        'Stage requires a group.',
        'Move stage to the parent group.',
        nodeDetails('group-only-field', node.id, 'stage'),
      )
    if (
      node.table &&
      (node.isGroup ||
        node.columns ||
        node.table.rows.some((row) => row.length !== node.table?.headers.length))
    )
      report(
        'Invalid sample table on ' + node.id,
        'Use a leaf without columns and match each row to the header count.',
        nodeDetails('invalid-table', node.id, 'table'),
      )
    if (node.columns && node.isGroup) {
      report(
        `Group '${node.id}' cannot have table columns.`,
        'Put columns on a table node inside the group.',
        nodeDetails('table-on-group', node.id, 'columns'),
      )
    }
    const columnNames = new Set<string>()
    for (const [index, column] of (node.columns ?? []).entries()) {
      if (columnNames.has(column.name)) {
        const details = nodeDetails('duplicate-column', node.id, 'columns')
        report(
          `Duplicate column '${column.name}' on table '${node.id}'.`,
          'Give each column on this table a unique name.',
          { ...details, path: [...details.path, index, 'name'] },
        )
      }
      columnNames.add(column.name)
    }
    if (node.collapsed !== undefined && !node.isGroup) {
      report(
        `Node '${node.id}' has \`collapsed\` but is not a group.`,
        'Add children or declare it under `groups`.',
        nodeDetails('group-only-field', node.id, 'collapsed'),
      )
    }
    if (node.parent !== null && !seen.has(node.parent)) {
      report(
        `Node '${node.id}' has parent '${node.parent}', which does not exist.`,
        'Use an existing group id or omit parent.',
        nodeDetails('unknown-parent', node.id, 'parent'),
      )
    }
  }

  // A node inside itself has no place in the tree the layout walks down from the root, so it
  // would vanish from the picture. A diagram that quietly loses a node is worse than one that
  // refuses to draw.
  const parentOf = new Map(nodes.map((node) => [node.id, node.parent]))
  const checkEntry = (entry: string | undefined, parent: string | null) => {
    if (entry === undefined) return
    if (!nodes.some((node) => node.id === entry && node.parent === parent)) {
      report(
        `Entry '${entry}' is not a direct child of '${parent ?? '<root>'}'.`,
        'Choose a direct child, or declare entry on the group containing that node.',
        {
          code: 'invalid-entry',
          path: parent === null ? ['entry'] : [...(paths.get(parent) ?? []), 'entry'],
          elements: [{ kind: 'node', id: entry }],
        },
      )
    }
  }
  checkEntry(doc.entry, null)
  for (const node of nodes) checkEntry(node.entry, node.id)
  for (const node of nodes) {
    const path = new Set([node.id])
    for (let cursor = node.parent; cursor !== null; cursor = parentOf.get(cursor) ?? null) {
      if (path.has(cursor)) {
        report(
          cursor === node.id
            ? `Node '${node.id}' is inside itself: ${[...path, cursor].join(' -> ')}.`
            : `Node '${node.id}' has a cyclic parent chain: ${[...path, cursor].join(' -> ')}.`,
          'A parent chain must end at the top level.',
          nodeDetails('parent-cycle', node.id, 'parent'),
        )
        break
      }
      path.add(cursor)
    }
  }
  const occupied = new Set<string>()
  if (doc.grid && (doc.diagram === 'sequence' || doc.wrap || doc.entry))
    report('Grid conflicts with sequence, wrap or entry.', 'Choose a single layout.')
  for (const node of nodes) {
    if (doc.grid) {
      if (node.isGroup || node.type || node.table || node.columns || node.domain)
        report(
          'Grid requires text boxes.',
          'Use labels and cells for grid nodes.',
          nodeDetails('grid-node', node.id),
        )
      if (node.cell) {
        const key = node.cell.row + '-' + node.cell.column
        if (
          node.cell.column > doc.grid.columns ||
          node.cell.row > (doc.grid.lanes?.length ?? 100) ||
          occupied.has(key)
        )
          report(
            'Unavailable grid cell ' + key,
            'Use a unique cell within the grid.',
            nodeDetails('grid-cell', node.id, 'cell'),
          )
        occupied.add(key)
      }
    } else if (node.cell)
      report('Cell needs grid.', 'Set grid.columns.', nodeDetails('grid-cell', node.id, 'cell'))
    if (node.annotation && (!doc.grid || !node.cell))
      report(
        'Annotation needs an explicit grid cell.',
        'Place the node in a cell.',
        nodeDetails('grid-note', node.id, 'annotation'),
      )
    if (node.columns?.some((c) => c.primaryKey && c.nullable))
      report(
        'A primary key cannot be nullable.',
        'Set nullable to false.',
        nodeDetails('invalid-key', node.id, 'columns'),
      )
  }
  if (doc.grid) {
    let next = 0
    const cols = doc.grid.columns
    for (const n of nodes)
      if (!n.cell) {
        while (occupied.has(1 + Math.floor(next / cols) + '-' + ((next % cols) + 1))) next++
        n.cell = { row: 1 + Math.floor(next / cols), column: (next % cols) + 1 }
        if (n.cell.row > (doc.grid.lanes?.length ?? 100))
          report('Grid is full.', 'Add rows or columns.')
        next++
      }
  }
  const endpoints = new Map(nodes.map((n) => [n.id, n]))
  const steps = new Set<string>()
  for (const [index, edge] of doc.edges.entries()) {
    if (doc.diagram === 'sequence' && (edge.layout === 'back' || edge.label?.includes('\n')))
      report(
        'Invalid sequence message.',
        'Use a single-line message without back routing.',
        edgeDetails('invalid-message', edge, index),
      )
    if (doc.grid && (edge.from === edge.to || edge.layout === 'back'))
      report(
        'Invalid grid route.',
        'Use different endpoints without back routing.',
        edgeDetails('grid-edge', edge, index),
      )
    if ((edge.fromOptional || edge.toOptional) && !edge.cardinality)
      report(
        'Optional ends need cardinality.',
        'Set cardinality.',
        edgeDetails('missing-cardinality', edge, index),
      )
    if (edge.fragment && edge.fragments)
      report(
        'Use one fragment syntax.',
        'Use fragments for nested frames.',
        edgeDetails('invalid-fragment', edge, index),
      )
    if ((edge.fragments || edge.activate) && doc.diagram !== 'sequence')
      report(
        'Sequence fields require sequence layout.',
        'Set diagram to sequence.',
        edgeDetails('invalid-fragment', edge, index),
      )
    if (edge.fragment) edge.fragments = [edge.fragment]
    const previous = doc.edges[index - 1]?.fragments ?? []
    if (
      edge.fragments?.some(
        (frame, d, stack) =>
          frame.kind === 'else' &&
          (!['alt', 'else'].includes(previous[d]?.kind ?? '') ||
            stack
              .slice(0, d)
              .some(
                (ancestor, k) =>
                  ancestor.kind !== previous[k]?.kind ||
                  ancestor.condition !== previous[k]?.condition,
              )),
      )
    )
      report(
        'Invalid sequence fragment.',
        'Use alt before else at the same nesting level.',
        edgeDetails('invalid-fragment', edge, index),
      )
    if (edge.traffic) {
      const { rate, capacity } = edge.traffic
      edge.label = [
        edge.label,
        rate + ' / ' + capacity + ' req/s',
        rate > capacity ? 'OVERLOAD' : null,
      ]
        .filter(Boolean)
        .join(' · ')
      if (rate > capacity) edge.color ??= '#c24132'
    }
    for (const field of ['fromColumn', 'toColumn'] as const) {
      const endpoint = endpoints.get(field === 'fromColumn' ? edge.from : edge.to)
      if (
        edge[field] &&
        (edge.layout === 'back' || !endpoint?.columns?.some((c) => c.name === edge[field]))
      )
        report(
          'Invalid column endpoint ' + edge[field],
          'Use an existing column on a forward table connection.',
          edgeDetails('invalid-column', edge, index, field),
        )
    }
    if (edge.step) {
      if (steps.has(edge.step))
        report(
          'Duplicate step ' + edge.step,
          'Use distinct step identifiers.',
          edgeDetails('duplicate-step', edge, index, 'step'),
        )
      steps.add(edge.step)
    }
    if (edge.cardinality) edge.label = [edge.cardinality, edge.label].filter(Boolean).join(' · ')
    if (edge.step) edge.label = edge.step + '   ' + (edge.label ?? '')

    for (const field of ['from', 'to'] as const) {
      const end = edge[field]
      if (!seen.has(end)) {
        report(
          `Edge ${edge.from} -> ${edge.to} references unknown node '${end}'.`,
          'Declare the endpoint or use an existing node id.',
          edgeDetails('unknown-node', edge, index, field),
        )
      }
    }
  }

  for (const [index, edge] of doc.edges.entries()) {
    if (edge.layout !== 'back' || !seen.has(edge.from) || !seen.has(edge.to)) continue
    if (parentOf.get(edge.from) !== parentOf.get(edge.to) || edge.fromPort || edge.toPort) {
      report(
        `Back edge ${edge.from} -> ${edge.to} needs sibling endpoints without named ports.`,
        'Route the local cycle inside one group. Use separate boundary-port edges to cross groups.',
        edgeDetails('invalid-back-edge', edge, index, 'layout'),
      )
    }
  }

  for (const [index, edge] of doc.edges.entries()) {
    for (const [end, field] of [
      ['from', 'fromPort'],
      ['to', 'toPort'],
    ] as const) {
      const port = edge[field]
      if (
        seen.has(edge[end]) &&
        port &&
        !nodes.find((node) => node.id === edge[end])?.ports?.some((entry) => entry.id === port)
      ) {
        report(
          `Edge ${edge.from} -> ${edge.to} names unknown port '${port}' on '${edge[end]}'.`,
          'Declare the port on the endpoint group with an id and side.',
          edgeDetails('unknown-port', edge, index, field),
        )
      }
    }
  }

  // Named for its ends rather than its place in the list, so adding or moving another edge never
  // renames this one. Only a second edge between the same pair takes a suffix. `>` is not an id
  // character, so a generated name cannot collide with one somebody wrote.
  const edgeIds = new Set<string>()
  for (const [index, edge] of doc.edges.entries()) {
    if (!edge.id) continue
    if (edgeIds.has(edge.id)) {
      report(
        `Duplicate edge id '${edge.id}'.`,
        'Edge ids must be unique among edges.',
        edgeDetails('duplicate-edge', edge, index, 'id'),
      )
    }
    edgeIds.add(edge.id)
  }
  const edges: IrEdge[] = doc.edges.map((edge) => {
    const inherited =
      edge.animation === undefined &&
      doc.animation !== undefined &&
      !(doc.animation === 'flow' && (edge.status === 'planned' || edge.status === 'blocked'))
        ? { animation: doc.animation }
        : {}
    if (edge.id) return { ...edge, ...inherited, id: edge.id }
    const base = `${edge.from}->${edge.to}`
    let id = base
    for (let n = 2; edgeIds.has(id); n++) id = `${base}#${n}`
    edgeIds.add(id)
    return { ...edge, ...inherited, id }
  })

  // A named scenario that does not exist would silently drop the element from every scene, so
  // it is an error with the declared names attached rather than a picture missing a line.
  const scenarios = new Set<string>()
  for (const [index, scenario] of doc.scenarios.entries()) {
    if (scenarios.has(scenario.id))
      report(`Duplicate scenario id '${scenario.id}'.`, 'Give every scenario a unique id.', {
        code: 'duplicate-scenario',
        path: ['scenarios', index, 'id'],
      })
    scenarios.add(scenario.id)
  }
  const known = [...scenarios].join(', ')
  const checkWhen = (
    where: string,
    field: 'when' | 'down',
    ids: string[] | undefined,
    details: Pick<DiagramIssue, 'code' | 'path' | 'elements'>,
  ): void => {
    for (const [index, id] of (ids ?? []).entries()) {
      if (scenarios.has(id)) continue
      report(
        `${where} names scenario '${id}' in \`${field}\`, which is not declared.`,
        known ? `Declared scenarios: ${known}.` : 'The diagram declares no `scenarios`.',
        { ...details, path: [...details.path, index] },
      )
    }
  }
  for (const node of nodes) {
    checkWhen(
      `Node '${node.id}'`,
      'when',
      node.when,
      nodeDetails('unknown-scenario', node.id, 'when'),
    )
    checkWhen(
      `Node '${node.id}'`,
      'down',
      node.down,
      nodeDetails('unknown-scenario', node.id, 'down'),
    )
  }
  for (const [index, edge] of doc.edges.entries()) {
    checkWhen(
      `Edge ${edge.from} -> ${edge.to}`,
      'when',
      edge.when,
      edgeDetails('unknown-scenario', edge, index, 'when'),
    )
  }

  if (errors.length) throw DiagramError.combine(errors)

  // The nearest word wins: a group says it for everything inside it, a child may say otherwise.
  for (const node of nodes) {
    for (
      let cursor: string | null = node.id;
      cursor !== null;
      cursor = parentOf.get(cursor) ?? null
    ) {
      const said = saidExternal.get(cursor)
      if (said !== undefined) {
        node.external = said
        break
      }
    }
  }

  // Every leaf that says anything counts toward each group above it; one with no status is not
  // outstanding work. `deployed` is finished too. The group's own status is left alone.
  if (doc.rollup) {
    const byId = new Map(nodes.map((node) => [node.id, node]))
    for (const node of nodes) {
      if (node.isGroup || !node.status) continue
      const finished = node.status === 'done' || node.status === 'deployed'
      for (let cursor = node.parent; cursor !== null; cursor = parentOf.get(cursor) ?? null) {
        const group = byId.get(cursor)
        if (!group) break
        group.rollup ??= { done: 0, total: 0 }
        group.rollup.total++
        if (finished) group.rollup.done++
      }
    }
  }

  return {
    ...(doc.grid ? { grid: doc.grid } : {}),
    ...(doc.colorKey ? { colorKey: doc.colorKey } : {}),
    ...(doc.diagram ? { diagram: doc.diagram } : {}),
    provider: doc.provider,
    title: doc.title,
    ...(doc.subtitle ? { subtitle: doc.subtitle } : {}),
    ...(doc.legend ? { legend: doc.legend } : {}),
    direction: doc.direction,
    wrap: doc.wrap,
    ...(doc.entry !== undefined ? { entry: doc.entry } : {}),
    nodes,
    edges,
    scenarios: doc.scenarios,
  }
}
