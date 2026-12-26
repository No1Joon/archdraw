import type { ElkExtendedEdge, ElkNode } from 'elkjs'
import { gridMetrics } from './grid.js'
import type { IconResolver } from './icons.js'
import {
  CARD_ICON,
  CARD_PADDING,
  DOMAIN_BAND,
  DOMAIN_SIZE,
  EDGE_LABEL_SIZE,
  GROUP_HEADER,
  GROUP_ICON,
  GROUP_LABEL_INSET,
  GROUP_LABEL_SIZE,
  LABEL_BAND,
  LEGEND_BAND,
  LEGEND_SIZE,
  LINE_HEIGHT,
  labelLines,
  labelWidth,
  NODE_LABEL_SIZE,
  ROLLUP_SIZE,
  rollupText,
  STATUS_BADGE,
  TITLE_BAND,
  TITLE_SIZE,
} from './layout.js'
import type { FlatNode, Ir } from './normalize.js'
import type { Edge, Status, TableColumn } from './schema.js'
import { TABLE_ICON, TABLE_INSET, tableLayout } from './table.js'

export interface Theme {
  background: string
  groupStroke: string
  groupFill: string
  boxFill: string
  boxStroke: string
  text: string
  mutedText: string
  edge: string
  /** The travelling dashes in an animated render. Falls back to colours that read on both grounds. */
  flow?: string
  /** Traffic arriving from outside the system, and traffic leaving it. */
  flowIn?: string
  flowOut?: string
  /** How much of a node or an edge is built. Falls back to colours that read on both grounds. */
  statusPlanned?: string
  statusInProgress?: string
  statusBlocked?: string
  statusDone?: string
  statusDeployed?: string
  fontFamily: string
}

export const defaultTheme: Theme = {
  background: '#ffffff',
  groupStroke: '#8c9bab',
  groupFill: '#f6f8fa',
  boxFill: '#ffffff',
  boxStroke: '#c7ced6',
  text: '#12181f',
  mutedText: '#5b6675',
  edge: '#5b6675',
  flow: '#1f6feb',
  flowIn: '#1a7f37',
  flowOut: '#bc4c00',
  statusPlanned: '#8c959f',
  statusInProgress: '#9a6700',
  statusBlocked: '#cf222e',
  statusDone: '#1a7f37',
  statusDeployed: '#0969da',
  // resvg resolves only the first family. Noto ships under both names.
  fontFamily: "'Noto Sans KR', 'Noto Sans CJK KR', ui-sans-serif, -apple-system, sans-serif",
}

/** The same palette read against a dark page, so a diagram is not a white slab in dark mode. */
export const darkTheme: Theme = {
  background: '#0d1117',
  groupStroke: '#6b7683',
  groupFill: '#161b22',
  boxFill: '#161b22',
  boxStroke: '#30363d',
  text: '#e6edf3',
  mutedText: '#9198a1',
  edge: '#9198a1',
  flow: '#58a6ff',
  flowIn: '#3fb950',
  flowOut: '#db6d28',
  statusPlanned: '#8b949e',
  statusInProgress: '#d29922',
  statusBlocked: '#f85149',
  statusDone: '#3fb950',
  statusDeployed: '#58a6ff',
  fontFamily: defaultTheme.fontFamily,
}

/** Used when a caller's own theme predates the flow colours. */
const FLOW = { flow: '#1f6feb', flowIn: '#1a7f37', flowOut: '#bc4c00' }

/** The three flows, in the order a legend reads them. */
export const FLOW_KEYS = [
  ['flowIn', 'from outside'],
  ['flow', 'inside'],
  ['flowOut', 'to outside'],
] as const satisfies readonly (readonly [keyof Theme, string])[]

/**
 * Which side of the boundary the traffic crosses. An edge with both ends on the same side —
 * two internal services, or two things that are both outside — stays the plain colour.
 */
export function flowColour(theme: Theme, from?: FlatNode, to?: FlatNode): string {
  if (from?.external && !to?.external) return theme.flowIn ?? FLOW.flowIn
  if (!from?.external && to?.external) return theme.flowOut ?? FLOW.flowOut
  return theme.flow ?? FLOW.flow
}

/** Used when a caller's own theme predates the status colours. */
const STATUS = {
  planned: '#8c959f',
  in_progress: '#9a6700',
  blocked: '#cf222e',
  done: '#1a7f37',
  deployed: '#0969da',
} as const satisfies Record<Status, string>

/** The states in the order a legend reads them: not started, moving, stuck, written, running. */
export const STATUS_KEYS = [
  ['planned', 'planned'],
  ['in_progress', 'in progress'],
  ['blocked', 'blocked'],
  ['done', 'done'],
  ['deployed', 'deployed'],
] as const satisfies readonly (readonly [Status, string])[]

const STATUS_THEME_KEY = {
  planned: 'statusPlanned',
  in_progress: 'statusInProgress',
  blocked: 'statusBlocked',
  done: 'statusDone',
  deployed: 'statusDeployed',
} as const satisfies Record<Status, keyof Theme>

