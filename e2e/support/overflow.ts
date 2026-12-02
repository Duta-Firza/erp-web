import { expect, type Page } from '@playwright/test'

interface OverflowReport {
  scrollWidth: number
  innerWidth: number
  offenders: string[]
}

/**
 * Asserts that the page cannot scroll horizontally:
 * `document.documentElement.scrollWidth <= window.innerWidth`. On failure, the message lists the
 * elements that stick out past the right edge.
 */
export async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  // Measure after web fonts have loaded, since they change text widths.
  await page.evaluate(() => document.fonts.ready.then(() => undefined))

  const report = await page.evaluate((): OverflowReport => {
    const viewportWidth = window.innerWidth
    const describe = (element: Element): string => {
      const id = element.id ? `#${element.id}` : ''
      const classes =
        typeof element.className === 'string' && element.className.trim()
          ? `.${element.className.trim().split(/\s+/).slice(0, 3).join('.')}`
          : ''
      const right = Math.round(element.getBoundingClientRect().right)
      return `<${element.tagName.toLowerCase()}${id}${classes}> right=${right}px`
    }
    const offenders = Array.from(document.body.querySelectorAll('*'))
      .filter((element) => element.getBoundingClientRect().right > viewportWidth + 0.5)
      .slice(0, 10)
      .map(describe)
    return {
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: viewportWidth,
      offenders,
    }
  })

  expect(
    report.scrollWidth,
    `Horizontal overflow: scrollWidth ${report.scrollWidth}px > innerWidth ${report.innerWidth}px.\n` +
      `Elements past the right edge:\n  ${report.offenders.join('\n  ') || '(none found)'}`,
  ).toBeLessThanOrEqual(report.innerWidth)
}
