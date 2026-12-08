import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { gzipSync } from 'node:zlib'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { analyze, budgets, check, formatSummary, run } from './check-bundle-size.mjs'

/** A small build: an entry with two static imports and CSS, two route chunks and two lazy chunks. */
const manifest = {
  'index.html': {
    file: 'assets/index-a.js',
    src: 'index.html',
    isEntry: true,
    imports: ['_react-b.js', '_ui-c.js'],
    dynamicImports: ['src/routes/home.tsx?tsr-split=component', 'src/components/map.tsx'],
    css: ['assets/index-a.css'],
  },
  '_react-b.js': { file: 'assets/react-b.js', name: 'react' },
  '_ui-c.js': { file: 'assets/ui-c.js', name: 'ui', imports: ['_react-b.js'] },
  'src/routes/home.tsx?tsr-split=component': {
    file: 'assets/home-d.js',
    src: 'src/routes/home.tsx?tsr-split=component',
    isDynamicEntry: true,
    imports: ['_react-b.js', '_schemas-f.js'],
  },
  'src/routes/leave.tsx?tsr-split=component': {
    file: 'assets/leave-e.js',
    src: 'src/routes/leave.tsx?tsr-split=component',
    isDynamicEntry: true,
    imports: ['index.html'],
  },
  '_schemas-f.js': { file: 'assets/schemas-f.js', name: 'schemas' },
  'src/components/map.tsx': {
    file: 'assets/map-g.js',
    src: 'src/components/map.tsx',
    isDynamicEntry: true,
    css: ['assets/map-g.css'],
  },
}

/** Incompressible content of a given length, so gzip sizes differ clearly between files. */
function noise(length: number, seed: number): string {
  let state = seed
  let text = ''
  while (text.length < length) {
    state = (state * 1103515245 + 12345) % 2147483648
    text += state.toString(36)
  }
  return text.slice(0, length)
}

const contents: Record<string, string> = {
  'assets/index-a.js': noise(4000, 1),
  'assets/react-b.js': noise(9000, 2),
  'assets/ui-c.js': noise(3000, 3),
  'assets/index-a.css': noise(1500, 4),
  'assets/home-d.js': noise(2500, 5),
  'assets/leave-e.js': noise(1000, 6),
  'assets/schemas-f.js': noise(6000, 7),
  'assets/map-g.js': noise(5000, 8),
  'assets/map-g.css': noise(800, 9),
}

function gzipOf(file: string): number {
  return gzipSync(contents[file] ?? '').length
}

let distDir = ''

beforeEach(() => {
  distDir = mkdtempSync(path.join(tmpdir(), 'bundle-size-'))
  mkdirSync(path.join(distDir, 'assets'))
  mkdirSync(path.join(distDir, '.vite'))
  writeFileSync(path.join(distDir, '.vite', 'manifest.json'), JSON.stringify(manifest))
  for (const [file, content] of Object.entries(contents)) {
    writeFileSync(path.join(distDir, file), content)
  }
  writeFileSync(
    path.join(distDir, 'sw.js'),
    'self.__WB_MANIFEST=[{"revision":null,"url":"assets/index-a.js"},{"revision":"1","url":"index.html"}]',
  )
  writeFileSync(path.join(distDir, 'index.html'), '<div id="root"></div>')
})

afterEach(() => {
  rmSync(distDir, { recursive: true, force: true })
})

function sizeOf(file: string) {
  const content = Buffer.from(contents[file] ?? '')
  return { raw: content.length, gzip: gzipSync(content).length }
}

