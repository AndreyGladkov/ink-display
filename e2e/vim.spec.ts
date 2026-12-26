import { expect, type Page, type Worker } from '@playwright/test';
import { ORIGIN, open, setEnabled, setPageButtons, setVimNavigation, style, test } from './extension';

const OVERLAP = 40;
const HEADER = 60;
const FOOTER = 40;

type VimWindow = Window & { siteKeys: string[] };

function scrollPosition(page: Page): Promise<[number, number]> {
  return page.evaluate(() => [scrollX, scrollY]);
}

function siteKeys(page: Page): Promise<string[]> {
  return page.evaluate(() => (window as unknown as VimWindow).siteKeys);
}

test('leaves hjkl to the site until vim navigation is turned on', async ({ context }) => {
  const page = await open(context, 'vim.html');
  await page.keyboard.press('j');
  expect(await scrollPosition(page)).toEqual([0, 0]);
  expect(await siteKeys(page)).toEqual(['KeyJ']);
});

test('turns pages instantly with j and k, keeping an overlap and skipping pinned bars', async ({ background, context }) => {
  await setEnabled(background, false);
  await setVimNavigation(background, true);
  const page = await open(context, 'vim.html');
  const height = await page.evaluate(() => innerHeight);
  await page.keyboard.press('j');
  expect(await scrollPosition(page)).toEqual([0, height - HEADER - FOOTER - OVERLAP]);
  await page.keyboard.press('j');
  expect(await scrollPosition(page)).toEqual([0, 2 * (height - HEADER - FOOTER - OVERLAP)]);
  await page.keyboard.press('k');
  expect(await scrollPosition(page)).toEqual([0, height - HEADER - FOOTER - OVERLAP]);
  expect(await siteKeys(page)).toEqual([]);
});

test('turns pages sideways with h and l', async ({ background, context }) => {
  await setVimNavigation(background, true);
  const page = await open(context, 'vim.html');
  const width = await page.evaluate(() => innerWidth);
  await page.keyboard.press('l');
  expect(await scrollPosition(page)).toEqual([width - OVERLAP, 0]);
  await page.keyboard.press('h');
  expect(await scrollPosition(page)).toEqual([0, 0]);
});

test('matches keys by position whatever the keyboard layout', async ({ background, context }) => {
  await setVimNavigation(background, true);
  const page = await open(context, 'vim.html');
  await page.evaluate(() =>
    document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyJ', key: 'о', bubbles: true })),
  );
  expect((await scrollPosition(page))[1]).toBeGreaterThan(0);
});

test('lets the keys type into fields', async ({ background, context }) => {
  await setVimNavigation(background, true);
  const page = await open(context, 'vim.html');
  await page.locator('#field').click();
  await page.keyboard.type('hjkl');
  await expect(page.locator('#field')).toHaveValue('hjkl');
  expect(await scrollPosition(page)).toEqual([0, 0]);
});

test('turns the page when the body reports the overflow it hands to the viewport', async ({ background, context }) => {
  await setVimNavigation(background, true);
  const page = await open(context, 'body-overflow.html');
  await page.keyboard.press('j');
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
  await page.keyboard.press('Shift+G');
  await expect.poll(() => page.evaluate(() => scrollY + innerHeight)).toBe(await page.evaluate(() => document.documentElement.scrollHeight));
});

test('lets the keys type into fields of XHTML pages', async ({ background, context }) => {
  await setVimNavigation(background, true);
  const page = await open(context, 'xhtml.xhtml');
  expect(await page.evaluate(() => document.contentType)).toBe('application/xhtml+xml');
  for (const field of ['#notes', '#line']) {
    await page.locator(field).focus();
    await page.keyboard.type('jk');
    expect(await page.locator(field).evaluate((el: HTMLInputElement) => el.value)).toBe('jk');
  }
  expect(await scrollPosition(page)).toEqual([0, 0]);
});

