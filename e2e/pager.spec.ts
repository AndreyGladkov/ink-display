import { expect, type Page } from '@playwright/test';
import { ORIGIN, open, setEnabled, setPageButtons, style, test } from './extension';

const OVERLAP = 40;
const HEADER = 60;
const FOOTER = 40;

function pager(page: Page) {
  const bar = page.locator('ink-display-pager');
  return {
    bar,
    up: bar.locator('button').first(),
    down: bar.locator('button').last(),
    label: bar.locator('output'),
  };
}

async function barHeight(page: Page): Promise<number> {
  return (await pager(page).bar.boundingBox())!.height;
}

function scrollY(page: Page): Promise<number> {
  return page.evaluate(() => window.scrollY);
}

async function hold(page: Page, button: ReturnType<typeof pager>['up']): Promise<void> {
  await button.hover();
  await page.mouse.down();
}

test('shows no page buttons until they are turned on', async ({ context }) => {
  const page = await open(context, 'vim.html');
  await page.waitForTimeout(300);
  await expect(pager(page).bar).toHaveCount(0);
});

test('turns pages with the buttons, keeping the text out from under the bar and the bars it lifts, and numbers them', async ({
  background,
  context,
}) => {
  await setPageButtons(background, true);
  const page = await open(context, 'vim.html');
  const { up, down, label } = pager(page);
  await expect(down).toBeVisible();
  await expect(up).toBeHidden();
  const [height, room] = await page.evaluate(() => [innerHeight, document.documentElement.scrollHeight - innerHeight]);
  const distance = height - HEADER - FOOTER - (await barHeight(page)) - OVERLAP;
  const pages = Math.ceil((room - 1) / distance) + 1;
  await expect(label).toHaveText(`1 / ${pages}`);
  await down.click();
  expect(await scrollY(page)).toBe(distance);
  await expect(label).toHaveText(`2 / ${pages}`);
  await expect(up).toBeVisible();
  await up.click();
  expect(await scrollY(page)).toBe(0);
  await expect(label).toHaveText(`1 / ${pages}`);
});

test('lifts bars pinned to the bottom above the buttons and lets the end of the page out from under them', async ({
  background,
  context,
}) => {
  await setPageButtons(background, true);
  const page = await open(context, 'vim.html');
  await expect(pager(page).down).toBeVisible();
  const bar = (await pager(page).bar.boundingBox())!;
  await expect.poll(async () => (await page.locator('#footer').boundingBox())!.y + FOOTER).toBe(bar.y);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  expect(await page.locator('body').evaluate((body) => body.getBoundingClientRect().bottom)).toBeLessThanOrEqual(bar.y);
  await setPageButtons(background, false);
  await expect(pager(page).bar).toHaveCount(0);
  await expect(page.locator('#footer')).not.toHaveAttribute('data-ink-lifted');
  expect(await page.locator('#footer').boundingBox()).toMatchObject({ y: (await page.evaluate(() => innerHeight)) - FOOTER });
});

test('jumps to an end on a long press without waiting for the release', async ({ background, context }) => {
  await setPageButtons(background, true);
  const page = await open(context, 'vim.html');
  const { up, down, label } = pager(page);
  const bottom = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  await hold(page, down);
  await expect.poll(() => scrollY(page)).toBe(bottom);
  await page.mouse.up();
  expect(await scrollY(page)).toBe(bottom);
  await expect(down).toBeHidden();
  await expect(label).toHaveText(/^(\d+) \/ \1$/);
  await hold(page, up);
  await expect.poll(() => scrollY(page)).toBe(0);
  await page.mouse.up();
  await expect(up).toBeHidden();
});

test('turns pages of the block that scrolls in place of the page', async ({ background, context }) => {
  await setPageButtons(background, true);
  const page = await open(context, 'vim-app.html');
  const height = await page.evaluate(() => innerHeight);
  await pager(page).down.click();
  const scrolled = await page.locator('#main').evaluate((main) => main.scrollTop);
  expect(scrolled).toBe(height - 100 - (await barHeight(page)) - OVERLAP);
  await expect(pager(page).label).toHaveText(/^2 \/ \d+$/);
});

test('turns and counts the pages of the page, not of a small box at the centre', async ({ background, context }) => {
  await setPageButtons(background, true);
  const page = await open(context, 'vim-box.html');
  const { down, label } = pager(page);
  await expect(down).toBeVisible();
  const height = await page.evaluate(() => innerHeight);
  const distance = height - (await barHeight(page)) - OVERLAP;
  await expect(label).toHaveText(/^1 \/ \d+$/);
  await down.click();
  expect(await scrollY(page)).toBe(distance);
  expect(await page.locator('#box').evaluate((el) => el.scrollTop)).toBe(0);
  await expect(label).toHaveText(/^2 \/ \d+$/);
  await expect(page.locator('#box')).not.toHaveAttribute('data-ink-pager-room');
});

