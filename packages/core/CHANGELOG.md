# @archdraw/core

## 0.19.1

### Patch Changes

- ef6d584: Escape quotes when writing offline HTML controls.

## 0.19.0

### Minor Changes

- b1b9495: Add grid and swimlane layouts, traffic labels, nested sequence frames, ERD constraints and offline step playback and scenario comparison.

## 0.18.0

### Minor Changes

- aedb98e: Render numbered stages, annotated messages, sample data and sequence lifelines. Browse bundled design guides and examples or convert OpenAPI operations and component models to diagram JSON.

## 0.17.0

### Minor Changes

- 0854844: Combine multiple YAML or JSON diagrams into one self-contained HTML page with the `archdraw tabs` command and use the viewer's zoom and fit buttons.
- 0854844: Render database table nodes with ordered columns, optional data types, and primary and foreign key markers in architecture diagrams.

## 0.16.0

### Minor Changes

- 036f112: Report independent input issues together and expose ranked icon search as JSON. Load only the modules needed by each CLI command. Update YAML, Zod, ELK and the bundled React viewer.

## 0.15.0

### Minor Changes

- c2e64f6: Support document animation defaults, explicit flow entries and forward/back layout hints. Route sibling back edges outside the main flow after wrapping, align declared entry hops with incoming boundary ports, and diagnose overlapping wrapped rails.
  
  Allow monochrome icon packs to use the diagram's text colour in light and dark themes.

## 0.14.0

### Minor Changes

- 4ad20b1: Add `--check --json` with versioned validation errors containing stable codes, input paths, element ids, fix hints, and icon suggestions. DiagramError exposes the same structured issue in core. Keep normal CLI text output available.

## 0.13.1

### Patch Changes

- 9bc0560: Use automatic end-marker orientation supported by the raster renderer so self-loops and non-horizontal arrows point along their final segment in PNG and GIF output.

## 0.13.0

### Minor Changes

- a8bdb3b: Add looping animated GIF output with `-o diagram.gif`, using the same flow animation, selected view, scale, theme and bundled fonts as the existing renderers. Export `renderToSvgFrames` for generating fixed SVG frames with one shared layout.

## 0.12.1

### Patch Changes

- c79b557: Draw group container borders as solid lines so they do not resemble selection outlines. Keep dashed edges rendered as round dots.

## 0.12.0

### Minor Changes

- bc2d3e2: Add collapsed group overviews and independent offline HTML toggles using the same layout and SVG renderer as Node.
- a52c3c6: Add scenario focus with fresh layout and selected-scenario SVG/PNG exports in the CLI and offline HTML viewer.
- dedeea1: Support inherited per-group layout directions and named boundary ports while preserving cross-group connections.
- db13efe: Add versioned JSON quality diagnostics for detours, label overlap/clipping and edge crossings, distinguishing explicitly declared reverse response routes.
  
  Expose scenario, focus and collapsed view controls on the React Architecture component.

## 0.11.4

### Patch Changes

- ebfc72d: A line no longer runs through the text it passes. An icon's label hangs under the icon, outside the box the layout routes to, so a line leaving the icon from below — every outgoing edge of a `direction: DOWN` diagram — ran through the name. Such a line now starts at the label's foot, and one arriving from below ends there.
  
  A group's title moves right, past any line that crosses its header, as far as the header's own status mark and rollup count allow. A title with no clear place stays where it was.
  
  Every bundled example renders byte-for-byte as before; the change shows in icon-shaped `DOWN` diagrams and in headers a line enters through.

## 0.11.3

### Patch Changes

- e1801bb: A group longer than a row of a `wrap: true` fold is folded inside too. The fold cuts only between top-level boxes, so a long chain grouped next to anything else took a row to itself and ran on unfolded — ten stages in a group between a user and a CRM came out as one strip the width of all ten.
  
  A row's length is what the whole picture would take folded to 1.6:1. A group longer than that is laid out on its own and folded to fit it, then placed as one box whose border each crossing edge meets at a fixed point; the part of such an edge drawn inside is joined back to the part drawn outside, so it is still one line. A group inside such a group is handled the same way, innermost first. A `DOWN` diagram folds such a group into columns.
  
  A group no longer than a row, and every diagram that has none, lays out exactly as before: across the bundled examples forced to `wrap: true`, every size and reading order is unchanged.

## 0.11.2

### Patch Changes