test('turns pages of the block that scrolls in place of the page', async ({ background, context }) => {
  await setVimNavigation(background, true);
  const page = await open(context, 'vim-app.html');
  const height = await page.evaluate(() => innerHeight);
  await page.keyboard.press('j');
  expect(await page.locator('#main').evaluate((main) => main.scrollTop)).toBe(height - 100 - OVERLAP);
});

test('jumps to the end with G and back to the start with gg', async ({ background, context }) => {
  await setVimNavigation(background, true);
  const page = await open(context, 'vim.html');
  const bottom = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  await page.keyboard.press('Shift+KeyG');
  expect(await scrollPosition(page)).toEqual([0, bottom]);
  await page.keyboard.press('g');
  expect(await scrollPosition(page)).toEqual([0, bottom]);
  await page.keyboard.press('g');
  expect(await scrollPosition(page)).toEqual([0, 0]);
  expect(await siteKeys(page)).not.toContain('KeyG');
});

test('jumps to the ends of the block that scrolls in place of the page', async ({ background, context }) => {
  await setVimNavigation(background, true);
  const page = await open(context, 'vim-app.html');
  const main = page.locator('#main');
  await page.keyboard.press('Shift+KeyG');
  expect(await main.evaluate((el) => el.scrollTop)).toBe(await main.evaluate((el) => el.scrollHeight - el.clientHeight));
  await page.keyboard.type('gg');
  expect(await main.evaluate((el) => el.scrollTop)).toBe(0);
});

test('turns the page once a box at the centre can move no further that way', async ({ background, context }) => {
  await setVimNavigation(background, true);
  const page = await open(context, 'vim-box.html');
  const box = page.locator('#box');
  await box.evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await page.keyboard.press('j');
  expect((await scrollPosition(page))[1]).toBeGreaterThan(0);
  expect(await box.evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop)).toBe(0);
  await page.evaluate(() => scrollTo(0, 0));
  await page.keyboard.press('k');
  expect(await box.evaluate((el) => el.scrollTop)).toBeLessThan(300);
});

test('jumps to the ends of the page, not of a small box at the centre', async ({ background, context }) => {
  await setVimNavigation(background, true);
  const page = await open(context, 'vim-box.html');
  const bottom = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  await page.keyboard.press('Shift+KeyG');
  expect(await scrollPosition(page)).toEqual([0, bottom]);
  expect(await page.locator('#box').evaluate((el) => el.scrollTop)).toBe(0);
});

test('works with the adaptation off and follows the setting live', async ({ background, context }) => {
  await setEnabled(background, false);
  const page = await open(context, 'vim.html');
  await setVimNavigation(background, true);
  await expect
    .poll(async () => {
      await page.keyboard.press('j');
      return (await scrollPosition(page))[1];
    })
    .toBeGreaterThan(0);
  await setVimNavigation(background, false);
  const turned = (await scrollPosition(page))[1];
  await expect
    .poll(async () => {
      await page.keyboard.press('k');
      return (await siteKeys(page)).includes('KeyK');
    })
    .toBe(true);
  expect((await scrollPosition(page))[1]).toBe(turned);
});

const HINTED = [
  'link',
  'button',
  'field',
  'external',
  'role',
  'svg-link',
  'ts-control',
  'toggle',
  'submenu',
  'row-button',
  'editor',
  'chip',
  'play-clip',
  'hidden-box',
  'drawn-box',
];

const HINTED_WITH_SUBMENU = HINTED.toSpliced(HINTED.indexOf('submenu') + 1, 0, 'log-item');

async function showHints(page: Page, key = 'f', hinted = HINTED): Promise<Record<string, string>> {
  const markers = page.locator('ink-display-hints span');
  await expect
    .poll(async () => {
      if ((await markers.count()) === 0) await page.keyboard.press(key);
      return markers.count();
    })
    .toBe(hinted.length);
  const labels = await markers.allTextContents();
  return Object.fromEntries(hinted.map((id, index) => [id, labels[index]!]));
}

