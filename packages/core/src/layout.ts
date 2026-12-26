import type { ElkExtendedEdge, ElkNode, ElkPort } from 'elkjs'
import ELK from 'elkjs/lib/elk.bundled.js'
import { alignEntryPorts, clearReturnLabels, routeBackEdges } from './back-routes.js'
import { fold, rowLength, simplify } from './fold.js'
import { gridLayout } from './grid.js'
import type { FlatNode, Ir, IrEdge } from './normalize.js'
import { ROW_HEIGHT, tableLayout } from './table.js'

/** The icon is the node; one constant sizes both. */
export const ICON_SIZE = 64
/** Space under each icon for its label. */
export const LABEL_BAND = 22
/** Extra space each additional label line takes. */
export const LINE_HEIGHT = 14
/** An address sits above the mark, smaller and muted, so it reads apart from the name. */
export const DOMAIN_SIZE = 11
export const DOMAIN_BAND = 16

/** GCP draws a service as a card: mark on the left, name beside it. */
export const CARD_ICON = 28
export const CARD_PADDING = 12
export const CARD_HEIGHT = 52
/** A node with no icon is a labelled box instead — third parties and self-hosted parts. */
export const BOX_HEIGHT = 40
export const BOX_PADDING = 14
export const GROUP_HEADER = 30
/** Left inset of a group's label, and its font size. */
export const GROUP_LABEL_INSET = 16
export const GROUP_LABEL_SIZE = 13
/** A group may carry its own icon in the header, beside the label. */
export const GROUP_ICON = 18
/** A diagram's own name, drawn above the graph. */
export const TITLE_SIZE = 18
export const TITLE_BAND = 44
/** Radius of a status mark, on a node, an edge or a legend row alike. */
export const STATUS_BADGE = 8
/** Space under the graph for the status legend. Taken only by a diagram that carries statuses. */
export const LEGEND_BAND = 36
export const LEGEND_SIZE = 12
/** The count a group header carries under `rollup`. */
export const ROLLUP_SIZE = 11
/** Layout and render must use the same sizes. */
export const NODE_LABEL_SIZE = 12
export const EDGE_LABEL_SIZE = 11

/** Estimate — core has no font engine. CJK glyphs are full-width. */
const CJK = /[ᄀ-ᇿ⺀-鿿가-힯豈-﫿＀-￯]/
function lineWidth(text: string, fontSize: number): number {
  let width = 0
  for (const character of text) width += (CJK.test(character) ? 1.03 : 0.53) * fontSize
  // Whole pixels keep float noise out of the rendered dimensions.
  return Math.ceil(width)
}

/** A label may hold several lines; the widest one decides the space it needs. */
export function labelWidth(text: string, fontSize: number): number {
  return Math.max(...text.split('\n').map((line) => lineWidth(line, fontSize)))
}

export function labelLines(text: string): string[] {
  return text.split('\n')
}

export function rollupText(rollup: { done: number; total: number }): string {
  return `${rollup.done}/${rollup.total} done`
}

/** The right end of a group header: its own status mark, and the rollup count before it. */
export function headerTail(node: FlatNode): number {
  const count = node.rollup ? labelWidth(rollupText(node.rollup), ROLLUP_SIZE) + 16 : 0
  const mark = node.status ? STATUS_BADGE * 2 + 8 : 0
  return count + mark
}

const elk = new ELK()

/** A wide group laid out and folded on its own, and where each edge crosses its border. */
interface Arranged {
  node: ElkNode
  ports: Map<string, Point>
}

