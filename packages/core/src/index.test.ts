import type { ElkExtendedEdge, ElkNode } from 'elkjs'
import { describe, expect, it } from 'vitest'
import { createResolver, type IconPack } from './icons.js'
import { darkTheme, defaultTheme, parse as parseYaml, renderToHtml, renderToSvg } from './index.js'
import { GROUP_HEADER, GROUP_LABEL_INSET, GROUP_LABEL_SIZE, labelWidth } from './layout.js'
import { DiagramError, normalize } from './normalize.js'

const pack: IconPack = {
  provider: 'test',
  icons: {
    'elastic-container-service': {
      viewBox: '0 0 48 48',
      content: '<rect width="48" height="48"/>',
    },
    'relational-database-service': {
      viewBox: '0 0 48 48',
      content: '<circle cx="24" cy="24" r="24"/>',
    },
  },
  aliases: { ecs: 'elastic-container-service', rds: 'relational-database-service' },
}

const nested = `
provider: test
title: Example
groups:
  - id: vpc
    label: Production VPC
    kind: vpc
    children:
      - { id: api, type: ecs, label: API }
      - { id: db, type: rds, label: Database }
edges:
  - { from: api, to: db, label: SQL }
`

const flat = `
provider: test
title: Example
nodes:
  - { id: vpc, kind: vpc, label: Production VPC }
  - { id: api, type: ecs, label: API, parent: vpc }
  - { id: db, type: rds, label: Database, parent: vpc }
edges:
  - { from: api, to: db, label: SQL }
`

describe('normalize', () => {
  it('produces the same IR for the nested and flat forms', async () => {
    const { parse } = await import('./index.js')
    expect(normalize(parse(nested))).toEqual(normalize(parse(flat)))
  })

  it('treats an entry under `groups` as one even with nothing in it yet', () => {
    // The flat form fills a group by pointing children at it, so at parse time it is empty.
    const ir = normalize({
      groups: [{ id: 'g', label: 'one' }],
      nodes: [{ id: 'a', type: 'ecs', parent: 'g' }],
    })
    expect(ir.nodes.find((node) => node.id === 'g')?.isGroup).toBe(true)
  })

  it('treats a node another node names as its parent as a group', () => {
    const ir = normalize({
      nodes: [
        { id: 'g', label: 'one' },
        { id: 'a', type: 'ecs', parent: 'g' },
      ],
    })
    expect(ir.nodes.find((node) => node.id === 'g')?.isGroup).toBe(true)
  })

  // Agents reach for `kind` as "what kind of service this is" and write it on ordinary nodes;
  // reading that as a container turned every one of them into an empty box.
  it('leaves a node that only carries `kind` a node', () => {
    const ir = normalize({
      nodes: [
        { id: 'a', type: 'ecs', kind: 'Amazon ECS', label: 'Raw Data Lake' },
        { id: 'b', type: 'rds', kind: 'Amazon RDS', label: 'Normalizer' },
      ],
    })
    expect(ir.nodes.every((node) => !node.isGroup)).toBe(true)
  })

  it('keeps `kind` on a container that holds something', () => {
    const ir = normalize({
      nodes: [
        { id: 'vpc', kind: 'vpc', label: 'Production VPC' },
        { id: 'a', type: 'ecs', parent: 'vpc' },
      ],
    })
    const vpc = ir.nodes.find((node) => node.id === 'vpc')
    expect(vpc?.isGroup).toBe(true)
    expect(vpc?.kind).toBe('vpc')
  })

  it('lets a container carry a type for its header icon', () => {
    expect(() => normalize({ nodes: [{ id: 'a', kind: 'vpc', type: 'ecs' }] })).not.toThrow()
  })

  it('rejects an edge pointing at a node that does not exist', () => {
    expect(() =>
      normalize({ nodes: [{ id: 'a', type: 'ecs' }], edges: [{ from: 'a', to: 'ghost' }] }),
    ).toThrow(/unknown node 'ghost'/)
  })

  it('rejects duplicate ids', () => {
    expect(() =>
      normalize({
        nodes: [
          { id: 'a', type: 'ecs' },
          { id: 'a', type: 'rds' },
        ],
      }),
    ).toThrow(/Duplicate id/)
  })
})

describe('containment cycles', () => {
  it('rejects a node that is its own parent', () => {
    expect(() => normalize({ nodes: [{ id: 'a', kind: 'vpc', parent: 'a' }] })).toThrow(
      /inside itself/,
    )
  })

  it('rejects a longer parent cycle and names the path', () => {
    expect(() =>
      normalize({
        nodes: [
          { id: 'a', kind: 'vpc', parent: 'b' },
          { id: 'b', kind: 'vpc', parent: 'a' },
        ],
      }),
    ).toThrow(/a -> b -> a/)
  })

  it('leaves an ordinary parent chain alone', () => {
    expect(() =>
      normalize({
        nodes: [
          { id: 'outer', kind: 'account' },
          { id: 'inner', kind: 'vpc', parent: 'outer' },
          { id: 'leaf', type: 'ecs', parent: 'inner' },
        ],
      }),
    ).not.toThrow()
  })
})

