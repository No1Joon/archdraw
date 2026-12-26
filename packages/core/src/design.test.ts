import { expect, it } from 'vitest'
import { DiagramError, diagnose, layout, normalize, renderToSvg } from './index.js'

const nodes = [{ id: 'a' }, { id: 'b' }]
const edge = { from: 'a', to: 'b', step: '5-b', label: '차감', note: '재고 확인' }
it('renders a stage, step badge, sample and footer', async () => {
  const svg = await renderToSvg({
    subtitle: '목적',
    legend: ['실선'],
    groups: [{ id: 'g', stage: 1, children: nodes }],
    nodes: [{ id: 't', table: { headers: ['key', 'value'], rows: [['<x>', '37']] } }],
    edges: [edge],
  })
  for (const text of ['목적', '실선', '01 · g', '>5-b<', '차감', '재고 확인', '&lt;x&gt;', '37'])
    expect(svg).toContain(text)
})
it('rejects ambiguous steps and malformed sample rows', () => {
  expect(() => normalize({ nodes, edges: [edge, edge] })).toThrow(/Duplicate step/)
  expect(() => normalize({ nodes: [{ id: 'x', stage: 1 }] })).toThrow(DiagramError)
  expect(() => normalize({ nodes: [{ id: 'x', table: { headers: ['a'], rows: [[]] } }] })).toThrow(
    DiagramError,
  )
})

it('lays out messages in input order on separate lifelines', async () => {
  const svg = await renderToSvg({
    diagram: 'sequence',
    nodes,
    edges: [edge, { from: 'b', to: 'a', label: 'reply' }],
  })
  expect(svg.match(/<line /g)).toHaveLength(2)
  expect(svg.indexOf('차감')).toBeLessThan(svg.indexOf('reply'))
  expect(() =>
    normalize({ diagram: 'sequence', nodes, edges: [{ from: 'a', to: 'a', layout: 'back' }] }),
  ).toThrow(DiagramError)
})

it('suggests a legend and action labels without rejecting mixed flows', async () => {
  const ir = normalize({
    nodes,
    edges: [
      { from: 'a', to: 'b', step: '1' },
      { from: 'b', to: 'a', style: 'dashed' },
    ],
  })
  const codes = diagnose(ir, await layout(ir)).diagnostics.map((item) => item.code)
  expect(codes).toContain('missing-legend')
  expect(codes).toContain('unnamed-step')
})

it('distinguishes use-case goals and states from plain boxes', async () => {
  const goals = await renderToSvg({
    diagram: 'use-case',
    groups: [{ id: 'service', children: nodes }],
  })
  expect(goals.match(/<ellipse /g)).toHaveLength(2)
  expect(await renderToSvg({ diagram: 'state', nodes })).toContain('rx="20"')
})

it('pins ERD connections to the requested rows and renders both multiplicities', async () => {
  const tables = ['a', 'b'].map((id) => ({ id, columns: [{ name: 'id' }, { name: 'owner' }] }))
  const relation = { from: 'a', to: 'b', fromColumn: 'owner', toColumn: 'id', cardinality: 'N:1' }
  const input = { diagram: 'erd', nodes: tables, edges: [relation] }
  const root = await layout(normalize(input))
  const route = root.edges?.[0]?.sections?.[0]
  expect(route?.startPoint.y).toBe((root.children?.find((n) => n.id === 'a')?.y ?? 0) + 90)
  expect(route?.endPoint.y).toBe((root.children?.find((n) => n.id === 'b')?.y ?? 0) + 58)
  const svg = await renderToSvg(input)
  expect(svg).toContain('data-end="many"')
  expect(svg).toContain('data-end="one"')
  expect(() => normalize({ ...input, edges: [{ ...relation, toColumn: 'missing' }] })).toThrow(
    /column endpoint/,
  )
})
it('reserves space for self calls, loops and alternatives', async () => {
  const messages = ['loop', 'loop', 'alt', 'else'].map((kind, i) => ({
    from: 'a',
    to: i === 0 ? 'a' : 'b',
    label: 'check',
    fragment: { kind, condition: kind },
  }))
  const input = { diagram: 'sequence', nodes, edges: messages }
  const svg = await renderToSvg(input)
  expect(svg.match(/data-fragment=/g)).toHaveLength(3)
  const ir = normalize(input)
  const root = await layout(ir)
  expect(diagnose(ir, root).diagnostics.filter((d) => d.code === 'edge-detour')).toEqual([])
  const route = root.edges?.[0]?.sections?.[0]
  expect(route?.bendPoints).toHaveLength(2)
  expect(() => normalize({ ...input, edges: messages.slice(-1) })).toThrow(/fragment/)
})
it('draws escaped callouts and limits colors to hex RGB', async () => {
  const svg = await renderToSvg({ nodes: [{ id: 'x', color: '#123456', callout: 'x < y' }] })
  expect(svg).toContain('x &lt; y')
  expect(svg).toContain('stroke="#123456"')
  expect(() => normalize({ nodes: [{ id: 'x', color: 'url(#x)' }] })).toThrow(DiagramError)
})

it('places cells in swimlanes, checks collisions and highlights overload', async () => {
  const grid = { columns: 2, lanes: ['client', 'server'] }
  const cell = { row: 2, column: 2 }
  const diagram = {
    grid,
    nodes: [{ id: 'b', cell, annotation: 'Store' }, { id: 'a' }],
    edges: [{ ...edge, traffic: { rate: 11, capacity: 10 } }],
  }
  const svg = await renderToSvg(diagram)
  for (const label of ['client', 'server', 'Store', 'OVERLOAD']) expect(svg).toContain(label)
  expect(() => normalize({ ...diagram, nodes: nodes.map((n) => ({ ...n, cell })) })).toThrow(
    /grid cell/,
  )
  expect(() => normalize({ ...diagram, grid: { columns: 1 } })).toThrow(/grid cell/)
})
it('nests alternatives in parallel frames and renders activation bars', async () => {
  const parallel = { kind: 'par', condition: 'fanout' }
  const svg = await renderToSvg({
    diagram: 'sequence',
    nodes,
    edges: [
      { ...edge, activate: true, fragments: [parallel, { kind: 'alt', condition: 'ok' }] },
      {
        from: 'b',
        to: 'a',
        role: 'response',
        fragments: [parallel, { kind: 'else', condition: 'error' }],
      },
    ],
  })
  expect(svg.match(/data-fragment=/g)).toHaveLength(3)
  expect(svg).toContain('data-activation="b"')
})
it('displays nullable, unique and indexed columns and rejects nullable primary keys', async () => {
  const columns = [
    { name: 'id', primaryKey: true },
    { name: 'code', unique: true, index: true, nullable: true },
  ]
  expect(await renderToSvg({ nodes: [{ id: 't', columns }] })).toContain('UQ · IDX · NULL')
  expect(() =>
    normalize({
      nodes: [{ id: 't', columns: [{ name: 'id', primaryKey: true, nullable: true }] }],
    }),
  ).toThrow(/primary key/)
})
