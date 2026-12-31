import { type Dialog, expect } from '@playwright/test';
import { isThemeEnabled, ORIGIN, open, setEnabled, setMonochrome, style, test } from './extension';

const BLACK = 'rgb(0, 0, 0)';
const WHITE = 'rgb(255, 255, 255)';
const TINT = 'rgb(238, 238, 238)';
const WARM_TINT = 'rgb(221, 221, 221)';
const CARD_SHADOW = 'rgba(0, 0, 0, 0.3) 0px 2px 8px 0px';

test('adapts the page before its own scripts run', async ({ context }) => {
  const page = await open(context, 'basic.html');
  expect(await page.evaluate(() => (window as unknown as { adaptedBeforeScripts: boolean }).adaptedBeforeScripts)).toBe(true);
  await expect(page.locator('html')).toHaveAttribute('data-ink-display', 'light');
  expect(await style(page.locator('html'), 'filter')).toBe('grayscale(1)');
});

test('forces low contrast text to black', async ({ context }) => {
  const page = await open(context, 'basic.html');
  for (const id of ['#low', '#oklch', '#faded']) {
    await expect(page.locator(id)).toHaveAttribute('data-ink-fix', 'ink');
    expect(await style(page.locator(id), 'color')).toBe(BLACK);
  }
  expect(await style(page.locator('#faded'), 'opacity')).toBe('1');
  await expect(page.locator('#plain')).not.toHaveAttribute('data-ink-fix');
  await expect(page.locator('#invisible')).not.toHaveAttribute('data-ink-fix');
  await expect(page.locator('#faded-parent')).not.toHaveAttribute('data-ink-fix');
  expect(await style(page.locator('#invisible'), 'opacity')).toBe('0');
});

test('forces low contrast text to black where its element has no box of its own', async ({ context }) => {
  const page = await open(context, 'basic.html');
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    document.body.insertAdjacentHTML(
      'afterbegin',
      '<section><div id="contents" style="display: contents; color: #bbb">pale text in a contents box</div></section>',
    );
  });
  await expect(page.locator('#contents')).toHaveAttribute('data-ink-fix', 'ink');
  expect(await style(page.locator('#contents'), 'color')).toBe(BLACK);
});

test('underlines links inside running text', async ({ background, context }) => {
  const page = await open(context, 'basic.html');
  await expect(page.locator('#text-link')).toHaveAttribute('data-ink-link', '');
  expect(await style(page.locator('#text-link'), 'text-decoration-line')).toBe('underline');
  await expect(page.locator('#underlined-link')).not.toHaveAttribute('data-ink-link');
  await expect(page.locator('#nav-link')).not.toHaveAttribute('data-ink-link');
  expect(await style(page.locator('#nav-link'), 'text-decoration-line')).toBe('none');
  await setEnabled(background, false);
  await expect(page.locator('[data-ink-link]')).toHaveCount(0);
});

test('underlines links that only their colour set apart, after the contrast fix too', async ({ context }) => {
  const page = await open(context, 'basic.html');
  await expect(page.locator('#list-link')).toHaveAttribute('data-ink-fix', 'ink');
  await expect(page.locator('#list-link')).toHaveAttribute('data-ink-link', '');
  await page.waitForTimeout(600);
  await page.locator('#post').evaluate((post) => post.classList.add('read'));
  await page.waitForTimeout(100);
  await expect(page.locator('#list-link')).toHaveAttribute('data-ink-link', '');
  expect(await style(page.locator('#list-link'), 'text-decoration-line')).toBe('underline');
  await expect(page.locator('#plain-item')).not.toHaveAttribute('data-ink-link');
});

test('lets the site hide fixed text that was fully opaque', async ({ context }) => {
  const page = await open(context, 'basic.html');
  await expect(page.locator('#tip')).toHaveAttribute('data-ink-fix', 'ink');
  await page.evaluate(() => document.styleSheets[0]!.insertRule('#tip { opacity: 0 }'));
  expect(await style(page.locator('#tip'), 'opacity')).toBe('0');
});

test('fixes text whose colour a container passes down from its inline style', async ({ context }) => {
  const page = await open(context, 'basic.html');
  await expect(page.locator('#styled-text')).not.toHaveAttribute('data-ink-fix');
  await page.waitForTimeout(600);
  await page.locator('#styled').evaluate((el: HTMLElement) => (el.style.color = '#ccc'));
  await expect(page.locator('#styled-text')).toHaveAttribute('data-ink-fix', 'ink');
});

test('updates nested surfaces when a tint turns into plain paper', async ({ context }) => {
  const page = await open(context, 'basic.html');
  await expect(page.locator('#tint-swap')).toHaveAttribute('data-ink-tint', 'warm');
  await expect(page.locator('#tint-swap-child')).not.toHaveAttribute('data-ink-tint');
  await page.waitForTimeout(600);
  await page.locator('#tint-swap').evaluate((el: HTMLElement) => (el.style.background = '#f5f5f5'));
  await expect(page.locator('#tint-swap')).not.toHaveAttribute('data-ink-tint');
  await expect(page.locator('#tint-swap-child')).toHaveAttribute('data-ink-tint', '');
});

test('lays one light gray tint over tinted backgrounds and black text on it', async ({ context, background }) => {
  await setMonochrome(background, false);
  const page = await open(context, 'basic.html');
  await expect(page.locator('#tint')).toHaveAttribute('data-ink-tint', '');
  expect(await style(page.locator('#tint'), 'background-color')).toBe(TINT);
  expect(await style(page.locator('#tint'), 'outline-style')).toBe('none');
  await expect(page.locator('#tint-code')).toHaveAttribute('data-ink-fix', 'ink');
  expect(await style(page.locator('#tint-code'), 'color')).toBe(BLACK);
  await expect(page.locator('#added-row td[data-ink-tint]')).toHaveCount(2);
  await expect(page.locator('#neutral-box')).not.toHaveAttribute('data-ink-tint');
  expect(await style(page.locator('#neutral-box'), 'background-color')).toBe(WHITE);
  await expect(page.locator('#forgejo-row')).toHaveAttribute('data-ink-tint', '');
  await expect(page.locator('#forgejo-row td[data-ink-tint]')).toHaveCount(2);
  await expect(page.locator('#deleted-row')).toHaveAttribute('data-ink-tint', 'warm');
  expect(await style(page.locator('#deleted-row td').last(), 'background-color')).toBe(WARM_TINT);
  expect(await style(page.locator('#forgejo-row td').last(), 'background-color')).toBe(TINT);
  await expect(page.locator('#changed-word')).not.toHaveAttribute('data-ink-tint');
  expect(await style(page.locator('#changed-word'), 'background-color')).toBe(WHITE);
  await expect(page.locator('#tint-card')).toHaveAttribute('data-ink-tint', 'warm');
  await expect(page.locator('#nested-button')).toHaveAttribute('data-ink-paper', 'dark');
  await expect(page.locator('#nested-button')).not.toHaveAttribute('data-ink-tint');
  expect(await style(page.locator('#nested-button'), 'background-color')).toBe(WHITE);
  await expect(page.locator('#nested-button')).toHaveAttribute('data-ink-fix', 'ink');
  await expect(page.locator('#mixed-cell')).toHaveAttribute('data-ink-tint', '');
  await expect(page.locator('#badge')).toHaveAttribute('data-ink-paper', 'dark');
  expect(await style(page.locator('#badge'), 'background-color')).toBe(TINT);
  await expect(page.locator('body')).not.toHaveAttribute('data-ink-paper');

  const tinted = await open(context, 'tinted.html');
  await expect(tinted.locator('body')).toHaveAttribute('data-ink-paper', '');
  expect(await style(tinted.locator('body'), 'background-color')).toBe(WHITE);
  await expect(tinted.locator('body')).not.toHaveAttribute('data-ink-tint');
});