describe('wrap', () => {
  const chain = (wrap: boolean) => ({
    wrap,
    nodes: Array.from({ length: 24 }, (_, i) => ({ id: `n${i}`, type: 'ecs' })),
    edges: Array.from({ length: 23 }, (_, i) => ({ from: `n${i}`, to: `n${i + 1}` })),
  })

  it('folds a long chain into rows instead of one runaway line', async () => {
    const { layout } = await import('./index.js')
    const wide = await layout(normalize(chain(false)))
    const folded = await layout(normalize(chain(true)))

    expect(folded.width ?? 0).toBeLessThan((wide.width ?? 0) / 2)
    expect(folded.height ?? 0).toBeGreaterThan(wide.height ?? 0)
  })

  // ELK's own wrapping cut by layer index and could send the reader back up the page; the
  // fold now cuts the laid-out line into rows, so each row picks up where the last one ended.
  it('keeps a folded chain in reading order, row by row', async () => {
    const { layout } = await import('./index.js')
    const root = await layout(normalize(chain(true)))
    const read = [...(root.children ?? [])]
      .sort((a, b) => (a.y ?? 0) - (b.y ?? 0) || (a.x ?? 0) - (b.x ?? 0))
      .map((node) => node.id)

    expect(new Set(root.children?.map((node) => node.y)).size).toBeGreaterThan(1)
    expect(read).toEqual(chain(true).nodes.map((node) => node.id))
  })

  it('folds a downward chain into columns', async () => {
    const { layout } = await import('./index.js')
    const tall = await layout(normalize({ ...chain(false), direction: 'DOWN' }))
    const folded = await layout(normalize({ ...chain(true), direction: 'DOWN' }))
    const read = [...(folded.children ?? [])]
      .sort((a, b) => (a.x ?? 0) - (b.x ?? 0) || (a.y ?? 0) - (b.y ?? 0))
      .map((node) => node.id)

    expect(folded.height ?? 0).toBeLessThan((tall.height ?? 0) / 2)
    expect(read).toEqual(chain(true).nodes.map((node) => node.id))
  })

  // Folded, ELK's route for an edge back to the start went round the whole picture.
  it('draws an edge back to an earlier row without circling the diagram', async () => {
    const { detours, layout } = await import('./index.js')
    const looped = chain(true)
    looped.edges.push({ from: 'n23', to: 'n0' })
    const ir = normalize(looped)
    const root = await layout(ir)

    expect(detours(ir, root).filter((detour) => detour.from === 'n23')).toEqual([])
  })

  // A group longer than a row took that row to itself and ran on unfolded past the rest.
  const longGroup = (direction: 'RIGHT' | 'DOWN', nested: boolean) => ({
    wrap: true,
    direction,
    nodes: [
      { id: 'users' },
      ...(nested ? [{ id: 'vpc', kind: 'vpc' }] : []),
      { id: 'pipe', kind: 'group', ...(nested ? { parent: 'vpc' } : {}) },
      ...Array.from({ length: 10 }, (_, i) => ({ id: `s${i}`, type: 'ecs', parent: 'pipe' })),
      { id: 'crm' },
    ],
    edges: [
      { from: 'users', to: 's0' },
      ...Array.from({ length: 9 }, (_, i) => ({ from: `s${i}`, to: `s${i + 1}` })),
      { from: 's9', to: 'crm' },
    ],
  })

  it.each([
    ['RIGHT', false],
    ['RIGHT', true],
    ['DOWN', false],
  ] as const)(
    'folds a group longer than a row inside it (%s, nested: %s)',
    async (direction, nested) => {
      const { layout } = await import('./index.js')
      const root = await layout(normalize(longGroup(direction, nested)))
      const boxes = new Map<string, { x: number; y: number; w: number; h: number }>()
      const lines = new Map<string, { x: number; y: number }[]>()
      const walk = (node: ElkNode, ox: number, oy: number) => {
        for (const edge of (node.edges ?? []) as ElkExtendedEdge[]) {
          const section = edge.sections?.[0]
          if (!section) continue
          const points = [section.startPoint, ...(section.bendPoints ?? []), section.endPoint]
          lines.set(
            `${edge.sources[0]}>${edge.targets[0]}`,
            points.map((p) => ({ x: p.x + ox, y: p.y + oy })),
          )
        }
        for (const child of node.children ?? []) {
          const x = ox + (child.x ?? 0)
          const y = oy + (child.y ?? 0)
          // A line leaving an icon from below starts at its label's foot.
          const band = child.children?.length ? 0 : (child.labels?.[0]?.height ?? 0)
          boxes.set(child.id, { x, y, w: child.width ?? 0, h: (child.height ?? 0) + band })
          walk(child, x, y)
        }
      }
      walk(root, 0, 0)
      const stages = Array.from({ length: 10 }, (_, i) => `s${i}`)
      const across = direction === 'RIGHT' ? 'y' : 'x'
      const along = direction === 'RIGHT' ? 'x' : 'y'
      const read = [...stages].sort(
        (a, b) =>
          (boxes.get(a)?.[across] ?? 0) - (boxes.get(b)?.[across] ?? 0) ||
          (boxes.get(a)?.[along] ?? 0) - (boxes.get(b)?.[along] ?? 0),
      )

      expect(new Set(stages.map((id) => boxes.get(id)?.[across])).size).toBeGreaterThan(1)
      expect(read).toEqual(stages)
      // Each edge that crosses the group's border is one line from one box to the other.
      const lands = (point: { x: number; y: number } | undefined, id: string) => {
        const box = boxes.get(id)
        return (
          !!point &&
          !!box &&
          point.x >= box.x - 1 &&
          point.x <= box.x + box.w + 1 &&
          point.y >= box.y - 1 &&
          point.y <= box.y + box.h + 1
        )
      }
      for (const [from, to] of [
        ['users', 's0'],
        ['s9', 'crm'],
      ] as const) {
        const line = lines.get(`${from}>${to}`)
        expect(lands(line?.[0], from)).toBe(true)
        expect(lands(line?.[line.length - 1], to)).toBe(true)
      }
    },
  )

  it('is off unless the diagram asks for it', () => {
    expect(normalize({ nodes: [] }).wrap).toBe(false)
  })

  const groupedChain = (wrap: boolean) => ({
    wrap,
    nodes: [
      { id: 'vpc', kind: 'vpc', label: 'one big group' },
      ...Array.from({ length: 24 }, (_, i) => ({ id: `n${i}`, type: 'ecs', parent: 'vpc' })),
    ],
    edges: Array.from({ length: 23 }, (_, i) => ({ from: `n${i}`, to: `n${i + 1}` })),
  })

  // The same chain one level down used to come out as the flat strip `wrap` exists to prevent,
  // with nothing said about it: the strategy was set on the root graph only.
  it('folds a chain inside a group, not only one at the top level', async () => {
    const { layout } = await import('./index.js')
    const wide = await layout(normalize(groupedChain(false)))
    const folded = await layout(normalize(groupedChain(true)))

    expect(folded.width ?? 0).toBeLessThan((wide.width ?? 0) / 2)
    expect(folded.height ?? 0).toBeGreaterThan(wide.height ?? 0)
  })

  // Wrapping used to route these two to a point on no node, so the arrowhead claimed a
  // connection and showed nowhere. The label sizes decide where the fold falls, so both
  // graphs are kept as the agent runs wrote them.
  const strandedForwards = `
provider: test
direction: RIGHT
wrap: true
shape: card
nodes:
  - { id: s3_raw, type: ecs, label: "Amazon S3\\n원본 데이터 적재" }
  - { id: lambda_normalize, type: ecs, label: "AWS Lambda\\n정규화" }
  - { id: kinesis_stream, type: ecs, label: "Amazon Kinesis\\n스트리밍" }
  - { id: flink_aggregate, type: ecs, label: "Apache Flink\\n실시간 집계" }
  - { id: clickhouse, type: ecs, label: "ClickHouse\\n집계 데이터 적재" }
  - { id: grafana, type: ecs, label: "Grafana\\n대시보드" }
  - { id: glue_catalog, type: ecs, label: "Glue Data Catalog\\n스키마 관리" }
  - { id: sqs_dlq, type: ecs, label: "Amazon SQS DLQ\\n실패 이벤트" }
  - { id: airflow, type: ecs, label: "Apache Airflow\\n배치 재처리" }
edges:
  - { from: s3_raw, to: lambda_normalize, label: 객체 생성 }
  - { from: lambda_normalize, to: kinesis_stream, label: 정규화 이벤트 }
  - { from: kinesis_stream, to: flink_aggregate, label: 스트림 소비 }
  - { from: flink_aggregate, to: clickhouse, label: 집계 결과 }
  - { from: clickhouse, to: grafana, label: 조회 · 시각화 }
  - { from: glue_catalog, to: lambda_normalize, label: 스키마 제공, style: dashed }
  - { from: glue_catalog, to: flink_aggregate, label: 스키마 제공, style: dashed }
  - { from: lambda_normalize, to: sqs_dlq, label: 처리 실패, style: dashed }
  - { from: sqs_dlq, to: airflow, label: 배치 재처리 대상, style: dashed }
`

  const strandedBackwards = `
provider: test
direction: RIGHT
wrap: true
nodes:
  - { id: s3_raw, type: ecs, label: Raw Data Lake }
  - { id: lambda_norm, type: ecs, label: Normalizer }
  - { id: kinesis_stream, type: ecs, label: Ingestion Stream }
  - { id: flink_agg, type: ecs, label: Stream Aggregator }
  - { id: clickhouse_db, type: ecs, label: Analytics DB }
  - { id: grafana_dash, type: ecs, label: Monitoring & BI }
  - { id: sqs_dlq, type: ecs, label: Dead Letter Queue }
  - { id: glue_catalog, type: ecs, label: Schema Registry }
  - { id: airflow_batch, type: ecs, label: Batch Reprocessing }
edges:
  - { from: s3_raw, to: lambda_norm, label: S3 Event / Raw Log }
  - { from: lambda_norm, to: kinesis_stream, label: Normalized Event }
  - { from: lambda_norm, to: sqs_dlq, label: Parsing Failure, style: dashed }
  - { from: lambda_norm, to: glue_catalog, label: Schema Lookup, style: dashed }
  - { from: kinesis_stream, to: flink_agg, label: Event Stream }
  - { from: flink_agg, to: clickhouse_db, label: Aggregated Metrics }
  - { from: clickhouse_db, to: grafana_dash, label: Real-time Query }
  - { from: airflow_batch, to: s3_raw, label: Replay Raw Data, style: dashed }
  - { from: airflow_batch, to: sqs_dlq, label: Drain & Reprocess, style: dashed }
  - { from: airflow_batch, to: clickhouse_db, label: Batch Sync / Backfill, style: dashed }
`

  const strayEndpoints = (root: ElkNode) => {
    const boxes = new Map<string, { x: number; y: number; w: number; h: number }>()
    const measure = (node: ElkNode, ox = 0, oy = 0) => {
      for (const child of node.children ?? []) {
        const x = ox + (child.x ?? 0)
        const y = oy + (child.y ?? 0)
        boxes.set(child.id, { x, y, w: child.width ?? 0, h: child.height ?? 0 })
        measure(child, x, y)
      }
    }
    measure(root)

    const holds = (id: string, point: { x: number; y: number }) => {
      const box = boxes.get(id)
      if (!box) return false
      return (
        point.x >= box.x - 1.5 &&
        point.x <= box.x + box.w + 1.5 &&
        point.y >= box.y - 1.5 &&
        point.y <= box.y + box.h + 1.5
      )
    }

    const stray: string[] = []
    const walk = (node: ElkNode, ox = 0, oy = 0) => {
      for (const edge of node.edges ?? []) {
        for (const section of (edge as ElkExtendedEdge).sections ?? []) {
          const [from, to] = [edge.sources[0] ?? '', edge.targets[0] ?? '']
          const start = { x: section.startPoint.x + ox, y: section.startPoint.y + oy }
          const end = { x: section.endPoint.x + ox, y: section.endPoint.y + oy }
          if (!holds(from, start) || !holds(to, end)) stray.push(`${from}->${to}`)
        }
      }
      for (const child of node.children ?? []) {
        walk(child, ox + (child.x ?? 0), oy + (child.y ?? 0))
      }
    }
    walk(root)
    return stray
  }

  it('lands every arrowhead on the node the edge names', async () => {
    const { layout } = await import('./index.js')
    for (const source of [strandedForwards, strandedBackwards]) {
      expect(strayEndpoints(await layout(normalize(parseYaml(source))))).toEqual([])
    }
  })

  it('leaves a route elk got right alone', async () => {
    const { layout } = await import('./index.js')
    const root = await layout(
      normalize({
        nodes: [
          { id: 'a', type: 'ecs' },
          { id: 'b', type: 'ecs' },
        ],
        edges: [{ from: 'a', to: 'b' }],
      }),
    )
    // A rerouted edge always carries the two bends `route` puts in.
    const section = (root.edges?.[0] as ElkExtendedEdge).sections?.[0]
    expect(section?.bendPoints ?? []).toEqual([])
    expect(strayEndpoints(root)).toEqual([])
  })
})

