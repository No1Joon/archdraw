# Using it from an agent

**English** · [한국어](./agents.ko.md)

archdraw never calls an LLM. **The agent writes the YAML; archdraw draws it.**

Requires Node.js 22.23.5+ (22.x), 24.22.3+ (24.x), or 26.13.1+ (26.x).

Run `archdraw guide` to choose a view and `archdraw examples booking-sequence` to inspect a working input. Use group `stage`, edge `step` (string) and `note`, and document `legend`.

## Before drawing

Choose one question and audience. Group by responsibility. Number user actions 1, 2 and scheduled work S1, S2. Explain line styles and failure paths. Leave unknown capacity open. [Design examples](./design.md)

## Three steps

```bash
# 1. Find the types you can use — do not guess. Several queries in one run
npx archdraw types postgres
npx archdraw types s3 lambda kinesis clickhouse   # each answer under a `# query` heading
npx archdraw types run -p gcp
npx archdraw types redis -p aws,brands   # with several packs, both show up

# 2. Validate without rendering — fast, and exits 1 on failure
cat diagram.yaml | npx archdraw - --check

# 3. Draw it
cat diagram.yaml | npx archdraw - -o out.png -s 2
npx archdraw diagram.yaml -o out.svg          # a file works too
npx archdraw diagram.yaml -o out.html         # one self-contained page, with the traffic moving
npx archdraw diagram.yaml                     # without -o, SVG goes to stdout
npx archdraw serve diagram.yaml --watch       # redraw a local preview on save
```

`.html` is the same drawing with dots travelling along every edge in the direction it points, and pan and zoom. It is one file with nothing to serve it from. Mark whatever the system does not own with `external: true` — on a node, or on the group that holds them all — and the traffic arriving from outside, staying inside, and leaving is drawn in three colours, with a legend. Say nothing and everything counts as inside, which is one colour and no legend.

Name `scenarios` and the page grows a button per state. An element says when it is alive — `when: [normal]` on a node or an edge, `down: [cache-down]` on a node that has failed in that state — and saying nothing means alive in all of them. The graph is laid out once with everything present, so pressing a button changes what is drawn and never moves the picture. A name no scenario declares is an error rather than a line quietly missing.

The input contract is in [`schema.md`](./schema.md), and the same content is available in machine-readable form.

```bash
npx archdraw schema          # JSON Schema (nested shape included)
npx archdraw schema --flat   # the flat shape only
```

## Treat the errors as signal

Messages are written to be read and acted on directly. Do not substitute a value of your own — fix what the message asks for.

```
$ echo 'nodes: [{ id: a, type: lambdaa }]' | archdraw - --check
Unknown type 'lambdaa'.
  Did you mean: lambda?
```

A `type` that does not resolve is **never** replaced with a similar icon. A wrong icon rendered as though it were right makes the diagram lie.

## Validation JSON

`archdraw diagram.yaml --check --json` writes one JSON report to stdout and no human messages to stderr. It exits 0 for valid input and 1 for invalid input. It does not render or run layout; omit `--json` for the existing human-readable output.

```json
{
  "version": 1,
  "valid": false,
  "errors": [{
    "code": "unknown-type",
    "severity": "error",
    "message": "Unknown type 'lambdaa'.",
    "hint": "Did you mean: lambda?",
    "path": ["nodes", 0, "type"],
    "elements": [{ "kind": "node", "id": "api" }],
    "suggestions": ["lambda"]
  }]
}
```

A valid report is `{"version":1,"valid":true,"errors":[]}`. Fix all reported errors and validate again. Schema, diagram reference and icon checks report independent errors within the first failing stage. `path` uses zero-based indices in the original nested or flat input. `elements` identifies a known node/edge; it may be empty when no element is known. `hint` and `suggestions` are optional. YAML/JSON syntax errors use `code: "parse-error"` and include one-based `line` and `column` when available. Argument and I/O errors have an empty path. Unknown icon types include candidates without substituting an icon.

Codes are `parse-error`, `invalid-schema`, `duplicate-node`, `group-only-field`, `duplicate-port`, `duplicate-column`, `table-on-group`, `unknown-parent`, `parent-cycle`, `unknown-node`, `unknown-port`, `duplicate-edge`, `duplicate-scenario`, `unknown-scenario`, `scenario-required`, `invalid-collapse`, `invalid-entry`, `invalid-back-edge`, `unknown-type`, `invalid-options`, `io-error`, and fallback `validation-error` / `invalid-diagram`. Branch on `version` and `code`, not message wording. Commander argument-parsing errors (such as an unknown flag) retain their normal stderr output.

`--json` requires `--check` and cannot be combined with `--out` or `--diagnostics`. Quality diagnostics require layout and use their separate report. Validation checks the input contract and references; quality diagnostics check rendering geometry. Neither proves that the architecture or its connections are semantically correct.

### Icon search JSON

`archdraw types waiting redis -p basic,brands --json` returns a version 1 report with one result per query in input order. Each result includes `query`, `matched`, `total`, ranked `matches` (provider, canonical slug and optional alias), and `alternatives` from other packs. Any miss exits 1 after emitting every result. With no queries it reports aggregate type and alias counts.

## Choosing packs

| Pack | What is in it |
|---|---|
| `aws` · `gcp` | Official cloud service icons |
| `brands` | Brand and OSS marks — Redis, nginx, PostgreSQL, Docker, Cloudflare and so on |
| `basic` | 64 vendor-neutral role/action pictograms: `basic-clock`, `basic-user-check`, `basic-branch`, `basic-error` |

Pass several with commas, as in `-p aws,brands`. One diagram commonly holds both the cloud and the software running on top of it.

**A product and its managed service are different icons.** Decide which one you are drawing before you pick, and let the deployment decide — self-hosted takes the product's own mark from `brands`, a managed offering takes the vendor pack's. `redis` is not `amazon-elasticache`; `postgresql` is not `amazon-rds`; `apachekafka` is not `amazon-managed-streaming-for-apache-kafka`.

**An alias is a shortcut, not a ruling.** `postgres` resolves to `postgresql`, the self-hosted mark — so a managed "RDS Postgres" wants `rds`, and taking the alias would make the picture lie. Search the vendor pack too and choose between the results.

## Components with no icon

Omit `type` to draw an internal service as a labelled box. Add `columns` to a leaf node to draw a database table. Node `type` selects a heading icon and `columns[].type` sets a column's data type. Use table node IDs in edges. [Database table fields and example](./schema.md#database-tables)

**A workload takes no icon from the platform it runs on.** Three services on GKE are not three GKE, and three tasks on ECS are not three ECS — an icon that exists is not a reason to use it. Put the platform on the group once, as `kind` plus `type`, and leave the services inside it without a `type`.

```yaml
nodes:
  - { id: api, type: ecs, label: api }
  - { id: atlas, label: MongoDB Atlas }   # no icon — drawn as a box
