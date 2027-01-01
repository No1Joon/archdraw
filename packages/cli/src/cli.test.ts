import { execFile, spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { decompressFrames, parseGIF } from 'gifuct-js'
import { describe, expect, it, vi } from 'vitest'

const cli = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist', 'cli.mjs')

/** Argument wiring only — the pipeline itself is covered in `@archdraw/core`. */
function run(args: string[], input = '') {
  return new Promise<{ code: number; stdout: string; stderr: string }>((done, fail) => {
    const child = execFile(
      process.execPath,
      [cli, ...args],
      { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
      (error, stdout, stderr) => {
        // A signal or a failed launch has no exit status; only a real exit is a result.
        if (error && typeof error.code !== 'number') fail(error)
        else done({ code: Number(error?.code ?? 0), stdout, stderr })
      },
    )
    // A command that rejects its arguments exits without reading stdin.
    child.stdin?.on('error', (error: NodeJS.ErrnoException) => {
      if (error.code !== 'EPIPE') fail(error)
    })
    child.stdin?.end(input)
  })
}

// Every test launches the CLI, so they overlap; the limit only has to catch a hang.
vi.setConfig({ testTimeout: 30_000 })

// Fail loudly rather than skip: a silently skipped CLI suite reads as a passing one.
if (!existsSync(cli)) throw new Error(`${cli} is missing — run \`pnpm build\` first.`)

const diagram =
  'nodes:\n  - { id: a, type: ecs }\n  - { id: b, type: rds }\nedges: [{ from: a, to: b }]\n'

// A wrapped chain with no group in it — the shape a model reaches for when told to keep the
// picture narrow. The two dashed edges reach back across the fold.
const wrappedChain = `provider: aws,brands
title: 데이터 수집·집계 파이프라인
direction: RIGHT
shape: card
wrap: true

nodes:
  - id: s3
    type: amazon-simple-storage-service
    label: S3 원본 데이터
  - id: lambda
    type: aws-lambda
    label: Lambda 정규화
  - id: kinesis
    type: amazon-kinesis-data-streams
    label: Kinesis 스트림
  - id: flink
    type: apacheflink
    label: Flink 실시간 집계
  - id: clickhouse
    type: clickhouse
    label: ClickHouse 분석 저장소
  - id: grafana
    type: grafana
    label: Grafana 대시보드
  - id: glue
    type: aws-glue-data-catalog
    label: Glue Data Catalog 스키마
  - id: dlq
    type: amazon-simple-queue-service
    label: SQS DLQ 실패 이벤트
  - id: airflow
    type: apacheairflow
    label: Airflow 배치 재처리

edges:
  - from: s3
    to: lambda
    label: 원본 이벤트
  - from: lambda
    to: kinesis
    label: 정규화 데이터
  - from: kinesis
    to: flink
    label: 스트리밍
  - from: flink
    to: clickhouse
    label: 집계 결과
  - from: clickhouse
    to: grafana
    label: 조회·시각화
  - from: glue
    to: lambda
    label: 스키마 참조
    style: dashed
  - from: glue
    to: flink
    label: 스키마 참조
    style: dashed
  - from: lambda
    to: dlq
    label: 정규화 실패
    style: dashed
  - from: flink
    to: dlq
    label: 처리 실패
    style: dashed
  - from: dlq
    to: airflow
    label: 실패건 수집
    style: dashed
  - from: airflow
    to: s3
    label: 배치 재처리
    style: dashed
`

// Real icon sizes decide where a wrap folds, so this one belongs with the bundled packs.
const wrappedGroups = `wrap: true
direction: DOWN
provider: aws

groups:
  - id: grp_ingest
    label: x
    children:
      - id: s3_raw
        label: x
        type: s3
      - id: glue
        label: x
        type: s3
      - id: lambda_norm
        label: x
        type: s3

  - id: grp_recovery
    label: x
    children:
      - id: sqs_dlq
        label: x
        type: s3
      - id: airflow
        label: x
        type: s3

  - id: grp_streaming
    label: x
    children:
      - id: kinesis
        label: x
        type: s3
      - id: flink
        label: x
        type: s3

  - id: grp_serving
    label: x
    children:
      - id: clickhouse
        label: x
        type: s3
      - id: grafana
        label: x
        type: s3

edges:
  - from: s3_raw
    to: lambda_norm
    label: x
  - from: lambda_norm
    to: glue
    label: x
    style: dashed
  - from: lambda_norm
    to: sqs_dlq
    label: x
  - from: sqs_dlq
    to: airflow
    label: x
  - from: airflow
    to: s3_raw
    label: x
    style: dashed
  - from: lambda_norm
    to: kinesis
    label: x
  - from: kinesis
    to: flink
    label: x
  - from: flink
    to: clickhouse
    label: x
  - from: clickhouse
    to: grafana
    label: x
`

describe.concurrent('a wrapped diagram with groups', () => {
  it('lays out instead of throwing out of elk', async () => {
    const { code, stdout, stderr } = await run(['-', '-p', 'aws'], wrappedGroups)
    // SINGLE_EDGE wrapping threw java.util.NoSuchElementException on exactly this shape.
    expect(stderr).not.toContain('NoSuchElement')
    expect(code).toBe(0)
    expect(stdout).toContain('<svg')
  })
})

describe.concurrent('archdraw types', () => {
  it('finds role pictograms by Korean keywords and English aliases', async () => {
    const { code, stdout } = await run(['types', '대기', 'decision', '실패', '-p', 'basic'])
    expect(code).toBe(0)
    expect(stdout).toContain('대기 -> basic-clock')
    expect(stdout).toContain('basic-hourglass')
    expect(stdout).toContain('basic-decision -> basic-branch')
    expect(stdout).toContain('실패 -> basic-error')
  })

  it('discovers the basic pack from the default cloud search', async () => {
    expect((await run(['types', 'basic-clock'])).stderr).toContain("Also in 'basic': basic-clock")
  })

  it('resolves an alias to its canonical slug', async () => {
    const { stdout } = await run(['types', 'ecs'])
    expect(stdout).toContain('ecs -> amazon-elastic-container-service')
  })

  it('honours -p on the subcommand, not the default command', async () => {
    const { stdout } = await run(['types', 'sql', '-p', 'gcp'])
    expect(stdout).toContain('cloud-sql')
    expect(stdout).not.toContain('amazon-')
  })

  it('merges packs when -p lists several', async () => {
    const { stdout } = await run(['types', 'redis', '-p', 'aws,brands'])
    // The self-hosted mark and the managed service are different things.
    expect(stdout).toContain('redis -> redis')
    expect(stdout).toContain('amazon-elasticache')
  })

  it('drops matches where the query is buried mid-word', async () => {
    const { stdout } = await run(['types', 'alb', '-p', 'aws,brands'])
    expect(stdout).toContain('alb -> elastic-load-balancing')
    // 'alb' sits inside all of these, and an agent reads the whole list.
    for (const noise of ['virtualbox', 'actualbudget', 'socialblade', 'thurgauerkantonalbank']) {
      expect(stdout).not.toContain(noise)
    }
  })

  it('keeps a match that starts a word, buried or not', async () => {
    const { stdout } = await run(['types', 'postgres', '-p', 'aws,brands'])
    // 'postgres' only ever appears inside 'postgresql' here — dropping it loses the answer.
    expect(stdout).toContain('amazon-aurora-postgresql-instance')
  })

  it('leads with the closest match', async () => {
    const { stdout } = await run(['types', 'rds', '-p', 'aws'])
    expect(stdout.split('\n')[0]).toBe('rds -> amazon-rds')
  })

  it('surfaces the ECS icons whose slug spells the service out', async () => {
    const { stdout } = await run(['types', 'ecs', '-p', 'aws'])
    // None of these carry 'ecs' in the slug, so only an alias puts them in front of an agent.
    expect(stdout).toContain('ecs-task -> amazon-elastic-container-service-task')
    expect(stdout).toContain('ecs-service -> amazon-elastic-container-service-service')
  })

  it('shows the self-hosted mark beside the managed service', async () => {
    const { stdout } = await run(['types', 'airflow', '-p', 'aws,brands'])
    // brands runs its words together, so a rule that only reads word starts loses this one.
    expect(stdout).toContain('apacheairflow')
    expect(stdout).toContain('amazon-managed-workflows-for-apache-airflow')
  })

  it('fails with a hint when nothing matches', async () => {
    const { code, stderr } = await run(['types', 'zzzz'])
    expect(code).toBe(1)
    expect(stderr).toMatch(/No type matches/)
  })

  it('names the pack that answers when the loaded one does not', async () => {
    const { stderr } = await run(['types', 'clickhouse'])
    // 'another pack: aws, gcp, brands' leaves the caller to try all three.
    expect(stderr).toContain("Also in 'brands': clickhouse")
    expect(stderr).toContain('-p aws,brands')
  })

  it('names the self-hosted mark another pack holds even when this one answers', async () => {
    const { stdout, stderr } = await run(['types', 'flink'])
    // An answer from aws alone reads as if the managed service were the only Flink there is.
    expect(stdout).toContain('amazon-managed-service-for-apache-flink')
    expect(stderr).toContain("Also in 'brands': apacheflink")
  })

  it('counts an alias and its slug as one answer in that note', async () => {
    const { stderr } = await run(['types', 'airflow'])
    expect(stderr).toContain("Also in 'brands': apacheairflow.")
  })

  it('answers several queries in one run, each under its own heading', async () => {
    // A diagram needs a dozen types looked up; one call per service costs seconds each.
    const { code, stdout } = await run(['types', 'lambda', 'flink', '-p', 'aws,brands'])
    expect(code).toBe(0)
    expect(stdout).toContain('# lambda')
    expect(stdout).toContain('lambda -> aws-lambda')
    expect(stdout).toContain('# flink')
    expect(stdout).toContain('apacheflink')
  })

  it('leaves a single query’s output exactly as it was', async () => {
    expect((await run(['types', 'lambda'])).stdout.startsWith('lambda -> aws-lambda')).toBe(true)
  })

  it('shortlists each query of a batch so one cannot fill the answer', async () => {
    const alone = (await run(['types', 's3'])).stdout.trim().split('\n').length
    const batched = (await run(['types', 's3', 'lambda'])).stdout.trim().split('\n')
    expect(alone).toBeGreaterThan(20)
    expect(batched.filter((line) => line.startsWith('amazon-simple-storage')).length).toBeLessThan(
      alone,
    )
  })

  it('still answers the queries that landed when one of them misses', async () => {
    const { code, stdout, stderr } = await run(['types', 'lambda', 'kinesiss'])
    expect(stdout).toContain('lambda -> aws-lambda')
    expect(stderr).toContain("No type matches 'kinesiss'")
    // A miss is a type the diagram cannot use, so the run fails even beside a good answer.
    expect(code).toBe(1)
  })

  it('does not volunteer a pack whose only match is a word ending', async () => {
    const { stderr } = await run(['types', 'rds'])
    // 'rds' does end 'awwwards', and nobody asking about RDS wants to hear it.
    expect(stderr).not.toContain('awwwards')
    expect(stderr).not.toContain('Also in')
  })

  it('keeps the note off stdout, which a caller may be parsing', async () => {
    const { stdout } = await run(['types', 'flink'])
    expect(stdout).not.toContain('Also in')
  })
})

describe.concurrent('the detour note', () => {
  it('names the edge that pays for a group boundary', async () => {
    const { code, stderr } = await run([
      'examples/growth.yaml',
      '-p',
      'aws,brands',
      '-o',
      '/dev/null',
    ])
    expect(code).toBe(0)
    expect(stderr).toContain('queue -> worker')
    // It runs against the layout direction, so telling the author to regroup would mislead.
    expect(stderr).toContain('against direction: RIGHT')
    expect(stderr).not.toContain('putting the pair in one group')
  })

  it('stays quiet on a diagram that lays out straight', async () => {
    const { stderr } = await run(['examples/startup.yaml', '-p', 'aws,brands', '-o', '/dev/null'])
    // A false note costs more than a missing one: an agent would regroup a fine diagram.
    expect(stderr).not.toMatch(/routes? far around/)
  })

  it('never reaches stdout, which may be the SVG', async () => {
    const { stdout } = await run(['examples/growth.yaml', '-p', 'aws,brands'])
    expect(stdout).toContain('<svg')
    expect(stdout).not.toMatch(/direct line/)
  })

  it('blames the wrap, not a boundary, on a diagram that has no groups', async () => {
    const { stderr } = await run(['-', '-p', 'aws,brands', '-o', '/dev/null'], wrappedChain)
    expect(stderr).toMatch(/routes? far around/)
    // There is nothing to regroup here, so the group advice would send an agent nowhere.
    expect(stderr).toContain('spans two rows of the wrap')
    expect(stderr).not.toContain('crosses a group boundary')
    expect(stderr).not.toContain('putting the pair in one group')
  })
})

describe.concurrent('the note on a diagram that only renders here', () => {
  const short = 'provider: aws\nnodes:\n  - { id: a, type: apacheflink, label: x }\n'

  it('names the types the file’s own provider does not cover', async () => {
    const { code, stderr } = await run(['-', '-p', 'aws,brands', '--check'], short)
    expect(code).toBe(0)
    expect(stderr).toContain('apacheflink')
    expect(stderr).toContain('provider: aws,brands')
  })

  it('stays quiet when the file renders on its own', async () => {
    const { stderr } = await run(['-', '-p', 'aws,brands', '--check'], diagram)
    // `-p` is also just an override; only a file that cannot stand alone is worth a word.
    expect(stderr).not.toContain('nowhere else')
  })
})

describe.concurrent('the note on a literal line break', () => {
  it('names the labels that draw \\n as text', async () => {
    const escaped = 'nodes:\n  - { id: a, type: ecs, label: "one\\\\ntwo" }\n'
    const { code, stderr } = await run(['-', '--check'], escaped)
    expect(code).toBe(0)
    expect(stderr).toContain('literal \\n')
    expect(stderr).toContain('a')
  })

  it('stays quiet on a label that really does break', async () => {
    const real = 'nodes:\n  - { id: a, type: ecs, label: "one\\ntwo" }\n'
    expect((await run(['-', '--check'], real)).stderr).not.toContain('literal')
  })
})

describe.concurrent('archdraw schema', () => {
  it('prints the input contract as JSON Schema', async () => {
    const { code, stdout } = await run(['schema'])
    const schema = JSON.parse(stdout)

    expect(code).toBe(0)
    expect(Object.keys(schema.properties)).toEqual(
      expect.arrayContaining(['provider', 'direction', 'nodes', 'edges']),
    )
  })

  it('--flat drops the nested children shape', async () => {
    expect(JSON.stringify(JSON.parse((await run(['schema', '--flat'])).stdout))).not.toContain(
      'children',
    )
  })
})

describe.concurrent('archdraw render', () => {
  it('reads stdin when the input is -', async () => {
    const { code, stdout } = await run(['-'], diagram)
    expect(code).toBe(0)
    expect(stdout).toMatch(/^<svg /)
  })

  it('--check validates and writes nothing', async () => {
    const { code, stdout, stderr } = await run(['-', '--check'], diagram)
    expect(code).toBe(0)
    expect(stdout).toBe('')
    expect(stderr.trim()).toBe('ok')
  })

  it('--check exits non-zero on an unknown type', async () => {
    const { code, stderr } = await run(['-', '--check'], 'nodes:\n  - { id: a, type: lambdaa }\n')
    expect(code).toBe(1)
    expect(stderr).toMatch(/Did you mean: lambda/)
  })
})

describe.concurrent('an .html out path', () => {
  it('writes a page that animates, where the same diagram as svg does not', async () => {
    const out = join(tmpdir(), 'archdraw-flow.html')
    rmSync(out, { force: true })
    const { code, stderr } = await run(['-', '-o', out], diagram)
    expect(code, stderr).toBe(0)
    const html = readFileSync(out, 'utf8')
    expect(html.startsWith('<!doctype html>')).toBe(true)
    expect(html).toContain('@keyframes archdraw-flow')
    expect((await run(['-'], diagram)).stdout).not.toContain('archdraw-flow')
  })
})

describe.concurrent('archdraw tabs', () => {
  it('embeds independent YAML and JSON diagrams in order with escaped labels', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'archdraw-tabs-'))
    try {
      const overview = join(dir, 'overview.yaml')
      const processing = join(dir, 'processing.json')
      const admin = join(dir, 'admin.yaml')
      const out = join(dir, 'architecture.html')
      writeFileSync(overview, `title: 'Overview "</script>"'\nnodes: [{ id: api }]`)
      writeFileSync(processing, JSON.stringify({ nodes: [{ id: 'worker' }] }))
      writeFileSync(admin, 'title: 관리자 화면\nnodes: [{ id: dashboard }]')
      const result = await run([
        'tabs',
        overview,
        processing,
        admin,
        '--theme',
        'dark',
        '--title',
        'System',
        '-o',
        out,
      ])
      expect(result.code, result.stderr).toBe(0)

      const html = readFileSync(out, 'utf8')
      expect(html).toContain('<title>System</title>')
      expect(html).toContain('<h1>System</h1>')
      expect(html).toContain('Overview &quot;&lt;/script&gt;&quot;')
      expect(html).toMatch(/>processing<\/button>.*>관리자 화면<\/button>/s)
      const data = html.match(
        /<script type="application\/json" id="diagrams">(.*?)<\/script>/s,
      )?.[1]
      expect(data).not.toContain('<')
      const pages = JSON.parse(data ?? '')
      expect(pages).toEqual([
        expect.stringContaining('data-node-id="api"'),
        expect.stringContaining('data-node-id="worker"'),
        expect.stringContaining('data-node-id="dashboard"'),
      ])
      expect(pages[0]).toContain('background:#0d1117')
      expect(pages[0]).toContain('id="zoom-fit"')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('identifies a broken input without leaving a partial HTML file', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'archdraw-tabs-'))
    try {
      const overview = join(dir, 'overview.yaml')
      const broken = join(dir, 'broken.yaml')
      const out = join(dir, 'architecture.html')
      writeFileSync(overview, 'nodes: [{ id: api }]')
      writeFileSync(broken, 'nodes: [{ id: api, type: unknown-icon }]')
      const result = await run(['tabs', overview, broken, '-o', out])
      expect(result.code).toBe(1)
      expect(result.stderr).toContain('broken.yaml')
      expect(result.stderr).toContain('unknown-icon')
      expect(existsSync(out)).toBe(false)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe.concurrent('animated GIF output', () => {
  it('does not animate an inactive edge with an automatically generated id', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'archdraw-gif-inactive-'))
    try {
      const out = join(dir, 'inactive.gif')
      const source = `scenarios: [{id: normal}, {id: failure}]
nodes: [{id: a}, {id: b}]
edges: [{from: a, to: b, when: [failure]}]
`
      const result = await run(['-', '-o', out, '--scenario', 'normal', '-s', '1'], source)
      expect(result.code, result.stderr).toBe(0)
      const frames = decompressFrames(parseGIF(Uint8Array.from(readFileSync(out)).buffer), true)
      expect(frames[0]?.patch.every((value, index) => value === frames[12]?.patch[index])).toBe(
        true,
      )
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('writes a decodable looping animation with moving pixels and the PNG scale', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'archdraw-gif-'))
    try {
      const out = join(dir, 'animation.GIF')
      const result = await run(['-', '-o', out, '-s', '1'], diagram)
      expect(result.code, result.stderr).toBe(0)
      const bytes = readFileSync(out)
      expect(bytes.subarray(0, 6).toString()).toBe('GIF89a')
      const gif = parseGIF(Uint8Array.from(bytes).buffer)
      const frames = decompressFrames(gif, true)
      expect(frames).toHaveLength(24)
      expect(frames.every((frame) => frame.delay === 50)).toBe(true)
      expect(frames[0]?.patch.some((value, index) => value !== frames[12]?.patch[index])).toBe(true)
      const application = gif.frames.find((frame) => 'application' in frame)
      expect(
        application && 'application' in application && Array.from(application.application.blocks),
      ).toEqual([1, 0, 0])
      const png = join(dir, 'reference.png')
      expect((await run(['-', '-o', png, '-s', '1'], diagram)).code).toBe(0)
      const raster = readFileSync(png)
      expect([gif.lsd.width, gif.lsd.height]).toEqual([
        raster.readUInt32BE(16),
        raster.readUInt32BE(20),
      ])
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('retains scenario focus, collapsed groups, theme and layout diagnostics', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'archdraw-gif-view-'))
    const source = `scenarios: [{id: normal}, {id: failure}]
nodes:
  - {id: g}
  - {id: a, parent: g}
  - {id: b, parent: g}
  - {id: backup, when: [failure]}
edges: [{from: a, to: b}]
`
    try {
      const out = join(dir, 'view.gif')
      const diagnostics = join(dir, 'quality.json')
      const args = [
        '-',
        '--scenario',
        'normal',
        '--focus',
        '--collapse',
        'g',
        '--theme',
        'dark',
        '-s',
        '0.5',
      ]
      const result = await run([...args, '-o', out, '--diagnostics', diagnostics], source)
      expect(result.code, result.stderr).toBe(0)
      expect(JSON.parse(readFileSync(diagnostics, 'utf8')).version).toBe(1)
      const gif = parseGIF(Uint8Array.from(readFileSync(out)).buffer)
      const frame = decompressFrames(gif, true)[0]
      expect(frame?.patch.slice(0, 4)).toEqual(Uint8ClampedArray.of(13, 17, 23, 255))
      const png = join(dir, 'view.png')
      expect((await run([...args, '-o', png], source)).code).toBe(0)
      const raster = readFileSync(png)
      expect([gif.lsd.width, gif.lsd.height]).toEqual([
        raster.readUInt32BE(16),
        raster.readUInt32BE(20),
      ])
      expect((await run(['-', '-o', out, '--scenario', 'unknown'], source)).stderr).toContain(
        'Unknown scenario',
      )
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe.concurrent('provider resolution', () => {
  const gcp = 'provider: gcp\nnodes:\n  - { id: a, type: gke }\n'

  it("loads the packs the diagram's own provider names", async () => {
    const { code, stderr } = await run(['-', '--check'], gcp)
    expect(code).toBe(0)
    expect(stderr.trim()).toBe('ok')
  })

  it('lets -p override what the diagram asked for', async () => {
    const { code, stderr } = await run(['-', '-p', 'aws', '--check'], gcp)
    expect(code).toBe(1)
    expect(stderr).toMatch(/Unknown type 'gke'/)
  })
})

describe.concurrent('--scale', () => {
  it.each(['0', '-1', 'abc', '100'])('rejects %s before resvg sees it', async (scale) => {
    const { code, stderr } = await run(
      ['-', '-s', scale, '-o', join(tmpdir(), 'ad-scale.png')],
      diagram,
    )
    expect(code).toBe(1)
    expect(stderr).toMatch(/Scale must be a number/)
  })
})

describe.concurrent('--theme', () => {
  it('draws on a dark ground when asked', async () => {
    const { code, stdout } = await run(['-', '--theme', 'dark'], diagram)
    expect(code).toBe(0)
    expect(stdout).toContain('#0d1117')
  })

  it('defaults to the light palette', async () => {
    const { stdout } = await run(['-'], diagram)
    expect(stdout).toContain('#ffffff')
    expect(stdout).not.toContain('#0d1117')
  })

  it('names the themes it knows when given one it does not', async () => {
    const { code, stderr } = await run(['-', '--theme', 'bogus'], diagram)
    expect(code).toBe(1)
    expect(stderr).toMatch(/Known: light, dark/)
  })
})

describe.concurrent('PNG text', () => {
  // A missing font family makes resvg draw nothing at all. Comparing two labels of equal
  // length in the same script holds the layout fixed, so only the glyphs can differ —
  // a blank render makes the two identical.
  const png = async (label: string) => {
    const out = join(tmpdir(), `archdraw-font-${encodeURIComponent(label)}.png`)
    const { code, stderr } = await run(
      ['-', '-o', out],
      `nodes:\n  - { id: a, type: ecs, label: "${label}" }\n`,
    )
    if (code !== 0) throw new Error(stderr)
    const bytes = readFileSync(out)
    rmSync(out, { force: true })
    return bytes
  }

  it('draws Hangul labels rather than leaving them blank', async () => {
    expect((await png('가가가')).equals(await png('나나나'))).toBe(false)
  })

  it('draws latin labels rather than leaving them blank', async () => {
    expect((await png('IIII')).equals(await png('WWWW'))).toBe(false)
  })
})

describe.concurrent('icon packs together', () => {
  // Packs merge in `-p` order, so an alias that names another pack's slug silently changes
  // meaning with the order — exactly the wrong-icon substitution the packs exist to prevent.
  it('never lets one pack’s alias shadow another pack’s slug', async () => {
    const [aws, gcp, brands, basic] = await Promise.all([
      import('@archdraw/icons-aws'),
      import('@archdraw/icons-gcp'),
      import('@archdraw/icons-brands'),
      import('@archdraw/icons-basic'),
    ])
    const packs = [aws.awsIcons, gcp.gcpIcons, brands.brandIcons, basic.basicIcons]
    const shadows = packs.flatMap((pack) =>
      Object.keys(pack.aliases).flatMap((alias) =>
        packs
          .filter((other) => other !== pack && other.icons[alias])
          .map((other) => `${pack.provider}:${alias} shadows ${other.provider} slug '${alias}'`),
      ),
    )
    expect(shadows).toEqual([])
  })

  it('keeps self-hosted software distinct from the managed service', async () => {
    const { stdout } = await run(['types', 'redis', '-p', 'gcp,brands'])
    expect(stdout).toContain('redis')
    expect(stdout).not.toContain('memorystore')
  })
})

describe.concurrent('basic pictogram exports', () => {
  it('renders distinct icons in both themes and carries them into HTML and GIF', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'archdraw-basic-'))
    const source = (type: string) =>
      `provider: basic\nshape: card\nanimation: none\nnodes: [{id: wait, type: ${type}, label: 대기}]\n`
    try {
      for (const theme of ['light', 'dark']) {
        const a = join(dir, `${theme}-clock.png`),
          b = join(dir, `${theme}-error.png`)
        expect(
          (await run(['-', '--theme', theme, '-o', a, '-s', '1'], source('basic-clock'))).code,
        ).toBe(0)
        expect(
          (await run(['-', '--theme', theme, '-o', b, '-s', '1'], source('basic-error'))).code,
        ).toBe(0)
        expect(readFileSync(a).equals(readFileSync(b))).toBe(false)
        const svg = await run(['-', '--theme', theme], source('basic-clock'))
        expect(svg.stdout).toContain('stroke="currentColor"')
        expect(svg.stdout).toContain(`color:${theme === 'light' ? '#12181f' : '#e6edf3'}`)
      }
      const html = join(dir, 'view.html'),
        gif = join(dir, 'view.gif')
      expect((await run(['-', '-o', html], source('basic-clock'))).code).toBe(0)
      expect(readFileSync(html, 'utf8')).toContain('"monochrome":true')
      expect((await run(['-', '-o', gif, '-s', '1'], source('basic-clock'))).code).toBe(0)
      const frames = decompressFrames(parseGIF(Uint8Array.from(readFileSync(gif)).buffer), true)
      expect(frames).toHaveLength(24)
      expect(frames[0]?.patch).toEqual(frames[12]?.patch)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe.concurrent('serve', () => {
  it('redraws on save, and keeps the last drawing through a broken one', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'archdraw-serve-'))
    const file = join(dir, 'd.yaml')
    writeFileSync(file, diagram)
    const child = spawn('node', [cli, 'serve', file, '--watch', '--port', '0'])
    try {
      const url = await new Promise<string>((done, fail) => {
        let said = ''
        child.stderr.on('data', (chunk) => {
          said += chunk
          const found = said.match(/http:\/\/127\.0\.0\.1:\d+/)
          if (found) done(found[0])
        })
        child.on('exit', () => fail(new Error(said)))
      })
      const page = () => fetch(url).then((response) => response.text())

      const first = await page()
      expect(first).toContain('<svg')
      expect(first).toContain("new EventSource('/events')")

      const stream = await fetch(`${url}/events`)
      const reader = (stream.body as ReadableStream<Uint8Array>).getReader()
      const decoder = new TextDecoder()
      let heard = ''
      const until = async (name: string, times = 1) => {
        while (heard.split(`event: ${name}\n`).length - 1 < times) {
          const { value, done } = await reader.read()
          if (done) throw new Error(`stream ended before '${name}'`)
          heard += decoder.decode(value)
        }
      }

      await until('ok')
      writeFileSync(file, diagram.replaceAll('b', 'renamed'))
      await until('change')
      expect(await page()).toContain('renamed')

      writeFileSync(file, 'nodes: [{ id: a, type: lambdaa }]\n')
      await until('broken')
      // The page stays the last one that drew; the banner is what says the save was bad.
      expect(await page()).toContain('renamed')
      expect(heard).toContain('lambdaa')
      await reader.cancel()
    } finally {
      child.kill()
      rmSync(dir, { recursive: true, force: true })
    }
  }, 20000)

  it('refuses stdin, which it could not watch', async () => {
    const { code, stderr } = await run(['serve', '-'])
    expect(code).toBe(1)
    expect(stderr).toContain('not stdin')
  })

  it('exits on a broken file when it is not watching for the fix', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'archdraw-serve-'))
    const file = join(dir, 'd.yaml')
    writeFileSync(file, 'nodes: [{ id: a, type: lambdaa }]\n')
    try {
      const { code, stderr } = await run(['serve', file, '--port', '0'])
      expect(code).toBe(1)
      expect(stderr).toContain('lambdaa')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe.concurrent('scenario selection', () => {
  const scenes =
    'scenarios: [{ id: normal }, { id: failure }]\nnodes: [{ id: app }, { id: backup, when: [failure] }]'
  it('writes a focused static export and rejects an unknown selection', async () => {
    const selected = await run(['-', '--scenario', 'normal', '--focus'], scenes)
    expect(selected.code).toBe(0)
    expect(selected.stdout).toContain('data-node-id="app"')
    expect(selected.stdout).not.toContain('data-node-id="backup"')
    const invalid = await run(['-', '--scenario', 'typo'], scenes)
    expect(invalid.code).toBe(1)
    expect(invalid.stderr).toContain('Unknown scenario')
  })
})

describe.concurrent('group overviews', () => {
  const grouped =
    'groups: [{ id: project, collapsed: true, children: [{ id: api }] }]\nnodes: [{ id: monitor }]\nedges: [{ from: monitor, to: api }]'
  it('honors input collapse and command-line expansion overrides', async () => {
    const overview = await run(['-'], grouped)
    expect(overview.code).toBe(0)
    expect(overview.stdout).not.toContain('data-node-id="api"')
    const expanded = await run(['-', '--expand-all'], grouped)
    expect(expanded.code).toBe(0)
    expect(expanded.stdout).toContain('data-node-id="api"')
    const invalid = await run(['-', '--collapse', 'missing'], grouped)
    expect(invalid.code).toBe(1)
    expect(invalid.stderr).toContain('not a group')
  })
})

describe.concurrent('quality report output', () => {
  it('writes JSON alone on stdout and keeps SVG stdout clean when writing a report file', async () => {
    const json = await run(['-', '--diagnostics', '-'], diagram)
    expect(json.code).toBe(0)
    expect(JSON.parse(json.stdout)).toMatchObject({ version: 1, coordinateSpace: 'layout' })
    const dir = mkdtempSync(join(tmpdir(), 'archdraw-quality-'))
    try {
      const report = join(dir, 'quality.json')
      const rendered = await run(['-', '--diagnostics', report], diagram)
      expect(rendered.code).toBe(0)
      expect(rendered.stdout.startsWith('<svg')).toBe(true)
      expect(JSON.parse(readFileSync(report, 'utf8')).version).toBe(1)
      const conflict = await run(['-', '--diagnostics', report, '-o', report], diagram)
      expect(conflict.code).toBe(1)
      expect(conflict.stderr).toContain('must differ')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
  it('rejects layout diagnostics combined with validation-only and validates view options under --check', async () => {
    expect((await run(['-', '--check', '--diagnostics', '-'], diagram)).code).toBe(1)
    expect((await run(['-', '--check', '--focus'], diagram)).stderr).toContain('Focus requires')
    expect((await run(['-', '--check', '--scenario', 'typo'], diagram)).stderr).toContain(
      'Unknown scenario',
    )
  })
})

it.concurrent('ships usable design examples and rejects arbitrary filenames', async () => {
  expect((await run(['guide', 'sequence'])).stdout).toContain('booking-sequence')
  const sample = await run(['examples', 'booking-sequence'])
  expect(sample.stdout).toContain('diagram: sequence')
  expect((await run(['-', '--check'], sample.stdout)).code).toBe(0)
  expect((await run(['examples', '../package'])).code).toBe(1)
})
it.concurrent('imports HTTP operations and local model references without fetching remote files', async () => {
  const api = `openapi: 3.0.3
info: {title: Booking}
paths: {/orders: {get: {responses: {'200': {description: OK}}}}}
components:
  schemas:
    User: {properties: {id: {type: string}}}
    Order: {properties: {user: {$ref: '#/components/schemas/User'}}}
`
  expect((await run(['import', '-'], api)).stdout).toContain('/orders')
  const models = await run(['import', '-', '--models'], api)
  expect(JSON.parse(models.stdout).edges).toEqual([{ from: 'model1', to: 'model0', label: 'user' }])
  expect(
    (
      await run(
        ['import', '-', '--models'],
        api.replace('#/components/schemas/User', 'https://example.org/model'),
      )
    ).code,
  ).toBe(1)
})

it.concurrent.each([
  ['-', '--check', '--json'],
  ['import', '-'],
])('reads delayed, split UTF-8 through %s', async (...args) => {
  const data = Buffer.from(
    args[0] === 'import'
      ? 'openapi: 3.0.3\ninfo: {title: 예매}\npaths: {/a: {get: {responses: {200: {description: OK}}}}}'
      : 'nodes: [{id: a, label: 예매}]',
  )
  const child = spawn(process.execPath, [cli, ...args], { timeout: 8000 })
  const parts: Buffer[] = []
  child.stdout.on('data', (chunk) => parts.push(chunk))
  const result = new Promise((resolve) => child.once('close', resolve))
  const split = data.indexOf('예') + 1
  child.stdin.write(data.subarray(0, split))
  await new Promise((resolve) => setTimeout(resolve, 350))
  child.stdin.end(data.subarray(split))
  expect(await result).toBe(0)
  const output = JSON.parse(Buffer.concat(parts).toString())
  expect(args[0] === 'import' ? output.title : output.valid).toBe(
    args[0] === 'import' ? '예매' : true,
  )
})

it.concurrent('creates a system starter, lints it and renders three offline views without overwriting', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'archdraw-system-'))
  try {
    const yaml = join(dir, 'system.yaml')
    const html = join(dir, 'all.html')
    expect((await run(['init', 'system', '-o', yaml])).code).toBe(0)
    expect((await run(['init', 'grid', '-o', yaml])).code).toBe(1)
    expect(JSON.parse((await run(['lint', yaml, '--json'])).stdout)).toMatchObject({
      valid: true,
      warnings: 0,
    })
    const result = await run(['views', yaml, '-o', html])
    expect(result.code, result.stderr).toBe(0)
    expect(readFileSync(html, 'utf8').match(/role="tab"/g)).toHaveLength(3)
    expect((await run(['views', yaml, '-o', html])).code).toBe(1)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}, 15000)
it.concurrent('reports design warnings separately from invalid input', async () => {
  const result = await run(['lint', '-', '--strict', '--json'], 'nodes: [{id: a},{id: b}]')
  expect(result.code).toBe(1)
  expect(JSON.parse(result.stdout)).toMatchObject({ valid: true, warnings: 3 })
  expect(JSON.parse((await run(['lint', '-', '--json'], 'nodes: 42')).stdout).valid).toBe(false)
})
it.concurrent.each(['sql', 'prisma'])(
  'imports a %s file and validates the resulting diagram',
  async (format) => {
    const file = join(dirname(cli), '../../../docs/booking.' + format)
    const result = await run(['import', file])
    expect(result.code, result.stderr).toBe(0)
    expect(JSON.parse(result.stdout).edges).toHaveLength(1)
    expect((await run(['-', '--check'], result.stdout)).code).toBe(0)
  },
)