test('turns dark blocks on a light page light gray', async ({ context, background }) => {
  await setMonochrome(background, false);
  const page = await open(context, 'islands.html');
  await expect(page.locator('html')).toHaveAttribute('data-ink-display', 'light');
  for (const id of ['#header', '#button', '#banner']) {
    await expect(page.locator(id)).toHaveAttribute('data-ink-paper', 'dark');
    expect(await style(page.locator(id), 'background-color')).toBe(TINT);
  }
  await expect(page.locator('#menu')).toHaveAttribute('data-ink-paper', 'dark');
  expect(await style(page.locator('#menu'), 'background-color')).toBe(WHITE);
  expect(await style(page.locator('#header'), 'filter')).toBe('none');
  await expect(page.locator('#title')).toHaveAttribute('data-ink-fix', 'ink');
  expect(await style(page.locator('#title'), 'color')).toBe(BLACK);
  await expect(page.locator('#icon')).toHaveAttribute('data-ink-icon', '');
  expect(await style(page.locator('#icon'), 'filter')).toBe('invert(1)');
  await expect(page.locator('#nav-icon')).toHaveAttribute('data-ink-icon', '');
  await page.locator('#nav-item').evaluate((item) => item.classList.add('active'));
  await page.waitForTimeout(200);
  await expect(page.locator('#nav-icon')).toHaveAttribute('data-ink-icon', '');
  await expect(page.locator('#photo')).not.toHaveAttribute('data-ink-icon');
  await expect(page.locator('#photo')).not.toHaveAttribute('data-ink-media');
  await expect(page.locator('#card')).not.toHaveAttribute('data-ink-paper');
  expect(await style(page.locator('#card'), 'background-color')).toBe(WHITE);
  await expect(page.locator('#card-text')).not.toHaveAttribute('data-ink-fix');
  await expect(page.locator('#divider')).not.toHaveAttribute('data-ink-paper');
  expect(await style(page.locator('#divider'), 'background-color')).toBe(BLACK);
});

test('keeps dropdowns and pinned elements of dark blocks in place', async ({ context }) => {
  const page = await open(context, 'islands.html');
  await expect(page.locator('#header')).toHaveAttribute('data-ink-paper', 'dark');
  await expect(page.locator('#button')).toHaveAttribute('data-ink-paper', 'dark');
  await page.locator('#menu-item').click();
  expect(await page.evaluate(() => (window as unknown as { picked?: boolean }).picked)).toBe(true);
  const pinned = await page.locator('#pinned').boundingBox();
  const viewport = page.viewportSize()!;
  expect(pinned!.y).toBe(0);
  expect(Math.round(pinned!.x + pinned!.width)).toBe(viewport.width);
});

test('keeps dropdowns of a select with an icon background above later blocks', async ({ context, background }) => {
  await setMonochrome(background, false);
  const page = await open(context, 'picker.html');
  const picker = page.locator('#picker');
  await expect(picker).toHaveAttribute('data-ink-icon', 'background');
  expect(await style(picker, 'filter')).toBe('none');
  expect(await style(picker, 'background-blend-mode')).toBe('difference');
  expect(await style(picker, 'background-color')).toBe(TINT);
  const option = (await page.locator('#picker-option').boundingBox())!;
  const hit = await page.evaluate(
    ([x, y]) => document.elementFromPoint(x!, y!)?.id,
    [option.x + 20, option.y + option.height - 10],
  );
  expect(hit).toBe('picker-option');
});

test('paints a transparent control the colour beneath its background icon, so the icon can be inverted', async ({ context, background }) => {
  await setMonochrome(background, false);
  const page = await open(context, 'islands.html');
  const control = page.locator('#labelled-icon');
  await expect(control).toHaveAttribute('data-ink-icon', 'on-tint');
  expect(await style(control, 'background-color')).toBe(TINT);
  expect(await style(control, 'background-blend-mode')).toBe('difference');
  expect(await style(control, 'filter')).toBe('none');
});

test('gives modal dialogs, popovers and fullscreen media the filter the root cannot pass to them', async ({ context }) => {
  const light = await open(context, 'islands.html');
  await light.locator('#dialog').evaluate((dialog: HTMLDialogElement) => dialog.showModal());
  expect(await style(light.locator('#dialog'), 'filter')).toBe('grayscale(1)');

  const page = await open(context, 'dark.html');
  await expect(page.locator('html')).toHaveAttribute('data-ink-display', 'dark');
  await page.locator('#dialog').evaluate((dialog: HTMLDialogElement) => dialog.showModal());
  expect(await style(page.locator('#dialog'), 'filter')).toBe('grayscale(1) invert(1)');
  await page.locator('#dialog').evaluate((dialog: HTMLDialogElement) => dialog.close());
  await page.locator('#tip').evaluate((tip: HTMLElement) => tip.showPopover());
  expect(await style(page.locator('#tip'), 'filter')).toBe('grayscale(1) invert(1)');
  await page.locator('#tip').evaluate((tip: HTMLElement) => tip.hidePopover());
  await expect(page.locator('#photo')).toHaveAttribute('data-ink-media', '');
  await page.locator('#fullscreen').click();
  await expect.poll(() => page.evaluate(() => document.fullscreenElement?.id)).toBe('photo');
  expect(await style(page.locator('#photo'), 'filter')).toBe('grayscale(1)');
});

test('reads the canvas of a page that is dark through its colour scheme alone', async ({ context }) => {
  const page = await open(context, 'scheme.html');
  await expect(page.locator('html')).toHaveAttribute('data-ink-display', 'dark');
  await page.waitForTimeout(200);
  await expect(page.locator('#text')).not.toHaveAttribute('data-ink-fix');
});

