import type { Theme } from '@archdraw/core'

interface HtmlTab {
  label: string
  html: string
}

function escape(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

const SWITCH_TABS = `
const buttons = [...document.querySelectorAll('[role=tab]')]
const panels = [...document.querySelectorAll('[role=tabpanel]')]
const diagrams = JSON.parse(document.getElementById('diagrams').textContent)
let selected = -1
function select(index) {
  if (index === selected) return
  if (selected !== -1) {
    buttons[selected].setAttribute('aria-selected', 'false')
    buttons[selected].tabIndex = -1
    panels[selected].hidden = true
  }

  const button = buttons[index]
  button.setAttribute('aria-selected', 'true')
  button.tabIndex = 0
  panels[index].hidden = false
  const frame = panels[index].firstElementChild
  if (!frame.hasAttribute('srcdoc')) frame.srcdoc = diagrams[index]
  selected = index
}
buttons.forEach((button, index) => {
  button.addEventListener('click', () => select(index))
  button.addEventListener('keydown', (event) => {
    let next
    switch (event.key) {
      case 'ArrowLeft': next = (index + buttons.length - 1) % buttons.length; break
      case 'ArrowRight': next = (index + 1) % buttons.length; break
      case 'Home': next = 0; break
      case 'End': next = buttons.length - 1; break
      default: return
    }
    event.preventDefault()
    select(next)
    buttons[next].focus()
  })
})
select(0)
`

export function tabsPage(tabs: HtmlTab[], title: string, theme: Theme): string {
  const buttons = tabs
    .map(({ label }, index) => {
      const id = index + 1
      return `<button type="button" role="tab" id="tab-${id}" aria-controls="panel-${id}" aria-selected="${index === 0}" tabindex="${index === 0 ? 0 : -1}" title="${escape(label)}">${escape(label)}</button>`
    })
    .join('\n')
  const panels = tabs
    .map(({ label }, index) => {
      const id = index + 1
      return `<section role="tabpanel" id="panel-${id}" aria-labelledby="tab-${id}"${index === 0 ? '' : ' hidden'}><iframe title="${escape(label)}" sandbox="allow-scripts allow-downloads"></iframe></section>`
    })
    .join('\n')
  const diagrams = JSON.stringify(tabs.map(({ html }) => html)).replaceAll('<', '\\u003c')

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)}</title>
<style>
html,body{margin:0;background:${theme.background};color:${theme.text};font-family:${theme.fontFamily}}
body{display:grid;grid-template-rows:auto minmax(0,1fr);height:100vh;height:100dvh}
header{display:flex;align-items:center;flex-wrap:wrap;gap:8px 24px;padding:8px 24px;min-width:0;
border-bottom:1px solid ${theme.boxStroke};background:${theme.groupFill}}
h1{margin:0;font-size:1.125rem;line-height:1.35;font-weight:650;overflow-wrap:anywhere}
[role=tablist]{display:flex;align-items:center;gap:4px;min-width:0;max-width:100%;overflow-x:auto;
overscroll-behavior-inline:contain}
[role=tab]{flex:none;min-height:44px;min-width:44px;max-width:min(32rem,calc(100vw - 48px));padding:0 16px;
overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer;font:inherit;font-size:1rem;
color:${theme.mutedText};background:transparent;border:0;border-radius:8px;position:relative}
[role=tab]:hover,[role=tab][aria-selected=true]{color:${theme.text};background:${theme.background}}
[role=tab][aria-selected=true]::after{content:"";position:absolute;bottom:3px;left:16px;right:16px;
height:2px;background:${theme.flow ?? theme.edge};border-radius:2px}
[role=tab]:focus-visible{outline:2px solid ${theme.flow ?? theme.edge};outline-offset:-2px}
[role=tabpanel]{grid-area:2/1;min-width:0;min-height:0}
[role=tabpanel][hidden]{display:block;visibility:hidden}
iframe{display:block;width:100%;height:100%;border:0}
@media(max-width:640px){header{flex-direction:column;align-items:flex-start;padding:10px 12px 6px}}
</style>
</head>
<body>
<header>
<h1>${escape(title)}</h1>
<nav role="tablist" aria-label="Diagrams">
${buttons}
</nav>
</header>
${panels}
<script type="application/json" id="diagrams">${diagrams}</script>
<script>${SWITCH_TABS}</script>
</body>
</html>
`
}
