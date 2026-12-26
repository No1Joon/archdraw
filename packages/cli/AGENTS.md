# archdraw for agents

archdraw never calls an LLM. **You write the YAML; archdraw draws it.** This file is the whole contract — you do not need the repository.

Requires Node.js 22.24.0+ (22.x), 24.24.0+ (24.x), or 26.15.1+ (26.x).

Run `archdraw guide` to choose a view and `archdraw examples booking-sequence` to inspect a working input. Use group `stage`, edge `step` (string) and `note`, and document `legend`.

## Before drawing

Choose one question and audience. Group by responsibility. Number user actions 1, 2 and scheduled work S1, S2. Explain line styles and failure paths. Leave unknown capacity open.

## Three steps

```bash
npx archdraw types postgres redis ecs  # 1. look every type up at once. never guess one
cat diagram.yaml | npx archdraw - --check   # 2. validate. exits 1 on failure
cat diagram.yaml | npx archdraw - -o out.png -s 2   # 3. draw
```

`npx archdraw schema` prints the input contract as JSON Schema; `--flat` prints the flat shape only.

`archdraw diagram.yaml --check --json` emits one report to stdout: `{version:1,valid:true,errors:[]}` on success (exit 0), or `valid:false` with independent errors from the first failing validation stage (exit 1). Errors have a stable `code`, `severity:"error"`, `message`, an input `path` (zero-based indices), and `elements:[{kind:"node"|"edge",id}]` when known. Optional `hint` and icon `suggestions` guide a fix; syntax errors use `parse-error` with one-based `line`/`column` when known. Fix the reported errors and validate again. Paths/element lists may be empty for command or I/O errors. Branch on `version`/`code`, not wording. No human warnings are mixed into the report. Unknown command flags still use Commander's stderr errors. This mode requires `--check` and excludes `--out` and `--diagnostics`; it does not run layout. Validation and layout diagnostics do not prove design correctness.

### Icon search JSON

`archdraw types waiting redis -p basic,brands --json` returns a version 1 report with one result per query in input order. Each result includes `query`, `matched`, `total`, ranked `matches` (provider, canonical slug and optional alias), and `alternatives` from other packs. Any miss exits 1 after emitting every result. With no queries it reports aggregate type and alias counts.

## Commands

```
archdraw <input> [-o out] [-p aws,brands] [--theme dark]   # `-` reads stdin. without -o, SVG goes to stdout
archdraw <input> --check [--json]                          # validate only
archdraw types <query...> [-p aws,brands] [--json]          # search types in one run
archdraw schema [--flat]                                   # input contract as JSON Schema
archdraw tabs <input...> -o architecture.html              # one HTML viewer with independent diagrams
archdraw serve <file> --watch [--port 4173]                 # preview and redraw on save
```

`-o` ending in `.png` rasterises, `.gif` is a looping animation, `.html` is an interactive viewer, anything else is SVG. `-s` is the PNG/GIF scale (0–10, default 2). `--theme` is `light` or `dark`.

`serve` takes a YAML or JSON file. It binds to `127.0.0.1`, and `--port 0` lets the OS choose a free port. With `--watch` the viewer redraws on save. If a save is invalid, the viewer reports the error and keeps the last valid drawing.

## Rules