test('adapts the page again when the system theme it follows changes', async ({ context, background }) => {
  await setMonochrome(background, false);
  const page = await context.newPage();
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto(`${ORIGIN}/follow-scheme.html`);
  await expect(page.locator('html')).toHaveAttribute('data-ink-display', 'dark');
  await expect(page.locator('#step')).toHaveAttribute('data-ink-fix', 'ink');
  // The full scans that loading sets off are spaced out; one still pending
  // would see the new theme by chance.
  await page.waitForTimeout(1000);
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).toHaveAttribute('data-ink-display', 'light');
  await expect(page.locator('#console')).toHaveAttribute('data-ink-paper', 'dark');
  expect(await style(page.locator('#console'), 'background-color')).toBe(TINT);
  await expect(page.locator('#step')).toHaveAttribute('data-ink-fix', 'ink');
  expect(await style(page.locator('#step'), 'color')).toBe(BLACK);
});

test('marks clickable elements under the pointer with a dotted frame', async ({ context, background }) => {
  await setMonochrome(background, false);
  const page = await open(context, 'islands.html');
  await page.locator('#menu-item').hover();
  expect(await style(page.locator('#menu-item'), 'outline')).toBe(`1px dotted ${BLACK}`);
  await page.locator('#plain').hover();
  expect(await style(page.locator('#plain'), 'outline-style')).toBe('none');
});

test('frames anchors without an href as clickable, but not named fragment targets', async ({ context, background }) => {
  await setMonochrome(background, false);
  const page = await open(context, 'islands.html');
  await page.locator('#scripted-label').hover();
  expect(await style(page.locator('#scripted-item'), 'outline')).toBe(`1px dotted ${BLACK}`);
  await page.locator('#anchor').hover();
  expect(await style(page.locator('#anchor'), 'outline-style')).toBe('none');
});

test('repaints dark hover backgrounds of clickable elements', async ({ context, background }) => {
  await setMonochrome(background, false);
  const page = await open(context, 'islands.html');
  const link = page.locator('#hover-link');
  await link.hover();
  await expect(link).toHaveAttribute('data-ink-tint', '');
  expect(await style(link, 'background-color')).toBe(TINT);
  await expect(link).toHaveAttribute('data-ink-fix', 'ink');
  await expect(page.locator('#hover-label')).toHaveAttribute('data-ink-fix', 'ink');
  await page.locator('#plain').hover();
  await expect(link).not.toHaveAttribute('data-ink-paper');
  expect(await style(link, 'background-color')).toBe('rgba(0, 0, 0, 0)');
});

test('takes back the hover background that fades out as the pointer moves to the next item', async ({ context }) => {
  const page = await open(context, 'islands.html');
  const board = page.locator('#sidebar-board');
  await board.hover();
  await expect(board).toHaveAttribute('data-ink-tint', '');
  await page.locator('#sidebar-releases').hover();
  await expect(page.locator('#sidebar-releases')).toHaveAttribute('data-ink-tint', '');
  await expect(board).not.toHaveAttribute('data-ink-tint');
  expect(await style(board, 'background-color')).toBe('rgba(0, 0, 0, 0)');
});

test('repaints the dark background a site gives the focused item, and takes it back on blur', async ({ context, background }) => {
  await setMonochrome(background, false);
  const page = await open(context, 'islands.html');
  const item = page.locator('#filter-xhh');
  await expect(page.locator('#filter-count')).not.toHaveAttribute('data-ink-fix');
  // The full scans that loading sets off are spaced out; one still pending
  // would see the focus by chance.
  await page.waitForTimeout(1000);
  await item.focus();
  await expect(item).toHaveAttribute('data-ink-tint', '');
  expect(await style(item, 'background-color')).toBe(TINT);
  await expect(page.locator('#filter-count')).toHaveAttribute('data-ink-fix', 'ink');
  expect(await style(page.locator('#filter-count'), 'color')).toBe(BLACK);
  await item.blur();
  await expect(item).not.toHaveAttribute('data-ink-tint');
  expect(await style(item, 'background-color')).toBe('rgba(0, 0, 0, 0)');
});

test('repaints a block the site darkens while the focus is inside it', async ({ context, background }) => {
  await setMonochrome(background, false);
  const page = await open(context, 'islands.html');
  const form = page.locator('#search-form');
  await expect(page.locator('#search-label')).not.toHaveAttribute('data-ink-fix');
  // The full scans that loading sets off are spaced out; one still pending
  // would see the focus by chance.
  await page.waitForTimeout(1000);
  await page.locator('#search-field').focus();
  await expect(form).toHaveAttribute('data-ink-tint', '');
  expect(await style(form, 'background-color')).toBe(TINT);
  await expect(page.locator('#search-label')).toHaveAttribute('data-ink-fix', 'ink');
  expect(await style(page.locator('#search-label'), 'color')).toBe(BLACK);
  await page.locator('#search-field').blur();
  await expect(form).not.toHaveAttribute('data-ink-tint');
});

for (const [name, id, change] of [
  ['a tab that becomes selected', '#tab', (el: HTMLElement) => el.setAttribute('aria-selected', 'true')],
  ['a button that becomes enabled', '#submit', (el: HTMLElement) => el.removeAttribute('disabled')],
] as const) {
  test(`repaints ${name}`, async ({ context, background }) => {
    await setMonochrome(background, false);
    const page = await open(context, 'islands.html');
    const el = page.locator(id);
    await expect(el).toHaveAttribute('data-ink-fix', 'ink');
    await expect(el).not.toHaveAttribute('data-ink-tint');
    // The full scans that loading sets off are spaced out; one still pending
    // would see the change by chance.
    await page.waitForTimeout(1000);
    await el.evaluate(change);
    await expect(el).toHaveAttribute('data-ink-tint', '');
    expect(await style(el, 'background-color')).toBe(TINT);
    await expect(el).toHaveAttribute('data-ink-fix', 'ink');
    expect(await style(el, 'color')).toBe(BLACK);
  });
}

test('keeps the filter the site gave an image it inverts, and what besides a drop shadow it filtered', async ({ context }) => {
  const page = await open(context, 'islands.html');
  await expect(page.locator('#whitened-logo')).toHaveAttribute('data-ink-icon', '');
  expect(await style(page.locator('#whitened-logo'), 'filter')).toBe('brightness(0) invert(1) invert(1)');
  const basic = await open(context, 'basic.html');
  await expect(basic.locator('#drop-tinted')).toHaveAttribute('data-ink-drop-shadow', '');
  expect(await style(basic.locator('#drop-tinted'), 'filter')).toBe('sepia(0.5)');
  await expect(basic.locator('#drop')).toHaveAttribute('data-ink-drop-shadow', '');
  expect(await style(basic.locator('#drop'), 'filter')).toBe('none');
});

test('leaves small photos on dark bars as they are', async ({ context }) => {
  const page = await open(context, 'islands.html');
  await expect(page.locator('#icon')).toHaveAttribute('data-ink-icon', '');
  await expect(page.locator('#avatar')).not.toHaveAttribute('data-ink-icon');
});

