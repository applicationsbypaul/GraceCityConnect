import type { Locator } from '@playwright/test'
import { test, expect } from './fixtures'
import { createLinkedHousehold, householdName } from './helpers'

test('household deck exposes one person at a time and cycles with arrows, keyboard, and swipe', async ({
  page,
}) => {
  await createLinkedHousehold(page)
  const household = page.getByRole('region', { name: householdName, exact: true })
  const cards = household.getByRole('list', { name: householdName + ' member cards' })
  const heading = household.getByRole('heading', { level: 3 })
  await expect(household.locator('.household-deck')).toHaveAttribute('data-depth', '3')
  await expect(heading).toHaveText('Casey Example')
  await expect(household.locator('[data-position="previous"] h3')).toHaveText('Riley Example')
  await expect(household.locator('[data-position="next"] h3')).toHaveText('Morgan Example')
  await expect(household.locator('[data-position="next"]')).toBeVisible()
  await expect(
    household.getByRole('button', { name: 'Update Morgan Example', exact: true }),
  ).toHaveCount(0)
  await household.getByRole('button', { name: /^Previous members/ }).click()
  await expect(heading).toHaveText('Riley Example')
  await expect(household.locator('[data-position="active"]')).toHaveCSS(
    'transition-duration',
    '0.7s, 0.7s, 0.7s',
  )
  await household.getByRole('button', { name: /^Next members/ }).click()
  await expect(heading).toHaveText('Casey Example')
  await cards.focus()
  await cards.press('ArrowRight')
  await expect(heading).toHaveText('Morgan Example')
  await expect(household.locator('[data-position="previous"] h3')).toHaveText('Casey Example')
  await expect(household.locator('[data-position="next"] h3')).toHaveText('Riley Example')
  await cards.press('End')
  await expect(heading).toHaveText('Riley Example')
  await cards.press('Home')
  await expect(heading).toHaveText('Casey Example')
  await swipeCard(cards, { x: 220, y: 200 }, { x: 100, y: 205 })
  await expect(heading).toHaveText('Morgan Example')
  await swipeCard(cards, { x: 200, y: 200 }, { x: 205, y: 350 })
  await expect(heading).toHaveText('Morgan Example')
  await expect(household.getByRole('status')).toContainText('2 / 3')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(household.locator('[data-position="active"]')).toHaveCSS('animation-name', 'none')
  await expect(household.locator('[data-position="active"]')).toHaveCSS('transition-duration', '0s')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

async function swipeCard(
  cards: Locator,
  start: { x: number; y: number },
  end: { x: number; y: number },
) {
  await cards.evaluate(
    (element, points) => {
      function sendTouch(type: string, point: { x: number; y: number }) {
        const touch = new Touch({
          identifier: 1,
          target: element,
          clientX: point.x,
          clientY: point.y,
        })
        element.dispatchEvent(
          new TouchEvent(type, {
            bubbles: true,
            touches: type === 'touchstart' ? [touch] : [],
            changedTouches: [touch],
          }),
        )
      }
      sendTouch('touchstart', points.start)
      sendTouch('touchend', points.end)
    },
    { start, end },
  )
}
