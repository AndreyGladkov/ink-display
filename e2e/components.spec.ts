import { expect, type Page } from '@playwright/test';
import { open, setEnabled, setMonochrome, style, test } from './extension';

const BLACK = 'rgb(0, 0, 0)';
const WHITE = 'rgb(255, 255, 255)';
const TINT = 'rgb(238, 238, 238)';
const PILL = 'rgb(229, 235, 238)';
const SOLID = `1px solid ${BLACK}`;

type Component = HTMLElement & { look(id: string, property: string): string };

function look(page: Page, component: string, id: string, property: string): Promise<string> {
  return page.locator(component).evaluate((el: Component, [inner, name]) => el.look(inner!, name!), [id, property]);
}

test('gives the buttons inside components the look of those outside', async ({ context, background }) => {
  await setMonochrome(background, true);
  const page = await open(context, 'components.html');
  for (const id of ['repost', 'vote', 'comments', 'share']) {
    const button = page.locator(`#post #${id}`);
    await expect(button).toHaveAttribute('data-ink-frame', 'solid');
    expect(await style(button, 'background-color')).toBe(WHITE);
    expect(await style(button, 'outline')).toBe(SOLID);
  }
  for (const id of ['repost', 'up', 'score', 'comments', 'share']) {
    expect(await style(page.locator(`#post #${id}`), 'color')).toBe(BLACK);
  }
});

test('frames a block and the buttons painted like it as one control', async ({ context, background }) => {
  await setMonochrome(background, true);
  const page = await open(context, 'components.html');
  await expect(page.locator('#post #vote')).toHaveAttribute('data-ink-frame', 'solid');
  for (const id of ['up', 'down']) {
    const arrow = page.locator(`#post #${id}`);
    await expect(arrow).toHaveAttribute('data-ink-paper', '');
    await expect(arrow).not.toHaveAttribute('data-ink-frame');
    expect(await style(arrow, 'background-color')).toBe(WHITE);
  }
});

test('adapts closed components', async ({ context, background }) => {
  await setMonochrome(background, true);
  const page = await open(context, 'components.html');
  await expect.poll(() => look(page, '#closed', 'sealed', 'outline')).toBe(SOLID);
  expect(await look(page, '#closed', 'sealed', 'background-color')).toBe(WHITE);
});

test('reads the content of a component on the surface of the slot it is shown in', async ({ context }) => {
  const page = await open(context, 'components.html');
  await expect(page.locator('#labelled slot')).toHaveAttribute('data-ink-fix', 'ink');
  expect(await style(page.locator('#labelled slot'), 'color')).toBe(BLACK);
  await expect.poll(() => style(page.locator('#wrapped-label'), 'color')).toBe(BLACK);
});

test('adapts what is added and changed inside components', async ({ context, background }) => {
  await setMonochrome(background, true);
  const page = await open(context, 'components.html');
  const vote = page.locator('#post #vote');
  await expect(vote).toHaveAttribute('data-ink-frame', 'solid');
  await vote.evaluate((el) => el.insertAdjacentHTML('afterend', '<button class="pill" id="award">award</button>'));
  await expect(page.locator('#post #award')).toHaveAttribute('data-ink-frame', 'solid');
  const muted = page.locator('#post #muted');
  await expect(muted).toHaveAttribute('data-ink-fix', 'ink');
  await muted.evaluate((el) => el.classList.add('strong'));
  await page.waitForTimeout(600);
  await expect(muted).toHaveAttribute('data-ink-fix', 'ink');
  expect(await style(muted, 'color')).toBe(BLACK);
});

test('restyles a component alone when a style is added inside it', async ({ context, background }) => {
  await setMonochrome(background, true);
  const page = await open(context, 'components.html');
  await expect(page.locator('#post #share')).toHaveAttribute('data-ink-frame', 'solid');
  await page.locator('#post').evaluate((post) => {
    const sheet = document.createElement('style');
    sheet.textContent = '#muted { background: rgb(200, 220, 240) }';
    post.shadowRoot!.append(sheet);
  });
  await expect(page.locator('#post #muted')).toHaveAttribute('data-ink-frame', 'dotted');
});

test('adapts components defined after the page has loaded', async ({ context, background }) => {
  await setMonochrome(background, true);
  const page = await open(context, 'components.html');
  await expect(page.locator('#post #share')).toHaveAttribute('data-ink-frame', 'solid');
  await page.waitForTimeout(1000);
  await page.evaluate('defineLate()');
  await expect(page.locator('#upgraded #late')).toHaveAttribute('data-ink-frame', 'solid');
});

