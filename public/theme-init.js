// Applies the saved theme before the first paint, so there is no flash of the wrong theme.
// It mirrors src/app/theme/theme.ts; keep the two in step. Loaded as a blocking script from
// index.html (an external file, so a strict Content-Security-Policy needs no inline hash).
;(() => {
  try {
    var stored = window.localStorage.getItem('erp.theme')
    // Light unless the person chose Gelap or Sistem (PPL-05, 2026-12-09).
    var preference = stored === 'dark' || stored === 'system' ? stored : 'light'
    var dark =
      preference === 'dark' ||
      (preference === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
    var theme = dark ? 'dark' : 'light'
    var root = document.documentElement
    root.classList.toggle('dark', dark)
    root.style.colorScheme = theme
    var metas = document.querySelectorAll('meta[name="theme-color"]')
    for (var i = 0; i < metas.length; i++) metas[i].content = dark ? '#1e1e21' : '#ffffff'
  } catch (_error) {
    // Storage or matchMedia unavailable: the light theme from the stylesheet applies.
  }
})()