test('follows the setting live and stays out of frames', async ({ background, context }) => {
  const page = await open(context, 'frame.html');
  await setPageButtons(background, true);
  await expect(pager(page).bar).toHaveCount(1);
  await expect(page.frameLocator('iframe').locator('ink-display-pager')).toHaveCount(0);
  await setPageButtons(background, false);
  await expect(pager(page).bar).toHaveCount(0);
});

test('keeps the buttons black on white over an inverted dark page', async ({ background, context }) => {
  await setEnabled(background, true);
  await setPageButtons(background, true);
  const page = await open(context, 'dark.html');
  await expect(page.locator('html')).toHaveAttribute('data-ink-display', 'dark');
  const { bar, down } = pager(page);
  await expect(down).toBeVisible();
  expect(await style(bar, 'filter')).toBe('none');
  expect(await style(down, 'background-color')).toBe('rgb(255, 255, 255)');
});

test('turns the buttons on and off from the settings page', async ({ background, context }) => {
  const page = await open(context, 'vim.html');
  const settings = await context.newPage();
  await settings.goto(new URL('/options.html', background.url()).href);
  const box = settings.locator('[data-setting=pageButtons]');
  await expect(box).not.toBeChecked();
  await box.check();
  await expect(pager(page).bar).toHaveCount(1);
  await box.uncheck();
  await expect(pager(page).bar).toHaveCount(0);
  await expect(settings.locator('[data-setting=vimNavigation]')).not.toBeChecked();
});

test('does not take a press of the buttons for the user starting a video', async ({ background, context }) => {
  await setPageButtons(background, true);
  const page = await open(context, 'basic.html');
  await expect.poll(() => page.evaluate(() => (window as unknown as { videoStarted?: boolean }).videoStarted)).toBe(true);
  await pager(page).label.click();
  await page.evaluate(() => void (document.getElementById('auto') as HTMLVideoElement).play());
  await page.waitForTimeout(200);
  expect(await page.locator('#auto').evaluate((video: HTMLVideoElement) => video.paused)).toBe(true);
});

test('keeps the bar across the bottom whatever the page sets for popovers', async ({ background, context }) => {
  await setPageButtons(background, true);
  const page = await open(context, 'vim.html');
  await page.addStyleTag({ content: '[popover] { inset: unset; margin: 0; transform: translate(40px, 40px); }' });
  await expect(pager(page).bar).toHaveCount(1);
  const box = (await pager(page).bar.boundingBox())!;
  const [width, height] = await page.evaluate(() => [document.documentElement.clientWidth, innerHeight]);
  expect(box.x).toBe(0);
  expect(box.width).toBe(width);
  expect(box.y + box.height).toBe(height);
});

test('keeps the buttons pressable while a modal dialog is open', async ({ background, context }) => {
  await setPageButtons(background, true);
  const page = await open(context, 'vim.html');
  await expect(pager(page).bar).toHaveCount(1);
  await page.evaluate(() => {
    const dialog = document.createElement('dialog');
    dialog.innerHTML = '<p id="modal-text">needle in the modal</p><button>ok</button>';
    document.body.append(dialog);
    dialog.showModal();
  });
  await expect.poll(() => pager(page).bar.evaluate((host) => host.parentElement!.localName)).toBe('dialog');
  await pager(page).down.click();
  await expect.poll(() => scrollY(page)).toBeGreaterThan(0);
  await page.evaluate(() => document.querySelector('dialog')!.close());
  await expect.poll(() => pager(page).bar.evaluate((host) => host.parentElement!.localName)).toBe('body');
});

test('goes into the innermost modal dialog, one inside a shadow tree too, without splitting its filter', async ({
  background,
  context,
}) => {
  await setPageButtons(background, true);
  const page = await open(context, 'layers.html');
  await expect(pager(page).bar).toHaveCount(1);
  const parent = () => pager(page).bar.evaluate((host) => host.parentElement!.id || host.parentElement!.localName);
  await page.locator('#outer').evaluate((dialog: HTMLDialogElement) => dialog.showModal());
  await expect.poll(parent).toBe('outer');
  await page.locator('#outer').evaluate((dialog) => dialog.setAttribute('class', 'rescanned'));
  await page.waitForTimeout(300);
  await expect(page.locator('#outer')).not.toHaveAttribute('data-ink-layer');
  expect(await style(page.locator('#outer'), 'filter')).toBe('grayscale(1)');
  await page.locator('#inner').evaluate((dialog: HTMLDialogElement) => dialog.showModal());
  await expect.poll(parent).toBe('inner');
  await page.evaluate(() => {
    for (const dialog of document.querySelectorAll('dialog')) dialog.close();
  });
  await page.locator('#component dialog').evaluate((dialog: HTMLDialogElement) => dialog.showModal());
  await expect.poll(parent).toBe('dialog');
  await page.locator('#component dialog').evaluate((dialog: HTMLDialogElement) => dialog.close());
  await page.locator('#sealed').evaluate((box: HTMLElement & { open(): void }) => box.open());
  const sealedHoldsBar = () =>
    page.locator('#sealed').evaluate((box: HTMLElement & { holds(selector: string): boolean }) => box.holds('dialog > ink-display-pager'));
  await expect.poll(sealedHoldsBar).toBe(true);
});