- a4fbb23: An edge from a later row of a `wrap: true` fold back to an earlier one is drawn between its own two boxes. It kept ELK's route from the unfolded picture, which ran the length of the diagram before the fold, so folded it circled the whole picture: `api -> interconnect` in `multicloud.yaml` came out 6.2x its direct line.
  
  It now leaves the source's right side, rises into the gap above its row, crosses to just left of the target and goes in from the side. When the two rows are not neighbours, the climb between their gaps runs along the far left. These edges take their own lanes at the top of each gap, above the edges the fold wraps, and their label sits over the longest level run.

## 0.11.1

### Patch Changes

- cea41fa: `wrap: true` folds along the chain instead of ELK's layer index. ELK cut the layering into rows wherever its aspect target fell, so the main chain could stop reading in order — the reader was sent back up the page, and in one agent run the pipeline's last node landed top-left. ELK cannot be told where to cut from elkjs, and a row inside the hierarchy cannot run in a different direction from its parent, so the fold is now archdraw's own.
  
  The diagram is laid out unwrapped, then cut between top-level boxes into rows whose count brings the picture closest to 1.6:1, and each row picks up where the last one ended. A group is never split between rows. An edge between rows runs out past the end of its row, along the gap below it and back in at the start of the next, each in its own lane. A band of a row that only an edge crosses shrinks to what that edge needs. A `DOWN` diagram folds into columns the same way.
  
  A wrapped diagram also breaks cycles by `GREEDY_MODEL_ORDER`, so when a group both feeds and is fed by the chain, the edge ELK turns around is the one written against the file's order rather than a link of the chain.
  
  Over the sixteen bundled examples forced to `wrap: true`, reading-order inversions on the longest chain drop from 18 to 5, and each of those 5 is present in the same diagram unwrapped. Diagrams without `wrap` lay out byte-identically.

## 0.11.0

### Minor Changes

- c3a2802: Tell written from running, and count what a group holds.
  
  `status` gains a fifth state, `deployed`, after `done`: `done` is written, `deployed` is running where it is meant to run. It is one ladder rather than a second field, so every element still carries one mark — a play mark in its own colour — and the legend names it like the others. A `deployed` edge draws as a plain line and animates, as `done` does. Something running an old version while the next is being written is `in_progress`.
  
  `rollup: true` at the top level writes a count in every group header — `2/3 done` — of what the group holds at any depth, with `deployed` counted as finished and anything without a status left out. It sits beside the group's own mark rather than replacing it: a created VM still says nothing about what runs inside it, and now the header says that too. Off by default.
  
  A group header also now reserves room for its own status mark, which could sit over a long label in a narrow group.
  
  Every bundled example without a status renders byte-identically; `build-status.yaml` now uses both.

## 0.10.0

### Minor Changes

- 0307387: Watch a diagram while editing it. `archdraw serve diagram.yaml --watch` serves the animated page on a local port and redraws it every time the file is saved:
  
  ```
  archdraw serve diagram.yaml --watch            # http://127.0.0.1:4173
  archdraw serve diagram.yaml --watch --port 0   # any free port
  ```
  
  The page reloads on a redraw and puts back where it was looking — the zoom, the pan, the scene that was pressed — so an edit reads as the picture changing rather than starting over. A save that does not parse or validate keeps the last good drawing on screen and shows the error above it; the next good save clears it. Iterating on a diagram used to mean re-running the render and re-opening the file, and a separate server to do it for you was the thing every user wrote for themselves.
  
  It watches the directory rather than the file, so an editor that saves by renaming a new file over the old one does not end the watch. Without `--watch` it serves the file once, and a broken file is an error instead of a page waiting for a fix. A `-` for stdin is refused: there is nothing to watch.
  
  The core gains one HTML option, `live`, which is what `serve` renders with. A page rendered without it is unchanged.
- 6d80890: Name every element in the output. Each rendered node and group now carries `data-node-id`, each edge `data-edge-id`, and either one `data-status` when it has a status — so a script can patch a status, wire a click or compare two renders without guessing from coordinates, which are exactly what changes between renders.
  
  An edge may now take an `id` of its own. Without one it is named for its two ends — `api->redis` — rather than its place in the list, so adding or moving another edge no longer renames it; only a second edge between the same pair takes a suffix, `api->redis#2`. Two edges written with the same id is an error.
  
  The attributes are the only change to the SVG. All sixteen bundled examples rasterise to byte-identical PNGs.

