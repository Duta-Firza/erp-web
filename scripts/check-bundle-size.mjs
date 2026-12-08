#!/usr/bin/env node
// The bundle size budget (OPS-07, ADR 0017). Reads Vite's build manifest (dist/.vite/manifest.json),
// gzips every file with node:zlib at its default level, and fails when a budget is exceeded:
//
//   node scripts/check-bundle-size.mjs [distDir]      # default: dist
//
// - Initial JS: the entry and everything it imports statically (what index.html preloads).
// - Initial CSS: the stylesheets of those chunks.
// - Largest route chunk: a lazy chunk of a `src/routes/**` file (the router's code splitting).
// - Largest other lazy chunk: any other JS file that is not part of the initial load.
//
// Budgets ratchet: when an improvement lands, the budget drops to the new size plus 10%. Raising one
// needs a reason in the PR description and the devlog. The precache and the service worker are
// printed for information only.
import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

/**
 * @typedef {{ file: string, src?: string, name?: string, isEntry?: boolean,
 *   isDynamicEntry?: boolean, imports?: string[], dynamicImports?: string[], css?: string[] }}
 *   ManifestChunk
 * @typedef {Record<string, ManifestChunk>} Manifest
 * @typedef {{ raw: number, gzip: number }} FileSize
 * @typedef {{ file: string, src: string | null, raw: number, gzip: number }} ChunkMeasure
 * @typedef {{ files: string[], raw: number, gzip: number }} SetMeasure
 * @typedef {{ initialJs: SetMeasure, initialCss: SetMeasure, largestRoute: ChunkMeasure | null,
 *   largestLazy: ChunkMeasure | null, routeChunks: number, lazyChunks: number }} Measures
 * @typedef {'initialJs' | 'initialCss' | 'routeChunk' | 'lazyChunk'} BudgetId
 * @typedef {Record<BudgetId, number>} Budgets
 * @typedef {{ id: BudgetId, label: string, detail: string, gzip: number, budget: number,
 *   headroom: number, ok: boolean }} BudgetRow
 */

const KIB = 1024

/** The budgets in KiB of gzip (OPS-07). */
/** @type {Budgets} */
export const budgets = {
  initialJs: 291,
  initialCss: 20,
  routeChunk: 15,
  lazyChunk: 60,
}

/** @type {Record<BudgetId, string>} */
const labels = {
  initialJs: 'Initial JS',
  initialCss: 'Initial CSS',
  routeChunk: 'Largest route chunk',
  lazyChunk: 'Largest other lazy chunk',
}

/**
 * The size of a file on disk, raw and gzipped.
 * @param {string} filePath
 * @returns {FileSize}
 */
export function measureFile(filePath) {
  const content = readFileSync(filePath)
  return { raw: content.length, gzip: gzipSync(content).length }
}

/**
 * Splits the manifest into the initial load and the lazy chunks, and measures them.
 * @param {Manifest} manifest
 * @param {(file: string) => FileSize} sizeOf the size of a file named as in the manifest
 * @returns {Measures}
 */
export function analyze(manifest, sizeOf) {
  const entries = Object.entries(manifest).filter(([, chunk]) => chunk.isEntry)
  if (entries.length !== 1) {
    throw new Error(`Expected one entry in the build manifest, found ${entries.length}.`)
  }
  const [entryKey] = /** @type {[string, ManifestChunk]} */ (entries[0])

  // The entry and its static imports, transitively: the files index.html loads and preloads.
  const initialKeys = new Set()
  const queue = [entryKey]
  while (queue.length > 0) {
    const key = /** @type {string} */ (queue.shift())
    if (initialKeys.has(key)) continue
    const chunk = manifest[key]
    if (!chunk) throw new Error(`The build manifest has no chunk "${key}".`)
    initialKeys.add(key)
    queue.push(...(chunk.imports ?? []))
  }

  const initialJsFiles = new Set()
  const initialCssFiles = new Set()
  for (const key of initialKeys) {
    const chunk = /** @type {ManifestChunk} */ (manifest[key])
    if (chunk.file.endsWith('.js')) initialJsFiles.add(chunk.file)
    for (const css of chunk.css ?? []) initialCssFiles.add(css)
  }

  /** @type {Map<string, ChunkMeasure>} */
  const routeChunks = new Map()
  /** @type {Map<string, ChunkMeasure>} */
  const lazyChunks = new Map()
  for (const chunk of Object.values(manifest)) {
    if (!chunk.file.endsWith('.js') || initialJsFiles.has(chunk.file)) continue
    const isRoute = Boolean(chunk.isDynamicEntry && chunk.src?.startsWith('src/routes/'))
    const target = isRoute ? routeChunks : lazyChunks
    if (target.has(chunk.file)) continue
    target.set(chunk.file, { file: chunk.file, src: chunk.src ?? null, ...sizeOf(chunk.file) })
  }

  return {
    initialJs: measureSet([...initialJsFiles], sizeOf),
    initialCss: measureSet([...initialCssFiles], sizeOf),
    largestRoute: largest([...routeChunks.values()]),
    largestLazy: largest([...lazyChunks.values()]),
    routeChunks: routeChunks.size,
    lazyChunks: lazyChunks.size,
  }
}

/**
 * @param {string[]} files
 * @param {(file: string) => FileSize} sizeOf
 * @returns {SetMeasure}
 */
function measureSet(files, sizeOf) {
  let raw = 0
  let gzip = 0
  for (const file of files) {
    const size = sizeOf(file)
    raw += size.raw
    gzip += size.gzip
  }
  return { files: files.sort(), raw, gzip }
}

/**
 * @param {ChunkMeasure[]} chunks
 * @returns {ChunkMeasure | null}
 */