describe('icon resolver', () => {
  it('resolves aliases to canonical slugs', () => {
    expect(createResolver(pack).resolve('ecs').viewBox).toBe('0 0 48 48')
  })

  it('errors with near-miss suggestions instead of substituting an icon', () => {
    expect(() => createResolver(pack).resolve('ecss')).toThrow(/Did you mean: ecs/)
  })

  it('suggests the slug that spells the guess out, however far apart they spell', () => {
    const wide = createResolver({
      provider: 'test',
      icons: {
        'amazon-kinesis': { viewBox: '0 0 1 1', content: '' },
        'managed-workflows-for-apache-airflow': { viewBox: '0 0 1 1', content: '' },
        akiflow: { viewBox: '0 0 1 1', content: '' },
      },
      aliases: {},
    })
    // Edit distance alone answered 'airflow' with 'akiflow', a different product.
    expect(() => wide.resolve('airflow')).toThrow(/managed-workflows-for-apache-airflow/)
    expect(() => wide.resolve('kinesis')).toThrow(/amazon-kinesis/)
  })

  it('reads a one-character slip as a typo before reaching for a longer name', () => {
    const both = createResolver({
      provider: 'test',
      icons: {
        ecs: { viewBox: '0 0 1 1', content: '' },
        purgecss: { viewBox: '0 0 1 1', content: '' },
      },
      aliases: {},
    })
    // 'purgecss' ends with 'ecss', so a word-edge rule alone answers the typo with it.
    expect(() => both.resolve('ecss')).toThrow(/ecs\?$|ecs,/)
  })

  it('names the loaded pack when nothing comes close', () => {
    expect(() => createResolver(pack).resolve('bigquery')).toThrow(
      /Not in the loaded icon pack: test/,
    )
  })

  it('says so when no pack is registered at all', () => {
    expect(() => createResolver().resolve('ecs')).toThrow(/No icon pack registered/)
  })
})