## 0.9.0

### Minor Changes

- 0e8ce2b: Let containment decide what a container is. `kind` used to make a group of any entry carrying it, so an agent reaching for it as "what kind of service this is" — `kind: AWS S3` on an ordinary node — turned that node into an empty group, and a whole diagram written that way drew as empty boxes with spilling labels. A container is now an entry that holds something: one with `children`, one listed under `groups`, or one another entry points `parent` at. `kind` still names what a container is and still puts an icon in its header beside `type`; it no longer decides the question.
  
  The flat form is untouched — `parent` already promoted its target, so a container declared as a bare `kind` entry with its children pointing at it reads exactly as before. All fourteen bundled examples render byte-identically, including the three written the flat way.
  
  The one file this reads differently is one carrying `kind` on an entry that holds nothing and is not under `groups`: it was an empty group and is now the node it looks like. That is the shape the previous release could only make less broken, by keeping its box around its own label. For a group that really holds nothing, list it under `groups`.
- 9cd3b60: Draw the same system in more than one state. A diagram may now declare `scenarios`, and the animated HTML page grows one button per state:
  
  ```yaml
  scenarios:
    - { id: normal, label: steady state }
    - { id: cache-down, label: Redis is down }
  
  nodes:
    - { id: redis, type: redis, label: Redis, down: [cache-down] }
  edges:
    - { from: api, to: redis, label: get, when: [normal] }
    - { from: api, to: rds, label: fallback, when: [cache-down] }
  ```
  
  An element says when it is alive rather than a scenario listing what it changes — `when` on a node or an edge, `down` on a node that has failed in that state. That keeps one line to one element, so the flat form a generator already emits carries scenarios without growing a second list to keep in agreement. Saying nothing means alive in every scenario, which is where every existing file starts.
  
  The graph is laid out once with every element present and a scenario only changes what is drawn, so pressing a button never moves the picture. An element absent from the selected scene fades; one marked `down` is drained of colour instead, so failed reads differently from merely not there.
  
  A `when` or `down` naming a scenario that was never declared is an error carrying the declared names, rather than a line quietly missing from every scene — `--check` catches it before anything is drawn.
  
  SVG and PNG are untouched: they show every element whatever the diagram says about states, and carry none of the markup. All fourteen bundled examples render byte-identically. `examples/cache-failover.yaml` is the fifteenth, and is the one to open with `-o out.html`.
- 7268c4b: Draw what is built and what is only planned. A node, a group or an edge may now carry `status`, and the picture says so in every target rather than in a label:
  
  ```yaml
  nodes:
    - { id: redis, type: redis, label: Redis, status: done }
    - { id: api, type: ecs, label: Go API, status: in_progress }
  edges:
    - { from: api, to: redis, label: cache, status: planned }
  ```
  
  `planned | in_progress | blocked | done`. A node takes a mark in its corner, a group one in its header, an edge one beside its label, and each state has its own shape as well as its own colour — a ring, a half disc, a bar, a tick — so a diagram printed in grey still reads. A legend naming the states in words is drawn under the graph, carrying only the states the diagram actually uses. SVG, PNG and HTML all get it: the reason to draw a status is usually to put it in a report.
  
  The workaround it replaces was writing `[done]` into a label, which changes the size of the card and the placement of everything around it, and tells the renderer nothing.
  
  A node and the edge into it are separate answers, which is the case this came from: a cache that is running and an application that does not talk to it yet is `done` on the node and `planned` on the edge. A group's status is its own and never reaches its children, so a created VM cannot mark the services inside it deployed.
  
  Motion is a claim about traffic, so a `planned` or `blocked` edge no longer animates in the HTML target — until now every edge did, including a dashed one that did not exist. `animation: none | flow` overrides that per edge either way.
  
  Nothing changes for a diagram that says nothing about status: all fifteen bundled examples render byte-identically, and a `done` edge draws exactly as an ordinary one does. `examples/build-status.yaml` is the sixteenth.

### Patch Changes