function largest(chunks) {
  let found = null
  for (const chunk of chunks) {
    if (!found || chunk.gzip > found.gzip) found = chunk
  }
  return found
}

/**
 * Compares the measures with the budgets.
 * @param {Measures} measures
 * @param {Budgets} limits in KiB
 * @returns {BudgetRow[]}
 */
export function check(measures, limits) {
  /** @type {[BudgetId, number, string][]} */
  const values = [
    [
      'initialJs',
      measures.initialJs.gzip,
      `${fileCount(measures.initialJs.files.length)}, ${kib(measures.initialJs.raw)} raw`,
    ],
    [
      'initialCss',
      measures.initialCss.gzip,
      `${fileCount(measures.initialCss.files.length)}, ${kib(measures.initialCss.raw)} raw`,
    ],
    ['routeChunk', measures.largestRoute?.gzip ?? 0, describeChunk(measures.largestRoute)],
    ['lazyChunk', measures.largestLazy?.gzip ?? 0, describeChunk(measures.largestLazy)],
  ]
  return values.map(([id, gzip, detail]) => {
    const budget = limits[id] * KIB
    return {
      id,
      label: labels[id],
      detail,
      gzip,
      budget,
      headroom: budget - gzip,
      ok: gzip <= budget,
    }
  })
}

/**
 * @param {number} count
 * @returns {string}
 */
function fileCount(count) {
  return count === 1 ? '1 file' : `${count} files`
}

/**
 * @param {ChunkMeasure | null} chunk
 * @returns {string}
 */
function describeChunk(chunk) {
  if (!chunk) return 'none'
  return chunk.src ? `${chunk.file} (${chunk.src.replace(/\?.*$/, '')})` : chunk.file
}

/**
 * @param {number} bytes
 * @returns {string}
 */
export function kib(bytes) {
  return `${(bytes / KIB).toFixed(1)} KiB`
}

/**
 * The plain-text report printed to the log.
 * @param {BudgetRow[]} rows
 * @returns {string}
 */
export function formatReport(rows) {
  const lines = rows.map((row) => {
    const status = row.ok ? 'ok  ' : 'FAIL'
    const headroom = row.ok ? `${kib(row.headroom)} left` : `${kib(-row.headroom)} over`
    return `${status} ${row.label}: ${kib(row.gzip)} of ${kib(row.budget)} (${headroom}) - ${row.detail}`
  })
  return ['Bundle size (gzip):', ...lines].join('\n')
}

/**
 * The Markdown table for the GitHub job summary.
 * @param {BudgetRow[]} rows
 * @param {string[]} [info] extra lines, printed under the table
 * @returns {string}
 */
export function formatSummary(rows, info = []) {
  const lines = [
    '### Bundle size (gzip)',
    '',
    '| Measure | Size | Budget | Headroom | Detail |',
    '|---|---:|---:|---:|---|',
    ...rows.map(
      (row) =>
        `| ${row.ok ? '' : ':x: '}${row.label} | ${kib(row.gzip)} | ${kib(row.budget)} | ${
          row.ok ? kib(row.headroom) : `-${kib(-row.headroom)}`
        } | ${row.detail.replaceAll('|', '\\|')} |`,
    ),
  ]
  if (info.length > 0) lines.push('', ...info.map((line) => `- ${line}`))
  return `${lines.join('\n')}\n`
}

/**
 * The precache and the service worker, for information (not enforced).
 * @param {string} distDir
 * @returns {string[]}
 */
export function describeServiceWorker(distDir) {
  const swPath = path.join(distDir, 'sw.js')
  if (!existsSync(swPath)) return []
  const sw = readFileSync(swPath)
  const urls = [...sw.toString('utf8').matchAll(/"url":"([^"]+)"/g)].map((match) => match[1] ?? '')
  let raw = 0
  for (const url of urls) {
    const filePath = path.join(distDir, url)
    if (existsSync(filePath)) raw += readFileSync(filePath).length
  }
  return [
    `Precache: ${urls.length} entries, ${kib(raw)} raw (information only)`,
    `sw.js: ${kib(gzipSync(sw).length)} gzip (information only)`,
  ]
}

/** @param {string} text */
function printLine(text) {
  process.stdout.write(`${text}\n`)
}

/**
 * Runs the check on a build directory. Returns the exit code.
 * @param {{ distDir: string, limits?: Budgets, log?: (text: string) => void,
 *   summaryPath?: string }} options
 * @returns {number}
 */
export function run({ distDir, limits = budgets, log = printLine, summaryPath }) {
  const manifestPath = path.join(distDir, '.vite', 'manifest.json')
  if (!existsSync(manifestPath)) {
    log(`No build manifest at ${manifestPath}. Run "pnpm build" first.`)
    return 1
  }
  /** @type {Manifest} */
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  const measures = analyze(manifest, (file) => measureFile(path.join(distDir, file)))
  const rows = check(measures, limits)
  const info = [
    `Lazy chunks: ${measures.routeChunks} route chunks and ${measures.lazyChunks} others`,
    ...describeServiceWorker(distDir),
  ]
  log(formatReport(rows))
  for (const line of info) log(line)
  if (summaryPath) appendFileSync(summaryPath, formatSummary(rows, info))

  const failed = rows.filter((row) => !row.ok)
  if (failed.length > 0) {
    log(
      `\nOver budget: ${failed.map((row) => row.label).join(', ')}. Make the bundle smaller, or ` +
        'raise the budget in scripts/check-bundle-size.mjs with a reason in the PR description.',
    )
    return 1
  }
  return 0
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = run({
    distDir: path.resolve(process.argv[2] ?? 'dist'),
    summaryPath: process.env.GITHUB_STEP_SUMMARY || undefined,
  })
}
