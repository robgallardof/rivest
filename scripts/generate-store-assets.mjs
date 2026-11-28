import { chromium } from '@playwright/test';
import { readFile, mkdir } from 'node:fs/promises';

// Produce precise Store image dimensions from the same vector used by the app.
const logo = await readFile('public/rivet.svg');
const source = `data:image/svg+xml;base64,${logo.toString('base64')}`;
const browser = await chromium.launch({ executablePath: process.env.RIVET_TEST_BROWSER || undefined });
await mkdir('assets/store', { recursive: true });
for (const size of [71, 150, 300]) {
  const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  await page.setContent(`<style>*{margin:0}body{background:#101916}img{width:100vw;height:100vh;display:block}</style><img src="${source}" alt="">`);
  await page.screenshot({ path: `assets/store/tile-${size}.png` });
  await page.close();
}
for (const [name, width, height, icon] of [
  ['poster-720x1080.png', 720, 1080, 490],
  ['box-art-1080.png', 1080, 1080, 700],
  ['super-hero-1920x1080.png', 1920, 1080, 500],
]) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  await page.setContent(`<style>*{box-sizing:border-box;margin:0}body{height:100vh;background:#101916;display:grid;place-items:center;overflow:hidden}.ring{position:absolute;width:${Math.round(icon*1.4)}px;height:${Math.round(icon*1.4)}px;border-radius:50%;border:1px solid #bff07826;box-shadow:0 0 0 65px #bff07806,0 0 0 130px #bff07805}img{position:relative;width:${icon}px;height:${icon}px;display:block}</style><div class="ring"></div><img src="${source}" alt="">`);
  await page.screenshot({ path: `assets/store/${name}` });
  await page.close();
}
await browser.close();