- 6c31650: Fold a long chain that lives inside a group. `wrap: true` set the wrapping strategy on the root graph only, and ELK's strategy cuts the layering of the graph it is set on without descending into a compound node — so the moment a chain was grouped, the flag did nothing and the diagram came out as the one flat strip wrapping exists to prevent. The same fourteen-node chain: 1244 × 227 inside a group against 820 × 459 at the top level, with the file validating and the render succeeding either way.
  
  The failure was silent, which is what made it worth a release of its own: nothing in the output said the fold had been asked for and skipped, and the agent guidance tells generators to reach for `wrap: true` and to group their nodes in the same breath.
  
  A group now carries the same wrapping options as the root when the diagram asks to wrap, so the fold happens at whatever level the chain is on. All fifteen bundled examples render byte-identically — `batch-etl.yaml`, the one that wraps, folds at the top level where it always did.

## 0.8.1

### Patch Changes

- 1109300: Keep an empty group's box around its own header. A group holding nothing collapsed to 20px while its label stayed at the 30px header offset, so the text landed under the box and the border ran through it. `elk.nodeSize.minimum` carried a width for the label but passed `0` for the height, and a compound node with no children has nothing to push it open; it now carries the header height too. Groups that hold something are unchanged — the minimum never binds there, and every bundled example renders byte-identically.
  
  This shows up most through `kind`, which makes a container of any entry that carries it: an agent writing `kind` as a service name — "AWS S3", "AWS Lambda" — turns ordinary nodes into empty groups, and the whole diagram spills its labels. The packaged `AGENTS.md` now says what `kind` means, and that `-o out.html` writes an animated page rather than SVG.

## 0.8.0

### Minor Changes

- e0a77f4: Draw the traffic, not just the wiring. `-o out.html` writes one self-contained page — no CDN, no build step, nothing to serve it from — carrying the same drawing with dots travelling along every edge in the direction it points, plus pan and zoom. One dash period per 1.2s means the same speed on a short edge and a long one, and `prefers-reduced-motion` turns it off.
  
  A node or group may now say `external: true`, meaning it is outside the system being drawn; everything inside such a group inherits it unless it says otherwise. The page then colours traffic by the boundary it crosses — arriving from outside, staying inside, leaving — and draws a legend. A diagram that never says it is all inside, in one colour and no legend, which is where every existing file starts.
  
  The still SVG and PNG are untouched: the animation is opt-in inside the renderer, so `renderToSvg` output is byte-identical to before.

## 0.7.4

### Patch Changes

- c297a14: Land every arrowhead on the node its edge names. With `wrap: true` an edge could be routed to a point on no node: the arrowhead stopped in open space, so the picture claimed a connection and showed nowhere it went — worse to read than a long detour, because nothing on the page says where the edge ended up. The fold itself was ELK's, and two things were wrong with it. ELK's pass that reroutes a wrapped edge was stranding the endpoint, so it is off now — the same graphs wrap to within ten pixels of the same box without it. That pass never covered an edge running against `direction` anyway, so the layout now also checks each endpoint against the box it belongs to and draws its own orthogonal route for any that missed, label included. A diagram that wraps and one that does not both land every endpoint; a route ELK got right is left as it was. Found by handing the same prompt to an agent CLI on 0.7.6.

## 0.7.3

### Patch Changes

- 03fb1b8: Fill a group the flat way and keep its children. A container declared under `groups` with nothing in it yet — the flat form points children at it with `parent` rather than nesting them — was read as an ordinary leaf, so the layout never walked into it. Two ways that ended: an edge across two such groups threw ELK's own `JsonImportException: Referenced shape does not exist`, and an edge inside one rendered happily while every child silently vanished from the picture, which is the worse of the two. An entry under `groups` is a group whatever it holds, and so is any node another node names as its `parent`. Found by an agent that wrote the flat form on its own and abandoned it when the render failed.

## 0.7.2

### Patch Changes

- 5ebffdf: Stop hiding the self-hosted mark behind the managed service. `archdraw types airflow -p aws,brands` answered with AWS Managed Workflows alone and never `apacheairflow`, because the ranking read word starts and the brands pack runs its words together — `apacheairflow` starts with `apache`. A word end now counts too, `airflow` and `flink` gain aliases, and the near-miss hint reads a one-character slip as a typo first so `ecss` still means `ecs` rather than `purgecss`.
- d01279b: Stop `wrap: true` throwing out of ELK. On a diagram whose groups an edge passes through, the `SINGLE_EDGE` wrapping strategy threw `java.util.NoSuchElementException` — a raw GWT exception with nothing to act on, and `--check` passed because it never lays out. `MULTI_EDGE` handles the same graph, and folds better besides: the bundled `startup` example was not folded at all before and now halves its longest side.