- **Never guess a `type`.** Run `archdraw types <query...>` first, and pass every type the diagram needs in one run — each match is listed under a `# query` heading. An unresolved type is an error with candidates attached, never a silent substitution — a wrong icon rendered as though it were right makes the diagram lie.
- **Omit `type` for a plain labelled box.** Use it for components such as internal services.
- **A workload takes no icon from the platform it runs on.** Three services on GKE are not three GKE, and three tasks on ECS are not three ECS. Put the platform on the group once, as `kind` plus `type`, and leave the services inside it without a `type`.
- **`kind` names a container, it does not make one.** What holds something is a container: an entry with `children`, one listed under `groups`, or one another entry points `parent` at. `kind` says what that container is (`vpc`, `region`, `account`, the platform a group runs on); what a node *is* goes in `type`.
- **A product and its managed service are different icons.** The deployment decides — self-hosted takes the product's mark from `brands`, a managed offering takes the vendor pack's. `redis` is not `amazon-elasticache`; `postgresql` is not `amazon-rds`.
- **An alias is a shortcut, not a ruling.** `postgres` resolves to `postgresql`, the self-hosted mark, so a managed "RDS Postgres" wants `rds`. Search the vendor pack too and choose between the results.
- **Read the errors and act on them.** They name what is wrong and what to fix. Do not substitute a value of your own.
- **Set `wrap: true` once a diagram runs long.** A chain laid out in one line grows without bound — 200 nodes render as a strip tens of thousands of pixels wide. It has one price: an edge between two rows of the fold runs out past the end of its row and back in at the start of the next, which archdraw names after a render. The fold follows the chain — rows are cut between top-level boxes in reading order, never through a group.
- **`-o out.html` draws the traffic moving**, in one self-contained page with pan and zoom — the same picture, with dots travelling along each edge. Mark what the system does not own with `external: true`, on a node or on the group holding them, and traffic in from outside, inside, and out to outside takes three colours. Say nothing and it is all inside, in one.
- **Group top-level siblings.** Gathering external dependencies and managed services into their own groups stops the picture stretching sideways.
- **But grouping has a price.** An edge whose ends sit in different groups is routed around every group in between, so a boundary drawn between two things that talk a lot makes the picture wider, not narrower. archdraw names those edges after a render and says why — a boundary between a talkative pair, which regrouping fixes, or an edge running against `direction`, which it does not.
- **The file's `provider` lists every pack the diagram draws from.** `-p` overrides it for one run, so a file that renders only with the flag is broken for whoever opens it next. archdraw says so after a render.
- **A label breaks a line with a real break**, `"one\ntwo"` in a quoted label or a `|-` block. Written with two backslashes it draws `\n` as text and makes the node wider.
- **Say what is built with `status`, not in the label.** `status: planned | in_progress | blocked | done | deployed` on a node or an edge draws a mark in every target, with a legend naming the states in words; `[done]` written into a label resizes the card and tells the renderer nothing. A node and the edge into it are separate answers. `done` is written and `deployed` is running; whether it is up right now is `scenarios`. A group's status never reaches its children — `rollup: true` counts them in its header.
- **`direction` sets the default**, and groups may override it. `RIGHT` suits a flow in one line; `DOWN` suits stacked tiers.
- **ids take alphanumerics, `-` and `_` only.** Labels may use any script; ids may not.
- **Draw only what is true.** Leave out any component you could not confirm.

## Icon packs

| Pack | What is in it |
|---|---|
| `aws` · `gcp` | Official cloud service icons |
| `brands` | Brand and OSS marks — Redis, nginx, PostgreSQL, Docker, Cloudflare and so on |
| `basic` | 64 vendor-neutral role/action pictograms: `basic-clock`, `basic-user-check`, `basic-branch`, `basic-error` |

Pass several with commas (`-p aws,brands`). One diagram commonly holds both the cloud and the software running on top of it. Without `-p`, the diagram's own `provider` field decides.

## Example

```yaml
provider: aws,brands
direction: RIGHT
nodes:
  - { id: alb, type: alb, label: public alb }
  - { id: api, type: ecs, label: api }
  - { id: cache, type: redis, label: redis (self-hosted) }
  - { id: atlas, label: MongoDB Atlas }
edges:
  - { from: alb, to: api, label: https }
  - { from: api, to: cache, label: cache }
  - { from: api, to: atlas, label: query }
```

```bash
npx archdraw diagram.yaml -o out.png
```

Full documentation: https://github.com/No1Joon/archdraw

## Database tables

