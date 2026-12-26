import type { ElkNode } from 'elkjs'
import { BOX_HEIGHT, EDGE_LABEL_SIZE, LINE_HEIGHT, labelWidth, NODE_LABEL_SIZE } from './layout.js'
import type { Ir } from './normalize.js'

export function gridMetrics(ir: Ir) {
  const cols = ir.grid?.columns ?? 1
  const rows = ir.grid?.lanes?.length ?? ir.nodes.reduce((r, n) => Math.max(r, n.cell?.row ?? 1), 1)
  const left = (ir.grid?.lanes ?? []).reduce((w, s) => Math.max(w, labelWidth(s, 16) + 48), 16)
  const cellWidth = ir.nodes.reduce(
    (w, n) =>
      Math.max(
        w,
        labelWidth(n.label, NODE_LABEL_SIZE) + 56,
        labelWidth(n.callout ?? '', 14) + 44,
        labelWidth(n.annotation ?? '', 14) + 44,
      ),
    150,
  )
  const gap = ir.edges.reduce(
    (w, e) => Math.max(w, labelWidth(e.label ?? '', EDGE_LABEL_SIZE) + 56),
    70,
  )
  const counts = new Map<string, number>()
  const offsets = ir.edges.map((e) => {
    const key = [e.from, e.to].sort().join(':')
    const index = counts.get(key) ?? 0
    counts.set(key, index + 1)
    return { key, index }
  })
  const tracks = offsets.map(({ key, index }) => index - ((counts.get(key) ?? 1) - 1) / 2)
  const span = tracks.reduce((max, t) => Math.max(max, Math.abs(t)), 0)
  const rowHeight = ir.nodes.reduce(
    (h, n) => Math.max(h, boxHeight(n) + 120 + (n.annotation ? 62 : 0)),
    164 + span * 72,
  )
  return { left, cols, rows, cellWidth, gap, rowHeight, tracks }
}
function boxHeight(n: Ir['nodes'][number]) {
  return BOX_HEIGHT + (n.label.split('\n').length - 1) * LINE_HEIGHT + (n.callout ? 34 : 0)
}
export function gridLayout(ir: Ir): ElkNode {
  const { left, cols, rows, cellWidth, gap, rowHeight, tracks } = gridMetrics(ir)
  const children = ir.nodes.map((n) => {
    const { column, row } = n.cell ?? { column: 1, row: 1 }
    const height = boxHeight(n)
    const width = Math.max(
      126,
      labelWidth(n.label, NODE_LABEL_SIZE) + 48,
      labelWidth(n.callout ?? '', 14) + 40,
      labelWidth(n.annotation ?? '', 14) + 42,
    )
    const dx =
      ir.grid?.align === 'start'
        ? 0
        : ir.grid?.align === 'end'
          ? cellWidth - width
          : (cellWidth - width) / 2
    const x = left + 24 + (column - 1) * (cellWidth + gap) + dx
    const y =
      20 +
      (row - 0.5) * rowHeight -
      height / 2 -
      (ir.nodes.some((item) => item.annotation) ? 24 : 0)
    return { id: n.id, x, y, width, height, column, row }
  })
  const boxes = new Map(children.map((b) => [b.id, b]))
  const edges = ir.edges.map((e, i) => {
    const a = boxes.get(e.from)!
    const b = boxes.get(e.to)!
    const w = labelWidth(e.label ?? '', EDGE_LABEL_SIZE)
    const dx = Math.sign(b.column - a.column)
    const dy = Math.sign(b.row - a.row)
    const startPoint = { x: a.x + ((dx + 1) * a.width) / 2, y: a.y + a.height / 2 }
    const endPoint = { x: b.x + ((1 - dx) * b.width) / 2, y: b.y + b.height / 2 }
    const bendPoints: { x: number; y: number }[] = []
    const ax = startPoint.x + (dx * gap) / 2
    const bx = endPoint.x - (dx * gap) / 2
    let x = ax - w / 2,
      y = startPoint.y - EDGE_LABEL_SIZE - 8
    if (!dx && Math.abs(b.row - a.row) === 1) {
      const cx = (startPoint.x + endPoint.x) / 2
      const offset = (tracks[i] ?? 0) * 24
      startPoint.x = endPoint.x = cx + offset
      startPoint.y += (dy * a.height) / 2
      endPoint.y -= (dy * b.height) / 2
      x = cx + 14 + offset
      y = (startPoint.y + endPoint.y) / 2 - EDGE_LABEL_SIZE / 2 + (tracks[i] ?? 0) * 32
    } else if (!dx) {
      const right = a.x + a.width + 32
      startPoint.x = a.x + a.width
      endPoint.x = b.x + b.width
      bendPoints.push({ x: right, y: startPoint.y }, { x: right, y: endPoint.y })
      x = right + 10
      y = startPoint.y + (dy * rowHeight) / 2 - EDGE_LABEL_SIZE
    } else if (Math.abs(b.column - a.column) > 1) {
      const top = 20 + (a.row - 1) * rowHeight + 16
      bendPoints.push(
        { x: ax, y: startPoint.y },
        { x: ax, y: top },
        { x: bx, y: top },
        { x: bx, y: endPoint.y },
      )
    } else if (dy) {
      const mid = (startPoint.x + endPoint.x) / 2
      bendPoints.push({ x: mid, y: startPoint.y }, { x: mid, y: endPoint.y })
      x = mid - w / 2
      y = startPoint.y + (dy * rowHeight) / 2 - EDGE_LABEL_SIZE
    } else if (tracks[i]) {
      const lane = startPoint.y + (tracks[i] ?? 0) * 36
      startPoint.y += Math.sign(tracks[i] ?? 0) * 10
      endPoint.y += Math.sign(tracks[i] ?? 0) * 10
      const pad = dx * 18
      bendPoints.push(
        { x: startPoint.x + pad, y: startPoint.y },
        { x: startPoint.x + pad, y: lane },
        { x: endPoint.x - pad, y: lane },
        { x: endPoint.x - pad, y: endPoint.y },
      )
      y = lane - EDGE_LABEL_SIZE - 6
    }
    return {
      id: 'e' + i,
      sources: [e.from],
      targets: [e.to],
      sections: [{ id: 's' + i, startPoint, endPoint, bendPoints }],
      labels: e.label ? [{ text: e.label, x, y, width: w, height: EDGE_LABEL_SIZE + 4 }] : [],
    }
  })
  const extra = edges.reduce(
    (max, e) => Math.max(max, (e.labels[0]?.x ?? 0) + (e.labels[0]?.width ?? 0) + 20),
    0,
  )
  return {
    id: 'root',
    width: Math.max(extra, left + 48 + cols * cellWidth + (cols - 1) * gap),
    height: rows * rowHeight + 40,
    children,
    edges,
  }
}