## 0.7.1

### Patch Changes

- 19c4100: Suggest the slug that spells the guess out. The near-miss hint ranked by edit distance alone, so `airflow` was answered with `akiflow` — a different product — while the managed Airflow icon sat unmentioned, `glue` drew `gnu, lua, flux` past `aws-glue`, and `kinesis` got no suggestion at all because `amazon-kinesis` is seven edits away. A guess that names a whole word of a slug now wins, then one that starts a word, and edit distance still catches a plain typo.

## 0.7.0

### Minor Changes

- 475ccaf: Say which of the two causes made an edge travel. `Detour` gains `backward`, set when the edge runs against the diagram's `direction`. Two of the three detours in the bundled examples are that kind, and the previous note told the author to revisit the grouping — which does not shorten an edge that runs backwards.

## 0.6.0

### Minor Changes

- 2e0a159: Name the edges that pay for a group boundary. An edge whose ends sit in different groups is declared on their lowest common ancestor, so it is routed around every container in between — one edge in the bundled `growth` example travels 2760px to cover 1100px, and that single route is what sets the diagram's height. Nothing in ELK's option space fixes it, so `archdraw` now measures each routed edge against its direct distance and names any that ran more than twice as far. The note goes to stderr, never changes the exit code, and stays quiet on a diagram that lays out straight.
  
  `@archdraw/core` exports `detours(ir, root)` and takes a `onLayout` callback in `RenderOptions`, so a caller can measure the graph without laying it out twice.

## 0.5.2

### Patch Changes

- bda5ea5: Draw a `style: dashed` edge as round dots (`1 5`) rather than a `5 4` dash. Container boundaries are dashed `6 4` in the same grey, and an edge leaving a container routes around it — so the two read as one thing, and a telemetry edge looked like a second border.

## 0.5.1

### Patch Changes

- 016ead2: Give every package `keywords`. npm search ranks on keywords and description, and with the field absent none of the packages appeared for "architecture diagram", "cloud architecture diagram", "aws diagram" or "diagram yaml".

## 0.5.0

### Minor Changes

- 8984953: Reject a containment cycle instead of dropping the nodes in it. A node whose parent chain led back to itself sat outside the tree the layout walks, so it silently vanished from the picture — two mutually-parented nodes took a third down with them. `normalize()` now throws with the offending path.
  
  Add `wrap`, which folds a long chain into rows. Without it a 200-node chain lays out as a single strip 54,352 px wide; with it the same diagram is 4,616 × 3,798.
  
  Add `darkTheme` beside `defaultTheme`, so a diagram is not a white slab on a dark page.

## 0.4.1

### Patch Changes

- 3989da2: Make English the default README and keep the Korean one alongside as `README.ko.md`. npm renders the README that ships inside the package, so every registry page was Korean-only.

## 0.4.0

### Minor Changes

- cdf4a60: Draw a diagram's `title` above the graph. It only ever reached the SVG's accessible name, so an exported PNG carried no heading at all. The band is added to the canvas rather than to ELK's box, and a title wider than the graph widens the canvas.

### Patch Changes

- ace7fb0: Give every package a README. npm renders the README that ships inside the package, so each one showed `ERROR: No README data found!` on its registry page.

## 0.3.0

### Minor Changes

- 25a0896: Add `shape: card` — the mark on the left with the name beside it, the way Google Cloud draws a service. `icon` (name under the mark, the AWS convention) stays the default, and a node may override the diagram's choice.
- 2534735: Add `domain` — the address a node answers on, drawn above the mark so it reads apart from the service name instead of being crammed into the label.
- efa32d7: A container may now carry `type` to show its service icon beside the group label, so a VPC or an instance can be labelled with the vendor mark the way reference architectures draw it.
- 44956b7: A node label may hold several lines (`\n`), so a name can carry its identifier or URL underneath the way reference architectures draw it.

## 0.2.0

### Minor Changes

- 13ee39f: Export the input contract as JSON Schema (`toJsonSchema`, `archdraw schema`), derived from the zod definitions so it cannot drift from what is enforced.
- 9086e92: Allow a leaf node to omit `type`. It renders as a labelled box instead of an icon, so third-party and self-hosted components can appear in a diagram.

## 0.1.0

### Minor Changes

- First release. YAML or prompt in, SVG or PNG out, with AWS and GCP icon packs.
