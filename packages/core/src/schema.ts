import { z } from 'zod'

const Id = z
  .string()
  .min(1)
  .regex(/^[A-Za-z0-9_-]+$/, 'id must be alphanumeric with - or _')

/**
 * How much of this exists yet, as against how much is drawn. Saying nothing says nothing —
 * a diagram that never mentions status draws exactly as it did before there was one.
 */
export const StatusSchema = z.enum(['planned', 'in_progress', 'blocked', 'done', 'deployed'])

export const PortSchema = z
  .object({
    id: Id,
    side: z.enum(['NORTH', 'EAST', 'SOUTH', 'WEST']),
  })
  .strict()

const ColumnText = z
  .string()
  .regex(/^[^\r\n\u2028\u2029]*\S[^\r\n\u2028\u2029]*$/u, 'Use non-blank text on one line')

export const TableColumnSchema = z
  .object({
    name: ColumnText.describe('Non-blank, single-line column name. Unique within the table.'),
    type: ColumnText.optional().describe(
      'Data type shown beside the column name, such as uuid or numeric(12, 2). Use a single line.',
    ),
    nullable: z.boolean().optional(),
    unique: z.boolean().optional(),
    index: z.boolean().optional(),
    primaryKey: z
      .boolean()
      .optional()
      .describe('Show PK when true. May be combined with foreignKey.'),
    foreignKey: z
      .boolean()
      .optional()
      .describe('Show FK when true. Use an edge between table node IDs to draw the relationship.'),
  })
  .strict()

export const SampleSchema = z
  .object({
    headers: z.array(ColumnText).min(1),
    rows: z.array(z.array(z.string().regex(/^[^\r\n]*$/))).min(1),
  })
  .strict()