export function statusColour(theme: Theme, status: Status): string {
  return theme[STATUS_THEME_KEY[status]] ?? STATUS[status]
}

/** The states that say a connection is not built yet; the others draw as the plain line. */
const MARKED: readonly Status[] = ['planned', 'in_progress', 'blocked']

function unbuilt(status?: Status): status is Status {
  return status !== undefined && MARKED.includes(status)
}

/**
 * A line that is already there is just a line; one that is not says so in its own colour, so a
 * planned connection does not read as built in a picture printed without its legend.
 */
function edgeColour(theme: Theme, status?: Status): string {
  return unbuilt(status) ? statusColour(theme, status) : theme.edge
}

/** An arrowhead has to match the line it ends, so a coloured edge needs a marker of its own. */
function markerId(status?: Status, port = false): string {
  return `${unbuilt(status) ? `archdraw-arrow-${status}` : 'archdraw-arrow'}${port ? '-port' : ''}`
}

/** Motion claims traffic, so a connection that is not built stays still unless the file says otherwise. */
function animates(meta?: Edge): boolean {
  if (meta?.animation) return meta.animation === 'flow'
  return meta?.status !== 'planned' && meta?.status !== 'blocked'
}

const LEGEND_GAP = 20

function legendWidth(statuses: readonly (readonly [Status, string])[]): number {
  return statuses.reduce(
    (sum, [, text]) => sum + STATUS_BADGE * 2 + 6 + labelWidth(text, LEGEND_SIZE) + LEGEND_GAP,
    -LEGEND_GAP,
  )
}

/** Distance travelled in one flow cycle, in SVG units. */
export const FLOW_PERIOD = 30
export const FLOW_DURATION = 1200

/** Sparse dots preserve the solid or dashed line underneath them. */
function flowCss(offset?: number): string {
  return [
    '.archdraw-flow{stroke-width:4;stroke-linecap:round;stroke-dasharray:2 28;',
    offset === undefined
      ? `animation:archdraw-flow ${FLOW_DURATION / 1000}s linear infinite}` +
        `@keyframes archdraw-flow{to{stroke-dashoffset:-${FLOW_PERIOD}}}` +
        '@media (prefers-reduced-motion:reduce){.archdraw-flow{animation:none;opacity:0}}'
      : `stroke-dashoffset:${offset}}`,
  ].join('')
}

/** Absent from the scene reads as faded; failed in it reads as drained of colour. */
function sceneCss(): string {
  return [
    '.archdraw-off{opacity:.12}',
    '.archdraw-off .archdraw-flow{animation:none;opacity:0}',
    '.archdraw-down{filter:grayscale(1);opacity:.45}',
  ].join('')
}

/** Static exports use the same effective visibility as the HTML scene selector. */
function scenarioCss(ir: Ir, scenario: string): string {
  const byId = new Map(ir.nodes.map((node) => [node.id, node]))
  const active = (id: string): boolean => {
    const node = byId.get(id)
    return (
      !!node &&
      (!node.when || node.when.includes(scenario) || !!node.down?.includes(scenario)) &&
      (node.parent === null || active(node.parent))
    )
  }
  const rules: string[] = []
  for (const node of ir.nodes) {
    const selector = `[data-node-id="${node.id}"]`
    if (!active(node.id))
      rules.push(`${selector}{opacity:.12}${selector} .archdraw-flow{animation:none;opacity:0}`)
    else if (node.down?.includes(scenario))
      rules.push(`${selector}{filter:grayscale(1);opacity:.45}`)
  }
  for (const edge of ir.edges) {
    if ((!edge.when || edge.when.includes(scenario)) && active(edge.from) && active(edge.to))
      continue
    const id = edge.id
    rules.push(
      `[data-edge-id="${id}"]{opacity:.12}[data-edge-id="${id}"] .archdraw-flow{animation:none;opacity:0}`,
    )
  }
  return rules.join('')
}

export interface DiagramProps {
  root: ElkNode
  ir: Ir
  icons: IconResolver
  theme?: Theme
  /** Draw travelling dashes along every edge. Off by default: a still SVG must stay byte-identical. */
  flow?: boolean
  /** A fixed position within the flow cycle for raster animation frames. */
  flowOffset?: number
  scenario?: string
}