/** Runs ELK over the flat IR. Group nesting becomes ELK compound nodes. */
export async function layout(ir: Ir): Promise<ElkNode> {
  if (ir.grid) return gridLayout(ir)
  if (ir.diagram === 'sequence') return sequenceLayout(ir)
  const childrenOf = new Map<string | null, typeof ir.nodes>()
  for (const node of ir.nodes) {
    const list = childrenOf.get(node.parent) ?? []
    list.push(node)
    childrenOf.set(node.parent, list)
  }
  const byId = new Map(ir.nodes.map((node) => [node.id, node]))
  const local = new Set(
    ir.nodes.filter((node) => node.isGroup && node.entry).map((node) => node.id),
  )
  for (const edge of ir.edges) {
    const parent = byId.get(edge.from)?.parent
    if (edge.layout === 'back' && parent) local.add(parent)
  }
  const backRoutes = (root: ElkNode, parent: string | null, direction: 'RIGHT' | 'DOWN') =>
    routeBackEdges(
      root,
      ir,
      parent,
      direction,
      (label) => labelWidth(label, EDGE_LABEL_SIZE),
      EDGE_LABEL_SIZE + 4,
    )

  const custom = new Set(
    ir.nodes
      .filter((node) => node.isGroup && (node.direction || node.ports?.length))
      .map((node) => node.id),
  )
  const directionOf = (id: string | null): 'RIGHT' | 'DOWN' => {
    for (let cursor = id; cursor !== null; cursor = byId.get(cursor)?.parent ?? null) {
      const direction = byId.get(cursor)?.direction
      if (direction) return direction
    }
    return ir.direction
  }
  const namedPort = (group: string, port: string) => `${group}>port:${port}`

  // ELK reports edge coordinates relative to the node the edge is declared on.
  const parentOf = new Map(ir.nodes.map((node) => [node.id, node.parent]))
  const containersOf = (id: string): (string | null)[] => {
    const chain: (string | null)[] = []
    for (let cursor = parentOf.get(id) ?? null; cursor; cursor = parentOf.get(cursor) ?? null) {
      chain.push(cursor)
    }
    chain.push(null)
    return chain
  }

  // ELK places a label only when given its dimensions.
  const labelsOf = (edge: IrEdge) =>
    edge.label
      ? [
          {
            text: edge.label,
            width: labelWidth(edge.label, EDGE_LABEL_SIZE),
            height: EDGE_LABEL_SIZE + 4,
          },
        ]
      : []

  const columnPorts = new Map<string, ElkPort[]>()
  function endpoint(id: string, column: string | undefined, side: 'EAST' | 'WEST') {
    const node = byId.get(id)
    if (!column || !node?.columns) return id
    const ref = id + '>' + side + ':' + node.columns.findIndex((c) => c.name === column)
    const ports = columnPorts.get(id) ?? []
    if (!ports.some((port) => port.id === ref)) {
      const table = tableLayout(node, node.columns)
      const row = node.columns.findIndex((c) => c.name === column)
      ports.push({
        id: ref,
        x: side === 'EAST' ? table.width : 0,
        y: table.headerHeight + (row + 0.5) * ROW_HEIGHT,
        width: 0,
        height: 0,
        layoutOptions: { 'elk.port.side': side },
      })
      columnPorts.set(id, ports)
    }
    return ref
  }
  const edgesOf = new Map<string | null, ElkExtendedEdge[]>()
  ir.edges.forEach((edge, index) => {
    if (edge.layout === 'back') return
    const enclosing = new Set(containersOf(edge.to))
    const lca = containersOf(edge.from).find((id) => enclosing.has(id)) ?? null
    const list = edgesOf.get(lca) ?? []
    list.push({
      id: `e${index}`,
      sources: [endpoint(edge.from, edge.fromColumn, 'EAST')],
      targets: [endpoint(edge.to, edge.toColumn, 'WEST')],
      labels: labelsOf(edge),
      ...(edge.layout === 'forward'
        ? { layoutOptions: { 'elk.layered.priority.direction': '100' } }
        : {}),
    })
    edgesOf.set(lca, list)
  })

  const groupOptions = (node: FlatNode) => ({
    // A minimum width, not a label: a sized label would take a layout cell and shove
    // the children aside.
    'elk.nodeSize.constraints': 'MINIMUM_SIZE',
    // The height keeps an empty group's box around its own header: with no children
    // to push it open the box collapses under the label and the border crosses it.
    'elk.nodeSize.minimum': `(${
      GROUP_LABEL_INSET * 2 +
      (node.type ? GROUP_ICON + 8 : 0) +
      labelWidth(node.label, GROUP_LABEL_SIZE) +
      headerTail(node)
    },${GROUP_HEADER})`,
    'elk.padding': `[top=${GROUP_HEADER + 16},left=20,bottom=${20 + LABEL_BAND},right=20]`,
  })

  const build = (
    parent: string | null,
    edges = edgesOf,
    boxes = new Map<string, Arranged>(),
  ): ElkNode[] =>
    (childrenOf.get(parent) ?? [])
      .map((node): ElkNode => {
        // A group already folded on its own is a box of fixed size here, and each edge that
        // crosses its border meets it at a fixed point.
        const box = boxes.get(node.id)
        if (box) {
          return {
            id: node.id,
            width: box.node.width ?? 0,
            height: box.node.height ?? 0,
            layoutOptions: { 'elk.portConstraints': 'FIXED_POS' },
            ports: [...box.ports].map(([id, at]) => ({
              id,
              x: at.x,
              y: at.y,
              width: 0,
              height: 0,
            })),
          }
        }
        if (!node.isGroup) {
          if (node.columns || node.table) {
            const { width, height } = tableLayout(node, node.columns ?? [])
            const ports = columnPorts.get(node.id)
            return {
              id: node.id,
              width,
              height,
              ...(ports ? { ports, layoutOptions: { 'elk.portConstraints': 'FIXED_POS' } } : {}),
            }
          }
          if (node.type && node.shape === 'card') {
            const lines = labelLines(node.label)
            return {
              id: node.id,
              width: CARD_PADDING * 3 + CARD_ICON + labelWidth(node.label, NODE_LABEL_SIZE),
              height: Math.max(CARD_HEIGHT, CARD_PADDING * 2 + lines.length * LINE_HEIGHT),
            }
          }
          if (!node.type) {
            const oval = ir.diagram === 'use-case' && node.parent
            const space = oval ? 1.45 : 1
            return {
              id: node.id,
              width: Math.ceil(
                space *
                  Math.max(
                    ICON_SIZE,
                    node.callout ? labelWidth(node.callout, 14) + 40 : 0,
                    labelWidth(node.label, NODE_LABEL_SIZE) + BOX_PADDING * 2,
                  ),
              ),
              height: Math.ceil(
                space *
                  (BOX_HEIGHT +
                    (node.callout ? 34 : 0) +
                    (labelLines(node.label).length - 1) * LINE_HEIGHT),
              ),
            }
          }
          return {
            id: node.id,
            width: Math.max(ICON_SIZE, node.domain ? labelWidth(node.domain, DOMAIN_SIZE) : 0),
            height: ICON_SIZE + (node.domain ? DOMAIN_BAND : 0),
            labels: [
              {
                text: node.label,
                width: labelWidth(node.label, NODE_LABEL_SIZE),
                height: LABEL_BAND + (labelLines(node.label).length - 1) * LINE_HEIGHT,
              },
            ],
            layoutOptions: { 'elk.nodeLabels.placement': '[OUTSIDE, V_BOTTOM, H_CENTER]' },
          }
        }
        return {
          id: node.id,
          labels: [{ text: node.label }],
          layoutOptions: groupOptions(node),
          children: build(node.id, edges, boxes),
          edges: edges.get(node.id) ?? [],
        }
      })
      .map((node) => {
        const entry = parent === null ? ir.entry : byId.get(parent)?.entry
        return node.id === entry
          ? {
              ...node,
              layoutOptions: {
                ...node.layoutOptions,
                'elk.layered.layering.layerConstraint': 'FIRST',
              },
            }
          : node
      })

  const rootOptions = {
    'elk.algorithm': 'layered',
    'elk.direction': ir.direction,
    // A fold follows the layout's order, so the edge ELK turns around to break a cycle has to
    // be the one written against the file's order rather than a link of the chain.
    ...(ir.edges.some((edge) => edge.layout === 'forward')
      ? { 'elk.layered.cycleBreaking.strategy': 'GREEDY' }
      : ir.wrap
        ? { 'elk.layered.cycleBreaking.strategy': 'GREEDY_MODEL_ORDER' }
        : {}),
    'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
    'elk.edgeRouting': 'ORTHOGONAL',
    'elk.spacing.nodeNode': '48',
    'elk.layered.spacing.nodeNodeBetweenLayers': '72',
    'elk.spacing.edgeNode': '24',
    'elk.edgeLabels.placement': 'CENTER',
    'elk.spacing.edgeLabel': '6',
    'elk.padding': '[top=24,left=24,bottom=24,right=24]',
  }

  const root = await elk.layout({
    id: 'root',
    layoutOptions: rootOptions,
    children: build(null),
    edges: edgesOf.get(null) ?? [],
  })
  if (!ir.wrap && custom.size === 0 && local.size === 0) {
    reconnect(root)
    backRoutes(root, null, ir.direction)
    clearReturnLabels(root, ir, null, ir.direction)
    clearLabels(root)
    clearTitles(root, byId)
    return root
  }

  // A group longer than a row of the folded picture would take a row to itself and still run
  // past the rest, so it is folded inside first, to that row's length.
  const length = rowLength(root, ir.direction)
  const wide = new Set<string>([...custom, ...local])
  const measure = (node: ElkNode) => {
    for (const child of node.children ?? []) {
      const along = ir.direction === 'RIGHT' ? child.width : child.height
      if (byId.get(child.id)?.isGroup && (along ?? 0) > length) wide.add(child.id)
      measure(child)
    }
  }
  if (ir.wrap) measure(root)
  if (wide.size === 0) {
    fold(root, ir.direction)
    reconnect(root)
    backRoutes(root, null, ir.direction)
    clearReturnLabels(root, ir, null, ir.direction)
    clearLabels(root)
    clearTitles(root, byId)
    return root
  }

  const within = (id: string, container: string | null) =>
    container === null || containersOf(id).includes(container)
  // The outermost wide group under `container` that holds `id`, or is it.
  const boxOf = (id: string, container: string | null): string | undefined => {
    let found: string | undefined
    for (const cursor of [id, ...containersOf(id)]) {
      if (cursor === container || cursor === null) break
      if (wide.has(cursor)) found = cursor
    }
    return found
  }
  // An edge crosses a group's border at most once, so the pair names the crossing; `>` is not
  // an id character, so the name cannot collide with a node.
  const portName = (group: string, index: number) => `${group}>${index}`

  /** Lays out what `container` holds, with every wide group under it already folded. */
  const place = async (container: string | null): Promise<ElkNode> => {
    const boxes = new Map<string, Arranged>()
    for (const id of wide) {
      if (id !== container && within(id, container) && boxOf(id, container) === id) {
        boxes.set(id, await arrange(id))
      }
    }

    const edges = new Map<string | null, ElkExtendedEdge[]>()
    const direction = directionOf(container)
    const sides =
      direction === 'RIGHT' ? { in: 'WEST', out: 'EAST' } : { in: 'NORTH', out: 'SOUTH' }
    const declared = container ? (byId.get(container)?.ports ?? []) : []
    const ports: ElkPort[] = declared.map((port) => ({
      id: namedPort(container as string, port.id),
      layoutOptions: { 'elk.port.side': port.side },
    }))
    ir.edges.forEach((edge, index) => {
      if (edge.layout === 'back') return
      const ends = (['from', 'to'] as const).map((end) => {
        const id = edge[end]
        const port = edge[end === 'from' ? 'fromPort' : 'toPort']
        const ref = port
          ? namedPort(id, port)
          : end === 'from'
            ? endpoint(id, edge.fromColumn, 'EAST')
            : endpoint(id, edge.toColumn, 'WEST')
        if (container !== null && (id === container || !within(id, container))) {
          return {
            ref: id === container && port ? ref : portName(container, index),
            owner: id,
            outside: true,
            box: undefined,
          }
        }
        const box = boxOf(id, container)
        if (box && box !== id) {
          return { ref: portName(box, index), owner: box, outside: false, box }
        }
        return { ref, owner: id, outside: false, box }
      })
      const [from, to] = ends as [(typeof ends)[number], (typeof ends)[number]]
      if (from.outside && to.outside) return
      if (from.box && from.box === to.box) return
      let lca: string | null = container
      if (!from.outside && !to.outside) {
        const enclosing = new Set(containersOf(to.owner))
        lca = containersOf(from.owner).find((id) => enclosing.has(id)) ?? null
        const inside = lca === container || (lca !== null && within(lca, container))
        if (!inside) lca = container
      }
      if (from.outside && !ports.some((port) => port.id === from.ref))
        ports.push({ id: from.ref, layoutOptions: { 'elk.port.side': sides.in } })
      if (to.outside && !ports.some((port) => port.id === to.ref))
        ports.push({ id: to.ref, layoutOptions: { 'elk.port.side': sides.out } })
      const list = edges.get(lca) ?? []
      list.push({
        id: `e${index}`,
        sources: [from.ref],
        targets: [to.ref],
        ...(edge.layout === 'forward'
          ? { layoutOptions: { 'elk.layered.priority.direction': '100' } }
          : {}),
        // Only the part of an edge drawn outside every border it crosses carries the label.
        labels:
          (from.outside && from.owner !== container) || (to.outside && to.owner !== container)
            ? []
            : labelsOf(edge),
      })
      edges.set(lca, list)
    })

    const children = build(container, edges, boxes)
    const group = container === null ? undefined : (byId.get(container) as FlatNode)
    const laid = await elk.layout({
      id: 'root',
      layoutOptions: { ...rootOptions, 'elk.direction': direction },
      // ELK will not lay out a graph whose own border carries ports, so a group laid out on
      // its own sits alone inside an empty root.
      children: group
        ? [
            {
              id: group.id,
              labels: [{ text: group.label }],
              layoutOptions: { ...groupOptions(group), 'elk.portConstraints': 'FIXED_SIDE' },
              ports: ports.map((port) => ({ ...port, width: 0, height: 0 })),
              children,
              edges: edges.get(group.id) ?? [],
            },
          ]
        : children,
      edges: edges.get(null) ?? [],
    })
    stitch(laid, boxes)
    return laid
  }

  /** Joins each edge cut at a box border to the part drawn inside it, then fills each box. */
  const stitch = (laid: ElkNode, boxes: Map<string, Arranged>) => {
    const origin = new Map<string, Point>()
    const holders: { node: ElkNode; at: Point }[] = []
    const walk = (node: ElkNode, at: Point) => {
      origin.set(node.id, at)
      holders.push({ node, at })
      for (const child of node.children ?? []) {
        walk(child, { x: at.x + (child.x ?? 0), y: at.y + (child.y ?? 0) })
      }
    }
    walk(laid, { x: 0, y: 0 })

    for (const { node, at } of holders) {
      for (const edge of (node.edges ?? []) as ElkExtendedEdge[]) {
        const section = edge.sections?.[0]
        const source = ir.edges[Number(edge.id.slice(1))]
        if (!section || !source) continue
        let points = [section.startPoint, ...(section.bendPoints ?? []), section.endPoint]
        const join = (ref: string | undefined, head: boolean) => {
          const box = ref?.split('>')[0]
          const inner = box ? boxes.get(box) : undefined
          const offset = box ? origin.get(box) : undefined
          if (!box || !inner || !offset || box === ref) return false
          const list = (inner.node.edges ?? []) as ElkExtendedEdge[]
          const found = list.findIndex((other) => other.id === edge.id)
          const part = list[found]?.sections?.[0]
          if (!part) return false
          list.splice(found, 1)
          const moved = [part.startPoint, ...(part.bendPoints ?? []), part.endPoint].map((p) => ({
            x: p.x + offset.x - at.x,
            y: p.y + offset.y - at.y,
          }))
          points = head ? [...moved, ...points] : [...points, ...moved]
          return true
        }
        if (join(edge.sources[0], true)) edge.sources = [source.from]
        if (join(edge.targets[0], false)) edge.targets = [source.to]
        const clean = simplify(points)
        edge.sections = [
          {
            id: section.id,
            startPoint: clean[0] as Point,
            endPoint: clean[clean.length - 1] as Point,
            bendPoints: clean.slice(1, -1),
          },
        ]
      }
    }

    for (const { node } of holders) {
      const inner = boxes.get(node.id)
      if (!inner) continue
      node.children = inner.node.children
      node.edges = inner.node.edges
      node.labels = inner.node.labels
      node.ports = inner.node.ports
      node.layoutOptions = undefined
    }
  }

  /** A wide group folded on its own to a row's length, with its border crossings fixed. */
  const arrange = async (id: string): Promise<Arranged> => {
    const laid = await place(id)
    const direction = directionOf(id)
    if (ir.wrap && !custom.has(id)) fold(laid, direction, length, custom)
    const node = laid.children?.[0] as ElkNode
    backRoutes(node, id, direction)
    alignEntryPorts(node, ir, id)
    clearReturnLabels(node, ir, id, direction)
    const ports = new Map<string, Point>()
    for (const port of node.ports ?? []) {
      if (port.id.includes('>port:')) ports.set(port.id, { x: port.x ?? 0, y: port.y ?? 0 })
    }
    // The fold moves where an edge meets the border; each goes back out to the border itself.
    for (const edge of (node.edges ?? []) as ElkExtendedEdge[]) {
      const section = edge.sections?.[0]
      if (!section) continue
      const inbound = edge.sources[0]
      const outbound = edge.targets[0]
      if (inbound?.startsWith(`${id}>`)) {
        if (inbound?.includes('>port:')) continue
        if (direction === 'RIGHT') section.startPoint.x = 0
        else section.startPoint.y = 0
        ports.set(inbound, { ...section.startPoint })
      }
      if (outbound?.startsWith(`${id}>`)) {
        if (outbound?.includes('>port:')) continue
        if (direction === 'RIGHT') section.endPoint.x = node.width ?? 0
        else section.endPoint.y = node.height ?? 0
        ports.set(outbound, { ...section.endPoint })
      }
    }
    return { node, ports }
  }

  const folded = await place(null)
  if (ir.wrap) fold(folded, ir.direction, undefined, custom)
  reconnect(folded)
  backRoutes(folded, null, ir.direction)
  clearReturnLabels(folded, ir, null, ir.direction)
  clearLabels(folded)
  clearTitles(folded, byId)
  return folded
}

