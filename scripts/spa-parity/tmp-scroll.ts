import { chromium } from '@playwright/test';
const browser = await chromium.launch();
for (const [name, origin] of [['before','http://localhost:3100'],['after','http://localhost:3200']] as const)
  for (const path of ['/scenarios/01SCN000000000000000000000','/scenarios']) {
    const page = await (await browser.newContext({ viewport: { width: 390, height: 700 } })).newPage();
    await page.goto(origin + path, { waitUntil: 'networkidle' });
    await page.evaluate(() => window.scrollTo({ top: 900, behavior: 'instant' }));
    await page.waitForTimeout(500);
    const y0 = await page.evaluate(() => scrollY);
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(500);
    console.log(name, path, y0, await page.evaluate(() => scrollY));
  }
await browser.close();