export function Diagram({
  root,
  ir,
  icons,
  theme = defaultTheme,
  flow,
  flowOffset,
  scenario,
}: DiagramProps) {
  const byId = new Map(ir.nodes.map((node) => [node.id, node]))
  // Only the page can hold a state, so the marks ride with the animation and never reach a
  // still SVG — that one shows every element, whatever the diagram says about scenes.
  const scenes = flow === true && ir.scenarios.length > 0
  // Only what the diagram actually uses: a legend naming states nothing is in explains nothing.
  const statuses = STATUS_KEYS.filter(
    ([status]) =>
      ir.nodes.some((node) => node.status === status) ||
      ir.edges.some((edge) => edge.status === status),
  )
  const arrows = MARKED.filter((status) => ir.edges.some((edge) => edge.status === status))
  // The title sits above the graph rather than inside it, so ELK's box is left untouched.
  const band = (ir.title ? TITLE_BAND : 0) + (ir.subtitle ? 28 : 0)
  const keys = ir.colorKey ?? []
  const foot = [
    ...keys.map((k) => k.label),
    ...(ir.legend ?? []),
    ...ir.edges.flatMap((e) => (e.note ? [(e.step ?? e.id) + '   ' + e.note] : [])),
  ]
  const footerWidth = foot.reduce((w, t) => Math.max(w, labelWidth(t, 15) + 68), 0)
  const width = Math.max(
    root.width ?? 0,
    footerWidth,
    ir.subtitle ? labelWidth(ir.subtitle, 16) + 48 : 0,
    ir.title ? labelWidth(ir.title, TITLE_SIZE) + 48 : 0,
    statuses.length ? legendWidth(statuses) + 48 : 0,
  )
  const height = (root.height ?? 0) + band + foot.length * 28 + (statuses.length ? LEGEND_BAND : 0)

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={ir.title ?? 'architecture diagram'}
      style={{ fontFamily: theme.fontFamily }}
    >
      <title>{ir.title ?? 'architecture diagram'}</title>
      {flow ? <style>{flowCss(flowOffset)}</style> : null}
      {scenes || scenario ? <style>{sceneCss()}</style> : null}
      {scenario ? <style>{scenarioCss(ir, scenario)}</style> : null}
      <defs>
        <Arrow id="archdraw-arrow" fill={theme.edge} />
        {ir.edges.map((e, i) =>
          e.color && !e.cardinality ? (
            <Arrow
              key={e.id}
              id={'archdraw-color-' + i}
              fill={e.color}
              port={!!e.toPort && !!(ir.entry || byId.get(e.to)?.entry)}
            />
          ) : null,
        )}
        {arrows.map((status) => (
          <Arrow key={status} id={markerId(status)} fill={statusColour(theme, status)} />
        ))}
        {ir.edges.some((edge) => edge.toPort && (ir.entry || byId.get(edge.to)?.entry)) ? (
          <>
            <Arrow id="archdraw-arrow-port" fill={theme.edge} port />
            {arrows.map((status) => (
              <Arrow
                key={`${status}-port`}
                id={markerId(status, true)}
                fill={statusColour(theme, status)}
                port
              />
            ))}
          </>
        ) : null}
      </defs>
      <rect width={width} height={height} fill={theme.background} />
      {ir.title ? (
        <text x={24} y={TITLE_SIZE + 14} fill={theme.text} fontSize={TITLE_SIZE} fontWeight={600}>
          {ir.title}
        </text>
      ) : null}
      {ir.subtitle ? (
        <text x={24} y={band - 9} fontSize={16} fill={theme.mutedText}>
          {ir.subtitle}
        </text>
      ) : null}
      {keys.map((k, i) => (
        <rect
          key={k.label + i}
          x={24}
          y={height - (foot.length - i) * 28 + 5}
          width={13}
          height={13}
          rx={3}
          fill={k.color}
        />
      ))}
      {foot.map((line, i) => (
        <text
          key={String(i) + line}
          x={keys[i] ? 46 : 24}
          y={height - (foot.length - i) * 28 + 17}
          fontSize={15}
          fill={theme.text}
        >
          {line}
        </text>
      ))}
      <g transform={`translate(0, ${band})`}>
        {ir.diagram === 'sequence'
          ? root.children?.map((node) => {
              const x = (node.x ?? 0) + (node.width ?? 0) / 2
              return (
                <line
                  key={node.id}
                  x1={x}
                  x2={x}
                  y1={(node.y ?? 0) + (node.height ?? 0)}
                  y2={(root.height ?? 0) - 12}
                  stroke={theme.groupStroke}
                  strokeDasharray="4 5"
                />
              )
            })
          : null}
        {ir.diagram === 'sequence'
          ? ir.edges.flatMap((edge, i) =>
              (edge.fragments ?? []).map((fragment, d) => {
                const same = (j: number) =>
                  edge.fragments
                    ?.slice(0, d + 1)
                    .every(
                      (f, k) =>
                        ir.edges[j]?.fragments?.[k]?.kind === f.kind &&
                        ir.edges[j]?.fragments?.[k]?.condition === f.condition,
                    )
                if (same(i - 1)) return null
                let last = i
                while (same(last + 1)) last++
                const inset = 8 + d * 9
                const top =
                  (root.edges?.[i]?.sections?.[0]?.startPoint.y ?? 0) -
                  72 -
                  42 * ((edge.fragments?.length ?? 1) - d - 1)
                const bottom =
                  (root.edges?.[last]?.sections?.[0]?.endPoint.y ?? 0) +
                  12 +
                  5 * ((ir.edges[last]?.fragments?.length ?? 1) - 1 - d)
                return (
                  <g key={i + '-' + d} data-fragment={fragment.kind}>
                    <rect
                      x={inset}
                      y={top}
                      width={(root.width ?? 0) - inset * 2}
                      height={bottom - top}
                      rx={6}
                      fill="none"
                      stroke={theme.mutedText}
                      strokeDasharray={fragment.kind === 'else' ? '5 4' : undefined}
                    />
                    <rect
                      x={inset + 1}
                      y={top + 1}
                      width={(root.width ?? 0) - inset * 2 - 2}
                      height={30}
                      rx={5}
                      fill={theme.groupFill}
                    />
                    <text
                      x={inset + 11}
                      y={top + 21}
                      fill={theme.text}
                      fontWeight={600}
                      fontSize={14}
                    >
                      {fragment.kind + '  [' + fragment.condition + ']'}
                    </text>
                  </g>
                )
              }),
            )
          : null}
        {ir.diagram === 'sequence'
          ? ir.edges.map((e, i) => {
              if (!e.activate) return null
              const at = root.edges?.[i]?.sections?.[0]?.endPoint
              if (!at) return null
              const end = ir.edges.findIndex(
                (reply, j) =>
                  j > i && reply.from === e.to && reply.to === e.from && reply.role === 'response',
              )
              const until = root.edges?.[end]?.sections?.[0]?.startPoint.y ?? at.y + 30
              return (
                <rect
                  key={e.id}
                  data-activation={e.to}
                  x={at.x - 5}
                  y={at.y}
                  width={10}
                  height={until - at.y}
                  fill={theme.groupFill}
                  stroke={theme.mutedText}
                />
              )
            })
          : null}
        {ir.grid ? <GridBackground ir={ir} root={root} theme={theme} /> : null}
        <Container
          node={root}
          byId={byId}
          icons={icons}
          theme={theme}
          ir={ir}
          flow={flow}
          scenes={scenes}
        />
      </g>
      {statuses.length ? (
        <Legend statuses={statuses} theme={theme} y={height - foot.length * 28 - LEGEND_BAND / 2} />
      ) : null}
    </svg>
  )
}