interface Point {
  x: number
  y: number
}

interface Box {
  x: number
  y: number
  w: number
  h: number
}

/** ELK lands an endpoint on the border, so a whole pixel of slack is enough. */
const ON_BOX = 1

function onBox(point: Point, box: Box): boolean {
  return (
    point.x >= box.x - ON_BOX &&
    point.x <= box.x + box.w + ON_BOX &&
    point.y >= box.y - ON_BOX &&
    point.y <= box.y + box.h + ON_BOX
  )
}

/** Orthogonal route between two boxes, leaving and entering on the sides that face. */
function route(
  from: Box,
  to: Box,
): { startPoint: Point; endPoint: Point; bendPoints: [Point, Point] } {
  if (to.x >= from.x + from.w || to.x + to.w <= from.x) {
    const rightwards = to.x >= from.x + from.w
    const startPoint = { x: rightwards ? from.x + from.w : from.x, y: from.y + from.h / 2 }
    const endPoint = { x: rightwards ? to.x : to.x + to.w, y: to.y + to.h / 2 }
    const mid = (startPoint.x + endPoint.x) / 2
    return {
      startPoint,
      endPoint,
      bendPoints: [
        { x: mid, y: startPoint.y },
        { x: mid, y: endPoint.y },
      ],
    }
  }
  // The boxes share a column, so the run has to be vertical.
  const downwards = to.y >= from.y
  const startPoint = { x: from.x + from.w / 2, y: downwards ? from.y + from.h : from.y }
  const endPoint = { x: to.x + to.w / 2, y: downwards ? to.y : to.y + to.h }
  const mid = (startPoint.y + endPoint.y) / 2
  return {
    startPoint,
    endPoint,
    bendPoints: [
      { x: startPoint.x, y: mid },
      { x: endPoint.x, y: mid },
    ],
  }
}

