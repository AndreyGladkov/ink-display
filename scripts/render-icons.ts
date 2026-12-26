import { chromium } from '@playwright/test';

const SIZES = [16, 32, 48, 128];
const STROKE = 18;
const THEME_ICON_SIZE = 128;

const ICONS = {
  on: `<circle cx="64" cy="64" r="56" fill="#000"/>`,
  off: `<circle cx="64" cy="64" r="${56 - STROKE / 2}" fill="#fff" stroke="#000" stroke-width="${STROKE}"/>`,
};

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [state, shape] of Object.entries(ICONS)) {
  for (const size of SIZES) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(
      `<body style="margin:0"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="${size}" height="${size}" style="display:block">${shape}</svg></body>`,
    );
    await page.screenshot({ path: `public/icon/${state}-${size}.png`, omitBackground: true });
    if (state === 'on' && size === THEME_ICON_SIZE) {
      await page.screenshot({ path: `theme/icon-${size}.png`, omitBackground: true });
    }
  }
}
await browser.close();
