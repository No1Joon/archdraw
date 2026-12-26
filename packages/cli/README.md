# archdraw

**English** · [한국어](./README.ko.md)

A CLI that draws cloud architecture diagrams (SVG/PNG/GIF/HTML) from YAML. Bundles 793 AWS · 216 GCP · 3,453 brand/OSS icons plus a font, so `npx` works straight away.

Requires Node.js 22.23.5+ (22.x), 24.22.3+ (24.x), or 26.13.1+ (26.x).

**Built for AI CLIs** — archdraw never calls an LLM. The agent writes the YAML; archdraw draws it.

![web-app example](https://raw.githubusercontent.com/No1Joon/archdraw/main/docs/img/web-app.png)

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

A node with a `type` is drawn as a vendor icon; one without is drawn as a labelled box.

## Commands

```bash
archdraw <input> [-o out] [-p aws,brands] [--theme dark]  # render. `-` reads stdin; without -o, writes stdout
archdraw <input> --check                                  # validate only. exits 1 on failure
archdraw <input> --check --json                           # validation report for automation
archdraw types <query> [-p aws,brands]                    # search the types you can use
archdraw guide [topic]
archdraw examples [name]
archdraw examples train-reservation | archdraw - -o booking.png
archdraw import openapi.yaml [--models] > diagram.json
archdraw schema [--flat]                                  # print the input contract as JSON Schema
```

| Option | |
|---|---|
| `-o, --out <file>` | `.png` rasterises, `.gif` loops the traffic animation, `.html` writes an interactive viewer, anything else is SVG. Omit for stdout |
| `-p, --provider <names>` | Icon packs to load. Comma-separated (`aws,gcp,brands,basic`). Defaults to the diagram's own `provider` |
| `-s, --scale <n>` | PNG/GIF scale factor, greater than 0 and at most 10. Defaults to `2` |
| `--theme <name>` | `light` or `dark`. Defaults to `light` |
| `--check` | Validate without writing anything |

`--check --json` writes a versioned report to stdout (exit 0/1). Errors include codes, input paths, element ids and fix hints; it reports the first blocking error. It requires `--check` without `--out` or `--diagnostics`. [Report contract](https://github.com/No1Joon/archdraw/blob/main/docs/agents.md#validation-json).

## Using it from an agent

Find the vocabulary with `types`, validate with `--check`, then render.

```bash
npx archdraw types redis -p aws,brands   # see which slugs exist
npx archdraw diagram.yaml --check        # on exit 1, stderr carries the clue to fix
npx archdraw diagram.yaml -o out.png
```

After a render, an edge that travelled more than twice its direct distance is named on stderr — a group boundary drawn between two things that talk a lot is what makes a diagram sprawl.

A `type` that does not resolve fails with candidates rather than being silently substituted — better than drawing the wrong icon.

```
Unknown type 'lambdaa'.
  Did you mean: lambda?
```

For the machine-readable input contract, `npx archdraw schema` emits JSON Schema.

## Animated GIF

```bash
npx archdraw diagram.yaml -o diagram.gif -s 2
npx archdraw diagram.yaml --scenario normal --focus -o normal.gif
```

GIF exports loop the same edge-flow animation as HTML: 24 frames at 20 fps over 1.2 seconds. They use the bundled fonts and honour `--theme`, `--scenario`, `--focus` and group collapse options. `animation: none` and planned/blocked edges stay still unless explicitly overridden. No browser or ffmpeg is required. Each frame is limited to 16 million pixels and 65,535 pixels per side; reduce `-s` or collapse groups for larger diagrams.

Embed the generated file in a README with `![Architecture](./diagram.gif)`. GIF plays the selected view; scenario and group controls remain in the HTML viewer.

## PNG fonts

Rasterising uses the bundled Noto Sans KR alone and never a system font — the same input yields the same PNG on any machine. Latin and the full Hangul range are covered; CJK beyond Hangul and emoji are out of range.

## Docs

- [Input contract](https://github.com/No1Joon/archdraw/blob/main/docs/schema.md) — every field, both input shapes, what gets rejected
- [Using it from an agent](https://github.com/No1Joon/archdraw/blob/main/docs/agents.md) — also shipped in this package as `AGENTS.md`, so an agent can read it offline
- [Repository](https://github.com/No1Joon/archdraw)

## Licence

The code is MIT. Icon and font assets belong to their owners and follow their own terms — see `NOTICE` and `fonts/OFL.txt`.

## Start with OpenAPI

`archdraw import openapi.yaml | archdraw - -o api.png` shows inline OpenAPI 3 operations by status code with request and response media types and schemas. Use `--models` for component properties and local references. Arrays, nested objects, `allOf`, `oneOf` and `anyOf` are summarized symbolically up to 16 levels deep. External files are never fetched and database keys are not inferred.