test('keeps elements pinned inside a modal dialog where the site put them', async ({ context }) => {
  const page = await open(context, 'islands.html');
  await page.locator('#fixed-dialog').evaluate((dialog: HTMLDialogElement) => dialog.showModal());
  await expect(page.locator('#fixed-dialog')).toHaveAttribute('data-ink-layer', 'split');
  expect(await style(page.locator('#fixed-dialog'), 'filter')).toBe('none');
  await expect(page.locator('#fixed-dialog-text')).toHaveAttribute('data-ink-layer', 'part');
  expect(await style(page.locator('#fixed-dialog-text'), 'filter')).toBe('grayscale(1)');
  expect(await page.locator('#fixed-close').boundingBox()).toMatchObject({ x: 0, y: 0 });
});

test('follows stylesheets the site removes or switches off', async ({ context }) => {
  const page = await open(context, 'islands.html');
  const themed = page.locator('#themed');
  await expect(page.locator('html')).toHaveAttribute('data-ink-display', 'light');
  await page.evaluate(() => {
    const sheet = document.createElement('style');
    sheet.id = 'theme';
    sheet.textContent = '#themed { background: #000; color: #fff; }';
    document.head.append(sheet);
  });
  await expect(themed).toHaveAttribute('data-ink-paper', 'dark');
  await page.locator('#theme').evaluate((sheet) => sheet.setAttribute('media', 'print'));
  await expect(themed).not.toHaveAttribute('data-ink-paper');
  await page.locator('#theme').evaluate((sheet) => sheet.removeAttribute('media'));
  await expect(themed).toHaveAttribute('data-ink-paper', 'dark');
  await page.locator('#theme').evaluate((sheet) => sheet.remove());
  await expect(themed).not.toHaveAttribute('data-ink-paper');
});

test('restores dark blocks that turn light later', async ({ context }) => {
  const page = await open(context, 'islands.html');
  await expect(page.locator('#icon')).toHaveAttribute('data-ink-icon', '');
  await page.locator('#header').evaluate((el: HTMLElement) => (el.style.background = '#fff'));
  await expect(page.locator('#header')).not.toHaveAttribute('data-ink-paper');
  await expect(page.locator('#icon')).not.toHaveAttribute('data-ink-icon');
});

test('keeps the page tone and the backdrop translucent when a modal opens', async ({ context }) => {
  const page = await open(context, 'modal.html');
  await page.evaluate(() => (window as unknown as { openModal(): void }).openModal());
  await expect(page.locator('#panel')).toBeVisible();
  await page.waitForTimeout(100);
  await expect(page.locator('html')).toHaveAttribute('data-ink-display', 'light');
  await expect(page.locator('#backdrop')).not.toHaveAttribute('data-ink-paper');
  expect(await style(page.locator('#backdrop'), 'background-color')).toBe('rgba(0, 0, 0, 0.5)');

  const openOnLoad = await open(context, 'modal.html#open');
  await expect(openOnLoad.locator('html')).toHaveAttribute('data-ink-display', 'light');

  const dark = await open(context, 'modal.html#dark');
  await expect(dark.locator('html')).toHaveAttribute('data-ink-display', 'dark');
  await expect(dark.locator('#backdrop')).not.toHaveAttribute('data-ink-paper');
  expect(await style(dark.locator('#backdrop'), 'background-color')).toBe('rgba(0, 0, 0, 0.5)');
});

test('keeps a backdrop translucent on a page without a doctype, where the root grows with the page', async ({ context }) => {
  const page = await open(context, 'quirks.html');
  await expect(page.locator('html')).toHaveAttribute('data-ink-display', 'light');
  await page.evaluate(() => {
    (window as unknown as { openModal(): void }).openModal();
    document.body.className = 'opened';
  });
  await page.waitForTimeout(800);
  await expect(page.locator('html')).toHaveAttribute('data-ink-display', 'light');
  await expect(page.locator('#backdrop')).not.toHaveAttribute('data-ink-paper');
});

test('paints a modal dialog split for its pinned button as on a light page, on a dark page too', async ({ context, background }) => {
  await setMonochrome(background, false);
  const page = await open(context, 'layers.html#dark');
  await expect(page.locator('html')).toHaveAttribute('data-ink-display', 'dark');
  await page.locator('#fixed-dialog').evaluate((dialog: HTMLDialogElement) => dialog.showModal());
  await expect(page.locator('#fixed-dialog')).toHaveAttribute('data-ink-layer', 'split');
  expect(await style(page.locator('#fixed-dialog'), 'filter')).toBe('none');
  await expect(page.locator('#fixed-dialog')).toHaveAttribute('data-ink-paper', 'dark');
  expect(await style(page.locator('#fixed-dialog'), 'background-color')).toBe('rgb(238, 238, 238)');
  await expect(page.locator('#fixed-dialog-text')).toHaveAttribute('data-ink-layer', 'part');
  expect(await style(page.locator('#fixed-dialog-text'), 'filter')).toBe('grayscale(1)');
  await expect(page.locator('#fixed-dialog-text')).toHaveAttribute('data-ink-fix', 'ink');
  expect(await style(page.locator('#fixed-dialog-text'), 'color')).toBe(BLACK);
});

test('gives modal dialogs inside shadow trees the filter of the top layer', async ({ context }) => {
  for (const [hash, filter] of [
    ['', 'grayscale(1)'],
    ['#dark', 'grayscale(1) invert(1)'],
  ]) {
    const page = await open(context, `layers.html${hash}`);
    await expect(page.locator('#text')).toHaveAttribute('data-ink-fix', 'ink');
    await page.locator('#component dialog').evaluate((dialog: HTMLDialogElement) => dialog.showModal());
    expect(await style(page.locator('#component dialog'), 'filter')).toBe(filter);
    const added = await page.evaluate(() => {
      const box = document.createElement('modal-box');
      document.body.append(box);
      const dialog = box.shadowRoot!.querySelector('dialog')!;
      dialog.showModal();
      return getComputedStyle(dialog).filter;
    });
    expect(added).toBe(filter);
  }
});

test('gives modal dialogs inside closed shadow trees the filter of the top layer, whenever the site sets its own sheets', async ({
  context,
}) => {
  type Sealed = HTMLElement & { open(): void; close(): void; dialogFilter: string };
  const page = await open(context, 'layers.html');
  await expect(page.locator('#text')).toHaveAttribute('data-ink-fix', 'ink');
  const sealed = page.locator('#sealed');
  expect(await sealed.evaluate((box: Sealed) => (box.open(), box.dialogFilter))).toBe('grayscale(1)');
  await sealed.evaluate((box: Sealed) => box.close());
  await page.locator('#component').evaluate((box) => {
    box.shadowRoot!.adoptedStyleSheets = [new CSSStyleSheet()];
  });
  await page.locator('#component dialog').evaluate((dialog: HTMLDialogElement) => dialog.showModal());
  expect(await style(page.locator('#component dialog'), 'filter')).toBe('grayscale(1)');
});

