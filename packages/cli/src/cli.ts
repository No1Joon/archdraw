#!/usr/bin/env node
import { readdirSync, readFileSync, watch, writeFileSync } from 'node:fs'
import { createServer, type Server, type ServerResponse } from 'node:http'
import { createRequire } from 'node:module'
import type { AddressInfo } from 'node:net'
import { basename, dirname, extname, join, resolve } from 'node:path'
import { text } from 'node:stream/consumers'
import { fileURLToPath } from 'node:url'
import type { Detour, IconPack, Ir, QualityReport, RenderOptions, Theme } from '@archdraw/core'
import { Command } from 'commander'

async function readInput(path: string) {
  return path === '-' ? text(process.stdin) : readFileSync(path, 'utf8')
}

const providers = new Map<string, () => Promise<IconPack>>([
  ['aws', async () => (await import('@archdraw/icons-aws')).awsIcons],
  ['gcp', async () => (await import('@archdraw/icons-gcp')).gcpIcons],
  ['brands', async () => (await import('@archdraw/icons-brands')).brandIcons],
  ['basic', async () => (await import('@archdraw/icons-basic')).basicIcons],
])

// Bundled so a PNG carries the same glyphs everywhere; system fonts differ per machine and
// resvg draws nothing at all for a family it cannot resolve.
const FONT = join(dirname(fileURLToPath(import.meta.url)), '..', 'fonts', 'NotoSansKR.ttf')

/** Long lists cost an agent context; make it narrow the query instead. */
const LIST_LIMIT = 60

/** Several queries at once answer a whole diagram, so each one gets a shortlist. */
const BATCH_LIMIT = 10

/** The rank at which a match is only a word ending — enough to answer, not to volunteer. */
const WORD_END = 4

const program = new Command()
  .name('archdraw')
  .description('Render cloud architecture diagrams from YAML.')
  .version(createRequire(import.meta.url)('../package.json').version)

const DETOUR_LIST = 5
const DRIFT_LIST = 3

/** Enough to show that another pack answers too, short enough to stay a footnote. */
const OTHER_PACK_LIST = 3

/** Why one edge came out long. Naming the wrong cause costs more than naming none. */
function detourCause(detour: Detour, ir: Ir): 'backward' | 'boundary' | 'wrap' | 'layout' {
  if (detour.backward) return 'backward'
  const parent = (id: string) => ir.nodes.find((node) => node.id === id)?.parent ?? null
  if (parent(detour.from) !== parent(detour.to)) return 'boundary'
  // Rows are what a wrapped chain is folded into, so an edge between rows pays for the fold.
  return ir.wrap ? 'wrap' : 'layout'
}

/** Never fatal and never on stdout — stdout may be the SVG. */
function reportDetours(found: Detour[], ir: Ir) {
  found = found.filter((entry) => !entry.response)
  if (found.length === 0) return
  const noted = found.map((detour) => ({ detour, cause: detourCause(detour, ir) }))
  const why: Record<ReturnType<typeof detourCause>, string> = {
    backward: `against direction: ${ir.direction}`,
    boundary: 'crosses a group boundary',
    wrap: 'spans two rows of the wrap',
    layout: 'routed around what sits between them',
  }
  const one = found.length === 1
  console.error(
    `${found.length} ${one ? 'edge routes' : 'edges route'} far around what ${one ? 'it crosses' : 'they cross'}:`,
  )
  for (const { detour, cause } of noted.slice(0, DETOUR_LIST)) {
    console.error(
      `  ${detour.from} -> ${detour.to} (${detour.ratio.toFixed(1)}x the direct line, ${why[cause]})`,
    )
  }
  if (found.length > DETOUR_LIST) console.error(`  ... ${found.length - DETOUR_LIST} more`)
  const advice: Record<ReturnType<typeof detourCause>, string> = {
    backward: 'An edge against the direction is only shortened by `direction` or the edge itself.',
    boundary:
      'Choose boundary ports or a local group direction while retaining security boundaries.',
    wrap: '`wrap: true` folds the chain into rows; an edge between rows is shortened by ordering the pair together, or by dropping `wrap`.',
    layout: 'Ordering the pair next to each other in `nodes` is what shortens one of these.',
  }
  for (const cause of ['backward', 'boundary', 'wrap', 'layout'] as const) {
    if (noted.some((note) => note.cause === cause)) console.error(`  ${advice[cause]}`)
  }
}