const crossing = `
provider: test
nodes:
  - { id: vpc, kind: vpc, label: Production VPC }
  - { id: api, type: ecs, label: API, parent: vpc }
  - { id: cdn, type: ecs, label: CDN }
edges:
  - { from: cdn, to: api }
`

const empty = `
provider: test
nodes:
  - { id: a, type: ecs, kind: Amazon ECS, label: Raw Data Lake }
  - { id: b, type: rds, kind: Amazon RDS, label: Normalizer }
edges:
  - { from: a, to: b }
`

describe('layout', () => {
  it('hangs an edge off the lowest container holding both endpoints', async () => {
    const { layout, parse } = await import('./index.js')
    const root = await layout(normalize(parse(nested)))
    const vpc = root.children?.find((child) => child.id === 'vpc')

    expect(root.edges ?? []).toHaveLength(0)
    expect(vpc?.edges?.map((edge) => edge.id)).toEqual(['e0'])
  })

  it('keeps an edge that crosses a group boundary on the root', async () => {
    const { layout, parse } = await import('./index.js')
    const root = await layout(normalize(parse(crossing)))
    const vpc = root.children?.find((child) => child.id === 'vpc')

    expect(root.edges?.map((edge) => edge.id)).toEqual(['e0'])
    expect(vpc?.edges ?? []).toHaveLength(0)
  })

  // `kind` makes a group of an entry that names no children, so an agent writing it as a
  // service name turns every node into one of these.
  it('keeps an empty group tall enough to hold its own header', async () => {
    const { layout, parse } = await import('./index.js')
    const root = await layout(normalize(parse(empty)))

    for (const child of root.children ?? []) {
      expect(child.height ?? 0).toBeGreaterThanOrEqual(GROUP_HEADER)
    }
  })

  it('starts a line leaving an icon from below at the foot of its label', async () => {
    const { layout } = await import('./index.js')
    const root = await layout(
      normalize({
        provider: 'test',
        direction: 'DOWN',
        nodes: [
          { id: 'a', type: 'ecs', label: 'api\n(Fargate)' },
          { id: 'b', type: 'rds' },
        ],
        edges: [{ from: 'a', to: 'b' }],
      }),
    )
    const a = root.children?.find((child) => child.id === 'a') as ElkNode
    const start = (root.edges?.[0] as ElkExtendedEdge).sections?.[0]?.startPoint

    expect(start?.y).toBe((a.y ?? 0) + (a.height ?? 0) + (a.labels?.[0]?.height ?? 0))
  })

  it('moves a group title off a line that crosses its header', async () => {
    const { layout } = await import('./index.js')
    const root = await layout(
      normalize({
        provider: 'test',
        direction: 'DOWN',
        nodes: [
          { id: 'users', type: 'ecs' },
          { id: 'g', kind: 'group', label: 'Production workload' },
          { id: 'a', type: 'ecs', parent: 'g' },
          { id: 'b', type: 'rds', parent: 'g' },
          { id: 'c', type: 'rds', parent: 'g' },
        ],
        edges: [{ from: 'users', to: 'a' }],
      }),
    )
    const g = root.children?.find((child) => child.id === 'g') as ElkNode
    const end = (root.edges?.[0] as ElkExtendedEdge).sections?.[0]?.endPoint as { x: number }
    const shift = g.labels?.[0]?.x ?? 0
    const left = (g.x ?? 0) + GROUP_LABEL_INSET + shift
    const right = left + labelWidth('Production workload', GROUP_LABEL_SIZE)

    expect(shift).toBeGreaterThan(0)
    expect(end.x < left || end.x > right).toBe(true)
  })
})