Use `columns` on a leaf node in either the nested or flat input form. Supply at least one row with a non-blank, single-line `name` unique within that table. Rows follow input order. Optional `columns[].type` is the data type. Optional node `type` is an icon slug for the table heading. The heading uses `label` or falls back to `id`. `primaryKey: true` shows PK and `foreignKey: true` shows FK. Both flags can be true on a row.

```yaml
nodes:
  - id: orders
    columns:
      - { name: id, type: uuid, primaryKey: true }
      - { name: user_id, type: uuid, foreignKey: true }
  - id: users
    columns:
      - { name: id, type: uuid, primaryKey: true }
edges:
  - { from: orders, to: users, label: user_id = id }
```

Use table node IDs for edge endpoints and an edge label to identify the related columns. To show multiple tables inside one database, put their nodes under a group with `children` or reference that group with `parent`. When running `--check --json`, use the reported path to fix `duplicate-column` (a repeated name) or `table-on-group` (columns declared on a group).

## Animated GIF output

`archdraw diagram.yaml -o diagram.gif -s 2` exports a looping edge-flow animation for README images. The cycle is 1.2 seconds, 24 frames at 20 fps. It uses bundled fonts and the same theme, scenario, focus, collapse and edge animation rules as HTML. `-s` applies to PNG and GIF. No browser or ffmpeg is needed. GIF frames are limited to 16 million pixels and 65,535 per side; reduce `-s` or use `--focus`/`--collapse` if exceeded. GIF has no interactive controls and does not switch scenarios automatically.

## Multiple diagrams in one HTML

```sh
archdraw tabs overview.yaml processing.yaml admin.json -o architecture.html --title "System architecture"
```

Pass one YAML or JSON diagram file per tab, in display order. The first file opens by default. Each tab uses that diagram's `title` or the filename without its extension, and each file supplies its own icon `provider`. `--title` sets the page heading and `--theme dark` applies dark mode to the whole output. Open the resulting file directly in a browser. It embeds every diagram and works offline. Switch tabs by clicking or using the left and right arrow keys. Each tab has zoom and Fit buttons.

Validate inputs individually with `archdraw <input> --check --json`. Each file follows `archdraw schema`. Use `scenarios` within a file for different states of that diagram.

## Scenario focus and export

`archdraw diagram.yaml --scenario normal --focus -o normal.png` selects a declared scenario, removes inactive nodes and edges, and lays out the remaining graph again. Failed nodes named by `down` stay visible with failure styling. Ancestor visibility applies to descendants, and an edge cannot remain active when an endpoint is absent. Omit `--focus` to retain the full layout and fade inactive elements. Omit both flags to export the complete graph as before.

HTML keeps the existing fade view and adds a **Focus** switch and **Export SVG / Export PNG** buttons. Exports include the selected scenario and current view, without pan/zoom transforms or animated traffic. PNG uses the browser's available fonts at 2×; CLI PNG uses the bundled fonts. The page remains self-contained and works offline.

## Collapsing groups

Set `collapsed: true` on a group to start with a compact overview. Hidden descendants are omitted before layout; their external edges land on the outermost collapsed group, retaining edge ids and labels. Internal edges disappear. A leaf cannot use `collapsed`.

HTML's Groups panel toggles groups independently, with Collapse all / Expand all controls. Every change runs the same layout and SVG renderer locally; no service or network is needed. Scenario focus, export and live-reload view restoration retain the collapse selection. Interactive HTML embeds the layout runtime (about 1.7 MB before compression) and only the icons used by the diagram.

CLI: `archdraw diagram.yaml --collapse all -o overview.svg`, `--collapse project,other` to select groups, or `--expand-all` to override the input. Core: `RenderOptions.collapsed` accepts group ids; `[]` expands everything.

## Group directions and boundary ports

Groups may set `direction: RIGHT | DOWN`. Nested groups inherit the nearest direction unless they override it. Groups with a local direction or explicit ports are laid out independently, then their boundary crossings are joined into the enclosing graph; cross-boundary edges remain connected to their original endpoints.