/** A label written with one backslash too many draws the escape instead of the break, and the
 *  wider node it makes is exactly what an author asking for a narrow picture did not want. */
function reportLiteralBreaks(ir: Ir) {
  const labels = [
    ...ir.nodes.map((node) => ({ id: node.id, label: node.label })),
    ...ir.edges.map((edge) => ({ id: `${edge.from} -> ${edge.to}`, label: edge.label ?? '' })),
  ].filter((entry) => entry.label.includes('\\n'))
  if (labels.length === 0) return
  const one = labels.length === 1
  console.error(
    `${labels.length} ${one ? 'label draws' : 'labels draw'} a literal \\n instead of a line break: ` +
      `${labels
        .slice(0, DRIFT_LIST)
        .map((entry) => entry.id)
        .join(', ')}` +
      `${labels.length > DRIFT_LIST ? `, and ${labels.length - DRIFT_LIST} more` : ''}.`,
  )
  console.error('  One backslash breaks the line in a "quoted" label; a `|-` block does too.')
}

/** `-p` covers for a diagram whose own `provider` is short of what it draws, and the file that
 *  comes out of it renders here and nowhere else. Only the types that miss are worth a word. */
async function reportProviderDrift(ir: Ir, flag: string | undefined) {
  if (!flag || flag === ir.provider) return
  let own: Awaited<ReturnType<typeof iconsFor>>
  try {
    own = await iconsFor(ir.provider)
  } catch {
    return // Its `provider` names no pack at all; the flag is the only reason this ran.
  }
  const missing = new Set<string>()
  for (const node of ir.nodes) {
    if (!node.type) continue
    try {
      own.resolve(node.type)
    } catch {
      missing.add(node.type)
    }
  }
  if (missing.size === 0) return
  const shown = [...missing].slice(0, DRIFT_LIST).join(', ')
  const more = missing.size > DRIFT_LIST ? `, and ${missing.size - DRIFT_LIST} more` : ''
  console.error(
    `The diagram says \`provider: ${ir.provider}\`, which does not cover ${shown}${more}. ` +
      `It renders under -p ${flag} and nowhere else — write \`provider: ${flag}\` into the file.`,
  )
}