const labelled = (label: string) => ({
  provider: 'test',
  nodes: [
    { id: 'a', type: 'ecs', label },
    { id: 'b', type: 'rds', label },
  ],
})

describe('label sizing', () => {
  it('reserves more room for full-width labels than latin ones of equal length', async () => {
    const { layout } = await import('./index.js')
    // Equal character count, different script.
    const latin = await layout(normalize(labelled('abcdefg')))
    const hangul = await layout(normalize(labelled('가나다라마바사')))

    expect(hangul.width ?? 0).toBeGreaterThan(latin.width ?? 0)
  })
})

const untyped = `
provider: test
nodes:
  - { id: api, type: ecs, label: API }
  - { id: atlas, label: MongoDB Atlas }
edges:
  - { from: api, to: atlas }
`

describe('nodes without a type', () => {
  it('are allowed — not every component has a vendor icon', () => {
    expect(() => normalize(parseYaml(untyped))).not.toThrow()
  })

  it('still rejects a misspelled key rather than treating it as untyped', () => {
    expect(() => normalize({ nodes: [{ id: 'a', typ: 'ecs' }] })).toThrow(/Unrecognized key/)
  })

  it('renders as a labelled box, and a typed one keeps its icon', async () => {
    const svg = await renderToSvg(untyped, { icons: pack })
    expect(svg).toContain('MongoDB Atlas')
    // The icon body only comes from the typed node.
    expect(svg.match(/<rect width="48" height="48"\/>/g) ?? []).toHaveLength(1)
  })
})

const badged = `
provider: test
nodes:
  - id: box
    kind: instance
    type: ecs
    label: host
    children:
      - { id: proc, label: process }
`

describe('container icons', () => {
  it('draws the container icon once, beside its label', async () => {
    const svg = await renderToSvg(badged, { icons: pack })
    expect(svg).toContain('host')
    expect(svg.match(/<rect width="48" height="48"\/>/g) ?? []).toHaveLength(1)
  })
})

describe('multi-line labels', () => {
  it('splits on newlines and reserves room for the extra lines', async () => {
    const { layout } = await import('./index.js')
    const one = await layout(normalize({ nodes: [{ id: 'a', type: 'ecs', label: 'name' }] }))
    const three = await layout(
      normalize({ nodes: [{ id: 'a', type: 'ecs', label: 'name\n(id)\n(url)' }] }),
    )

    expect(three.height ?? 0).toBeGreaterThan(one.height ?? 0)
  })

  it('renders each line as its own tspan', async () => {
    const svg = await renderToSvg(
      { provider: 'test', nodes: [{ id: 'a', type: 'ecs', label: 'name\n(id)' }] },
      { icons: pack },
    )
    expect((svg.match(/<tspan/g) ?? []).length).toBe(2)
  })
})

describe('card shape', () => {
  it('puts the label beside the mark instead of under it', async () => {
    const icon = await renderToSvg(
      { provider: 'test', nodes: [{ id: 'a', type: 'ecs', label: 'API' }] },
      { icons: pack },
    )
    const card = await renderToSvg(
      { provider: 'test', shape: 'card', nodes: [{ id: 'a', type: 'ecs', label: 'API' }] },
      { icons: pack },
    )
    // A card is wider than tall; the icon form stacks and is not.
    expect(card).not.toBe(icon)
    expect(/<text x="(\d+)"/.exec(card)?.[1]).not.toBe('32')
  })

  it('lets a node override the diagram default', () => {
    const ir = normalize({
      provider: 'test',
      shape: 'card',
      nodes: [
        { id: 'a', type: 'ecs' },
        { id: 'b', type: 'rds', shape: 'icon' },
      ],
    })
    expect(ir.nodes.map((n) => n.shape)).toEqual(['card', 'icon'])
  })
})

describe('domain', () => {
  it('sits above the mark, apart from the service name', async () => {
    const svg = await renderToSvg(
      {
        provider: 'test',
        nodes: [{ id: 'a', type: 'ecs', label: 'API', domain: 'api.example.com' }],
      },
      { icons: pack },
    )
    const domainY = Number(/<text[^>]*font-size="11"[^>]*y="(\d+)"/.exec(svg)?.[1] ?? -1)
    const labelY = Number(/<text[^>]*y="(\d+)"[^>]*font-size="12"/.exec(svg)?.[1] ?? -1)
    expect(svg).toContain('api.example.com')
    expect(domainY).toBeLessThan(labelY)
  })
})