edges:
  - { from: api, to: atlas, label: query }
```

## Rules for a diagram that reads well

- **Set `wrap: true` once a diagram runs long.** A chain laid out in one line grows without bound — 200 nodes render as a strip tens of thousands of pixels wide. Wrapping folds it into rows.
- **Wrapping has one price.** An edge between two rows of the fold runs out past the end of its row and back in at the start of the next, the same way a group boundary costs — archdraw names those edges after a render and says which of the two it was, so read the note before rearranging anything.
- **The fold follows the chain.** Rows are cut between top-level boxes in the order the picture reads, so the chain goes on at the start of the next row and a group is never split between two. A group longer than a row is folded inside the same way, so it never runs on past the rest of the picture.
- **The file's `provider` lists every pack the diagram draws from.** `-p` overrides it for one run; a file that renders only with the flag is broken for whoever opens it next, and archdraw says so after a render.
- **A label breaks a line with a real break** — `"one\ntwo"` in a quoted label, or a `|-` block. Written with two backslashes it draws `\n` as text, and the wider node is exactly what a narrow picture did not want.
- **Group the top-level siblings.** Gathering external dependencies and managed services into their own groups stops the picture stretching sideways and makes the boundaries visible.
- **But grouping has a price.** An edge whose ends sit in different groups is routed around every group in between, so a boundary drawn between two things that talk a lot makes the picture wider, not narrower. After a render archdraw names any edge that travelled more than twice its direct distance, and says which of the two causes it was — a boundary between a talkative pair, which regrouping fixes, or an edge running against `direction`, which it does not.
- **Say what is built with `status`, not in the label.** `status: planned | in_progress | blocked | done | deployed` on a node or an edge draws a mark, in every target, with a legend naming the states in words. Writing `[done]` into a label instead changes the size of the card and moves everything around it, and tells the renderer nothing. A node and the edge into it are separate answers — a cache that is up and an application that does not talk to it yet is `status: done` on the node and `status: planned` on the edge.
- **`status` is about the work, not about the run.** `done` is written, `deployed` is running where it is meant to; whether it is up right now is `scenarios`. A group's status is its own and never reaches its children — `rollup: true` counts them in its header instead.
- **`direction` sets the default.** Groups may override it: `RIGHT` suits a flow in one line; `DOWN` suits stacked tiers.
- **ids take alphanumerics, `-` and `_` only.** Labels may use any script; ids may not.
- Draw only what is true. Leave out any component you could not confirm.

## Animated GIF output

`archdraw diagram.yaml -o diagram.gif -s 2` exports a looping edge-flow animation for README images. The cycle is 1.2 seconds, 24 frames at 20 fps. It uses bundled fonts and the same theme, scenario, focus, collapse and edge animation rules as HTML. `-s` applies to PNG and GIF. No browser or ffmpeg is needed. GIF frames are limited to 16 million pixels and 65,535 per side; reduce `-s` or use `--focus`/`--collapse` if exceeded. GIF has no interactive controls and does not switch scenarios automatically.

## Multiple diagrams in one HTML

`archdraw tabs overview.yaml processing.yaml admin.json -o architecture.html --title "System architecture"` embeds each diagram in a separate tab in a single offline HTML file. The first file opens by default. Argument order sets tab order, and each diagram's `title` or filename stem sets its tab label. Each file supplies its own `provider`. Switch tabs by clicking or using arrow keys. Each tab has zoom and Fit buttons. Use `--theme dark` for a dark viewer, and run `archdraw <input> --check --json` on each file to validate it before combining.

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