// A default command, not root options: a `-p` on the root shadows the same flag on `types`.
program
  .command('render', { isDefault: true })
  .description('Render a diagram file to SVG, PNG, animated GIF or an HTML viewer.')
  .argument('<input>', "diagram YAML or JSON file, or '-' to read stdin")
  .option(
    '-o, --out <file>',
    'output path; .png is a raster, .gif a looping animation, .html a viewer, anything else SVG',
  )
  .option(
    '-p, --provider <names>',
    "icon packs to load, comma separated; defaults to the diagram's own `provider`",
  )
  .option('-s, --scale <n>', 'PNG/GIF scale factor', '2')
  .option('--theme <name>', 'palette to draw with (light, dark)', 'light')
  .option('--check', 'validate the diagram and write nothing')
  .option('--json', 'print a versioned validation report; requires --check')
  .option('--scenario <id>', 'select one declared scenario')
  .option('--focus', 'hide inactive elements and lay out the selected scenario again')
  .option('--collapse <ids>', 'collapse comma-separated group ids; all collapses every group')
  .option('--expand-all', 'override collapsed groups in the input')
  .option('--diagnostics <file>', 'write quality diagnostics as JSON; - prints JSON instead of SVG')
  .action(async (input: string, options) => {
    await run(async () => {
      const { DiagramError, normalize, parse, selectView } = await import('@archdraw/core/input')
      if (options.json && (!options.check || options.out || options.diagnostics)) {
        throw new DiagramError(
          '--json requires --check without --out or --diagnostics.',
          'Use --check --json for validation; use --diagnostics for layout quality.',
          { code: 'invalid-options' },
        )
      }
      const source = await readInput(input)
      const document = parse(source)
      const ir = normalize(document)
      const viewOptions = {
        scenario: options.scenario,
        focus: options.focus,
        collapsed: options.expandAll
          ? []
          : options.collapse === 'all'
            ? ir.nodes.filter((node) => node.isGroup).map((node) => node.id)
            : options.collapse?.split(',').map((id: string) => id.trim()),
      }
      selectView(ir, viewOptions)
      if (options.check && options.diagnostics)
        throw new Error(
          'Quality diagnostics require layout. Omit --check when using --diagnostics.',
        )
      if (
        options.diagnostics &&
        options.diagnostics !== '-' &&
        ((options.out && resolve(options.out) === resolve(options.diagnostics)) ||
          (input !== '-' && resolve(input) === resolve(options.diagnostics)))
      ) {
        throw new Error('The diagnostics file must differ from the input and rendered output.')
      }
      // The flag wins when given; otherwise the diagram says which packs it needs.
      const icons = await iconsFor(options.provider ?? ir.provider)
      if (!options.json) {
        await reportProviderDrift(ir, options.provider)
        reportLiteralBreaks(ir)
      }
      if (options.check) {
        const { checkIcons, validationReport } = await import('./validation.js')
        checkIcons(document, ir, icons)
        if (options.json) console.log(JSON.stringify(validationReport(), null, 2))
        else console.error('ok')
        return
      }
      const extension = extname(options.out ?? '').toLowerCase()
      const scale = scaleFor(options.scale)
      let quality: QualityReport | undefined
      const { detours, diagnose, renderToHtml, renderToSvg, renderToSvgFrames } = await import(
        '@archdraw/core'
      )
      const renderOptions: RenderOptions = {
        icons,
        ...viewOptions,
        theme: await themeFor(options.theme),
        onLayout: (laid, root) => {
          reportDetours(detours(laid, root), laid)
          if (options.diagnostics) quality = diagnose(laid, root)
        },
      }
      const markup =
        extension === '.gif'
          ? await (await import('./gif.js')).renderGif(
              renderToSvgFrames(document, renderOptions),
              scale,
              FONT,
            )
          : await (extension === '.html' ? renderToHtml : renderToSvg)(document, renderOptions)
      if (quality) {
        const json = `${JSON.stringify(quality, null, 2)}\n`
        if (options.diagnostics === '-') process.stdout.write(json)
        else writeFileSync(options.diagnostics, json)
      }
      if (options.diagnostics !== '-' || options.out) await write(markup, options.out, scale)
    }, options.json)
  })

program
  .command('tabs')
  .description('Combine diagram files into one offline HTML viewer with tabs.')
  .argument('<input...>', 'YAML or JSON files, in tab order')
  .option('-o, --out <file>', 'write to an .html file; defaults to stdout')
  .option('--title <text>', 'heading of the HTML page', 'Architecture diagrams')
  .option('--theme <name>', 'palette to draw with (light, dark)', 'light')
  .action(async (inputs: string[], options) => {
    await run(async () => {
      if (options.out && extname(options.out).toLowerCase() !== '.html') {
        throw new Error('Choose an .html output file for tabs.')
      }
      if (options.out && inputs.some((input) => resolve(input) === resolve(options.out))) {
        throw new Error('The tabs output file must differ from every input file.')
      }
      const theme = await themeFor(options.theme)
      const { parse, normalize, renderToHtml } = await import('@archdraw/core')
      const { tabsPage } = await import('./tabs.js')
      const tabs = []
      for (const input of inputs) {
        try {
          const document = parse(readFileSync(input, 'utf8'))
          const ir = normalize(document)
          const label = ir.title?.trim() || basename(input, extname(input))
          const icons = await iconsFor(ir.provider)
          const html = await renderToHtml(document, { icons, theme, zoomControls: true })
          tabs.push({ label, html })
        } catch (error) {
          throw new Error(`${input}: ${error instanceof Error ? error.message : String(error)}`)
        }
      }
      await write(tabsPage(tabs, options.title, theme), options.out, 1)
    })
  })

/** Nothing is drawn until the file first parses; this page waits for that and shows why not. */
const WAITING = `<!doctype html>
<meta charset="utf-8">
<title>archdraw</title>
<pre id="error" style="margin:24px;white-space:pre-wrap;font:13px ui-monospace,monospace;color:#cf222e"></pre>
<script>
const box = document.getElementById('error')
const events = new EventSource('/events')
events.addEventListener('change', () => location.reload())
events.addEventListener('broken', (e) => { box.textContent = JSON.parse(e.data) })
</script>
`