describe('title', () => {
  it('is drawn above the graph, not just in the accessible name', async () => {
    const svg = await renderToSvg(
      { provider: 'test', title: 'Production', nodes: [{ id: 'a', type: 'ecs' }] },
      { icons: pack },
    )
    expect(svg).toContain('>Production</text>')
  })

  it('leaves the canvas alone when absent', async () => {
    const doc = { provider: 'test', nodes: [{ id: 'a', type: 'ecs' }] }
    const bare = await renderToSvg(doc, { icons: pack })
    const titled = await renderToSvg({ ...doc, title: 'Production' }, { icons: pack })
    const heightOf = (svg: string) => Number(/height="(\d+)"/.exec(svg)?.[1])

    expect(heightOf(titled)).toBeGreaterThan(heightOf(bare))
  })

  it('widens the canvas for a title longer than the graph', async () => {
    const doc = { provider: 'test', nodes: [{ id: 'a', type: 'ecs' }] }
    const widthOf = (svg: string) => Number(/width="(\d+)"/.exec(svg)?.[1])
    const bare = await renderToSvg(doc, { icons: pack })
    const long = await renderToSvg({ ...doc, title: 'A'.repeat(80) }, { icons: pack })

    expect(widthOf(long)).toBeGreaterThan(widthOf(bare))
  })
})

describe('scenarios', () => {
  it('refuses a name no scenario declares, with the declared names attached', () => {
    expect(() =>
      normalize({
        scenarios: [{ id: 'normal' }],
        nodes: [{ id: 'a', type: 'ecs', when: ['typo'] }],
      }),
    ).toThrow(/'typo'.*not declared/s)
  })

  it('says so when the diagram declares no scenarios at all', () => {
    expect(() => normalize({ nodes: [{ id: 'a', type: 'ecs', down: ['gone'] }] })).toThrow(
      /declares no `scenarios`/,
    )
  })

  it('leaves the still SVG free of the scenario layer', async () => {
    const { renderToSvg: draw } = await import('./index.js')
    const svg = await draw(scened, { icons: pack })
    // The picture shows every element; only the page can hold a state.
    expect(svg).not.toContain('data-when')
    expect(svg).not.toContain('archdraw-off')
  })
})

const built = `
provider: test
groups:
  - id: box
    kind: vm
    label: the host
    status: done
    children:
      - { id: api, type: ecs, label: API, status: in_progress }
      - { id: cache, type: rds, label: Cache, status: done }
nodes:
  - { id: warehouse, type: rds, label: Warehouse, status: blocked }
edges:
  - { from: api, to: cache, label: get, status: planned }
  - { from: api, to: warehouse, label: load, status: done }
`

/** One per done badge: the tick is drawn, not written, so it survives a render with no fonts. */
const ticks = (svg: string) => svg.match(/M -3\.4 0\.2/g) ?? []

describe('status', () => {
  it('draws a legend naming only the states the diagram uses', async () => {
    const svg = await renderToSvg(built, { icons: pack })

    expect(svg).toContain('planned')
    expect(svg).toContain('in progress')
    expect(svg).toContain('blocked')
    expect(svg).toContain('done')
    // Nothing is `in_progress` in the legend: it reads in words, not in field values.
    expect(svg).not.toContain('in_progress<')
  })

  it('leaves a diagram that says nothing about status exactly as it was', async () => {
    const svg = await renderToSvg(nested, { icons: pack })
    expect(svg).not.toContain('archdraw-arrow-')
    expect(ticks(svg)).toHaveLength(0)
    // No legend band, so the drawing keeps the height ELK gave it.
    expect(svg).not.toContain('planned')
  })

  it('keeps a group status off the children inside it', async () => {
    const svg = await renderToSvg(built, { icons: pack })
    // Four ticks, all accounted for: the group, `cache`, the `load` edge, and the legend row.
    // `api` sits inside a done group and is not one of them.
    expect(ticks(svg)).toHaveLength(4)
  })

  it('draws an unbuilt connection in its own colour and a built one as a plain line', async () => {
    const svg = await renderToSvg(built, { icons: pack })
    expect(svg).toContain('archdraw-arrow-planned')
    expect(svg).toContain(String(defaultTheme.statusPlanned))
    // `done` is the ordinary line: a connection that exists needs no special reading.
    expect(svg).not.toContain('archdraw-arrow-done')
  })

  it('refuses a state that is not one of the four', async () => {
    expect(() => normalize({ nodes: [{ id: 'a', type: 'ecs', status: 'shipped' }] })).toThrow(
      DiagramError,
    )
  })

  it('does not animate a connection that is not built', async () => {
    const html = await renderToHtml(built, { icons: pack })
    // Two edges, one of them planned: only the built one moves.
    expect(html.match(/class="archdraw-flow"/g)).toHaveLength(1)
  })

  it('animates an unbuilt connection when the file asks it to', async () => {
    const asked = built.replace(
      'label: get, status: planned',
      'label: get, status: planned, animation: flow',
    )
    const html = await renderToHtml(asked, { icons: pack })
    expect(html.match(/class="archdraw-flow"/g)).toHaveLength(2)
  })

  it('carries the legend into every target, unlike the scenario layer', async () => {
    const html = await renderToHtml(built, { icons: pack })
    expect(html).toContain('in progress')
  })
})