Declare `ports: [{ id: ssh, side: WEST }]` on a group; sides are `NORTH | EAST | SOUTH | WEST`. Connect an edge to that group with `fromPort` or `toPort` (the endpoint id remains the group id). Connect the same port to an internal node with a second edge when the boundary hop should be explicit. Port ids are unique within a group, and a reference to an undeclared port is rejected. Ports and local direction are group-only fields. The boundary dots carry `data-port-id` in the SVG.

```yaml
groups:
  - id: project
    direction: DOWN
    ports: [{ id: ssh, side: WEST }]
    children: [{ id: api }, { id: db }]
nodes: [{ id: monitor }]
edges:
  - { from: monitor, to: project, toPort: ssh, label: SSH }
  - { from: project, fromPort: ssh, to: api }
  - { from: api, to: db }
```

Keep security boundaries that describe the system. Use ports to choose entry/exit sides instead of moving services into another security group just to shorten a route. With `wrap`, a group with an explicit direction/ports stays intact while the enclosing graph folds.

## Machine-readable quality diagnostics

`archdraw diagram.yaml --diagnostics quality.json -o diagram.png` writes both the render and a versioned JSON quality report. `--diagnostics -` prints JSON alone to stdout (unless `-o` also requests a render file). Reports use the selected scenario/collapse view and do not change the exit status for quality warnings; invalid input still exits 1. `--check` is validation only and cannot be combined with diagnostics, which require layout.

The report includes `version: 1`, `coordinateSpace: "layout"`, graph canvas dimensions, warning/info counts and `diagnostics`. Each entry has a stable `id`, `code`, `severity`, `elements` with node/edge ids, a message and a fix hint. Codes are `edge-detour`, `response-route`, `label-overlap`, `label-clipped` and `edge-crossing`; entries include a ratio/cause, label bounds or intersection point when applicable. Coordinates start at the layout graph, before the SVG title/status legend bands. Text geometry uses the same estimated metrics as layout (`textMeasurement: "estimated"`), so inspect the SVG/PNG after a suggested fix. A clean report is not a pixel-perfect guarantee; intentional shared endpoints are excluded from crossing reports; wrapped rail overlap is reported separately as `edge-overlap`.

Mark actual reply edges `role: response` (`request` is also accepted). A long response travelling against its enclosing layout direction is reported as informational `response-route` and omitted from stderr detour warnings. Direction alone never implies a response, and a forward response with an unnecessary detour is still a warning. Keep requests and replies separate when both paths matter.

Core callers can use `diagnose(ir, root)` inside `onLayout` to inspect the same render without a second layout pass.

## Workflow roles and return lanes

Use `provider: basic` or `provider: aws,brands,basic` for vendor-neutral pictograms. Search roles in English or Korean: `archdraw types wait confirmation 분기 오류 -p basic`. Canonical types and English aliases use `basic-`; Korean aliases also work. Use a clock/hourglass for waiting, `basic-user-check` for user confirmation, `basic-branch` for decisions, and `basic-error` for failures. Reserve question marks for actual questions. Do not substitute a role pictogram for a confirmed vendor mark.

Root/group `entry` must reference a direct child and only guides layout. Main-flow edges may say `layout: forward`; sibling repeat/correction edges may say `layout: back` to use exterior return lanes after wrapping. Back edges cannot cross groups or use named ports; use explicit boundary hops instead. An explicit WEST/NORTH port hop to a group's entry aligns directly with that entry. These hints preserve topology but do not promise zero crossings.

Set document `animation: none` for a static workflow in HTML/GIF. Explicit per-edge `animation: flow` wins. Document `flow` still leaves planned/blocked edges stationary unless the edge itself opts in. Existing defaults apply when the document omits `animation`. `--diagnostics` reports wrapped collinear overlaps as `edge-overlap`, excluding shared endpoint stubs. Validation may additionally report `invalid-entry` or `invalid-back-edge`; geometric routing failures report `routing-failed` while rendering.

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