/** After a redraw a burst of saves settles into one, since an editor often writes a file twice. */
const SETTLE_MS = 80

program
  .command('serve')
  .description('Serve a diagram as a live page that redraws when the file is saved.')
  .argument('<input>', 'diagram YAML or JSON file')
  .option(
    '-p, --provider <names>',
    "icon packs to load, comma separated; defaults to the diagram's own `provider`",
  )
  .option('--theme <name>', 'palette to draw with (light, dark)', 'light')
  .option('--port <n>', 'port to listen on; 0 picks a free one', '4173')
  .option('--watch', 'redraw whenever the file is saved')
  .action(async (input: string, options) => {
    await run(async () => {
      if (input === '-') throw new Error('serve needs a file it can watch, not stdin.')
      const path = resolve(input)
      const { normalize, parse, renderToHtml } = await import('@archdraw/core')
      const theme = await themeFor(options.theme)
      const port = portFor(options.port)

      // The last drawing that worked, and why the latest save did not. A broken save keeps the
      // last good picture on screen: a blank page says less than a stale one.
      let good: string | undefined
      let broken: string | undefined
      const draw = async (): Promise<boolean> => {
        try {
          const document = parse(readFileSync(path, 'utf8'))
          const ir = normalize(document)
          const icons = await iconsFor(options.provider ?? ir.provider)
          good = await renderToHtml(document, { icons, theme: theme, live: true })
          broken = undefined
          return true
        } catch (error) {
          broken = error instanceof Error ? error.message : String(error)
          return false
        }
      }

      const clients = new Set<ServerResponse>()
      const event = (name: string, data: string) =>
        `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`
      const current = () => (broken === undefined ? event('ok', '') : event('broken', broken))

      const server = createServer((request, response) => {
        if (request.url === '/events') {
          response.writeHead(200, {
            'content-type': 'text/event-stream',
            'cache-control': 'no-cache',
            connection: 'keep-alive',
          })
          // A page that connects late still learns whether the file is broken right now.
          response.write(current())
          clients.add(response)
          request.on('close', () => clients.delete(response))
          return
        }
        if (request.url === '/') {
          response.writeHead(200, {
            'content-type': 'text/html; charset=utf-8',
            'cache-control': 'no-store',
          })
          response.end(good ?? WAITING)
          return
        }
        response.writeHead(404).end()
      })

      await draw()
      if (broken !== undefined) {
        if (!options.watch) throw new Error(broken)
        console.error(broken)
      }
      const bound = await listen(server, port)
      console.error(
        `serving ${input} at http://127.0.0.1:${bound}${options.watch ? ', redrawing on save' : ''}`,
      )
      if (!options.watch) return

      // Watch the directory, not the file: an editor that saves by renaming a new file over the
      // old one ends a watch held on the file itself, and the directory sees both.
      let timer: ReturnType<typeof setTimeout> | undefined
      watch(dirname(path), (_change, name) => {
        if (name !== basename(path)) return
        clearTimeout(timer)
        timer = setTimeout(async () => {
          const ok = await draw()
          console.error(ok ? `redrew ${input}` : broken)
          const message = ok ? event('change', '') : current()
          for (const client of clients) client.write(message)
        }, SETTLE_MS)
      })
    })
  })

/** Resolves with the port actually bound; one someone else holds names the flag that moves it. */
function listen(server: Server, port: number): Promise<number> {
  return new Promise((done, fail) => {
    server.once('error', (error: NodeJS.ErrnoException) =>
      fail(
        error.code === 'EADDRINUSE'
          ? new Error(`Port ${port} is in use. Pick another with --port.`)
          : error,
      ),
    )
    server.listen(port, '127.0.0.1', () => done((server.address() as AddressInfo).port))
  })
}

function portFor(input: string): number {
  const port = Number(input)
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`Port must be a whole number from 0 to 65535, got '${input}'.`)
  }
  return port
}