function openedTabs(background: Worker, path: string): Promise<{ url: string; active: boolean }[]> {
  return background.evaluate(async (url) => {
    const { chrome } = globalThis as unknown as {
      chrome: { tabs: { query(info: object): Promise<{ url?: string; pendingUrl?: string; active: boolean }[]> } };
    };
    const tabs = await chrome.tabs.query({});
    return tabs
      .map(({ url, pendingUrl, active }) => ({ url: pendingUrl || url || '', active }))
      .filter((tab) => tab.url === url);
  }, `${ORIGIN}/${path}`);
}

function events(page: Page): Promise<string[]> {
  return page.evaluate(() => (window as unknown as { events: string[] }).events);
}

test('labels only the clickable elements in sight with f and hides them with Escape', async ({ background, context }) => {
  await setVimNavigation(background, true);
  const page = await open(context, 'hints.html');
  await showHints(page);
  await page.keyboard.press('Escape');
  await expect(page.locator('ink-display-hints')).toHaveCount(0);
});

test('clicks the element whose label is typed', async ({ background, context }) => {
  await setVimNavigation(background, true);
  const page = await open(context, 'hints.html');
  const labels = await showHints(page);
  await page.keyboard.type(labels.button!);
  await expect(page.locator('ink-display-hints')).toHaveCount(0);
  expect(await events(page)).toEqual(['down', 'button']);
  await page.keyboard.type((await showHints(page)).role!);
  await page.keyboard.type((await showHints(page)).link!);
  expect(await events(page)).toEqual(['down', 'button', 'role', 'link']);
  await expect(page).toHaveURL(/#picked$/);
});

test('takes labels typed with shift held, as they are shown in capitals', async ({ background, context }) => {
  await setVimNavigation(background, true);
  const page = await open(context, 'hints.html');
  const labels = await showHints(page);
  for (const letter of labels.button!) await page.keyboard.press(`Shift+Key${letter.toUpperCase()}`);
  await expect(page.locator('ink-display-hints')).toHaveCount(0);
  expect(await events(page)).toEqual(['down', 'button']);
});

test('clicks widgets that an editor keeps out of its text', async ({ background, context }) => {
  await setVimNavigation(background, true);
  const page = await open(context, 'hints.html');
  await page.keyboard.type((await showHints(page)).chip!);
  expect(await events(page)).toEqual(['chip']);
});

test('ticks checkboxes that the site hides or draws over, through their labels', async ({ background, context }) => {
  await setVimNavigation(background, true);
  const page = await open(context, 'hints.html');
  await page.keyboard.type((await showHints(page))['hidden-box']!);
  await page.keyboard.type((await showHints(page))['drawn-box']!);
  expect(await events(page)).toEqual(['hidden-box', 'drawn-box']);
  await expect(page.locator('#hidden-box')).toBeChecked();
  await expect(page.locator('#drawn-box')).toBeChecked();
});

test('lets a hint start a video, as a click of the user would', async ({ background, context }) => {
  await setVimNavigation(background, true);
  const page = await open(context, 'hints.html');
  await page.keyboard.type((await showHints(page))['play-clip']!);
  await expect.poll(() => page.locator('#clip').evaluate((video: HTMLVideoElement) => video.paused)).toBe(false);
  await page.waitForTimeout(200);
  expect(await page.locator('#clip').evaluate((video: HTMLVideoElement) => video.paused)).toBe(false);
});

test('labels popup toggles and blocks the site made clickable through the pointer cursor', async ({ background, context }) => {
  await setVimNavigation(background, true);
  const page = await open(context, 'hints.html');
  await page.keyboard.type((await showHints(page))['ts-control']!);
  await page.keyboard.type((await showHints(page)).toggle!);
  await page.keyboard.type((await showHints(page))['row-button']!);
  expect(await events(page)).toEqual(['select', 'toggle', 'row']);
});

test('labels anchors that scripts make clickable without an href, but not named fragment targets', async ({ background, context }) => {
  await setVimNavigation(background, true);
  const page = await open(context, 'hints.html');
  await page.keyboard.type((await showHints(page)).submenu!);
  await page.keyboard.type((await showHints(page, 'f', HINTED_WITH_SUBMENU)).submenu!);
  expect(await events(page)).toEqual(['submenu']);
});

test('opens menus that show on hover instead of clicking them, and clicks their entries', async ({ background, context }) => {
  await setVimNavigation(background, true);
  const page = await open(context, 'hints.html');
  await page.keyboard.type((await showHints(page)).submenu!);
  await expect(page.locator('#log-item')).toBeVisible();
  expect(await events(page)).toEqual([]);
  await page.keyboard.type((await showHints(page, 'f', HINTED_WITH_SUBMENU))['log-item']!);
  await expect(page).toHaveURL(/#log$/);
});

test('closes menus opened by a hint with Escape or with the real pointer', async ({ background, context }) => {
  await setVimNavigation(background, true);
  const page = await open(context, 'hints.html');
  await page.keyboard.type((await showHints(page)).submenu!);
  await expect(page.locator('#log-item')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#log-item')).toBeHidden();
  await page.keyboard.type((await showHints(page)).submenu!);
  await expect(page.locator('#log-item')).toBeVisible();
  await page.mouse.move(600, 10);
  await expect(page.locator('#log-item')).toBeHidden();
});

test('focuses fields instead of clicking them', async ({ background, context }) => {
  await setVimNavigation(background, true);
  const page = await open(context, 'hints.html');
  await page.keyboard.type((await showHints(page)).field!);
  await expect(page.locator('#field')).toBeFocused();
  await page.keyboard.type('fj');
  await expect(page.locator('#field')).toHaveValue('fj');
});

test('opens links in a background tab with shift+f', async ({ background, context }) => {
  await setVimNavigation(background, true);
  const page = await open(context, 'hints.html');
  const labels = await showHints(page, 'Shift+F');
  await page.keyboard.type(labels.external!);
  await expect.poll(() => openedTabs(background, 'vim.html')).toEqual([{ url: `${ORIGIN}/vim.html`, active: false }]);
  await expect(page).toHaveURL(/hints\.html$/);
});

test('leaves f to the site while vim navigation is off', async ({ context }) => {
  const page = await open(context, 'hints.html');
  await page.keyboard.press('f');
  await expect(page.locator('ink-display-hints')).toHaveCount(0);
});

test('opens svg links in a background tab with shift+f', async ({ background, context }) => {
  await setVimNavigation(background, true);
  const page = await open(context, 'hints.html');
  await page.keyboard.type((await showHints(page, 'Shift+F'))['svg-link']!);
  await expect.poll(() => openedTabs(background, 'vim.html#svg')).toHaveLength(1);
});

test('ignores auto-repeat in hint mode and hands modified keys back', async ({ background, context }) => {
  await setVimNavigation(background, true);
  const page = await open(context, 'hints.html');
  const labels = await showHints(page);
  await page.evaluate((code) => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code, repeat: true, bubbles: true }));
  }, `Key${labels.link!.toUpperCase()}`);
  await expect(page.locator('ink-display-hints span')).toHaveCount(HINTED.length);
  expect(await events(page)).toEqual([]);
  await page.keyboard.press('Control+KeyC');
  await expect(page.locator('ink-display-hints')).toHaveCount(0);
  expect(await siteKeys(page)).toContain('KeyC');
});

