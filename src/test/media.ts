/**
 * A controllable `window.matchMedia` for jsdom, which has none. It understands the queries the app
 * uses: `(min-width: Npx)` against a simulated viewport width, and `(prefers-color-scheme: dark)`.
 */
type Listener = (event: MediaQueryListEvent) => void

const state = { width: 360, prefersDark: false }
const lists = new Set<{ query: string; listeners: Set<Listener>; matches: boolean }>()

function evaluate(query: string): boolean {
  const minWidth = /\(min-width:\s*(\d+)px\)/.exec(query)
  if (minWidth?.[1]) return state.width >= Number(minWidth[1])
  if (query.includes('prefers-color-scheme: dark')) return state.prefersDark
  return false
}

function notify(): void {
  for (const list of lists) {
    const matches = evaluate(list.query)
    if (matches === list.matches) continue
    list.matches = matches
    for (const listener of list.listeners) {
      listener({ matches, media: list.query } as MediaQueryListEvent)
    }
  }
}

export function installMatchMedia(): void {
  window.matchMedia = (query: string): MediaQueryList => {
    const entry = { query, listeners: new Set<Listener>(), matches: evaluate(query) }
    lists.add(entry)
    return {
      media: query,
      get matches() {
        return evaluate(query)
      },
      onchange: null,
      addEventListener: (_type: string, listener: Listener) => entry.listeners.add(listener),
      removeEventListener: (_type: string, listener: Listener) => entry.listeners.delete(listener),
      addListener: (listener: Listener) => entry.listeners.add(listener),
      removeListener: (listener: Listener) => entry.listeners.delete(listener),
      dispatchEvent: () => false,
    } as unknown as MediaQueryList
  }
}

/** Simulates the viewport width used by `(min-width: …)` queries. */
export function setViewportWidth(width: number): void {
  state.width = width
  notify()
}

/** Simulates the operating system's dark mode. */
export function setPrefersDark(prefersDark: boolean): void {
  state.prefersDark = prefersDark
  notify()
}

export function resetMedia(): void {
  state.width = 360
  state.prefersDark = false
  lists.clear()
}
