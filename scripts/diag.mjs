import { chromium } from 'playwright';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on('console', m => console.log('CONSOLE', m.type(), m.text().slice(0,300)));
page.on('pageerror', e => console.log('PAGEERROR', e.message.slice(0,300)));
page.on('requestfailed', r => console.log('REQFAIL', r.url().slice(0,120), r.failure()?.errorText));
await page.goto('http://localhost:4173/', { waitUntil: 'networkidle' });
await page.waitForTimeout(6000);
const info = await page.evaluate(() => ({
  hasAqua: !!window.__aquarium,
  canvas: document.querySelectorAll('#app canvas').length,
  uiChildren: document.querySelectorAll('#ui > *').length,
  bodyHTML: document.body.innerHTML.slice(0, 400),
}));
console.log(JSON.stringify(info, null, 2));
await browser.close();
