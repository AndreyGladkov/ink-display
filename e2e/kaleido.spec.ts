import { expect, type Locator, type Page } from '@playwright/test';
import { type ExtensionGlobal, ORIGIN, open, setEnabled, style, test } from './extension';

async function pixel(page: Page, target: Locator): Promise<number[]> {
  const png = await target.screenshot();
  return page.evaluate(async (base64) => {
    const image = new Image();
    image.src = `data:image/png;base64,${base64}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(image, image.width >> 1, image.height >> 1, 1, 1, 0, 0, 1, 1);
    return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3);
  }, png.toString('base64'));
}

async function expectKaleidoOrange(page: Page, target: Locator): Promise<void> {
  const expected = [238, 153, 68];
  // SVG component transfer may round down by one at the rasterization step.
  await expect.poll(async () => Math.max(...(await pixel(page, target)).map((value, i) => Math.abs(value - expected[i]!))))
    .toBeLessThanOrEqual(1);
}

test('switches to the Kaleido palette live and restores the page on disable', async ({ context, background }) => {
  const page = await open(context, 'kaleido.html');
  const root = page.locator('html');
  const swatch = page.locator('#swatch');
  const settings = await context.newPage();
  await settings.goto(new URL('/options.html', background.url()).href);
  const mode = settings.getByRole('combobox');
  await expect(mode).toHaveValue('monochrome');
  await mode.selectOption('kaleido');
  await expect(root).toHaveAttribute('data-ink-kaleido', '');
  await expect(root).not.toHaveAttribute('data-ink-monochrome');
  await expectKaleidoOrange(page, swatch);

  await page.evaluate(() => {
    const host = document.createElement('div');
    document.body.append(host);
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = '<dialog><div id="dialog-swatch" style="width:60px;height:40px;background:rgb(235, 150, 65)"></div></dialog>';
    shadow.querySelector('dialog')!.showModal();
  });
  await expectKaleidoOrange(page, page.locator('#dialog-swatch'));
  await page.keyboard.press('Escape');

  await setEnabled(background, false);
  await expect(root).not.toHaveAttribute('data-ink-kaleido');
  await expect(page.locator('#ink-display-kaleido-palette')).toHaveCount(0);
  await expect.poll(() => pixel(page, swatch)).toEqual([235, 150, 65]);
});

test('applies Kaleido from the first adaptation and preserves media hues on dark pages', async ({ context, background }) => {
  const settings = await context.newPage();
  await settings.goto(new URL('/options.html', background.url()).href);
  await settings.getByRole('combobox').selectOption('kaleido');
  await expect.poll(() => background.evaluate(async () => {
    const { chrome } = globalThis as ExtensionGlobal;
    const [script] = await chrome.scripting.getRegisteredContentScripts({ ids: ['ink-display'] });
    return script?.js.some((file) => file.includes('kaleido'));
  })).toBe(true);

  const page = await context.newPage();
  await page.addInitScript(() => {
    const states: boolean[] = [];
    Object.assign(window, { kaleidoStates: states });
    new MutationObserver(() => {
      const root = document.documentElement;
      if (root?.hasAttribute('data-ink-display')) states.push(root.hasAttribute('data-ink-kaleido'));
    }).observe(document, { attributes: true, subtree: true, attributeFilter: ['data-ink-display'] });
  });
  await page.goto(`${ORIGIN}/kaleido.html?dark`);
  await expect(page.locator('html')).toHaveAttribute('data-ink-display', 'dark');
  const states = await page.evaluate(() => (window as unknown as { kaleidoStates: boolean[] }).kaleidoStates);
  expect(states.length).toBeGreaterThan(0);
  expect(states).not.toContain(false);
  await expect.poll(() => style(page.locator('#sample'), 'filter')).toContain('invert(1)');
  await expectKaleidoOrange(page, page.locator('#sample'));
});