test('lets the end of a block that scrolls in place of the page out from under the buttons, leaving the page as it is', async ({
  background,
  context,
}) => {
  await setPageButtons(background, true);
  const page = await open(context, 'vim-app.html');
  await expect(pager(page).down).toBeVisible();
  const bar = (await pager(page).bar.boundingBox())!;
  await page.locator('#main').evaluate((main) => main.scrollTo(0, main.scrollHeight));
  expect(await page.locator('#content').evaluate((content) => content.getBoundingClientRect().bottom)).toBeLessThanOrEqual(bar.y);
  expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBe(0);
  await setPageButtons(background, false);
  await expect(page.locator('[data-ink-pager-room]')).toHaveCount(0);
});

test('turns a page, not to an end, when two fingers tap a button together', async ({ background, context }) => {
  await setPageButtons(background, true);
  const page = await open(context, 'vim.html');
  await expect(pager(page).down).toBeVisible();
  await pager(page).down.evaluate(async (button) => {
    const init = { bubbles: true, composed: true, button: 0, isPrimary: false };
    button.dispatchEvent(new PointerEvent('pointerdown', { ...init, pointerId: 1, isPrimary: true }));
    button.dispatchEvent(new PointerEvent('pointerdown', { ...init, pointerId: 2 }));
    await new Promise((resolve) => setTimeout(resolve, 100));
    button.dispatchEvent(new PointerEvent('pointerup', { ...init, pointerId: 1, isPrimary: true }));
    button.dispatchEvent(new PointerEvent('pointerup', { ...init, pointerId: 2 }));
  });
  await page.waitForTimeout(700);
  expect(await scrollY(page)).toBe(0);
});

test('waits for the page to load before adding the bar, out of the way of hydration', async ({ background, context }) => {
  await setPageButtons(background, true);
  const page = await context.newPage();
  await page.route(`${ORIGIN}/slow.png`, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await route.fulfill({ path: 'e2e/fixtures/photo.png' });
  });
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      document.body.append(Object.assign(document.createElement('img'), { src: 'slow.png' }));
      const state = window as unknown as { barBeforeLoad: boolean };
      state.barBeforeLoad = false;
      new MutationObserver(() => {
        if (document.readyState !== 'complete' && document.querySelector('ink-display-pager')) state.barBeforeLoad = true;
      }).observe(document.documentElement, { childList: true, subtree: true });
    });
  });
  await page.goto(`${ORIGIN}/vim.html`);
  await expect(pager(page).bar).toHaveCount(1);
  expect(await page.evaluate(() => (window as unknown as { barBeforeLoad: boolean }).barBeforeLoad)).toBe(false);
  expect(await pager(page).bar.evaluate((host) => host.parentElement!.localName)).toBe('body');
});

test('adds the bar to a page that never finishes loading', async ({ background, context }) => {
  await setPageButtons(background, true);
  const page = await context.newPage();
  await page.route(`${ORIGIN}/stalled.png`, () => {});
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      document.body.append(Object.assign(document.createElement('img'), { src: 'stalled.png' }));
    });
  });
  await page.goto(`${ORIGIN}/vim.html`, { waitUntil: 'domcontentloaded' });
  await expect(pager(page).bar).toHaveCount(1, { timeout: 8000 });
  expect(await page.evaluate(() => document.readyState)).not.toBe('complete');
});

for (const lock of ['position: fixed; width: 100%', 'overflow: hidden']) {
  test(`turns pages of a low panel over a page held still by ${lock}`, async ({ background, context }) => {
    await setPageButtons(background, true);
    const page = await open(context, 'panel.html');
    const { down, label } = pager(page);
    await expect(label).toHaveText(/^1 \/ \d+$/);
    await page.evaluate((style) => {
      document.body.style.cssText = style;
      document.querySelector<HTMLElement>('#panel')!.hidden = false;
      document.querySelector('#list')!.append(document.createElement('p'));
    }, lock);
    const list = page.locator('#list');
    await down.click();
    expect(await list.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    expect(await scrollY(page)).toBe(0);
    await expect(label).toHaveText(/^2 \/ \d+$/);
  });
}

test('turns the page rather than a low panel while the page itself scrolls', async ({ background, context }) => {
  await setPageButtons(background, true);
  const page = await open(context, 'panel.html');
  await page.evaluate(() => {
    document.querySelector<HTMLElement>('#panel')!.hidden = false;
  });
  await pager(page).down.click();
  expect(await scrollY(page)).toBeGreaterThan(0);
  expect(await page.locator('#list').evaluate((el) => el.scrollTop)).toBe(0);
});