/**
 * Wrapping can route an edge to a point that lies on no node: the arrowhead then claims a
 * connection and shows nowhere, which reads worse than a long detour because nothing on
 * the page says where the edge went. Any such edge is redrawn between the two boxes it
 * actually joins — a plainer line than ELK's, but one that lands.
 */
function reconnect(root: ElkNode): void {
  const boxes = new Map<string, Box>()
  const measure = (node: ElkNode, ox = 0, oy = 0) => {
    for (const child of node.children ?? []) {
      const x = ox + (child.x ?? 0)
      const y = oy + (child.y ?? 0)
      boxes.set(child.id, { x, y, w: child.width ?? 0, h: child.height ?? 0 })
      measure(child, x, y)
    }
  }
  measure(root)

  const walk = (node: ElkNode, ox = 0, oy = 0) => {
    for (const edge of (node.edges ?? []) as ElkExtendedEdge[]) {
      const [from, to] = [edge.sources[0], edge.targets[0]]
      if (!from || !to) continue
      const source = boxes.get(from)
      const target = boxes.get(to)
      if (!source || !target) continue
      // ELK reports edge coordinates relative to the node the edge is declared on.
      const local = (box: Box): Box => ({ x: box.x - ox, y: box.y - oy, w: box.w, h: box.h })
      const sourceBox = local(source)
      const targetBox = local(target)
      for (const section of edge.sections ?? []) {
        if (onBox(section.startPoint, sourceBox) && onBox(section.endPoint, targetBox)) continue
        const fixed = route(sourceBox, targetBox)
        section.startPoint = fixed.startPoint
        section.endPoint = fixed.endPoint
        section.bendPoints = fixed.bendPoints
        // The label was placed against the route that missed, so it would sit by itself.
        const label = edge.labels?.[0]
        if (label) {
          const [first, second] = fixed.bendPoints
          label.x = (first.x + second.x) / 2 - (label.width ?? 0) / 2
          label.y = (first.y + second.y) / 2 - (label.height ?? 0) / 2
        }
      }
    }
    for (const child of node.children ?? []) {
      walk(child, ox + (child.x ?? 0), oy + (child.y ?? 0))
    }
  }
  walk(root)
}

