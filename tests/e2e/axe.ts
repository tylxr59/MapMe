import { AxeBuilder } from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

/** Fails the test with a readable list when axe finds a WCAG 2.2 AA or best-practice violation. */
export async function expectAccessible(page: Page, label: string): Promise<void> {
  // Contrast is measured on the final colors, so let transitions finish first.
  await page.evaluate(() =>
    Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => null)))
  );
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
    .analyze();
  const summary = violations.flatMap((violation) =>
    violation.nodes.map(
      (node) => `${violation.id}: ${node.target.join(' ')}\n    ${node.failureSummary}`
    )
  );
  // Soft, so one run lists the problems on every page a test visits.
  expect.soft(summary, label).toEqual([]);
}
