#!/usr/bin/env node
// Summarises a Lighthouse CI run (OPS-07): reads the reports `lhci upload --target=filesystem`
// wrote, and prints each URL's median run (the representative run) with its scores and metrics
// against the targets. In GitHub Actions the table is also written to the job summary.
//
//   node scripts/lighthouse-summary.mjs [reportsDir]     # default: lighthouse-reports
import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * @typedef {{ url: string, isRepresentativeRun: boolean, jsonPath: string }} ManifestEntry
 * @typedef {{ score: number | null }} Category
 * @typedef {{ numericValue?: number }} Audit
 * @typedef {{ categories: Record<string, Category | undefined>,
 *   audits: Record<string, Audit | undefined> }} Report
 * @typedef {{ id: string, label: string, kind: 'score' | 'ms' | 'unitless', target: number }} Target
 * @typedef {{ url: string, values: Record<string, number | null> }} Row
 */

/** The OPS-07 targets: scores are a minimum (0–100), metrics a maximum. */
/** @type {Target[]} */
export const targets = [
  { id: 'performance', label: 'Performance', kind: 'score', target: 90 },
  { id: 'accessibility', label: 'Accessibility', kind: 'score', target: 95 },
  { id: 'best-practices', label: 'Best practices', kind: 'score', target: 95 },
  { id: 'largest-contentful-paint', label: 'LCP', kind: 'ms', target: 2500 },
  { id: 'total-blocking-time', label: 'TBT', kind: 'ms', target: 200 },
  { id: 'cumulative-layout-shift', label: 'CLS', kind: 'unitless', target: 0.1 },
]

/**
 * The values of one report, by target ID.
 * @param {Report} report
 * @returns {Record<string, number | null>}
 */
export function valuesOf(report) {
  /** @type {Record<string, number | null>} */
  const values = {}
  for (const { id, kind } of targets) {
    if (kind === 'score') {
      const score = report.categories[id]?.score
      values[id] = typeof score === 'number' ? Math.round(score * 100) : null
    } else {
      values[id] = report.audits[id]?.numericValue ?? null
    }
  }
  return values
}

/**
 * @param {Target} target
 * @param {number | null} value
 * @returns {boolean}
 */
export function meets(target, value) {
  if (value === null) return false
  return target.kind === 'score' ? value >= target.target : value <= target.target
}

/**
 * @param {Target} target
 * @param {number | null} value
 * @returns {string}
 */
function format(target, value) {
  if (value === null) return 'n/a'
  if (target.kind === 'score') return String(value)
  if (target.kind === 'ms') return `${(value / 1000).toFixed(2)} s`
  return value.toFixed(3)
}

/**
 * The Markdown table: one row per URL, a mark on every value that misses its target.
 * @param {Row[]} rows
 * @returns {string}
 */
export function formatTable(rows) {
  const header = `| URL | ${targets.map((target) => target.label).join(' | ')} |`
  const divider = `|---|${targets.map(() => '---:').join('|')}|`
  const lines = rows.map((row) => {
    const cells = targets.map((target) => {
      const value = row.values[target.id] ?? null
      const text = format(target, value)
      return meets(target, value) ? text : `:x: ${text}`
    })
    return `| ${new URL(row.url).pathname} | ${cells.join(' | ')} |`
  })
  const goals = targets
    .map((target) =>
      target.kind === 'score'
        ? `${target.label} ≥ ${target.target}`
        : `${target.label} ≤ ${format(target, target.target)}`,
    )
    .join(', ')
  return [
    '### Lighthouse (mobile, median of 3 runs)',
    '',
    header,
    divider,
    ...lines,
    '',
    `Targets: ${goals}.`,
    '',
    'The :x: marks show the OPS-07 goal. The merge gate is the per-page floor in lighthouserc.json.',
    '',
  ].join('\n')
}

/**
 * Reads the representative run of each URL.
 * @param {string} reportsDir
 * @returns {Row[]}
 */
export function readRows(reportsDir) {
  /** @type {ManifestEntry[]} */
  const manifest = JSON.parse(readFileSync(path.join(reportsDir, 'manifest.json'), 'utf8'))
  return manifest
    .filter((entry) => entry.isRepresentativeRun)
    .map((entry) => {
      const reportPath = path.isAbsolute(entry.jsonPath)
        ? entry.jsonPath
        : path.join(reportsDir, entry.jsonPath)
      /** @type {Report} */
      const report = JSON.parse(readFileSync(reportPath, 'utf8'))
      return { url: entry.url, values: valuesOf(report) }
    })
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const reportsDir = path.resolve(process.argv[2] ?? 'lighthouse-reports')
  if (!existsSync(path.join(reportsDir, 'manifest.json'))) {
    process.stdout.write(`No Lighthouse reports in ${reportsDir}.\n`)
    process.exitCode = 1
  } else {
    const table = formatTable(readRows(reportsDir))
    process.stdout.write(table)
    const summaryPath = process.env.GITHUB_STEP_SUMMARY
    if (summaryPath) appendFileSync(summaryPath, table)
  }
}