describe('analyze', () => {
  it('takes the entry and its static imports as the initial load', () => {
    const measures = analyze(manifest, sizeOf)

    expect(measures.initialJs.files).toEqual([
      'assets/index-a.js',
      'assets/react-b.js',
      'assets/ui-c.js',
    ])
    expect(measures.initialJs.raw).toBe(16000)
    expect(measures.initialJs.gzip).toBe(
      gzipOf('assets/index-a.js') + gzipOf('assets/react-b.js') + gzipOf('assets/ui-c.js'),
    )
    expect(measures.initialCss.files).toEqual(['assets/index-a.css'])
    expect(measures.initialCss.gzip).toBe(gzipOf('assets/index-a.css'))
  })

  it('tells route chunks from the other lazy chunks', () => {
    const measures = analyze(manifest, sizeOf)

    expect(measures.routeChunks).toBe(2)
    expect(measures.largestRoute).toMatchObject({
      file: 'assets/home-d.js',
      src: 'src/routes/home.tsx?tsr-split=component',
      gzip: gzipOf('assets/home-d.js'),
    })
    // A shared chunk of a route (schemas) counts as an other lazy chunk, like the map.
    expect(measures.lazyChunks).toBe(2)
    expect(measures.largestLazy).toMatchObject({
      file: 'assets/schemas-f.js',
      gzip: gzipOf('assets/schemas-f.js'),
    })
  })

  it('refuses a manifest without exactly one entry', () => {
    expect(() => analyze({}, sizeOf)).toThrow('Expected one entry')
  })
})

describe('check', () => {
  it('reports each measure with its budget and headroom', () => {
    const rows = check(analyze(manifest, sizeOf), budgets)

    expect(rows.map((row) => row.id)).toEqual([
      'initialJs',
      'initialCss',
      'routeChunk',
      'lazyChunk',
    ])
    const initial = rows[0]
    expect(initial?.ok).toBe(true)
    expect(initial?.budget).toBe(budgets.initialJs * 1024)
    expect(initial?.headroom).toBe(budgets.initialJs * 1024 - (initial?.gzip ?? 0))
  })

  it('fails a measure above its budget', () => {
    const rows = check(analyze(manifest, sizeOf), { ...budgets, lazyChunk: 1 })

    expect(rows.find((row) => row.id === 'lazyChunk')?.ok).toBe(false)
    expect(rows.find((row) => row.id === 'routeChunk')?.ok).toBe(true)
  })
})

describe('run', () => {
  it('passes within the budgets and writes the job summary', () => {
    const summaryPath = path.join(distDir, 'summary.md')
    const log: string[] = []

    const code = run({ distDir, summaryPath, log: (line) => log.push(line) })

    expect(code).toBe(0)
    expect(log.join('\n')).toContain('ok   Initial JS:')
    expect(log.join('\n')).toContain('Precache: 2 entries')
    const summary = readFileSync(summaryPath, 'utf8')
    expect(summary).toContain('### Bundle size (gzip)')
    expect(summary).toContain('| Largest route chunk |')
    expect(summary).toContain('- Lazy chunks: 2 route chunks and 2 others')
  })

  it('exits with 1 when a budget is exceeded', () => {
    const log: string[] = []

    const code = run({
      distDir,
      limits: { ...budgets, initialJs: 1 },
      log: (line) => log.push(line),
    })

    expect(code).toBe(1)
    expect(log.join('\n')).toContain('FAIL Initial JS:')
    expect(log.join('\n')).toContain('Over budget: Initial JS.')
  })

  it('exits with 1 without a build manifest', () => {
    rmSync(path.join(distDir, '.vite'), { recursive: true })
    const log: string[] = []

    expect(run({ distDir, log: (line) => log.push(line) })).toBe(1)
    expect(log[0]).toContain('No build manifest')
  })
})

describe('formatSummary', () => {
  it('marks a failed measure and shows the negative headroom', () => {
    const rows = check(analyze(manifest, sizeOf), { ...budgets, initialCss: 0.1 })

    const summary = formatSummary(rows)

    expect(summary).toMatch(/\| :x: Initial CSS \| [\d.]+ KiB \| 0\.1 KiB \| -[\d.]+ KiB \|/)
  })
})
