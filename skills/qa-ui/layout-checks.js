// Injected into a page by the qa-ui skill: page.addScriptTag({ path }) then
// page.evaluate(() => window.gapkitLayoutChecks()). Returns layout defects the DOM can prove.
window.gapkitLayoutChecks = function gapkitLayoutChecks() {
  const issues = []
  const root = document.documentElement
  const viewportWidth = root.clientWidth

  if (root.scrollWidth > viewportWidth + 1) {
    issues.push({ type: 'page-horizontal-scroll', detail: `content ${root.scrollWidth}px wide in a ${viewportWidth}px viewport` })
  }

  const isVisible = (el) => {
    const s = getComputedStyle(el)
    const r = el.getBoundingClientRect()
    return s.display !== 'none' && s.visibility !== 'hidden' && Number(s.opacity) > 0 && r.width > 0 && r.height > 0
  }
  const describe = (el) => {
    let d = el.tagName.toLowerCase()
    if (el.id) d += `#${el.id}`
    if (typeof el.className === 'string' && el.className.trim()) d += `.${el.className.trim().split(/\s+/).slice(0, 2).join('.')}`
    const text = (el.textContent || '').trim().slice(0, 40)
    return text ? `${d} "${text}"` : d
  }
  const ownText = (el) => [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim())

  const visible = [...document.body.querySelectorAll('*')].filter(isVisible)

  for (const el of visible) {
    if (!ownText(el)) continue
    const s = getComputedStyle(el)
    if (el.scrollWidth > el.clientWidth + 1) {
      const clipped = ['hidden', 'clip'].includes(s.overflowX) && s.textOverflow !== 'ellipsis'
      if (clipped) issues.push({ type: 'clipped-text', element: describe(el) })
      else if (s.overflowX === 'visible') issues.push({ type: 'text-overflows-box', element: describe(el) })
    }
    const r = el.getBoundingClientRect()
    if (r.right > viewportWidth + 1 || r.left < -1) issues.push({ type: 'text-outside-viewport', element: describe(el) })
  }

  // Overlaps between content boxes that aren't nested in each other.
  const content = visible
    .filter((el) => ownText(el) || el.matches('button, a, input, select, textarea, img, svg, video'))
    .slice(0, 1500)
  const boxes = content.map((el) => ({ el, r: el.getBoundingClientRect() }))
  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      const a = boxes[i]
      const b = boxes[j]
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue
      const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left)
      const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top)
      if (w > 2 && h > 2) issues.push({ type: 'overlap', elements: [describe(a.el), describe(b.el)], area: Math.round(w * h) })
    }
  }

  return issues.slice(0, 200)
}