/**
 * An icon's label hangs outside its box, under it, so a line meeting the box from below runs
 * through the text. Such an end moves down to the label's foot. Runs after `reconnect`, which
 * would take an end off the box for a miss.
 */
function clearLabels(root: ElkNode): void {
  const bands = new Map<string, Box>()
  const measure = (node: ElkNode, ox = 0, oy = 0) => {
    for (const child of node.children ?? []) {
      const x = ox + (child.x ?? 0)
      const y = oy + (child.y ?? 0)
      // Only an icon's label is sized; a group's carries text alone.
      const label = child.children?.length ? undefined : child.labels?.[0]
      if (label?.height) {
        bands.set(child.id, { x, y: y + (child.height ?? 0), w: child.width ?? 0, h: label.height })
      }
      measure(child, x, y)
    }
  }
  measure(root)

  const walk = (node: ElkNode, ox = 0, oy = 0) => {
    for (const edge of (node.edges ?? []) as ElkExtendedEdge[]) {
      for (const section of edge.sections ?? []) {
        const points = [section.startPoint, ...(section.bendPoints ?? []), section.endPoint]
        const ends = [
          { id: edge.sources[0], end: section.startPoint, next: points[1] },
          { id: edge.targets[0], end: section.endPoint, next: points[points.length - 2] },
        ]
        for (const { id, end, next } of ends) {
          const band = id ? bands.get(id) : undefined
          if (!band || !next) continue
          const bottom = band.y - oy
          // Only a vertical run leaving the bottom that clears the label can be shortened.
          if (Math.abs(end.y - bottom) > ON_BOX || Math.abs(next.x - end.x) > ON_BOX) continue
          if (next.y < bottom + band.h) continue
          end.y = bottom + band.h
        }
      }
    }
    for (const child of node.children ?? []) {
      walk(child, ox + (child.x ?? 0), oy + (child.y ?? 0))
    }
  }
  walk(root)
}

