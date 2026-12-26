# archdraw

**English** · [한국어](./README.ko.md)

A CLI and library that draws cloud architecture diagrams (SVG/PNG/GIF/HTML) from YAML. Ships 793 AWS · 216 GCP · 3,453 brand/OSS icons.

**Built for AI CLIs** — archdraw never calls an LLM. The agent writes the YAML; archdraw draws it.

[Design gallery](./docs/gallery.md) · [Design guide](./docs/design.md)

![web-app example](https://raw.githubusercontent.com/No1Joon/archdraw/main/docs/img/web-app.png)

That picture is [`examples/web-app.yaml`](./examples/web-app.yaml), rendered as-is.

```bash
npx archdraw examples/web-app.yaml -o web-app.png
```

## Getting started

Requires Node.js 22.23.5+ (22.x), 24.22.3+ (24.x), or 26.13.1+ (26.x). No install needed:

```bash
cat <<'YAML' | npx archdraw - -o out.png
provider: aws
nodes:
  - { id: alb, type: alb, label: public alb }
  - { id: api, type: ecs, label: api }
  - { id: atlas, label: MongoDB Atlas }
edges:
  - { from: alb, to: api, label: https }
  - { from: api, to: atlas, label: query }
YAML
```

Use `type` for a vendor icon, or omit it for a labelled box. Add `columns` to draw a database table with data types and key markers. [Database table example](./examples/database-tables.yaml)

## CLI

For automation, `--check --json` emits validation errors with codes, input paths, element ids and fix hints. See the [validation report contract](./docs/agents.md#validation-json).

```bash
archdraw <input> [-o out] [-p aws,brands] [--theme dark]  # render. `-` reads stdin; without -o, writes stdout
archdraw <input> --check                                  # validate only. exits 1 on failure
archdraw <input> --check --json                           # validation report for automation
archdraw types <query> [-p aws,brands]                    # search the types you can use
archdraw init [kind] [-o new.yaml]
archdraw lint <input> [--json] [--strict]
archdraw views <input> -o new.html
archdraw import <input> --format sql|prisma|openapi
archdraw guide [topic]
archdraw examples [name]
archdraw examples train-reservation | archdraw - -o booking.png
archdraw import openapi.yaml [--models] > diagram.json
archdraw schema [--flat]                                  # print the input contract as JSON Schema
archdraw tabs <input...> -o architecture.html            # combine diagrams in one tabbed HTML file
archdraw serve <file> --watch [--port 4173]               # a live page that redraws on save
```

| Option | |
|---|---|
| `-o, --out <file>` | `.png` rasterises, `.gif` loops the traffic animation, `.html` writes an interactive viewer, anything else is SVG. Omit for stdout |
| `-p, --provider <names>` | Icon packs to load. Comma-separated (`aws,gcp,brands,basic`). Defaults to the diagram's own `provider` |
| `-s, --scale <n>` | PNG/GIF scale factor, greater than 0 and at most 10. Defaults to `2` |
| `--theme <name>` | `light` or `dark`. Defaults to `light` |
| `--check` | Validate without writing anything |

After a render, an edge that travelled more than twice its direct distance is named on stderr — a group boundary drawn between two things that talk a lot is what makes a diagram sprawl.

A `type` that does not resolve fails with candidates rather than being silently substituted — better than drawing the wrong icon.

```
Unknown type 'lambdaa'.
  Did you mean: lambda?
```

### Icon search JSON

`archdraw types waiting redis -p basic,brands --json` returns a version 1 report with one result per query in input order. Each result includes `query`, `matched`, `total`, ranked `matches` (provider, canonical slug and optional alias), and `alternatives` from other packs. Any miss exits 1 after emitting every result. With no queries it reports aggregate type and alias counts.

## Animated GIF

```bash
npx archdraw diagram.yaml -o diagram.gif -s 2
npx archdraw diagram.yaml --scenario normal --focus -o normal.gif
```

GIF exports loop the same edge-flow animation as HTML: 24 frames at 20 fps over 1.2 seconds. They use the bundled fonts and honour `--theme`, `--scenario`, `--focus` and group collapse options. `animation: none` and planned/blocked edges stay still unless explicitly overridden. No browser or ffmpeg is required. Each frame is limited to 16 million pixels and 65,535 pixels per side; reduce `-s` or collapse groups for larger diagrams.

Embed the generated file in a README with `![Architecture](./diagram.gif)`. GIF plays the selected view; scenario and group controls remain in the HTML viewer.

## Input

Two shapes are accepted. People find the nested shape (`children`) easier; generators find the recursion-free flat shape (`parent`) easier. Both produce the same picture.

```yaml
# nested
groups:
  - id: vpc
    label: Production VPC
    kind: vpc
    children:
      - { id: api, type: ecs, label: API }
```

```yaml
# flat
nodes:
  - { id: vpc, kind: vpc, label: Production VPC }
  - { id: api, type: ecs, label: API, parent: vpc }
```

Every field is in [`docs/schema.md`](./docs/schema.md). For the machine-readable form, `npx archdraw schema` emits JSON Schema derived from the zod definitions, so it cannot drift from the docs.

## Examples

[Choose a diagram](./docs/design.md)

<details>
<summary><a href="./examples/train-reservation.yaml">Ticket reservation and admission</a></summary>

![Ticket reservation and admission](./docs/img/train-reservation.png)

</details>

<details>
<summary><a href="./examples/database-tables.yaml">Order and user tables</a></summary>

![Order and user tables](./docs/img/database-tables.png)

</details>

<details>
<summary><a href="./examples/group-routing.yaml">Boundary ports</a></summary>

![Boundary ports](./docs/img/group-routing.png)

</details>

<details>
<summary><a href="./examples/workflow-loops.yaml">Review and retry</a></summary>

![Review and retry](./docs/img/workflow-loops.png)

</details>

The syntax does not change with scale. Every picture below is YAML from `examples/`, rendered as-is.

```bash
npx archdraw examples/startup.yaml -o startup.png
```

### Early — [`examples/startup.yaml`](./examples/startup.yaml)

Single AZ. One EC2 instance is the whole application; everything else is managed.

![startup example](https://raw.githubusercontent.com/No1Joon/archdraw/main/docs/img/startup.png)

### Growing — [`examples/growth.yaml`](./examples/growth.yaml)

Multi-AZ. The monolith is split into ECS services, with queues, cache, a read replica and observability pulled apart.

![growth example](https://raw.githubusercontent.com/No1Joon/archdraw/main/docs/img/growth.png)

### Large — [`examples/enterprise.yaml`](./examples/enterprise.yaml)

Accounts draw the boundaries and two regions run in parallel. EKS, Aurora Global and MSK carry a data platform and a shared-services account on top.

![enterprise example](https://raw.githubusercontent.com/No1Joon/archdraw/main/docs/img/enterprise.png)

### More — other shapes the same syntax takes

Rendered the same way. Open one to see it.

<details>
<summary><a href="./examples/serverless-api.yaml"><code>serverless-api.yaml</code></a> — API Gateway, Lambda and EventBridge — there is no server to place, only managed services</summary>

![serverless-api](https://raw.githubusercontent.com/No1Joon/archdraw/main/docs/img/serverless-api.png)

</details>

<details>
<summary><a href="./examples/gcp-data-platform.yaml"><code>gcp-data-platform.yaml</code></a> — GCP with <code>shape: card</code> and <code>direction: DOWN</code>, the tiers stacked</summary>

![gcp-data-platform](https://raw.githubusercontent.com/No1Joon/archdraw/main/docs/img/gcp-data-platform.png)

</details>

<details>
<summary><a href="./examples/k8s-onprem.yaml"><code>k8s-onprem.yaml</code></a> — Self-hosted only — each product's own mark, with no managed icon standing in</summary>

![k8s-onprem](https://raw.githubusercontent.com/No1Joon/archdraw/main/docs/img/k8s-onprem.png)

</details>

<details>
<summary><a href="./examples/ml-platform.yaml"><code>ml-platform.yaml</code></a> — The flat shape a generator emits, drawing from two packs at once</summary>

![ml-platform](https://raw.githubusercontent.com/No1Joon/archdraw/main/docs/img/ml-platform.png)

</details>

<details>
<summary><a href="./examples/iot-telemetry.yaml"><code>iot-telemetry.yaml</code></a> — A fleet marked <code>external</code>, then streaming into hot and cold storage</summary>

![iot-telemetry](https://raw.githubusercontent.com/No1Joon/archdraw/main/docs/img/iot-telemetry.png)

</details>

<details>
<summary><a href="./examples/cicd-gitops.yaml"><code>cicd-gitops.yaml</code></a> — A delivery pipeline whose two clusters are where it lands</summary>

![cicd-gitops](https://raw.githubusercontent.com/No1Joon/archdraw/main/docs/img/cicd-gitops.png)

</details>

<details>
<summary><a href="./examples/hybrid-network.yaml"><code>hybrid-network.yaml</code></a> — Direct Connect and VPN between a datacenter and deeply nested VPC subnets</summary>

![hybrid-network](https://raw.githubusercontent.com/No1Joon/archdraw/main/docs/img/hybrid-network.png)

</details>

<details>
<summary><a href="./examples/jamstack-edge.yaml"><code>jamstack-edge.yaml</code></a> — Managed platforms end to end, with icon-less boxes where no mark exists</summary>

![jamstack-edge](https://raw.githubusercontent.com/No1Joon/archdraw/main/docs/img/jamstack-edge.png)

</details>

<details>
<summary><a href="./examples/batch-etl.yaml"><code>batch-etl.yaml</code></a> — <code>wrap: true</code> folding a long chain into rows that read in order</summary>

![batch-etl](https://raw.githubusercontent.com/No1Joon/archdraw/main/docs/img/batch-etl.png)

</details>

<details>
<summary><a href="./examples/multicloud.yaml"><code>multicloud.yaml</code></a> — All three packs at once — AWS serving beside GCP analytics</summary>

![multicloud](https://raw.githubusercontent.com/No1Joon/archdraw/main/docs/img/multicloud.png)

</details>

<details>
<summary><a href="./examples/cache-failover.yaml"><code>cache-failover.yaml</code></a> — Three scenarios over one layout — render it with <code>-o x.html</code> and press the buttons</summary>

![cache-failover](https://raw.githubusercontent.com/No1Joon/archdraw/main/docs/img/cache-failover.png)

</details>

<details>
<summary><a href="./examples/build-status.yaml"><code>build-status.yaml</code></a> — What exists and what is only planned, drawn on one picture with a legend</summary>

![build-status](https://raw.githubusercontent.com/No1Joon/archdraw/main/docs/img/build-status.png)

</details>

## Docs

| | |
|---|---|
| [`docs/schema.md`](./docs/schema.md) | The input contract — every field, both input shapes, what gets rejected |
| [`docs/agents.md`](./docs/agents.md) | Using it from an agent — explore vocabulary → validate → render |
| [`examples/`](./examples) | The source YAML for every [example](#examples) above |


## Workflow pictograms

Use `provider: basic` for vendor-neutral roles, or `provider: aws,brands,basic` to mix them with service icons. Canonical names start with `basic-` so they cannot replace existing service marks. English aliases also use this prefix; Korean aliases such as `대기` are available too.

```bash
npx archdraw types 대기 확인 분기 오류 -p basic
npx archdraw examples/workflow-loops.yaml -o workflow.png
```

```yaml
provider: basic
shape: card
animation: none
nodes:
  - { id: waiting, type: basic-clock, label: Await confirmation }
  - { id: decide, type: basic-branch, label: Result decision }
  - { id: failed, type: basic-error, label: Failure }
```

The [64-icon catalogue](./packages/icons-basic/README.md) lists all names. For loops, use root/group `entry`, `layout: forward` on main-flow edges and `layout: back` on sibling return edges; see [the contract and limits](./docs/schema.md#workflow-entry-and-return-lanes). Document `animation: none` keeps HTML/GIF still unless an edge explicitly opts into `flow`.

## Packages

| Package | Role |
|---|---|
| [`archdraw`](./packages/cli) | The CLI. Bundles all four icon packs and a font, so `npx` works straight away |
| [`@archdraw/core`](./packages/core) | Parse, validate, ELK layout, SVG render. Carries no icon assets |
| [`@archdraw/react`](./packages/react) | The `<Architecture />` component |
| [`@archdraw/icons-aws`](./packages/icons-aws) · [`@archdraw/icons-gcp`](./packages/icons-gcp) | Official cloud icons plus a slug/alias registry. Zero dependencies |
| [`@archdraw/icons-brands`](./packages/icons-brands) | Brand and OSS icons (Simple Icons, CC0). Redis, nginx, MongoDB and friends |
| [`@archdraw/icons-basic`](./packages/icons-basic) | 64 original role/action pictograms: waiting, confirmation, branching, errors, documents and infrastructure (MIT) |

## About the rendering

- The SVG renderer never touches the DOM. A browser and Node run the same code and get the same result.
- PNGs rasterise with the bundled Noto Sans KR alone — no reliance on system fonts, so the same input gives the same picture on any machine. See [`packages/cli/fonts`](./packages/cli/fonts) for the Latin and Hangul coverage.
- [ELK](https://eclipse.dev/elk/) does the layout. Edges route orthogonally and steer around the icons.

## Development

```bash
pnpm install
pnpm build          # tsdown (ESM + d.mts)
pnpm test           # vitest — includes core's SVG snapshots
pnpm typecheck
pnpm lint           # biome
pnpm icons:sync aws # official icon distribution → packages/icons-aws/svg
node scripts/example-quality.mjs  # compare routing warnings for every example
pnpm changeset      # propose a version
```

Node 22.23.5, pnpm 10. Run `fnm install` and `fnm use` to select the version in `.node-version` before `pnpm install`. CI and npm publishing read the same file. Workspace installs enforce the Node requirement with `engine-strict=true`. `pnpm icons:sync` uses `unzip`.

CI runs the full checks on Node 22, then reuses the build and installed dependencies for CLI runtime smoke checks on Node 24 and 26. It does not repeat the full suite or rebuild on those versions. Transitive security patches for Vite and launch-editor are pinned in `pnpm.overrides`.

## Licence

The code is MIT. Icon and font assets belong to their owners and follow their own terms — see each package's `NOTICE`.

After reviewing intended layout changes, run `node scripts/example-quality.mjs --update` and inspect the baseline diff. CI lists changed connections in its job summary.

## Generate architecture, sequence and ERD views

Start with the booking template and save three tabs in one HTML file. Choose new filenames to preserve existing work.

```sh
archdraw init system -o booking.yaml
archdraw lint booking.yaml --json
archdraw views booking.yaml -o booking.html
```

Choose system, architecture, sequence, erd, state, use-case, grid, flow, security or operations with `init`. Omit the output filename to print YAML. See `guide` for design criteria.

`views` takes an architecture document with at least one table and one message. Nodes with columns form the ERD. Edges between tables with `fromColumn`, `toColumn` or `cardinality` describe relationships. Edges without these markers become sequence messages in input order. Derived views combine scenarios.

`lint` checks for missing titles, isolated nodes, unlabelled actions, unlinked foreign keys, overload and layout issues. Warnings are advisory by default. Use `--strict` to return exit code 1 on warnings.

## Start with OpenAPI

`archdraw import openapi.yaml | archdraw - -o api.png` shows inline OpenAPI 3 operations by status code with request and response media types and schemas. Use `--models` for component properties and local references. Arrays, nested objects, `allOf`, `oneOf` and `anyOf` are summarized symbolically up to 16 levels deep. External files are never fetched and database keys are not inferred.

### Import SQL or Prisma models

Run `archdraw import schema.sql | archdraw - -o erd.png` or `archdraw import schema.prisma`. Specify `archdraw import - --format sql` for stdin. No statements are executed and no database is contacted.

SQL accepts unquoted CREATE TABLE definitions with simple types, length and precision, PK, FK, UNIQUE and NOT NULL. Default expressions and ALTER TABLE are unsupported. Prisma supports one scalar field per line, explicit fields/references relations, single-column indexes and uniqueness, and composite primary keys. Implicit many-to-many relations and physical name mappings are omitted.