/** One arrowhead per colour in use: a marker paints itself, not the line that calls it. */
function Arrow({ id, fill, port = false }: { id: string; fill: string; port?: boolean }) {
  return (
    <marker
      id={id}
      viewBox="0 0 10 10"
      refX={port ? '16' : '9'}
      refY="5"
      markerWidth="7"
      markerHeight="7"
      // Fixed px — stroke multiples let the head outgrow a short final segment.
      markerUnits="userSpaceOnUse"
      orient="auto"
    >
      <path d="M 0 0 L 10 5 L 0 10 z" fill={fill} />
    </marker>
  )
}

/**
 * A ring for what has not started, a half disc for what is moving, a bar for what is stuck, a
 * tick for what is written, a play mark for what is running: the shape says it as well as the
 * colour does, and the legend says it in words. A picture printed in grey still carries all five.
 */
function StatusBadge({
  x,
  y,
  status,
  theme,
}: {
  x: number
  y: number
  status: Status
  theme: Theme
}) {
  const colour = statusColour(theme, status)
  const ground = theme.background
  return (
    <g transform={`translate(${x}, ${y})`}>
      {/* The ground disc is what lets a badge sit over an icon without reading into it. */}
      <circle r={STATUS_BADGE} fill={ground} />
      <circle
        r={STATUS_BADGE - 1.5}
        fill={status === 'planned' ? 'none' : colour}
        stroke={colour}
        strokeWidth={2}
      />
      {status === 'in_progress' ? (
        <path d="M 0 -6.5 A 6.5 6.5 0 0 0 0 6.5 Z" fill={ground} />
      ) : null}
      {status === 'blocked' ? (
        <rect x={-4} y={-1.5} width={8} height={3} rx={1.5} fill={ground} />
      ) : null}
      {status === 'done' ? (
        <path
          d="M -3.4 0.2 L -1.2 2.6 L 3.6 -2.8"
          fill="none"
          stroke={ground}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : null}
      {status === 'deployed' ? <path d="M -2.2 -3.6 L 3.8 0 L -2.2 3.6 Z" fill={ground} /> : null}
    </g>
  )
}

/** Drawn into the SVG rather than around it, so a PNG dropped in a document carries it too. */
function Legend({
  statuses,
  theme,
  y,
}: {
  statuses: readonly (readonly [Status, string])[]
  theme: Theme
  y: number
}) {
  let cursor = 24
  const rows = statuses.map(([status, text]) => {
    const x = cursor
    cursor += STATUS_BADGE * 2 + 6 + labelWidth(text, LEGEND_SIZE) + LEGEND_GAP
    return { status, text, x }
  })
  return (
    <g>
      {rows.map(({ status, text, x }) => (
        <g key={status}>
          <StatusBadge x={x + STATUS_BADGE} y={y} status={status} theme={theme} />
          <text
            x={x + STATUS_BADGE * 2 + 6}
            y={y + LEGEND_SIZE / 2 - 1}
            fill={theme.mutedText}
            fontSize={LEGEND_SIZE}
          >
            {text}
          </text>
        </g>
      ))}
    </g>
  )
}

interface ContainerProps {
  node: ElkNode
  byId: Map<string, FlatNode>
  icons: IconResolver
  theme: Theme
  ir: Ir
  flow?: boolean
  scenes?: boolean
}

/** What a caller outside the SVG finds an element by: its name, never its position. */
function nodeMarks(meta: FlatNode): { 'data-node-id': string; 'data-status'?: string } {
  return { 'data-node-id': meta.id, ...(meta.status ? { 'data-status': meta.status } : {}) }
}

/** The page reads these back; a list it does not name means "in every scene". */
function sceneMarks(
  scenes: boolean | undefined,
  when?: string[],
  down?: string[],
): { 'data-when'?: string; 'data-down'?: string } {
  if (!scenes) return {}
  return {
    ...(when ? { 'data-when': when.join(' ') } : {}),
    ...(down ? { 'data-down': down.join(' ') } : {}),
  }
}

function Container({ node, byId, icons, theme, ir, flow, scenes }: ContainerProps) {
  return (
    <g transform={`translate(${node.x ?? 0}, ${node.y ?? 0})`}>
      {node.children?.map((child) => {
        const meta = byId.get(child.id)
        if (meta?.isGroup) {
          const badge = meta.type ? icons.resolve(meta.type) : undefined
          // Layout moves a title right, off any line that crosses the header.
          const shift = child.labels?.[0]?.x ?? 0
          const accent =
            meta.color ??
            (meta.stage ? ['#3568ce', '#ab601d', '#218477'][(meta.stage - 1) % 3] : undefined)
          return (
            <g
              key={child.id}
              transform={`translate(${child.x ?? 0}, ${child.y ?? 0})`}
              {...nodeMarks(meta)}
              {...sceneMarks(scenes, meta.when, meta.down)}
            >
              <rect
                width={child.width ?? 0}
                height={child.height ?? 0}
                rx={10}
                fill={theme.groupFill}
                stroke={accent ?? theme.groupStroke}
                strokeWidth={accent ? 2 : 1}
              />
              {badge ? (
                <svg
                  x={GROUP_LABEL_INSET + shift}
                  y={(GROUP_HEADER - GROUP_ICON) / 2}
                  width={GROUP_ICON}
                  height={GROUP_ICON}
                  viewBox={badge.viewBox}
                  style={badge.monochrome ? { color: theme.text } : undefined}
                  // Vendored SVG from the sync script, never user input.
                  dangerouslySetInnerHTML={{ __html: badge.content }}
                />
              ) : null}
              <text
                x={GROUP_LABEL_INSET + shift + (badge ? GROUP_ICON + 8 : 0)}
                y={GROUP_HEADER - 8}
                fill={accent ? theme.text : theme.mutedText}
                fontSize={GROUP_LABEL_SIZE}
                fontWeight={600}
              >
                {meta.label}
              </text>
              {/* In the header, so it reads as the group's own: a VM that exists deploys nothing. */}
              {meta.status ? (
                <StatusBadge
                  x={(child.width ?? 0) - GROUP_LABEL_INSET}
                  y={GROUP_HEADER / 2}
                  status={meta.status}
                  theme={theme}
                />
              ) : null}
              {/* Words, not a mark: this is a count of what is inside, not a state of the group. */}
              {meta.rollup ? (
                <text
                  x={
                    (child.width ?? 0) -
                    GROUP_LABEL_INSET -
                    (meta.status ? STATUS_BADGE * 2 + 8 : 0)
                  }
                  y={GROUP_HEADER - 8}
                  textAnchor="end"
                  fill={theme.mutedText}
                  fontSize={ROLLUP_SIZE}
                >
                  {rollupText(meta.rollup)}
                </text>
              ) : null}
              {child.ports
                ?.filter((port) => port.id.includes('>port:'))
                .map((port) => (
                  <circle
                    key={port.id}
                    data-port-id={port.id.split('>port:')[1]}
                    cx={port.x ?? 0}
                    cy={port.y ?? 0}
                    r={3}
                    fill={theme.background}
                    stroke={theme.groupStroke}
                  />
                ))}
              <Container
                node={{ ...child, x: 0, y: 0 }}
                byId={byId}
                icons={icons}
                theme={theme}
                ir={ir}
                flow={flow}
                scenes={scenes}
              />
            </g>
          )
        }
        if (!meta) return null
        // A wrapper only where there is something to toggle, so every other picture keeps the
        // markup it had — the still SVG and its snapshots included.
        return scenes && (meta.when || meta.down) ? (
          <g key={child.id} {...sceneMarks(scenes, meta.when, meta.down)}>
            <Node node={child} meta={meta} icons={icons} theme={theme} diagram={ir.diagram} />
          </g>
        ) : (
          <Node
            key={child.id}
            node={child}
            meta={meta}
            icons={icons}
            theme={theme}
            diagram={ir.diagram}
          />
        )
      })}
      {/* Edges paint after the children; a group fill would cover them otherwise. */}
      {(node.edges as ElkExtendedEdge[] | undefined)?.map((edge) => (
        <EdgePath
          key={edge.id}
          edge={edge}
          ir={ir}
          byId={byId}
          theme={theme}
          flow={flow}
          scenes={scenes}
        />
      ))}
    </g>
  )
}

function Node({
  diagram,
  node,
  meta,
  icons,
  theme,
}: {
  diagram?: Ir['diagram']
  node: ElkNode
  meta: FlatNode
  icons: IconResolver
  theme: Theme
}) {
  const width = node.width ?? 0
  const height = node.height ?? 0
  const asset = meta.type ? icons.resolve(meta.type) : undefined

  if (meta.columns || meta.table) {
    return (
      <DatabaseTable
        node={node}
        meta={meta}
        columns={meta.columns ?? []}
        asset={asset}
        theme={theme}
      />
    )
  }

  if (asset && meta.shape === 'card') {
    const lines = labelLines(meta.label)
    const top = height / 2 - ((lines.length - 1) * LINE_HEIGHT) / 2 + 4
    return (
      <g transform={`translate(${node.x ?? 0}, ${node.y ?? 0})`} {...nodeMarks(meta)}>
        <rect
          width={width}
          height={height}
          rx={6}
          fill={theme.boxFill}
          stroke={theme.boxStroke}
          strokeWidth={1}
        />
        <svg
          x={CARD_PADDING}
          y={(height - CARD_ICON) / 2}
          width={CARD_ICON}
          height={CARD_ICON}
          viewBox={asset.viewBox}
          style={asset.monochrome ? { color: theme.text } : undefined}
          // Vendored SVG from the sync script, never user input.
          dangerouslySetInnerHTML={{ __html: asset.content }}
        />
        <text
          x={CARD_PADDING * 2 + CARD_ICON}
          y={top}
          fill={theme.text}
          fontSize={NODE_LABEL_SIZE}
          fontWeight={500}
        >
          {lines.map((line, index) => (
            <tspan key={line} x={CARD_PADDING * 2 + CARD_ICON} dy={index === 0 ? 0 : LINE_HEIGHT}>
              {line}
            </tspan>
          ))}
        </text>
        {meta.status ? <StatusBadge x={width} y={0} status={meta.status} theme={theme} /> : null}
      </g>
    )
  }

  // No icon: draw the label in a box so third parties read as components, not as blanks.
  if (!asset) {
    return (
      <g transform={`translate(${node.x ?? 0}, ${node.y ?? 0})`} {...nodeMarks(meta)}>
        {diagram === 'use-case' && meta.parent ? (
          <ellipse
            cx={width / 2}
            cy={height / 2}
            rx={width / 2}
            ry={height / 2}
            fill={theme.boxFill}
            stroke={theme.boxStroke}
          />
        ) : (
          <rect
            width={width}
            height={height}
            rx={diagram === 'state' ? height / 2 : 6}
            fill={theme.boxFill}
            stroke={meta.color ?? theme.boxStroke}
            strokeWidth={1}
          />
        )}
        {meta.callout ? (
          <g>
            <path d={`M0 ${height - 34}H${width}`} stroke={meta.color ?? theme.boxStroke} />
            <text
              x={width / 2}
              y={height - 12}
              textAnchor="middle"
              fontSize={14}
              fill={theme.mutedText}
            >
              {meta.callout}
            </text>
          </g>
        ) : null}
        <Label
          x={width / 2}
          y={
            height / 2 -
            (meta.callout ? 17 : 0) +
            4 -
            ((labelLines(meta.label).length - 1) * LINE_HEIGHT) / 2
          }
          text={meta.label}
          fill={theme.text}
          size={NODE_LABEL_SIZE}
        />
        {meta.status ? <StatusBadge x={width} y={0} status={meta.status} theme={theme} /> : null}
      </g>
    )
  }

  const top = meta.domain ? DOMAIN_BAND : 0
  const mark = height - top
  return (
    <g transform={`translate(${node.x ?? 0}, ${node.y ?? 0})`} {...nodeMarks(meta)}>
      {meta.domain ? (
        <text
          x={width / 2}
          y={DOMAIN_SIZE}
          textAnchor="middle"
          fill={theme.mutedText}
          fontSize={DOMAIN_SIZE}
        >
          {meta.domain}
        </text>
      ) : null}
      <svg
        x={(width - mark) / 2}
        y={top}
        width={mark}
        height={mark}
        viewBox={asset.viewBox}
        style={asset.monochrome ? { color: theme.text } : undefined}
        // Vendored SVG from the sync script, never user input.
        dangerouslySetInnerHTML={{ __html: asset.content }}
      />
      <Label
        x={width / 2}
        y={height + LABEL_BAND - 6}
        text={meta.label}
        fill={theme.text}
        size={NODE_LABEL_SIZE}
      />
      {/* The mark's corner, not the cell's: an icon node is wider than its icon when it
          carries a domain. */}
      {meta.status ? (
        <StatusBadge x={(width + mark) / 2} y={top} status={meta.status} theme={theme} />
      ) : null}
    </g>
  )
}

function DatabaseTable({
  node,
  meta,
  columns,
  asset,
  theme,
}: {
  node: ElkNode
  meta: FlatNode
  columns: TableColumn[]
  asset?: ReturnType<IconResolver['resolve']>
  theme: Theme
}) {
  const table = tableLayout(meta, columns, node.width)
  const width = node.width ?? table.width
  const height = node.height ?? table.height
  return (
    <g transform={`translate(${node.x ?? 0}, ${node.y ?? 0})`} {...nodeMarks(meta)}>
      <rect
        width={width}
        height={height}
        rx={8}
        fill={theme.boxFill}
        stroke={meta.color ?? theme.groupStroke}
        strokeWidth={1}
      />
      <path d={`M0 ${table.headerHeight}H${width}`} stroke={theme.groupStroke} />
      {asset ? (
        <svg
          x={TABLE_INSET}
          y={11}
          width={TABLE_ICON}
          height={TABLE_ICON}
          viewBox={asset.viewBox}
          style={asset.monochrome ? { color: theme.text } : undefined}
          // Vendored SVG from the sync script, never user input.
          dangerouslySetInnerHTML={{ __html: asset.content }}
        />
      ) : null}
      {table.text().map(({ value, x, y, size, kind }) => (
        <text
          key={meta.table ? `${kind}-${x}-${y}` : `${kind}-${y}`}
          x={x}
          y={y}
          textAnchor={kind === 'type' ? 'end' : undefined}
          xmlSpace="preserve"
          fill={kind === 'key' || kind === 'type' ? theme.mutedText : theme.text}
          fontSize={size}
          fontWeight={kind === 'title' ? 600 : 400}
        >
          {value}
        </text>
      ))}
      {meta.status ? (
        <StatusBadge x={width - TABLE_INSET} y={21} status={meta.status} theme={theme} />
      ) : null}
    </g>
  )
}

/** Lines after the first sit below, the way reference architectures carry an id under a name. */
function Label({
  x,
  y,
  text,
  fill,
  size,
}: {
  x: number
  y: number
  text: string
  fill: string
  size: number
}) {
  const lines = labelLines(text)
  return (
    <text x={x} y={y} textAnchor="middle" fill={fill} fontSize={size} fontWeight={500}>
      {lines.map((line, index) => (
        <tspan key={line} x={x} dy={index === 0 ? 0 : LINE_HEIGHT}>
          {line}
        </tspan>
      ))}
    </text>
  )
}

function EdgePath({
  edge,
  ir,
  byId,
  theme,
  flow,
  scenes,
}: {
  edge: ElkExtendedEdge
  ir: Ir
  byId: Map<string, FlatNode>
  theme: Theme
  flow?: boolean
  scenes?: boolean
}) {
  const section = edge.sections?.[0]
  if (!section) return null

  // ELK's routed path, bends included — that route is what keeps edges off the icons.
  const points = [section.startPoint, ...(section.bendPoints ?? []), section.endPoint]
  const d = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ')
  const index = Number(edge.id.slice(1))
  const meta = ir.edges[index]
  const label = edge.labels?.[0]

  // Beside its label where it has one, so the mark and the words read as one statement.
  const mark =
    meta?.status &&
    (meta.label && label
      ? { x: (label.x ?? 0) - STATUS_BADGE - 4, y: (label.y ?? 0) + (label.height ?? 0) / 2 }
      : midpoint(points))

  return (
    <g
      data-edge-id={meta?.id}
      {...(scenes || meta?.step
        ? { 'data-step': meta?.step, 'data-from': meta?.from, 'data-to': meta?.to }
        : {})}
      {...(meta?.status ? { 'data-status': meta.status } : {})}
      {...sceneMarks(scenes, meta?.when)}
    >
      <path
        d={d}
        fill="none"
        stroke={meta?.color ?? edgeColour(theme, meta?.status)}
        // Faint for a line that is not there yet. On the element, not the stroke, so the
        // arrowhead fades with it. `blocked` keeps full weight: it is a thing to look at.
        opacity={meta?.status === 'planned' ? 0.55 : undefined}
        strokeWidth={
          meta?.traffic ? 1.5 + Math.min(4, (3 * meta.traffic.rate) / meta.traffic.capacity) : 1.5
        }
        strokeDasharray={meta?.style === 'dashed' ? '1 5' : undefined}
        strokeLinecap={meta?.style === 'dashed' ? 'round' : undefined}
        markerEnd={
          meta?.cardinality
            ? undefined
            : meta?.color
              ? `url(#archdraw-color-${index})`
              : `url(#${markerId(meta?.status, !!meta?.toPort && !!(ir.entry || byId.get(meta.to)?.entry))})`
        }
      />
      {meta?.cardinality
        ? [points, points.slice().reverse()].map((route, i) => {
            const p = route[0],
              next = route[1]
            if (!p || !next) return null
            const many = ['N', 'M'].includes(meta.cardinality?.split(':')[i] ?? '')
            const angle = (Math.atan2(next.y - p.y, next.x - p.x) * 180) / Math.PI
            return (
              <path
                key={i ? 'target' : 'source'}
                data-end={many ? 'many' : 'one'}
                transform={`translate(${p.x},${p.y}) rotate(${angle})`}
                d={
                  (many ? 'M0 -7L13 0L0 7' : 'M8 -7V7') +
                  ((i ? meta.toOptional : meta.fromOptional)
                    ? ' M14 0a4 4 0 1 0 8 0a4 4 0 1 0 -8 0'
                    : '')
                }
                fill="none"
                stroke={meta.color ?? theme.edge}
                strokeWidth={1.7}
              />
            )
          })
        : null}
      {/* A second path over the first: the line stays where it was and only the dashes travel. */}
      {flow && animates(meta) ? (
        <path
          className="archdraw-flow"
          d={d}
          fill="none"
          stroke={flowColour(theme, byId.get(meta?.from ?? ''), byId.get(meta?.to ?? ''))}
        />
      ) : null}
      {meta?.step && label ? (
        <g transform={`translate(${label.x ?? 0},${label.y ?? 0})`}>
          <rect
            rx={8}
            width={labelWidth(meta.step, EDGE_LABEL_SIZE) + 10}
            height={EDGE_LABEL_SIZE + 4}
            fill={meta.step.startsWith('S') ? '#934711' : '#2555AD'}
          />
          <text x={5} y={EDGE_LABEL_SIZE} fill="white" fontSize={EDGE_LABEL_SIZE}>
            {meta.step}
          </text>
          <text
            x={labelWidth(meta.step, EDGE_LABEL_SIZE) + 15}
            y={EDGE_LABEL_SIZE}
            fontSize={EDGE_LABEL_SIZE}
            fill={theme.text}
          >
            {meta.label?.slice(meta.step.length + 3)}
          </text>
        </g>
      ) : meta?.label && label ? (
        <text
          x={(label.x ?? 0) + (label.width ?? 0) / 2}
          y={(label.y ?? 0) + EDGE_LABEL_SIZE}
          textAnchor="middle"
          fill={theme.mutedText}
          fontSize={EDGE_LABEL_SIZE}
        >
          {meta.label}
        </text>
      ) : null}
      {meta?.status && mark ? (
        <StatusBadge x={mark.x} y={mark.y} status={meta.status} theme={theme} />
      ) : null}
    </g>
  )
}

interface Point {
  x: number
  y: number
}

/** Half way along the route, not half way between the ends — a bent edge would put the mark off it. */
function midpoint(points: Point[]): Point {
  const last = points[points.length - 1] ?? { x: 0, y: 0 }
  const leg = (a: Point, b: Point) => Math.abs(b.x - a.x) + Math.abs(b.y - a.y)
  let total = 0
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]
    const b = points[i]
    if (a && b) total += leg(a, b)
  }
  let run = 0
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]
    const b = points[i]
    if (!a || !b) continue
    const length = leg(a, b)
    if (run + length >= total / 2) {
      const t = length === 0 ? 0 : (total / 2 - run) / length
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
    }
    run += length
  }
  return last
}