test('leaves a native control the site hid beneath its own hidden', async ({ context }) => {
  const page = await open(context, 'layers.html');
  await expect(page.locator('#text')).toHaveAttribute('data-ink-fix', 'ink');
  await expect(page.locator('#ghost')).not.toHaveAttribute('data-ink-fix');
  await expect(page.locator('#ghost')).not.toHaveAttribute('data-ink-opaque');
  expect(Number(await style(page.locator('#ghost'), 'opacity'))).toBeLessThan(0.01);
});

test('leaves background images that may be cut out unblended on dark pages', async ({ context }) => {
  const page = await open(context, 'layers.html#dark');
  await expect(page.locator('#text')).toHaveAttribute('data-ink-fix', 'ink');
  await expect(page.locator('#cutout')).not.toHaveAttribute('data-ink-photo');
});

test('holds no tone detection while a dark site writes the style of its body every frame', async ({ context }) => {
  const page = await open(context, 'dark.html');
  await expect(page.locator('html')).toHaveAttribute('data-ink-display', 'dark');
  await page.waitForTimeout(700);
  const stills = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        let count = 0;
        new MutationObserver((records) => (count += records.length)).observe(document.documentElement, {
          attributes: true,
          attributeFilter: ['data-ink-still'],
        });
        let frames = 0;
        const write = () => {
          document.body.style.transform = `translateY(${frames % 2}px)`;
          if (++frames < 20) requestAnimationFrame(write);
          else requestAnimationFrame(() => resolve(count));
        };
        requestAnimationFrame(write);
      }),
  );
  expect(stills).toBe(0);
});

test('adapts what lies far below without waiting for a scroll, a fixed box inside it too', async ({ context }) => {
  const page = await open(context, 'far.html');
  await expect(page.locator('#near')).toHaveAttribute('data-ink-fix', 'ink');
  await expect(page.locator('#far-text')).toHaveAttribute('data-ink-fix', 'ink');
  await expect(page.locator('#pinned')).toHaveAttribute('data-ink-fix', 'ink');
});

test('adapts what is pinned to the screen from inside a far block while the page leaves no idle time', async ({
  context,
}) => {
  const page = await open(context, 'far-busy.html');
  await expect(page.locator('#near')).toHaveAttribute('data-ink-fix', 'ink');
  await expect(page.locator('#pinned')).toHaveAttribute('data-ink-fix', 'ink');
  await expect(page.locator('#far-text')).not.toHaveAttribute('data-ink-fix');
});

const FRAME_HEIGHT = 400;
const OTHER_ORIGIN = 'http://other.test';

test('adapts what nears the view of a frame from another site before the frame shows it', async ({ context }) => {
  await context.route(`${OTHER_ORIGIN}/**`, (route) =>
    route.fulfill({ path: `e2e/fixtures${new URL(route.request().url()).pathname}` }),
  );
  const page = await open(context, 'frame-far.html');
  const frame = page.frameLocator('iframe');
  await expect(frame.locator('#near')).toHaveAttribute('data-ink-fix', 'ink');
  // The full scans that loading sets off are spaced out; one still pending
  // would find the block near by chance.
  await page.waitForTimeout(1000);
  await expect(frame.locator('#later')).not.toHaveAttribute('data-ink-fix');
  await frame.locator('html').evaluate(() => scrollTo(0, 900));
  await expect(frame.locator('#later')).toHaveAttribute('data-ink-fix', 'ink');
  expect(await frame.locator('#later').evaluate((el) => el.getBoundingClientRect().top)).toBeGreaterThan(FRAME_HEIGHT);
});

test('adapts content added far below', async ({ context }) => {
  const page = await open(context, 'far.html');
  await expect(page.locator('#far-text')).toHaveAttribute('data-ink-fix', 'ink');
  await page.evaluate(() => {
    const block = document.createElement('div');
    block.style.marginTop = '6000px';
    block.innerHTML = '<p id="added-text">added far below</p>';
    document.body.append(block);
  });
  await expect(page.locator('#added-text')).toHaveAttribute('data-ink-fix', 'ink');
  await page.locator('#added-text').evaluate((el) => {
    el.style.color = '#ccc';
  });
  await page.locator('#added-text').scrollIntoViewIfNeeded();
  await expect(page.locator('#added-text')).toHaveAttribute('data-ink-fix', 'ink');
});

test('leaves shapes a script adds to an SVG and the title of the page to the scans around them', async ({ context }) => {
  const page = await open(context, 'islands.html');
  await expect(page.locator('#title')).toHaveAttribute('data-ink-fix');
  await page.evaluate(() => {
    const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    label.id = 'added-label';
    label.setAttribute('fill', '#ccc');
    label.style.color = '#ccc';
    label.textContent = 'label';
    document.getElementById('icon')!.append(label);
    document.title = 'renamed';
  });
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => document.getElementById('added-label')!.getAttributeNames())).toEqual(['id', 'fill', 'style']);
  expect(await page.evaluate(() => document.querySelector('title')!.getAttributeNames())).toEqual([]);
});

test('adapts content added after load', async ({ context }) => {
  const page = await open(context, 'basic.html');
  await page.evaluate(() => {
    const note = document.createElement('div');
    note.id = 'added';
    note.textContent = 'added later';
    note.style.cssText = 'color: #ccc; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4)';
    document.body.prepend(note);
  });
  await expect(page.locator('#added')).toHaveAttribute('data-ink-fix', 'ink');
  await expect(page.locator('#added')).toHaveAttribute('data-ink-shadow', 'ring');
});

test('replaces blurred shadows with a ring and drops the rest', async ({ context }) => {
  const page = await open(context, 'basic.html');
  await expect(page.locator('#card')).toHaveAttribute('data-ink-shadow', 'ring');
  expect(await style(page.locator('#card'), 'box-shadow')).toBe(`${BLACK} 0px 0px 0px 1px`);
  expect(await style(page.locator('#crisp'), 'box-shadow')).toBe('rgb(204, 204, 204) 0px 0px 0px 1px');
  expect(await style(page.locator('#inset'), 'box-shadow')).toBe('none');
  expect(await style(page.locator('#glow'), 'text-shadow')).toBe('none');
  expect(await style(page.locator('#drop'), 'filter')).toBe('none');
});

for (const [name, stops, kept] of [
  ['fades from white', 'rgb(255, 255, 255) 35%, rgba(0, 0, 0, 0) 90%', true],
  ['only dims the page', 'rgba(0, 0, 0, 0.6), rgba(0, 0, 0, 0)', false],
] as const) {
  test(`${kept ? 'keeps' : 'removes'} the gradient of a layer over the page that ${name}`, async ({ context }) => {
    const page = await open(context, 'basic.html');
    await page.evaluate((colors) => {
      document.body.insertAdjacentHTML(
        'beforeend',
        `<div id="layer" style="position: fixed; left: 0; top: 0; width: calc(100% - 0.2px); height: 100%; background-image: linear-gradient(to top, ${colors})"></div>
        <p id="scanned" style="background-image: linear-gradient(red, blue)">scanned</p>`,
      );
    }, stops);
    await expect(page.locator('#scanned')).toHaveAttribute('data-ink-gradient', 'background');
    if (kept) await expect(page.locator('#layer')).not.toHaveAttribute('data-ink-gradient');
    else await expect(page.locator('#layer')).toHaveAttribute('data-ink-gradient', 'background');
  });
}