/** Clear space kept between a group's title and a line through its header. */
const TITLE_GAP = 6

/**
 * A line entering a group from above crosses its header wherever the node it runs to sits, so
 * the title moves right past such lines instead, as far as the header's tail allows. The shift
 * is left in the title's `x` for the renderer; a title with nowhere clear to go stays put.
 */
function clearTitles(root: ElkNode, byId: Map<string, FlatNode>): void {
  const runs: { x: number; top: number; bottom: number }[] = []
  const collect = (node: ElkNode, ox = 0, oy = 0) => {
    for (const edge of (node.edges ?? []) as ElkExtendedEdge[]) {
      for (const section of edge.sections ?? []) {
        const points = [section.startPoint, ...(section.bendPoints ?? []), section.endPoint]
        for (let i = 1; i < points.length; i++) {
          const [a, b] = [points[i - 1] as Point, points[i] as Point]
          if (Math.abs(a.x - b.x) > ON_BOX) continue
          runs.push({ x: ox + a.x, top: oy + Math.min(a.y, b.y), bottom: oy + Math.max(a.y, b.y) })
        }
      }
    }
    for (const child of node.children ?? []) {
      collect(child, ox + (child.x ?? 0), oy + (child.y ?? 0))
    }
  }
  collect(root)

  const walk = (node: ElkNode, ox = 0, oy = 0) => {
    for (const child of node.children ?? []) {
      const x = ox + (child.x ?? 0)
      const y = oy + (child.y ?? 0)
      const group = byId.get(child.id)
      const label = child.labels?.[0]
      if (group?.isGroup && label) {
        const title = (group.type ? GROUP_ICON + 8 : 0) + labelWidth(group.label, GROUP_LABEL_SIZE)
        const room = (child.width ?? 0) - GROUP_LABEL_INSET * 2 - headerTail(group) - title
        const crossings = runs
          .filter((run) => run.top < y + GROUP_HEADER && run.bottom > y)
          .map((run) => run.x - x)
        const clear = (shift: number) =>
          crossings.every(
            (at) =>
              at < GROUP_LABEL_INSET + shift - TITLE_GAP ||
              at > GROUP_LABEL_INSET + shift + title + TITLE_GAP,
          )
        const shifts = [0, ...crossings.map((at) => at + TITLE_GAP - GROUP_LABEL_INSET + 1)]
          .filter((shift) => shift >= 0 && shift <= room)
          .sort((a, b) => a - b)
        label.x = shifts.find(clear) ?? 0
      }
      walk(child, x, y)
    }
  }
  walk(root)
}