function GridBackground({ ir, root, theme }: { ir: Ir; root: ElkNode; theme: Theme }) {
  const { left, rowHeight } = gridMetrics(ir)
  return (
    <g>
      {ir.grid?.lanes?.map((lane, i) => (
        <g key={lane + i} transform={`translate(12,${20 + i * rowHeight})`}>
          <rect
            width={(root.width ?? 0) - 24}
            height={rowHeight - 5}
            rx={10}
            fill={i % 2 ? theme.background : theme.groupFill}
            stroke={theme.groupStroke}
          />
          <text
            x={left / 2}
            y={rowHeight / 2}
            fontSize={16}
            textAnchor="middle"
            fontWeight={600}
            fill={theme.text}
          >
            {lane}
          </text>
        </g>
      ))}
      {root.children?.map((box, i) => {
        const node = ir.nodes[i]
        if (!node?.annotation) return null
        const w = box.width ?? 0
        return (
          <g
            key={node.id}
            transform={`translate(${box.x ?? 0},${(box.y ?? 0) + (box.height ?? 0)})`}
          >
            <path d={`M${w / 2} 0v16`} stroke={theme.mutedText} strokeDasharray="3 3" />
            <rect
              y={16}
              width={w}
              height={34}
              rx={6}
              fill={theme.background}
              stroke={node.color ?? theme.mutedText}
              strokeDasharray="4 3"
            />
            <text x={w / 2} y={38} textAnchor="middle" fontSize={14} fill={theme.text}>
              {node.annotation}
            </text>
          </g>
        )
      })}
    </g>
  )
}