test('waits anew for a component added long after others that are never defined', async ({ context, background }) => {
  await setMonochrome(background, true);
  const page = await open(context, 'components.html');
  await expect(page.locator('#post #share')).toHaveAttribute('data-ink-frame', 'solid');
  await page.evaluate(() => document.body.prepend(document.createElement('never-defined')));
  await page.waitForTimeout(7000);
  await page.evaluate(() => document.body.insertAdjacentHTML('afterbegin', '<late-button id="recent"></late-button>'));
  await page.waitForTimeout(50);
  await page.evaluate('defineLate()');
  await expect(page.locator('#recent #late')).toHaveAttribute('data-ink-frame', 'solid', { timeout: 1500 });
});

test('marks the button under the pointer as it moves within a component', async ({ context, background }) => {
  await setMonochrome(background, true);
  const page = await open(context, 'components.html');
  await expect(page.locator('#post #share')).toHaveAttribute('data-ink-frame', 'solid');
  await page.locator('#post #up').hover();
  await expect(page.locator('#post #up')).toHaveAttribute('data-ink-hover', '');
  await page.locator('#post #down').hover();
  await expect(page.locator('#post #down')).toHaveAttribute('data-ink-hover', '');
  await expect(page.locator('#post #up')).not.toHaveAttribute('data-ink-hover');
});

test('adapts components far down the page', async ({ context, background }) => {
  await setMonochrome(background, true);
  const page = await open(context, 'components.html');
  await expect(page.locator('#far #vote')).toHaveAttribute('data-ink-frame', 'solid');
});

test('scans what lies far down the page once, and again only as it nears after the styles change', async ({ context, background }) => {
  await setMonochrome(background, true);
  const page = await open(context, 'components.html');
  const vote = page.locator('#far #vote');
  await expect(vote).toHaveAttribute('data-ink-frame', 'solid');
  await page.waitForTimeout(1000);
  await page.evaluate(() => {
    const far = document.querySelector('#far')!;
    const seen: string[] = [];
    (window as unknown as { scans: string[] }).scans = seen;
    new MutationObserver((records) => seen.push(...records.map(({ attributeName }) => attributeName!))).observe(far.shadowRoot!, {
      attributes: true,
      subtree: true,
    });
    document.head.insertAdjacentHTML('beforeend', '<style>#far { background: rgb(200, 220, 240) }</style>');
  });
  await expect(page.locator('#post #vote')).toHaveAttribute('data-ink-frame', 'solid');
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => (window as unknown as { scans: string[] }).scans)).toEqual([]);
  await page.locator('#far').scrollIntoViewIfNeeded();
  await expect(page.locator('#far')).toHaveAttribute('data-ink-tint', '');
  await expect.poll(() => style(page.locator('#far'), 'background-color')).toBe(WHITE);
});

test('follows the mode, the theme and the toggle inside components', async ({ context, background }) => {
  await setMonochrome(background, false);
  const page = await open(context, 'components.html');
  const comments = page.locator('#post #comments');
  await expect(comments).toHaveAttribute('data-ink-tint', '');
  expect(await style(comments, 'background-color')).toBe(TINT);
  expect(await style(comments, 'outline-style')).toBe('none');
  await setMonochrome(background, true);
  await expect.poll(() => style(comments, 'background-color')).toBe(WHITE);
  expect(await style(comments, 'outline')).toBe(SOLID);
  await page.evaluate(() => (document.body.className = 'dark'));
  await expect(page.locator('html')).toHaveAttribute('data-ink-display', 'dark');
  await expect.poll(() => style(comments, 'background-color')).toBe(BLACK);
  await expect.poll(() => style(comments, 'color')).toBe(WHITE);
  await setEnabled(background, false);
  await expect(page.locator('html')).not.toHaveAttribute('data-ink-display');
  expect(await style(comments, 'background-color')).toBe(PILL);
  expect(await look(page, '#closed', 'sealed', 'background-color')).toBe(PILL);
  const marked = await page.locator('#post').evaluate(
    (post) => [...post.shadowRoot!.querySelectorAll('*')].filter((el) => el.getAttributeNames().some((name) => name.startsWith('data-ink'))).length,
  );
  expect(marked).toBe(0);
});
