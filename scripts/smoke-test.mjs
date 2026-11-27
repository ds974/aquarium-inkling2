import { chromium } from 'playwright';

const URL = 'http://localhost:4173/';
const results = [];
const errors = [];

function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
}

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--no-sandbox'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
});
page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));

await page.goto(URL, { waitUntil: 'networkidle' });

await page.waitForFunction(() => window.__aquarium && window.__aquarium.renderer, null, { timeout: 20000 });
await page.waitForTimeout(2500);

const boot = await page.evaluate(() => {
  const a = window.__aquarium;
  return {
    canvasCount: document.querySelectorAll('#app canvas').length,
    fishCount: a.fishManager.fishes.length,
    sceneChildren: a.scene.children.length,
    uiVisible: !!document.querySelector('#ui .ui-panel'),
    bannerHidden: document.querySelector('#ui-banner').classList.contains('hidden'),
    fps: a.fps,
    paused: a.paused,
    speed: a.speed,
    fishNames: a.fishManager.fishes.slice(0, 5).map((f) => f.species.name),
  };
});

check('canvas mounted', boot.canvasCount === 1, `canvas=${boot.canvasCount}`);
check('fish created (>= 15)', boot.fishCount >= 15, `count=${boot.fishCount}`);
check('scene populated', boot.sceneChildren > 10, `children=${boot.sceneChildren}`);
check('UI panel visible', boot.uiVisible);
check('subjective banner hidden initially', boot.bannerHidden);
check('simulation running (fps > 0)', boot.fps > 0, `fps=${boot.fps}`);

await page.screenshot({ path: '/tmp/shot-initial.png' });

// --- Pause / resume ---
await page.click('#ui-pause');
await page.waitForTimeout(300);
let paused = await page.evaluate(() => window.__aquarium.paused);
check('pause toggles', paused === true);
await page.click('#ui-pause');
await page.waitForTimeout(300);
paused = await page.evaluate(() => window.__aquarium.paused);
check('resume toggles', paused === false);

// --- Speed ---
await page.locator('#ui-speed-range').evaluate((el) => {
  el.value = '2';
  el.dispatchEvent(new Event('input', { bubbles: true }));
});
await page.waitForTimeout(200);
const speed = await page.evaluate(() => window.__aquarium.speed);
check('speed change propagates', speed === 2, `speed=${speed}`);

// --- Fish count ---
await page.locator('#ui-count-range').evaluate((el) => {
  el.value = '10';
  el.dispatchEvent(new Event('input', { bubbles: true }));
});
await page.waitForTimeout(400);
let count = await page.evaluate(() => window.__aquarium.fishManager.fishes.length);
check('fish count decreases', count === 10, `count=${count}`);

// --- FPS toggle ---
await page.click('#ui-fps');
await page.waitForTimeout(600);
const fpsBadgeVisible = await page.evaluate(() => !document.querySelector('#ui-fps-badge').classList.contains('hidden'));
check('FPS badge toggles', fpsBadgeVisible);
await page.click('#ui-fps');

// --- Subjective camera (debug-handle select, then real click) ---
const subjective = await page.evaluate(() => {
  const a = window.__aquarium;
  const fish = a.fishManager.fishes[0];
  a.cams.select(fish);
  return { selected: a.cams.selectedFish()?.species?.name, subjective: a.cams.isSubjective() };
});
check('subjective mode engages', subjective.subjective === true && subjective.selected != null, `fish=${subjective.selected}`);
await page.waitForTimeout(1800);
await page.screenshot({ path: '/tmp/shot-subjective.png' });

await page.click('#ui-reset');
await page.waitForTimeout(300);
const afterReset = await page.evaluate(() => ({
  subjective: window.__aquarium.cams.isSubjective(),
  bannerHidden: document.querySelector('#ui-banner').classList.contains('hidden'),
}));
check('reset exits subjective mode', afterReset.subjective === false && afterReset.bannerHidden, JSON.stringify(afterReset));

// --- Real click on a fish (raycast) — retry with fresh projection ---
let realClicked = false;
let realClickDetail = '';
let clickedName = null;
for (let attempt = 0; attempt < 3 && !realClicked; attempt++) {
  const fishScreen = await page.evaluate(() => {
    const a = window.__aquarium;
    const f = a.fishManager.fishes[0];
    const vec = f.group.position.clone().project(a.camera);
    const rect = a.renderer.domElement.getBoundingClientRect();
    return {
      x: rect.left + (vec.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-vec.y * 0.5 + 0.5) * rect.height,
      inFront: vec.z < 1,
      inView: vec.x >= -1 && vec.x <= 1 && vec.y >= -1 && vec.y <= 1,
    };
  });
  if (!fishScreen.inFront || !fishScreen.inView) {
    realClickDetail = 'fish not projectable';
    await page.waitForTimeout(1200);
    continue;
  }
  await page.mouse.click(fishScreen.x, fishScreen.y);
  await page.waitForTimeout(2400);
  const r = await page.evaluate(() => ({
    subjective: window.__aquarium.cams.isSubjective(),
    name: window.__aquarium.cams.selectedFish()?.species?.name ?? null,
  }));
  realClickDetail = JSON.stringify(r);
  realClicked = r.subjective === true;
  clickedName = r.name;
}
check('real click selects fish', realClicked, realClickDetail);
await page.screenshot({ path: '/tmp/shot-real-click.png' });

const bannerAfter = await page.evaluate(() => {
  const b = document.querySelector('#ui-banner');
  return { hidden: b.classList.contains('hidden'), text: b.textContent };
});
check('subjective banner shows fish name', !bannerAfter.hidden && bannerAfter.text.length > 0 && (!clickedName || bannerAfter.text.includes(clickedName)), `text="${bannerAfter.text}"`);

await page.keyboard.press('Escape');
await page.waitForTimeout(2200);
const afterEsc = await page.evaluate(() => ({
  subjective: window.__aquarium.cams.isSubjective(),
  bannerHidden: document.querySelector('#ui-banner').classList.contains('hidden'),
}));
check('Escape exits subjective mode', afterEsc.subjective === false && afterEsc.bannerHidden, JSON.stringify(afterEsc));

// --- Fish count back up ---
await page.locator('#ui-count-range').evaluate((el) => {
  el.value = '18';
  el.dispatchEvent(new Event('input', { bubbles: true }));
});
await page.waitForTimeout(400);
count = await page.evaluate(() => window.__aquarium.fishManager.fishes.length);
check('fish count restores to 18', count === 18, `count=${count}`);

const fatalErrors = errors.filter((e) => !/favicon|Autoplay|GPU stall|GroupMarker/i.test(e));
check('no console/page errors', fatalErrors.length === 0, fatalErrors.slice(0, 5).join(' | '));

const pass = results.filter((r) => r.ok).length;
const total = results.length;
console.log(`\n${pass}/${total} checks passed`);
await browser.close();
process.exit(fatalErrors.length === 0 && pass === total ? 0 : 1);