export interface Detour {
  id: string
  /** An explicitly declared response travelling against its local direction. */
  response: boolean
  from: string
  to: string
  /** Routed length over the direct distance between the same two points. */
  ratio: number
  /** Runs against `direction`. Regrouping does not shorten one of these. */
  backward: boolean
}

/**
 * An edge whose endpoints sit in different groups is declared on their lowest common
 * ancestor, so ELK routes it around every container in between. The bundled examples
 * reach 1.32 when they lay out straight and start at 2.32 when they sprawl.
 */
export const DETOUR_RATIO = 2

export function detours(ir: Ir, root: ElkNode, threshold = DETOUR_RATIO): Detour[] {
  const collect = (node: ElkNode, out: ElkExtendedEdge[] = []): ElkExtendedEdge[] => {
    for (const edge of (node.edges ?? []) as ElkExtendedEdge[]) out.push(edge)
    for (const child of node.children ?? []) collect(child, out)
    return out
  }

  // ELK reports a child relative to its parent, so a comparison across groups needs the sum.
  const centre = new Map<string, { x: number; y: number }>()
  const walk = (node: ElkNode, ox = 0, oy = 0) => {
    for (const child of node.children ?? []) {
      const x = ox + (child.x ?? 0)
      const y = oy + (child.y ?? 0)
      centre.set(child.id, { x: x + (child.width ?? 0) / 2, y: y + (child.height ?? 0) / 2 })
      walk(child, x, y)
    }
  }
  walk(root)

  const runsBackward = (from: string, to: string) => {
    const a = centre.get(from)
    const b = centre.get(to)
    if (!a || !b) return false
    const byId = new Map(ir.nodes.map((node) => [node.id, node]))
    const parents = (id: string) => {
      const out: string[] = byId.get(id)?.isGroup ? [id] : []
      for (let cursor = byId.get(id)?.parent; cursor; cursor = byId.get(cursor)?.parent)
        out.push(cursor)
      return out
    }
    const targetParents = new Set(parents(to))
    const common = parents(from).filter((id) => targetParents.has(id))
    const direction = common.map((id) => byId.get(id)?.direction).find(Boolean) ?? ir.direction
    return direction === 'RIGHT' ? b.x < a.x : b.y < a.y
  }

  const found: Detour[] = []
  for (const edge of collect(root)) {
    const source = ir.edges[Number(edge.id.slice(1))]
    if (!source) continue
    // A sequence self-call deliberately returns to its own lifeline.
    if (ir.diagram === 'sequence' && source.from === source.to) continue
    for (const section of edge.sections ?? []) {
      let routed = 0
      let previous = section.startPoint
      for (const point of [...(section.bendPoints ?? []), section.endPoint]) {
        routed += Math.abs(point.x - previous.x) + Math.abs(point.y - previous.y)
        previous = point
      }
      const direct =
        Math.abs(section.endPoint.x - section.startPoint.x) +
        Math.abs(section.endPoint.y - section.startPoint.y)
      // A near-zero direct distance says the endpoints overlap, not that the route is bad.
      if (direct < 1) continue
      const ratio = routed / direct
      if (ratio >= threshold) {
        const backward = runsBackward(source.from, source.to)
        found.push({
          id: source.id,
          response: source.role === 'response' && backward,
          from: source.from,
          to: source.to,
          ratio,
          backward,
        })
      }
    }
  }
  return found.sort((a, b) => b.ratio - a.ratio)
}