/** Rank by how the query lands; a match with the query buried mid-word is a coincidence. */
interface SearchHit {
  provider: string
  slug: string
  alias?: string
  keyword?: boolean
}

const hitLine = (hit: SearchHit) => (hit.alias ? `${hit.alias} -> ${hit.slug}` : hit.slug)

function rank(hits: SearchHit[], needle: string, ceiling = 5): SearchHit[] {
  const score = (key: string) => {
    const segments = key.split('-')
    if (key === needle) return 0
    if (key.startsWith(`${needle}-`)) return 1
    if (key.endsWith(`-${needle}`) || key.includes(`-${needle}-`)) return 2
    // A word start still answers the query: 'postgres' must reach amazon-aurora-postgresql-instance.
    if (segments.some((segment) => segment.startsWith(needle))) return 3
    // brands runs its words together, so 'airflow' only ever ends apacheairflow.
    if (segments.some((segment) => segment.endsWith(needle))) return 4
    return 5
  }
  const scored = hits.map((hit) => ({
    ...hit,
    score: Math.min(score(hit.alias ?? hit.slug), hit.keyword ? 3 : 5),
  }))
  const landed = scored.filter((hit) => hit.score < ceiling)
  // A weak landing is worth showing to someone who asked for the word — 'rds' does end
  // 'awwwards' — but never worth volunteering under a query that was about something else.
  const kept = landed.length > 0 || ceiling < 5 ? landed : scored
  return kept.sort(
    (a, b) =>
      a.score - b.score ||
      Number(Boolean(b.alias)) - Number(Boolean(a.alias)) ||
      hitLine(a).localeCompare(hitLine(b)),
  )
}

/** Every slug and alias the query lands on, ranked. */
function search(selected: IconPack[], needle: string, ceiling?: number): SearchHit[] {
  const hits: SearchHit[] = []
  for (const pack of selected) {
    for (const [alias, slug] of Object.entries(pack.aliases)) {
      if (alias.includes(needle) || slug.includes(needle))
        hits.push({ provider: pack.provider, alias, slug })
    }
    for (const slug of Object.keys(pack.icons)) {
      const keyword = pack.keywords?.[slug]?.some((word) => word.includes(needle))
      if (slug.includes(needle) || keyword) hits.push({ provider: pack.provider, slug, keyword })
    }
  }
  return rank(hits, needle, ceiling)
}

function elsewhere(otherPacks: IconPack[], needle: string) {
  return otherPacks.flatMap((pack) => {
    const hits = [...new Set(search([pack], needle, WORD_END).map((hit) => hit.slug))]
    return hits.length
      ? [{ provider: pack.provider, slugs: hits.slice(0, OTHER_PACK_LIST), total: hits.length }]
      : []
  })
}