test('shows hints above a modal dialog', async ({ background, context }) => {
  await setVimNavigation(background, true);
  const page = await open(context, 'hints.html');
  await page.evaluate(() => (document.getElementById('dialog') as HTMLDialogElement).showModal());
  await expect.poll(async () => {
    if ((await page.locator('ink-display-hints span').count()) === 0) await page.keyboard.press('f');
    return page.locator('ink-display-hints span').count();
  }).toBe(1);
  expect(await page.locator('ink-display-hints').evaluate((host) => host.matches(':popover-open'))).toBe(true);
  expect(await style(page.locator('ink-display-hints'), 'filter')).toBe('none');
  await page.keyboard.type(await page.locator('ink-display-hints span').textContent() ?? '');
  expect(await events(page)).toEqual(['dialog']);
});

test('moves hints along when the page scrolls', async ({ background, context }) => {
  await setVimNavigation(background, true);
  const page = await open(context, 'hints.html');
  await showHints(page);
  const marker = page.locator('ink-display-hints span').first();
  const before = (await marker.boundingBox())!.y;
  await page.evaluate(() => scrollBy({ top: 10, behavior: 'instant' }));
  await expect.poll(async () => (await marker.boundingBox())!.y).toBe(before - 10);
  await expect(page.locator('ink-display-hints span')).toHaveCount(HINTED.length);
});