function sequenceLayout(ir: Ir): ElkNode {
  const box = ir.nodes.reduce(
    (width, node) => Math.max(width, labelWidth(node.label, NODE_LABEL_SIZE) + 48),
    120,
  )
  const pitch = ir.edges.reduce(
    (gap, edge) => Math.max(gap, labelWidth(edge.label ?? '', EDGE_LABEL_SIZE) + 64),
    box + 44,
  )
  const positions = new Map<string, number>()
  const children = ir.nodes.map(({ id }, i) => {
    const x = 24 + i * pitch
    positions.set(id, x + box / 2)
    return { id, x, y: 16, width: box, height: BOX_HEIGHT }
  })
  let cursor = 110
  let right = 48 + box + Math.max(0, children.length - 1) * pitch
  const edges = ir.edges.map(({ from, to, label, fragments = [] }, i) => {
    const a = positions.get(from) ?? 0
    const b = positions.get(to) ?? 0
    const previous = ir.edges[i - 1]?.fragments ?? []
    const changed = fragments.findIndex(
      (frame, d) => frame.kind !== previous[d]?.kind || frame.condition !== previous[d]?.condition,
    )
    if (changed >= 0) cursor += 42 * (fragments.length - changed)
    for (const frame of fragments) right = Math.max(right, labelWidth(frame.condition, 14) + 210)
    const self = from === to
    const y = cursor
    cursor += self ? 90 : 60
    const width = labelWidth(label ?? '', EDGE_LABEL_SIZE)
    if (self) right = Math.max(right, a + width + 64, a + 100)
    return {
      id: 'e' + i,
      sources: [from],
      targets: [to],
      sections: [
        {
          id: 's' + i,
          startPoint: { x: a, y },
          ...(self
            ? {
                bendPoints: [
                  { x: a + 52, y },
                  { x: a + 52, y: y + 28 },
                ],
              }
            : {}),
          endPoint: { x: b, y: self ? y + 28 : y },
        },
      ],
      labels: label
        ? [
            {
              text: label,
              x: self ? a + 12 : a + (Math.sign(b - a) * pitch) / 2 - width / 2,
              y: y - EDGE_LABEL_SIZE - 10,
              width,
              height: EDGE_LABEL_SIZE + 4,
            },
          ]
        : [],
    }
  })
  return {
    id: 'root',
    width: right,
    height: cursor - 14,
    children,
    edges,
  }
}