program
  .command('types')
  .description('Search the icon type slugs and aliases a diagram may use.')
  .argument('[query...]', 'substrings to match against slugs and aliases')
  .option('-p, --provider <names>', 'icon packs to load, comma separated', 'aws')
  .option('--json', 'print ranked icon matches as JSON')
  .action(async (queries: string[], options) => {
    await run(async () => {
      const selected = await packsFor(options.provider)
      const names = selected.map((pack) => pack.provider)
      const results = []

      if (queries.length === 0) {
        const slugs = selected.flatMap((pack) => Object.keys(pack.icons))
        const aliases = selected.flatMap((pack) => Object.keys(pack.aliases))
        if (options.json) {
          console.log(
            JSON.stringify({
              version: 1,
              providers: names,
              results: [],
              counts: { types: slugs.length, aliases: aliases.length },
            }),
          )
          return
        }
        console.error(
          `${slugs.length} types and ${aliases.length} aliases in '${options.provider}'. ` +
            `Narrow with: archdraw types <query> -p ${options.provider}`,
        )
        return
      }

      // One query keeps the output it always had; a header would break whatever reads it.
      const label = (query: string) => (queries.length > 1 ? `# ${query}` : undefined)
      // A batch is asked in order to spend less, so no one query may fill the answer.
      const limit = queries.length > 1 ? BATCH_LIMIT : LIST_LIMIT
      const missed: string[] = []

      const otherPacks = await Promise.all(
        [...providers].filter(([name]) => !names.includes(name)).map(([, load]) => load()),
      )
      for (const query of queries) {
        const needle = query.toLowerCase()
        const hits = search(selected, needle)
        const alternatives = elsewhere(otherPacks, needle)
        if (options.json) {
          results.push({
            query,
            matched: hits.length > 0,
            total: hits.length,
            matches: hits
              .slice(0, limit)
              .map(({ provider, slug, alias }) => ({ provider, slug, alias })),
            alternatives,
          })
          continue
        }
        const others = alternatives.map(({ provider, slugs, total }) => {
          const more = total > slugs.length ? `, and ${total - slugs.length} more` : ''
          return `Also in '${provider}': ${slugs.join(', ')}${more}. Load it with -p ${[...names, provider].join(',')}`
        })
        const heading = label(query)

        if (hits.length === 0) {
          missed.push(query)
          console.error(
            `${heading ? `${heading}: ` : ''}No type matches '${query}' in '${options.provider}'. ` +
              (others.length > 0
                ? others.join(' ')
                : `Try a shorter word, or another pack: ${[...providers.keys()].join(', ')}.`),
          )
          continue
        }

        if (heading) console.log(heading)
        for (const hit of hits.slice(0, limit)) console.log(hitLine(hit))
        if (hits.length > limit) {
          console.error(
            `... ${hits.length - limit} more for '${query}'. ` +
              (heading ? 'Ask for it on its own, or narrow it.' : 'Narrow the query.'),
          )
        }
        for (const other of others) console.error(other)
      }

      // A miss is a type the diagram cannot use, so it fails the run even beside a dozen hits.
      if (options.json) {
        console.log(JSON.stringify({ version: 1, providers: names, results }))
        if (results.some((result) => !result.matched)) process.exitCode = 1
        return
      }
      if (missed.length > 0) {
        throw new Error(
          missed.length === queries.length
            ? `Nothing matched: ${missed.join(', ')}.`
            : `Named above, with no match: ${missed.join(', ')}.`,
        )
      }
    }, options.json)
  })

program
  .command('schema')
  .description('Print the diagram input contract as JSON Schema.')
  .option('--flat', 'the flat form only, without the nested `children` shape')
  .action((options) => {
    return run(async () => {
      const { toJsonSchema } = await import('@archdraw/core/input')
      console.log(JSON.stringify(toJsonSchema(options.flat ? 'flat' : 'input'), null, 2))
    })
  })

/** `-p aws,brands` — one diagram often spans a cloud and the software running on it. */
async function packsFor(provider: string): Promise<IconPack[]> {
  return Promise.all(
    provider.split(',').map(async (name) => {
      const load = providers.get(name.trim())
      if (!load) {
        throw new Error(
          `Unknown provider '${name.trim()}'. Known: ${[...providers.keys()].join(', ')}`,
        )
      }
      const pack = await load()
      if (Object.keys(pack.icons).length === 0) {
        throw new Error(
          `The ${name.trim()} icon pack is empty — run \`pnpm icons:sync ${name.trim()}\` in the repo.`,
        )
      }
      return pack
    }),
  )
}

async function iconsFor(provider: string) {
  const { createResolver } = await import('@archdraw/core/input')
  return createResolver(...(await packsFor(provider)))
}

async function themeFor(name: string): Promise<Theme> {
  const { defaultTheme, darkTheme } = await import('@archdraw/core')
  const theme = name === 'dark' ? darkTheme : name === 'light' ? defaultTheme : undefined
  if (!theme) {
    throw new Error(`Unknown theme '${name}'. Known: light, dark`)
  }
  return theme
}

/** resvg reports a zero target size from deep inside itself; say it here instead. */
const MAX_SCALE = 10

function scaleFor(input: string): number {
  const scale = Number(input)
  if (!Number.isFinite(scale) || scale <= 0 || scale > MAX_SCALE) {
    throw new Error(
      `Scale must be a number greater than 0 and at most ${MAX_SCALE}, got '${input}'.`,
    )
  }
  return scale
}