test('removes gradients and keeps the text readable', async ({ context }) => {
  const page = await open(context, 'basic.html');
  await expect(page.locator('#gradient')).toHaveAttribute('data-ink-gradient', 'background');
  expect(await style(page.locator('#gradient'), 'background-image')).toBe('none');
  await expect(page.locator('#gradient')).toHaveAttribute('data-ink-fix', 'ink');
  expect(await style(page.locator('#gradient-text'), '-webkit-text-fill-color')).toBe(
    await style(page.locator('#gradient-text'), 'color'),
  );
  expect(await style(page.locator('#photo-bg'), 'background-image')).toContain('photo.png');
});

test('stops animations while keeping their end events', async ({ context }) => {
  const page = await open(context, 'basic.html');
  expect(await style(page.locator('#spinner'), 'animation-duration')).toBe('0.001s');
  expect(await style(page.locator('#spinner'), 'animation-iteration-count')).toBe('1');
  const transitionEnded = await page.evaluate(
    () =>
      new Promise<boolean>((resolve) => {
        const fade = document.querySelector('#fade')!;
        fade.addEventListener('transitionend', () => resolve(true));
        setTimeout(() => resolve(false), 2000);
        fade.classList.add('hidden');
      }),
  );
  expect(transitionEnded).toBe(true);
  expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true);
  expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: no-preference)').matches)).toBe(false);
});

test('finishes the transitions of the site at once and starts none on elements it never animated', async ({ context }) => {
  const page = await open(context, 'basic.html');
  await expect(page.locator('html')).toHaveAttribute('data-ink-display', 'light');
  const runs = await page.evaluate(
    () =>
      new Promise<string[]>((resolve) => {
        const seen: string[] = [];
        document.addEventListener('transitionrun', (event) => seen.push((event.target as Element).id));
        document.getElementById('still')!.style.color = '#333';
        document.getElementById('fade')!.classList.add('hidden');
        requestAnimationFrame(() => requestAnimationFrame(() => resolve(seen)));
      }),
  );
  expect(runs).toEqual(['fade']);
  expect(await style(page.locator('#fade'), 'opacity')).toBe('0');
});

test('starts none of the transitions of the site when it scans the page again', async ({ context }) => {
  const page = await open(context, 'basic.html');
  await expect(page.locator('html')).toHaveAttribute('data-ink-display', 'light');
  await page.evaluate(() => {
    const list = document.createElement('ul');
    list.innerHTML = Array.from(
      { length: 40 },
      (_, i) => `<li class="moving" style="background: #ddd; color: #999; transition: background-color 1s, color 1s">item ${i}</li>`,
    ).join('');
    document.body.prepend(list);
  });
  await expect(page.locator('.moving').first()).toHaveAttribute('data-ink-tint', '');
  await page.waitForTimeout(1000);
  const runs = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        let count = 0;
        document.addEventListener('transitionrun', () => count++);
        document.head.append(Object.assign(document.createElement('style'), { textContent: '.unused {}' }));
        setTimeout(() => resolve(count), 1000);
      }),
  );
  expect(runs).toBe(0);
  await expect(page.locator('.moving').first()).toHaveAttribute('data-ink-tint', '');
  await expect(page.locator('.moving').first()).toHaveAttribute('data-ink-fix', 'ink');
});

for (const duration of ['250ms', '0s']) {
  test(`fixes the text of a tooltip that turns visible through its inline style, fade ${duration}`, async ({ context }) => {
    const page = await open(context, 'basic.html');
    await expect(page.locator('html')).toHaveAttribute('data-ink-display', 'light');
    await page.evaluate(() => {
      const portal = document.createElement('div');
      portal.innerHTML = `<div id="tooltip" style="position: absolute; left: 0; top: 0; padding: 8px; background: #1e1e1e; opacity: 0; transition-property: opacity">
        <span id="tooltip-title" style="color: #fff">You reacted with :+1:</span>
        <span id="tooltip-hint" style="color: rgba(255, 255, 255, 0.64)">(click to remove)</span></div>`;
      document.body.append(portal);
    });
    await expect(page.locator('#tooltip')).toHaveAttribute('data-ink-tint', '');
    await page.waitForTimeout(600);
    await expect(page.locator('#tooltip-title')).not.toHaveAttribute('data-ink-fix');
    await page.locator('#tooltip').evaluate((tooltip: HTMLElement, value) => {
      tooltip.style.removeProperty('opacity');
      tooltip.style.transitionDuration = value;
    }, duration);
    for (const id of ['#tooltip-title', '#tooltip-hint']) {
      await expect(page.locator(id)).toHaveAttribute('data-ink-fix', 'ink');
      expect(await style(page.locator(id), 'color')).toBe(BLACK);
    }
  });
}

test('keeps the fix of pale text whose colour has a transition through later scans', async ({ context }) => {
  const page = await open(context, 'basic.html');
  await expect(page.locator('html')).toHaveAttribute('data-ink-display', 'light');
  await page.evaluate(() => {
    const button = document.createElement('button');
    button.id = 'fading-button';
    button.textContent = 'View file';
    button.style.cssText = 'color: #aaa; background: #fff; border: 1px solid #ddd; transition: color 100ms';
    document.body.prepend(button);
  });
  const button = page.locator('#fading-button');
  await expect(button).toHaveAttribute('data-ink-fix', 'ink');
  await page.evaluate(() => document.head.append(document.createElement('style')));
  await page.waitForTimeout(800);
  await expect(button).toHaveAttribute('data-ink-fix', 'ink');
  expect(await style(button, 'color')).toBe(BLACK);
});

test('pauses autoplaying video', async ({ context }) => {
  const page = await open(context, 'basic.html');
  await expect.poll(() => page.evaluate(() => (window as unknown as { videoStarted?: boolean }).videoStarted)).toBe(true);
  expect(await page.locator('#auto').evaluate((video: HTMLVideoElement) => video.paused)).toBe(true);
});

test('keeps an autoplay video playing once the user starts it', async ({ context }) => {
  const page = await open(context, 'basic.html');
  await expect.poll(() => page.evaluate(() => (window as unknown as { videoStarted?: boolean }).videoStarted)).toBe(true);
  await page.locator('#play-auto').click();
  await expect.poll(() => page.locator('#auto').evaluate((video: HTMLVideoElement) => video.paused)).toBe(false);
  await page.locator('#auto').evaluate((video) => video.classList.add('is-playing'));
  await page.waitForTimeout(300);
  expect(await page.locator('#auto').evaluate((video: HTMLVideoElement) => video.paused)).toBe(false);
});

