// Applies the saved theme before the first paint, so there is no flash of the wrong theme.
// It mirrors src/app/theme/theme.ts; keep the two in step. Loaded as a blocking script from
// index.html (an external file, so a strict Content-Security-Policy needs no inline hash).
;(() => {
  try {
    var stored = window.localStorage.getItem('erp.theme')
    var preference = stored === 'light' || stored === 'dark' ? stored : 'system'
    var dark =
      preference === 'dark' ||
      (preference === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
    var theme = dark ? 'dark' : 'light'
    var root = document.documentElement
    root.classList.toggle('dark', dark)
    root.style.colorScheme = theme
    var metas = document.querySelectorAll('meta[name="theme-color"]')
    for (var i = 0; i < metas.length; i++) metas[i].content = dark ? '#09090b' : '#ffffff'
  } catch (_error) {
    // Storage or matchMedia unavailable: the light theme from the stylesheet applies.
  }
})()