async function write(markup: string | Uint8Array, out: string | undefined, scale: number) {
  if (!out) {
    process.stdout.write(markup)
    return
  }
  if (typeof markup === 'string' && extname(out).toLowerCase() === '.png') {
    const { Resvg } = await import('@resvg/resvg-js')
    const png = new Resvg(markup, {
      fitTo: { mode: 'zoom', value: scale },
      font: { loadSystemFonts: false, fontFiles: [FONT], defaultFontFamily: 'Noto Sans KR' },
    })
      .render()
      .asPng()
    writeFileSync(out, png)
  } else {
    writeFileSync(out, markup)
  }
  console.error(`wrote ${out}`)
}

async function run(action: () => Promise<void>, json = false) {
  try {
    await action()
  } catch (error) {
    if (json) {
      const { validationReport } = await import('./validation.js')
      console.log(JSON.stringify(validationReport(error), null, 2))
    } else console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  }
}

const guides = new Map([
  [
    'system',
    'Start with archdraw init system. Separate message edges from table relationships. Run archdraw lint, then archdraw views to compare architecture, sequence and ERD.',
  ],
  [
    'grid',
    'Use grid.columns and grid.lanes for responsibility lanes. Set cell.row and cell.column from 1. Use traffic.rate and traffic.capacity in requests per second. Compare normal, peak and recovery. See booking-lanes.',
  ],
  [
    'flow',
    'Reserve diagram flow for dependencies and retries. Use a sequence for chronological messages. Show retry limits and the final failure destination. See notifications.',
  ],
  [
    'data',
    'Use tables for example values, columns for a schema, and index, unique and nullable for constraints. Import CREATE TABLE or Prisma models with --format sql or prisma.',
  ],

  [
    'system-design',
    'Name the actor, success condition, peak load and p95 target. Follow one request through data, security and recovery. Mark unknowns.',
  ],
  [
    'architecture',
    'Group by responsibility with stage. Use step 1, 2 for requests and S1 for scheduled work. Explain line styles with legend and decisions with note. See train-reservation.',
  ],
  [
    'sequence',
    'Set diagram to sequence. Declare plain participants in reading order and messages in time order. Group messages with fragment (alt, else, loop, par). Self calls are allowed. Mark replies with role response and style dashed. See booking-sequence.',
  ],
  [
    'erd',
    'Use columns with primaryKey and foreignKey. Pin fromColumn and toColumn to row names. Set cardinality from source to target. See orders-erd.',
  ],
  [
    'security',
    'Show trust boundaries, identity checks, permissions, audit records and rejection paths. Omit secrets. See group-routing.',
  ],
  ['state', 'Name each state and label every transition with its trigger. See booking-state.'],
  [
    'use-case',
    'Place actors outside the service group and link them to goals. See booking-use-case.',
  ],
  [
    'api',
    'Show method, path, request, response codes and retry behaviour. Use archdraw import on an OpenAPI 3 document.',
  ],
  [
    'operations',
    'Mark alert sources, owners, fallback and recovery. Compare failures with scenarios. See cache-failover.',
  ],
])
program
  .command('guide [topic]')
  .description('Print design advice by topic.')
  .action((topic?: string) =>
    run(async () => {
      if (topic && !guides.has(topic))
        throw new Error('Unknown topic. Choose ' + Array.from(guides.keys()).join(', '))
      for (const [name, guide] of guides)
        if (!topic || topic === name) console.log(name + ' — ' + guide)
    }),
  )
const starters = new Map([
  ['architecture', 'train-reservation'],
  ['system', 'booking-system'],
  ['sequence', 'booking-sequence'],
  ['erd', 'orders-erd'],
  ['state', 'booking-state'],
  ['use-case', 'booking-use-case'],
  ['grid', 'booking-lanes'],
  ['security', 'login'],
  ['operations', 'observability'],
  ['flow', 'workflow-loops'],
])
const exampleFolder = join(dirname(fileURLToPath(import.meta.url)), 'examples')
program
  .command('init [kind]')
  .description('Print starter YAML or create a new file.')
  .option('-o, --out <file>', 'create a new YAML file')
  .action((kind = 'system', options: { out?: string }) =>
    run(async () => {
      const name = starters.get(kind)
      if (!name) throw new Error('Choose a template: ' + Array.from(starters.keys()).join(', '))
      const source = readFileSync(join(exampleFolder, name + '.yaml'), 'utf8')
      if (options.out) writeFileSync(options.out, source, { flag: 'wx' })
      else process.stdout.write(source)
    }),
  )