test('does not take paging keys or events the page sends itself for the user starting a video', async ({ context }) => {
  const page = await open(context, 'basic.html');
  await expect.poll(() => page.evaluate(() => (window as unknown as { videoStarted?: boolean }).videoStarted)).toBe(true);
  await page.keyboard.press('j');
  await page.evaluate(() => {
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    void (document.getElementById('auto') as HTMLVideoElement).play();
  });
  await page.waitForTimeout(200);
  expect(await page.locator('#auto').evaluate((video: HTMLVideoElement) => video.paused)).toBe(true);
});

test('lets the user start a video', async ({ context }) => {
  const page = await open(context, 'basic.html');
  await page.locator('#play-manual').click();
  await expect.poll(() => page.locator('#manual').evaluate((video: HTMLVideoElement) => video.paused)).toBe(false);
  await page.waitForTimeout(200);
  expect(await page.locator('#manual').evaluate((video: HTMLVideoElement) => video.paused)).toBe(false);
});

test('keeps playing videos once the user has started one', async ({ context }) => {
  const page = await open(context, 'basic.html');
  await page.locator('#play-manual').click();
  await expect.poll(() => page.locator('#manual').evaluate((video: HTMLVideoElement) => video.paused)).toBe(false);
  await page.locator('#manual').evaluate((video: HTMLVideoElement) => video.pause());
  await page.waitForTimeout(5500);
  await page.locator('#manual').evaluate((video: HTMLVideoElement) => video.play());
  await page.waitForTimeout(200);
  expect(await page.locator('#manual').evaluate((video: HTMLVideoElement) => video.paused)).toBe(false);
});

test('inverts dark pages but keeps photos and icons readable', async ({ context, background }) => {
  await setMonochrome(background, false);
  const page = await open(context, 'dark.html');
  await expect(page.locator('html')).toHaveAttribute('data-ink-display', 'dark');
  expect(await style(page.locator('html'), 'filter')).toBe('grayscale(1) invert(1)');
  await expect(page.locator('#photo')).toHaveAttribute('data-ink-media', '');
  expect(await style(page.locator('#photo'), 'filter')).toBe('invert(1)');
  await expect(page.locator('#icon')).not.toHaveAttribute('data-ink-media');
  await expect(page.locator('#dim')).toHaveAttribute('data-ink-fix', 'ink');
  expect(await style(page.locator('#dim'), 'color')).toBe(WHITE);
  await expect(page.locator('#readable')).not.toHaveAttribute('data-ink-fix');
  await expect(page.locator('body')).toHaveAttribute('data-ink-paper', '');
  expect(await style(page.locator('body'), 'background-color')).toBe(BLACK);
  await expect(page.locator('#log')).toHaveAttribute('data-ink-paper', 'dark');
  expect(await style(page.locator('#log'), 'background-color')).toBe('rgb(17, 17, 17)');
  await expect(page.locator('#hero')).not.toHaveAttribute('data-ink-media');
  await expect(page.locator('#hero')).not.toHaveAttribute('data-ink-photo');
  await expect(page.locator('#banner')).toHaveAttribute('data-ink-photo', '');
  expect(await style(page.locator('#banner'), 'background-blend-mode')).toBe('difference');
  expect(await style(page.locator('#banner'), 'background-color')).toBe('rgb(255, 255, 255)');
  expect(await style(page.locator('#banner'), 'filter')).toBe('none');
  await expect(page.locator('#cover')).toHaveAttribute('data-ink-media', '');
  await expect(page.locator('#cover')).not.toHaveAttribute('data-ink-photo');

  await expect(page.locator('#lazy')).not.toHaveAttribute('data-ink-media');
  await page.locator('#lazy').evaluate((img: HTMLImageElement) => (img.src = 'photo.png'));
  await expect(page.locator('#lazy')).toHaveAttribute('data-ink-media', '');
});

test('follows the page when it switches between light and dark themes', async ({ context }) => {
  const page = await open(context, 'theme.html');
  await expect(page.locator('html')).toHaveAttribute('data-ink-display', 'light');
  await page.locator('body').evaluate((body) => body.classList.add('dark'));
  await expect(page.locator('html')).toHaveAttribute('data-ink-display', 'dark');
  await page.locator('body').evaluate((body) => body.classList.remove('dark'));
  await expect(page.locator('html')).toHaveAttribute('data-ink-display', 'light');
  await page.locator('html').evaluate((html) => html.setAttribute('data-theme', 'dark'));
  await expect(page.locator('html')).toHaveAttribute('data-ink-display', 'dark');
});

test('follows a theme switch whose page background fades', async ({ context }) => {
  const page = await open(context, 'theme.html');
  await expect(page.locator('html')).toHaveAttribute('data-ink-display', 'light');
  await page.evaluate(() => {
    const fade = document.createElement('style');
    fade.textContent = 'body { transition: background-color 300ms, color 300ms; }';
    document.head.append(fade);
  });
  await page.waitForTimeout(1000);
  await page.locator('body').evaluate((body) => body.classList.add('dark'));
  await expect(page.locator('html')).toHaveAttribute('data-ink-display', 'dark');
  await page.waitForTimeout(1000);
  await page.locator('body').evaluate((body) => body.classList.remove('dark'));
  await expect(page.locator('html')).toHaveAttribute('data-ink-display', 'light');
});

test('follows a theme set through custom properties in the inline style of html', async ({ context }) => {
  const page = await open(context, 'theme.html');
  await page.evaluate(() => {
    const themed = document.createElement('style');
    themed.textContent = 'body { background: var(--page-bg, #fafafa); }';
    document.head.append(themed);
  });
  await page.waitForTimeout(1000);
  await expect(page.locator('html')).toHaveAttribute('data-ink-display', 'light');
  await page.evaluate(() => document.documentElement.style.setProperty('--page-bg', '#222'));
  await expect(page.locator('html')).toHaveAttribute('data-ink-display', 'dark');
});

test('does not rescan the whole page while a site writes its scroll position into html on every frame', async ({ context }) => {
  const page = await open(context, 'islands.html');
  await expect(page.locator('#header')).toHaveAttribute('data-ink-paper', 'dark');
  await page.waitForTimeout(1000);
  const rescans = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        let count = 0;
        const header = document.getElementById('header')!;
        new MutationObserver((records) => (count += records.length)).observe(header, { attributes: true });
        let frame = 0;
        const tick = () => {
          document.documentElement.style.setProperty('--scroll', String(frame));
          if (++frame < 60) requestAnimationFrame(tick);
          else resolve(count);
        };
        requestAnimationFrame(tick);
      }),
  );
  expect(rescans).toBe(0);
});

test('adapts frames', async ({ context }) => {
  const page = await open(context, 'frame.html');
  const frame = page.frameLocator('iframe');
  await expect(frame.locator('html')).toHaveAttribute('data-ink-display', 'light');
  await expect(frame.locator('#low')).toHaveAttribute('data-ink-fix', 'ink');
});