describe('stable ids', () => {
  const chain = `
provider: test
nodes:
  - { id: web, type: ecs }
  - { id: api, type: ecs }
  - { id: db, type: rds }
edges:
  - { from: web, to: api }
  - { from: api, to: db, label: write }
  - { from: api, to: db, label: read }
`
  const ids = (svg: string, attr: string) =>
    [...svg.matchAll(new RegExp(`${attr}="([^"]+)"`, 'g'))].map((match) => match[1]).sort()

  it('names every node and edge in the output, the same way on every render', async () => {
    const first = await renderToSvg(chain, { icons: pack })
    const second = await renderToSvg(chain, { icons: pack })

    expect(ids(first, 'data-node-id')).toEqual(['api', 'db', 'web'])
    // A second edge between the same pair takes a suffix; the first keeps the plain name.
    expect(ids(first, 'data-edge-id')).toEqual(['api-&gt;db', 'api-&gt;db#2', 'web-&gt;api'])
    expect(ids(second, 'data-edge-id')).toEqual(ids(first, 'data-edge-id'))
  })

  it('does not rename an edge when another is added ahead of it', () => {
    const before = normalize(parseYaml(chain)).edges.map((edge) => edge.id)
    const after = normalize(
      parseYaml(chain.replace('edges:\n', 'edges:\n  - { from: web, to: db }\n')),
    ).edges.map((edge) => edge.id)

    expect(after.slice(1)).toEqual(before)
  })

  it('keeps an id the file gives an edge', () => {
    const ir = normalize({
      nodes: [{ id: 'a' }, { id: 'b' }],
      edges: [{ id: 'a-to-b', from: 'a', to: 'b' }],
    })
    expect(ir.edges[0]?.id).toBe('a-to-b')
  })

  it('refuses two edges written with the same id', () => {
    expect(() =>
      normalize({
        nodes: [{ id: 'a' }, { id: 'b' }],
        edges: [
          { id: 'same', from: 'a', to: 'b' },
          { id: 'same', from: 'b', to: 'a' },
        ],
      }),
    ).toThrow(/Duplicate edge id 'same'/)
  })

  it('carries a status beside the id, where there is one', async () => {
    const svg = await renderToSvg(built, { icons: pack })
    expect(svg).toContain('data-node-id="api" data-status="in_progress"')
    expect(svg).toContain('data-edge-id="api-&gt;cache" data-status="planned"')
  })
})

const rolled = `
provider: test
rollup: true
groups:
  - id: host
    label: the host
    status: done
    children:
      - { id: a, type: ecs, status: deployed }
      - { id: b, type: ecs, status: in_progress }
      - { id: c, type: rds }
      - id: inner
        children:
          - { id: d, type: rds, status: done }
`

describe('deployed and rollup', () => {
  it("counts a group's contents at any depth, and only what says anything", () => {
    const ir = normalize(parseYaml(rolled))
    // `a` and `d` are finished — deployed counts as done — `b` is not, and `c` says nothing.
    expect(ir.nodes.find((node) => node.id === 'host')?.rollup).toEqual({ done: 2, total: 3 })
    expect(ir.nodes.find((node) => node.id === 'inner')?.rollup).toEqual({ done: 1, total: 1 })
  })

  it("writes the count in the header, apart from the group's own status", async () => {
    const svg = await renderToSvg(rolled, { icons: pack })
    expect(svg).toContain('2/3 done')
    expect(svg).toContain('data-node-id="host" data-status="done"')
  })

  it('stays off unless the diagram asks for it', async () => {
    const plain = rolled.replace('rollup: true\n', '')
    expect(normalize(parseYaml(plain)).nodes.every((node) => !node.rollup)).toBe(true)
    expect(await renderToSvg(plain, { icons: pack })).not.toContain('/3 done')
  })

  const running = `
provider: test
nodes:
  - { id: a, type: ecs }
  - { id: b, type: rds, status: deployed }
edges:
  - { from: a, to: b, status: deployed }
`

  it('names deployed in the legend and draws a deployed connection as a plain line', async () => {
    const svg = await renderToSvg(running, { icons: pack })
    expect(svg).toContain('>deployed<')
    expect(svg).not.toContain('archdraw-arrow-deployed')
  })

  it('animates a deployed connection', async () => {
    const html = await renderToHtml(running, { icons: pack })
    expect(html.match(/class="archdraw-flow"/g)).toHaveLength(1)
  })
})

describe('toJsonSchema', () => {
  it('carries the same field set the zod schema enforces', async () => {
    const { toJsonSchema } = await import('./index.js')
    const schema = toJsonSchema() as {
      properties: Record<string, { enum?: string[] }>
    }

    expect(Object.keys(schema.properties).sort()).toEqual([
      'animation',
      'colorKey',
      'diagram',
      'direction',
      'edges',
      'entry',
      'grid',
      'groups',
      'legend',
      'nodes',
      'provider',
      'rollup',
      'scenarios',
      'shape',
      'subtitle',
      'title',
      'wrap',
    ])
    expect(schema.properties.direction?.enum).toEqual(['RIGHT', 'DOWN'])
  })
})

describe('renderToSvg', () => {
  it('renders a stable SVG', async () => {
    const svg = await renderToSvg(nested, { icons: pack })
    expect(svg).toMatchSnapshot()
  })

  it('leaves the still picture unanimated', async () => {
    const svg = await renderToSvg(nested, { icons: pack })
    expect(svg).not.toContain('archdraw-flow')
  })
})

const sides = `
provider: test
groups:
  - id: outside
    label: Outside
    external: true
    children:
      - { id: browser, label: Browser }
nodes:
  - { id: api, type: ecs, label: api }
  - { id: db, type: rds, label: db }
  - { id: stripe, label: Stripe, external: true }
edges:
  - { from: browser, to: api }
  - { from: api, to: db }
  - { from: api, to: stripe }
`

describe('external', () => {
  it('carries the word of a group down to everything inside it', () => {
    const ir = normalize(parseYaml(sides))
    expect(ir.nodes.find((n) => n.id === 'browser')?.external).toBe(true)
    expect(ir.nodes.find((n) => n.id === 'api')?.external).toBe(false)
  })

  it('leaves a diagram that never says it entirely inside', () => {
    const ir = normalize(parseYaml(nested))
    expect(ir.nodes.every((n) => !n.external)).toBe(true)
  })
})

const scened = `
provider: test
scenarios:
  - { id: normal, label: steady state }
  - { id: cache-down, label: Redis is down }
nodes:
  - { id: api, type: ecs, label: API }
  - { id: cache, type: rds, label: Cache, down: [cache-down] }
  - { id: db, type: rds, label: DB }
edges:
  - { from: api, to: cache, label: get, when: [normal] }
  - { from: api, to: db, label: fallback, when: [cache-down] }
  - { from: api, to: db, label: write }
`