program
  .command('lint <input>')
  .description('Check design and layout without changing the diagram.')
  .option('--json', 'print structured findings')
  .option('--strict', 'exit nonzero on warnings')
  .action((input: string, options: { json?: boolean; strict?: boolean }) =>
    run(async () => {
      const { parse, normalize, diagnose, layout, selectView } = await import('@archdraw/core')
      const { designIssues } = await import('./design.js')
      const { checkIcons } = await import('./validation.js')
      const document = parse(await readInput(input))
      const ir = normalize(document)
      checkIcons(document, ir, await iconsFor(ir.provider))
      const view = selectView(ir)
      const report = diagnose(view, await layout(view))
      const issues = designIssues(ir)
      const warnings = issues.length + report.summary.warning
      if (options.json)
        console.log(
          JSON.stringify(
            { version: 1, valid: true, warnings, issues, diagnostics: report.diagnostics },
            null,
            2,
          ),
        )
      else {
        for (const issue of issues) console.log(issue.code, issue.id ?? '', issue.hint)
        for (const item of report.diagnostics) console.log(item.code, item.message, item.hint)
        console.log(warnings + ' warnings')
      }
      if (options.strict && warnings) process.exitCode = 1
    }, !!options.json),
  )

program
  .command('views <input>')
  .description('Render a system definition as architecture, sequence and ERD tabs.')
  .requiredOption('-o, --out <file>', 'new offline HTML file')
  .option('--theme <name>', 'light or dark', 'light')
  .action((input: string, options: { out: string; theme: string }) =>
    run(async () => {
      if (extname(options.out).toLowerCase() !== '.html')
        throw new Error('Choose an .html output file.')
      const { parse, normalize, DiagramSchema, renderToHtml } = await import('@archdraw/core')
      const { projectViews } = await import('./design.js')
      const { tabsPage } = await import('./tabs.js')
      const raw = parse(await readInput(input))
      const ir = normalize(raw)
      const theme = await themeFor(options.theme)
      const tabs = []
      const icons = await iconsFor(ir.provider)
      for (const { label, document } of projectViews(DiagramSchema.parse(raw), ir)) {
        const html = await renderToHtml(document, { icons, theme, zoomControls: true })
        tabs.push({ label, html })
      }
      writeFileSync(options.out, tabsPage(tabs, ir.title ?? 'System', theme), { flag: 'wx' })
    }),
  )

program
  .command('examples [name]')
  .description('List bundled examples or print YAML.')
  .action((name?: string) =>
    run(async () => {
      const folder = exampleFolder
      const files = readdirSync(folder)
        .filter((file) => file.endsWith('.yaml'))
        .sort()
      if (!name) return console.log(files.map((file) => file.slice(0, -5)).join('\n'))
      if (!files.includes(name + '.yaml'))
        throw new Error('Unknown example. Run archdraw examples.')
      process.stdout.write(readFileSync(join(folder, name + '.yaml'), 'utf8'))
    }),
  )
program
  .command('import <file>')
  .description('Convert OpenAPI 3, SQL DDL or Prisma models to diagram JSON.')
  .option('--format <type>', 'openapi, sql or prisma, inferred from file extension')
  .option('--models', 'convert component object properties and local references')
  .action((file: string, options: { models?: boolean; format?: string }) =>
    run(async () => {
      const { parse, normalize } = await import('@archdraw/core/input')
      const { contractDiagram } = await import('./contracts.js')
      const format =
        options.format ??
        { '.sql': 'sql', '.prisma': 'prisma' }[extname(file).toLowerCase()] ??
        'openapi'
      if (format !== 'sql' && format !== 'prisma' && format !== 'openapi')
        throw new Error('Choose openapi, sql or prisma.')
      if (options.models && format !== 'openapi') throw new Error('--models is only for OpenAPI.')
      const source = await readInput(file)
      const diagram =
        format === 'openapi'
          ? contractDiagram(parse(source), !!options.models)
          : (await import('./models.js')).modelDiagram(source, format)
      normalize(diagram)
      console.log(JSON.stringify(diagram, null, 2))
    }),
  )

await program.parseAsync()