test('lets the keys type into fields inside closed shadow roots', async ({ background, context }) => {
  await setVimNavigation(background, true);
  const page = await open(context, 'vim.html');
  await page.evaluate(() => {
    const host = document.createElement('closed-search');
    const root = host.attachShadow({ mode: 'closed' });
    root.innerHTML = '<input>';
    document.body.prepend(host);
    const input = root.querySelector('input')!;
    (window as unknown as { closedInput: HTMLInputElement }).closedInput = input;
    input.focus();
  });
  await page.keyboard.type('hjklf/');
  expect(await page.evaluate(() => (window as unknown as { closedInput: HTMLInputElement }).closedInput.value)).toBe('hjklf/');
  expect(await scrollPosition(page)).toEqual([0, 0]);
  await expect(page.locator('ink-display-hints')).toHaveCount(0);
  await expect(page.locator('ink-display-search')).toHaveCount(0);
});

test('lays the hints over the page whatever the page sets for popovers', async ({ background, context }) => {
  await setVimNavigation(background, true);
  const page = await open(context, 'hints.html');
  await page.addStyleTag({ content: '[popover] { inset: unset; margin: 0; transform: translate(40px, 40px); }' });
  await showHints(page);
  const host = page.locator('ink-display-hints');
  expect(await style(host, 'transform')).toBe('none');
  expect(await host.boundingBox()).toMatchObject({ x: 0, y: 0 });
});

test('labels the areas of an image map', async ({ background, context }) => {
  await setVimNavigation(background, true);
  const page = await open(context, 'image-map.html');
  const labels = await showHints(page, 'f', ['left', 'right']);
  const boxes = await page.locator('ink-display-hints span').evaluateAll((markers) =>
    markers.map((marker) => [parseFloat((marker as HTMLElement).style.left), parseFloat((marker as HTMLElement).style.top)]),
  );
  expect(boxes).toEqual([
    [20, 20],
    [130, 30],
  ]);
  await page.keyboard.type(labels.right!);
  await expect(page).toHaveURL(/#right$/);
});

test('leaves the page quietly once the extension is reloaded', async ({ background, context }) => {
  await setVimNavigation(background, true);
  await setPageButtons(background, true);
  const page = await open(context, 'basic.html');
  await expect(page.locator('ink-display-pager')).toHaveCount(1);
  const errors: string[] = [];
  const cdp = await context.newCDPSession(page);
  await cdp.send('Runtime.enable');
  cdp.on('Runtime.exceptionThrown', ({ exceptionDetails }) => errors.push(exceptionDetails.exception?.description ?? exceptionDetails.text));

  await background.evaluate(() => (globalThis as unknown as { chrome: { runtime: { reload(): void } } }).chrome.runtime.reload()).catch(() => {});
  await expect.poll(() => page.evaluate(() => document.querySelector('ink-display-pager')?.isConnected ?? false), { timeout: 1000 }).toBe(true);
  await page.mouse.wheel(0, 300);
  for (const key of ['j', 'f', 'Escape', '/', 'Escape', 'g', 'g']) await page.keyboard.press(key);
  await page.mouse.click(10, 10);

  await expect(page.locator('ink-display-pager')).toHaveCount(0);
  expect(errors).toEqual([]);
});