test('turns off and on live without leaving traces', async ({ background, context }) => {
  const page = await open(context, 'basic.html');
  await expect(page.locator('#low')).toHaveAttribute('data-ink-fix', 'ink');
  await expect(page.locator('#card')).toHaveAttribute('data-ink-shadow', 'ring');

  await setEnabled(background, false);
  await expect(page.locator('html')).not.toHaveAttribute('data-ink-display');
  await expect(page.locator('[data-ink-fix], [data-ink-shadow], [data-ink-gradient], [data-ink-drop-shadow], [data-ink-media], [data-ink-paper], [data-ink-tint], [data-ink-icon], [data-ink-hover], [data-ink-link], [data-ink-frame]')).toHaveCount(0);
  expect(await style(page.locator('html'), 'filter')).toBe('none');
  expect(await style(page.locator('#card'), 'box-shadow')).toBe(CARD_SHADOW);
  expect(await style(page.locator('#low'), 'color')).toBe('rgb(187, 187, 187)');
  expect(await style(page.locator('#spinner'), 'animation-duration')).toBe('1s');
  expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(false);

  const fresh = await open(context, 'basic.html');
  await expect(fresh.locator('html')).not.toHaveAttribute('data-ink-display');
  expect(await style(fresh.locator('html'), 'filter')).toBe('none');

  await setEnabled(background, true);
  await expect(page.locator('html')).toHaveAttribute('data-ink-display', 'light');
  await expect(page.locator('#low')).toHaveAttribute('data-ink-fix', 'ink');
  await expect(fresh.locator('#card')).toHaveAttribute('data-ink-shadow', 'ring');
  expect(await style(fresh.locator('#card'), 'box-shadow')).toBe(`${BLACK} 0px 0px 0px 1px`);
});

test.describe('without the browser theme, which evicts the back/forward cache when it switches', () => {
  test.use({ withTheme: false });

  test('brings pages restored from the back/forward cache in line with the toggle', async ({ background, context }) => {
    const page = await open(context, 'theme.html');
    await expect(page.locator('html')).toHaveAttribute('data-ink-display', 'light');
    await page.evaluate(() => ((window as unknown as { cached: boolean }).cached = true));
    await page.goto(`${ORIGIN}/tinted.html`);
    await setEnabled(background, false);
    await expect(page.locator('html')).not.toHaveAttribute('data-ink-display');
    await page.goBack({ waitUntil: 'commit' });
    expect(await page.evaluate(() => (window as unknown as { cached?: boolean }).cached)).toBe(true);
    await expect(page.locator('html')).not.toHaveAttribute('data-ink-display');

    await page.goForward({ waitUntil: 'commit' });
    await setEnabled(background, true);
    await expect(page.locator('html')).toHaveAttribute('data-ink-display', 'light');
    await page.goBack({ waitUntil: 'commit' });
    expect(await page.evaluate(() => (window as unknown as { cached?: boolean }).cached)).toBe(true);
    await expect(page.locator('html')).toHaveAttribute('data-ink-display', 'light');
    expect(await style(page.locator('html'), 'filter')).toBe('grayscale(1)');
  });
});

test('keeps toggling open tabs while another tab is held by an alert', async ({ background, context }) => {
  const page = await open(context, 'basic.html');
  const held = await open(context, 'basic.html');
  const shown = new Promise<Dialog>((resolve) => held.once('dialog', resolve));
  void held.evaluate(() => alert('held')).catch(() => {});
  const dialog = await shown;

  await setEnabled(background, false);
  await expect(page.locator('html')).not.toHaveAttribute('data-ink-display');
  await setEnabled(background, true);
  await expect(page.locator('html')).toHaveAttribute('data-ink-display', 'light');
  await setEnabled(background, false);
  await expect(page.locator('html')).not.toHaveAttribute('data-ink-display');

  await dialog.dismiss();
  await expect(held.locator('html')).not.toHaveAttribute('data-ink-display');
});

test('turns the adaptation off in open tabs even when the browser theme cannot be switched', async ({ background, context }) => {
  const page = await open(context, 'basic.html');
  await expect(page.locator('html')).toHaveAttribute('data-ink-display', 'light');
  await background.evaluate(() => {
    const { chrome } = globalThis as unknown as { chrome: { management: { getAll(): Promise<unknown> } } };
    chrome.management.getAll = () => Promise.reject(new Error('theme unavailable'));
  });
  await setEnabled(background, false);
  await expect(page.locator('html')).not.toHaveAttribute('data-ink-display');
});

test('switches the browser theme together with the adaptation', async ({ background }) => {
  await expect.poll(() => isThemeEnabled(background)).toBe(true);
  await setEnabled(background, false);
  await expect.poll(() => isThemeEnabled(background)).toBe(false);
  await setEnabled(background, true);
  await expect.poll(() => isThemeEnabled(background)).toBe(true);
});

test('repaints the background a site draws beneath a button with a pseudo-element', async ({ context, background }) => {
  await setMonochrome(background, false);
  const page = await open(context, 'backdrop.html');
  const button = page.locator('#primary');
  await expect(button).toHaveAttribute('data-ink-tint', '');
  await expect(button).toHaveAttribute('data-ink-fix', 'ink');
  expect(await button.evaluate((el) => getComputedStyle(el, '::before').backgroundColor)).toBe(TINT);
  expect(await style(button, 'background-color')).toBe('rgba(0, 0, 0, 0)');
  await expect(page.locator('#overlay-badge')).not.toHaveAttribute('data-ink-tint');
});

test('leaves the browser theme the user changed while the adaptation is on when the background starts again', async ({
  background,
  context,
}) => {
  await expect.poll(() => isThemeEnabled(background)).toBe(true);
  await background.evaluate(async () => {
    const { management } = (globalThis as unknown as { chrome: { management: Management } }).chrome;
    const theme = (await management.getAll()).find(({ type }) => type === 'theme')!;
    await management.setEnabled(theme.id, false);
  });
  const browser = await context.browser()!.newBrowserCDPSession();
  const { targetInfos } = await browser.send('Target.getTargets');
  await browser.send('Target.closeTarget', { targetId: targetInfos.find(({ type }) => type === 'service_worker')!.targetId });
  // A page of the extension stays usable while its worker is stopped, and its
  // message starts the worker again.
  const settings = await context.newPage();
  await settings.goto(`chrome-extension://${new URL(background.url()).host}/options.html`);
  await settings.evaluate(() =>
    (globalThis as unknown as { chrome: { runtime: { sendMessage(message: object): Promise<unknown> } } }).chrome.runtime
      .sendMessage({ type: 'wake' })
      .catch(() => {}),
  );
  await settings.waitForTimeout(1000);
  const themeEnabled = await settings.evaluate(async () => {
    const { management } = (globalThis as unknown as { chrome: { management: Management } }).chrome;
    return (await management.getAll()).find(({ type }) => type === 'theme')?.enabled;
  });
  expect(themeEnabled).toBe(false);
});

interface Management {
  getAll(): Promise<{ id: string; type: string; enabled: boolean }[]>;
  setEnabled(id: string, enabled: boolean): Promise<void>;
}