describe('renderToHtml', () => {
  it('animates one flow path per edge, over the drawn route', async () => {
    const html = await renderToHtml(nested, { icons: pack })
    const flows = html.match(/class="archdraw-flow"/g) ?? []
    // The overlay traces the same `d` as the line under it; a route ELK bent is followed, not cut.
    expect(flows).toHaveLength(1)
    expect(html).toContain('@keyframes archdraw-flow')
    expect(html).toContain('prefers-reduced-motion')
  })

  it('carries the whole page with it — no network and nothing to serve it from', async () => {
    const html = await renderToHtml(nested, { icons: pack })
    expect(html.startsWith('<!doctype html>')).toBe(true)
    expect(html).toContain('<svg')
    expect(html).not.toMatch(/(src|href)="https?:/)
  })

  it('colours a flow by the boundary it crosses', async () => {
    const html = await renderToHtml(sides, { icons: pack })
    // Three edges, three colours: in from outside, inside, and back out.
    expect(html.match(/class="archdraw-flow"/g)).toHaveLength(3)
    expect(html).toContain(`stroke="${defaultTheme.flowIn}"`)
    expect(html).toContain(`stroke="${defaultTheme.flow}"`)
    expect(html).toContain(`stroke="${defaultTheme.flowOut}"`)
    expect(html).toContain('from outside')
  })

  it('leaves the legend off a diagram that names nothing outside', async () => {
    const html = await renderToHtml(nested, { icons: pack })
    expect(html).not.toContain('from outside')
    expect(html.split('<div id="stage">')[1]?.split('</div>')[0]).not.toContain(
      String(defaultTheme.flowIn),
    )
  })

  it('draws a button per scenario and marks only what a scenario rules on', async () => {
    const html = await renderToHtml(scened, { icons: pack })

    expect(html).toContain('data-scene="normal"')
    expect(html).toContain('data-scene="cache-down"')
    expect(html).toContain('steady state')
    // `write` says nothing, so it is alive in every scene and carries no mark.
    expect(html.match(/data-when="/g)).toHaveLength(2)
    expect(html).toContain('data-down="cache-down"')
  })

  it('leaves the scenario layer out of a diagram that names none', async () => {
    const html = await renderToHtml(nested, { icons: pack })
    expect(html.split('<div id="stage">')[1]?.split('</div>')[0]).not.toContain('data-when')
    expect(html).not.toContain('data-scene=')
    expect(html.split('<div id="stage">')[1]?.split('</div>')[0]).not.toContain('archdraw-off')
  })

  it('paints the page in the theme the diagram was drawn with', async () => {
    const html = await renderToHtml(nested, { icons: pack, theme: darkTheme })
    expect(html).toContain(darkTheme.background)
    expect(html).toContain(String(darkTheme.flow))
  })
})

const dashedAcrossGroup = `
provider: test
groups:
  - id: vpc
    kind: vpc
    children:
      - { id: api, type: ecs, label: api }
nodes:
  - { id: telemetry, label: Datadog }
edges:
  - { from: api, to: telemetry, style: dashed }
`

describe('a dashed edge', () => {
  it('uses round dots alongside a solid container boundary', async () => {
    const svg = await renderToSvg(dashedAcrossGroup, { icons: pack })
    const groupRect = svg.match(/data-node-id="vpc"><rect[^>]*>/)?.[0]
    expect(groupRect).toBeDefined()
    expect(groupRect).not.toContain('stroke-dasharray')
    expect(svg).toContain('stroke-dasharray="1 5"')
    expect(svg).toContain('stroke-linecap="round"')
  })

  it('leaves a solid edge undashed', async () => {
    const svg = await renderToSvg(untyped, { icons: pack })
    expect(svg).not.toContain('stroke-linecap="round"')
  })
})

describe('a group declared without children', () => {
  const empty = `
provider: test
groups:
  - { id: g1, label: one }
  - { id: g2, label: two }
nodes:
  - { id: a, type: ecs, label: A, parent: g1 }
  - { id: b, type: rds, label: B, parent: g1 }
  - { id: c, type: ecs, label: C, parent: g2 }
edges:
  - { from: a, to: b }
  - { from: b, to: c }
`

  it('lays its children out instead of dropping them', async () => {
    const { layout } = await import('./index.js')
    const root = await layout(normalize(parseYaml(empty)))
    const ids = (node: ElkNode): string[] => [
      node.id,
      ...(node.children ?? []).flatMap((child) => ids(child)),
    ]
    // Read as a leaf, the group is drawn as an empty box and every child vanishes with it —
    // a render that succeeds and quietly loses three nodes is worse than one that refuses.
    expect(ids(root)).toEqual(expect.arrayContaining(['g1', 'g2', 'a', 'b', 'c']))
  })

  it('draws the children it holds', async () => {
    const svg = await renderToSvg(parseYaml(empty), { icons: pack })
    for (const label of ['A', 'B', 'C']) expect(svg).toContain(`>${label}<`)
  })
})

describe('detours', () => {
  it('measures a route against the direct line rather than counting boundaries', async () => {
    const { layout: runLayout, detours: findDetours } = await import('./layout.js')
    const ir = normalize(parseYaml(nested))
    const found = findDetours(ir, await runLayout(ir))
    // The nested example is small and laid out straight, so nothing is worth reporting.
    expect(found).toEqual([])
  })

  it('reports the pair an edge connects, not the elk id', async () => {
    const { layout: runLayout, detours: findDetours } = await import('./layout.js')
    const ir = normalize(parseYaml(nested))
    const all = findDetours(ir, await runLayout(ir), 0)
    expect(all.length).toBeGreaterThan(0)
    for (const detour of all) {
      expect(ir.nodes.some((node) => node.id === detour.from)).toBe(true)
      expect(ir.nodes.some((node) => node.id === detour.to)).toBe(true)
      expect(typeof detour.backward).toBe('boolean')
    }
  })
})
