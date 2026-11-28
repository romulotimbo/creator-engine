import { chromium } from "@playwright/test"
import { pathToFileURL } from "node:url"
import path from "node:path"

const dir = path.dirname(new URL(import.meta.url).pathname)
// Windows: pathname starts with /D:/...
const html = pathToFileURL(path.join(process.cwd(), ".scratch/logo/mark.html")).href
const out = path.join(process.cwd(), ".scratch/logo/creator-engine-logo-480.png")

const browser = await chromium.launch()
const page = await browser.newPage({
  viewport: { width: 120, height: 120 },
  deviceScaleFactor: 4,
})
await page.goto(html)
await page.evaluate(() => document.fonts.ready)
await page.waitForTimeout(200)
await page.screenshot({
  path: out,
  clip: { x: 0, y: 0, width: 120, height: 120 },
  omitBackground: false,
})
await browser.close()
console.log(out)