export type Sample = z.infer<typeof SampleSchema>
const Color = z.string().regex(/^#[0-9a-fA-F]{6}$/)
/** A single entry in the flat form. Non-recursive: structured outputs reject recursion. */
export const FlatNodeSchema = z
  .object({
    id: Id,
    label: z.string().optional(),
    color: Color.optional(),
    callout: ColumnText.optional(),
    cell: z
      .object({ row: z.number().int().min(1).max(100), column: z.number().int().min(1).max(100) })
      .strict()
      .optional(),
    annotation: ColumnText.optional(),
    stage: z.number().int().positive().optional(),
    table: SampleSchema.optional(),
    /** Present on containers (VPC, subnet, account, ...). May carry `type` for a header icon. */
    kind: z.string().optional(),
    type: z
      .string()
      .optional()
      .describe(
        'Icon slug or alias from archdraw types. Adds a heading icon to a group or database table.',
      ),
    /** id of the containing group, or null/omitted for top level. */
    parent: z.string().nullish(),
    /** `icon` puts the label under the mark (AWS style); `card` puts it beside (GCP style). */
    shape: z.enum(['icon', 'card']).optional(),
    columns: z
      .array(TableColumnSchema)
      .min(1)
      .optional()
      .describe(
        'Draw this leaf node as a database table with one row per column in input order. The heading uses label or id. This presentation overrides shape.',
      ),
    /** Address this node answers on. Drawn above the mark, apart from the service name. */
    domain: z.string().optional(),
    /** Outside the system being drawn. Everything inside a group marked this way is too. */
    external: z.boolean().optional(),
    /** Built, being built, or not yet. A group's own status; it never reaches its children. */
    status: StatusSchema.optional(),
    /** Scenarios this is alive in. Omitted means every one of them. */
    when: z.array(Id).optional(),
    /** Scenarios this is failed in — drawn as down rather than merely absent. */
    down: z.array(Id).optional(),
    /** Show this group as a compact overview until it is expanded. */
    collapsed: z.boolean().optional(),
    /** Direction within this group, inherited by nested groups unless overridden. */
    direction: z.enum(['RIGHT', 'DOWN']).optional(),
    /** Named connection points on this group boundary. */
    ports: z.array(PortSchema).optional(),
    /** First direct child in this group's flow. */
    entry: Id.optional(),
  })
  .strict()

/** The authoring form additionally allows `children`. */
export type NodeEntry = z.infer<typeof FlatNodeSchema> & {
  children?: NodeEntry[]
}

export const NodeEntrySchema: z.ZodType<NodeEntry> = z.lazy(() =>
  FlatNodeSchema.extend({
    children: z.array(NodeEntrySchema).optional(),
  }).strict(),
)

const Fragment = z
  .object({ kind: z.enum(['alt', 'else', 'loop', 'par']), condition: ColumnText })
  .strict()
export const EdgeSchema = z
  .object({
    color: Color.optional(),
    fromColumn: ColumnText.optional(),
    toColumn: ColumnText.optional(),
    fragment: Fragment.optional(),
    fragments: z.array(Fragment).min(1).max(5).optional(),
    activate: z.boolean().optional(),
    fromOptional: z.boolean().optional(),
    toOptional: z.boolean().optional(),
    traffic: z
      .object({ rate: z.number().nonnegative(), capacity: z.number().positive() })
      .strict()
      .optional(),
    step: Id.optional(),
    note: ColumnText.optional(),
    cardinality: z.enum(['1:1', '1:N', 'N:1', 'N:M']).optional(),
    /** A name to find this edge by in the output. Without one it is named for its two ends. */
    id: Id.optional(),
    from: Id,
    to: Id,
    fromPort: Id.optional(),
    toPort: Id.optional(),
    /** A response may intentionally travel against the layout direction. */
    role: z.enum(['request', 'response']).optional(),
    /** Layout intent only; back edges use an exterior lane between siblings. */
    layout: z.enum(['forward', 'back']).optional(),
    label: z.string().optional(),
    style: z.enum(['solid', 'dashed']).default('solid'),
    /** Whether this connection exists yet. Independent of the nodes it joins. */
    status: StatusSchema.optional(),
    /**
     * Travelling dashes in the HTML target. Defaults to off for a connection that is not
     * built, so motion never claims traffic through something that does not run yet.
     */
    animation: z.enum(['none', 'flow']).optional(),
    /** Scenarios this edge carries traffic in. Omitted means every one of them. */
    when: z.array(Id).optional(),
  })
  .strict()

/** A named state of the system. The page draws one button per scenario, in this order. */
export const ScenarioSchema = z
  .object({
    id: Id,
    label: z.string().optional(),
  })
  .strict()

const Base = {
  grid: z
    .object({
      columns: z.number().int().min(1).max(100),
      lanes: z.array(ColumnText).min(1).max(100).optional(),
      align: z.enum(['start', 'center', 'end']).optional(),
    })
    .strict()
    .optional(),
  colorKey: z.array(z.object({ label: ColumnText, color: Color }).strict()).optional(),
  diagram: z.enum(['architecture', 'sequence', 'erd', 'state', 'use-case', 'flow']).optional(),
  provider: z.string().default('aws'),
  title: z.string().optional(),
  subtitle: ColumnText.optional(),
  legend: z.array(ColumnText).optional(),
  direction: z.enum(['RIGHT', 'DOWN']).default('RIGHT'),
  /** Default node shape; a node's own `shape` wins. */
  shape: z.enum(['icon', 'card']).default('icon'),
  /** Fold a long chain into several rows. Without it the canvas grows in one direction forever. */
  wrap: z.boolean().default(false),
  /** First top-level node/group in the flow. */
  entry: Id.optional(),
  /** Default edge animation; an explicit edge setting takes precedence. */
  animation: z.enum(['none', 'flow']).optional(),
  /** Count each group's contents by status in its header. The group's own status stays its own. */
  rollup: z.boolean().default(false),
  /** States the diagram can be read in. Only the HTML page draws them; SVG and PNG show all. */
  scenarios: z.array(ScenarioSchema).default([]),
  edges: z.array(EdgeSchema).default([]),
}

/** Permissive input schema — accepts both the nested authoring form and the flat form. */
export const DiagramSchema = z
  .object({
    ...Base,
    nodes: z.array(NodeEntrySchema).default([]),
    /** Alias for `nodes` that reads better when the top level is all containers. */
    groups: z.array(NodeEntrySchema).default([]),
  })
  .strict()

/** Strict flat schema — the form a generator emits. */
export const FlatDiagramSchema = z
  .object({
    ...Base,
    nodes: z.array(FlatNodeSchema),
  })
  .strict()

/**
 * The input contract as JSON Schema, derived from the zod schemas above so the two cannot drift.
 * `archdraw schema` prints it; agents read it instead of guessing the shape.
 */
export function toJsonSchema(form: 'input' | 'flat' = 'input'): Record<string, unknown> {
  return z.toJSONSchema(form === 'flat' ? FlatDiagramSchema : DiagramSchema, {
    io: 'input',
  }) as Record<string, unknown>
}

export type Diagram = z.infer<typeof DiagramSchema>
export type FlatDiagram = z.infer<typeof FlatDiagramSchema>
export type Edge = z.infer<typeof EdgeSchema>
export type Status = z.infer<typeof StatusSchema>
export type Port = z.infer<typeof PortSchema>
export type TableColumn = z.infer<typeof TableColumnSchema>
export type Scenario = z.infer<typeof ScenarioSchema>
