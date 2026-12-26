import { expect, type Page } from '@playwright/test';
import { open, setEnabled, setVimNavigation, test } from './extension';

type SearchWindow = Window & { siteKeys: string[] };

async function openSearch(page: Page): Promise<void> {
  const field = page.locator('ink-display-search input');
  await expect
    .poll(async () => {
      if ((await field.count()) === 0) await page.keyboard.press('Slash');
      return field.count();
    })
    .toBe(1);
  await expect(field).toBeFocused();
}

async function search(page: Page, query: string): Promise<void> {
  await openSearch(page);
  await page.keyboard.type(query);
  await page.keyboard.press('Enter');
}

function currentMatch(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const range = [...(CSS.highlights.get('ink-display-search-current') ?? [])][0] as Range | undefined;
    return range ? `${range.startContainer.parentElement!.id}:${range.toString()}` : null;
  });
}

function isInView(page: Page, id: string): Promise<boolean> {
  return page.evaluate((target) => {
    const rect = document.getElementById(target)!.getBoundingClientRect();
    return rect.top >= 0 && rect.bottom <= innerHeight;
  }, id);
}

test('finds text typed after a slash and highlights every shown match', async ({ background, context }) => {
  await setVimNavigation(background, true);
  const page = await open(context, 'search.html');
  await search(page, 'needle');
  await expect(page.locator('ink-display-search')).toHaveCount(0);
  expect(await currentMatch(page)).toBe('first:Needle');
  expect(await page.evaluate(() => CSS.highlights.get('ink-display-search')?.size)).toBe(3);
  expect(await page.evaluate(() => (window as unknown as SearchWindow).siteKeys)).toEqual([]);
});

test('jumps instantly to the next match with n and back with shift+n, wrapping around', async ({ background, context }) => {
  await setVimNavigation(background, true);
  await setEnabled(background, false);
  const page = await open(context, 'search.html');
  await search(page, 'needle');
  await page.keyboard.press('n');
  expect(await currentMatch(page)).toBe('second:needle');
  expect(await isInView(page, 'second')).toBe(true);
  await page.keyboard.press('n');
  expect(await currentMatch(page)).toBe('third:needle');
  expect(await isInView(page, 'third')).toBe(true);
  await page.keyboard.press('n');
  expect(await currentMatch(page)).toBe('first:Needle');
  await page.keyboard.press('Shift+N');
  expect(await currentMatch(page)).toBe('third:needle');
  expect(await isInView(page, 'third')).toBe(true);
});

test('starts from the screen the reader is on and repeats the last query on an empty search', async ({ background, context }) => {
  await setVimNavigation(background, true);
  const page = await open(context, 'search.html');
  await search(page, 'needle');
  await page.keyboard.press('Escape');
  expect(await currentMatch(page)).toBeNull();
  await page.evaluate(() => document.getElementById('second')!.scrollIntoView({ block: 'start', behavior: 'instant' }));
  await search(page, '');
  expect(await currentMatch(page)).toBe('second:needle');
});

test('matches case only when the query has capitals', async ({ background, context }) => {
  await setVimNavigation(background, true);
  const page = await open(context, 'search.html');
  await search(page, 'Needle');
  expect(await page.evaluate(() => CSS.highlights.get('ink-display-search')?.size)).toBe(1);
});

test('keeps the search open and says so when nothing matches', async ({ background, context }) => {
  await setVimNavigation(background, true);
  const page = await open(context, 'search.html');
  await search(page, 'haystack');
  await expect(page.locator('ink-display-search output')).not.toBeEmpty();
  await page.keyboard.press('Escape');
  await expect(page.locator('ink-display-search')).toHaveCount(0);
  expect(await currentMatch(page)).toBeNull();
});

test('leaves slash and n to fields and to the page while vim navigation is off', async ({ background, context }) => {
  const page = await open(context, 'search.html');
  await page.keyboard.press('Slash');
  await expect(page.locator('ink-display-search')).toHaveCount(0);
  await setVimNavigation(background, true);
  await page.locator('#field').click();
  await page.keyboard.type('/n');
  await expect(page.locator('#field')).toHaveValue('/n');
  await expect(page.locator('ink-display-search')).toHaveCount(0);
});

function currentMatchInView(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const range = [...(CSS.highlights.get('ink-display-search-current') ?? [])][0] as Range;
    const rect = range.getBoundingClientRect();
    return rect.top >= 0 && rect.bottom <= innerHeight;
  });
}

test('brings the match itself into view inside a block taller than the screen', async ({ background, context }) => {
  await setVimNavigation(background, true);
  const page = await open(context, 'plain-text.html');
  await search(page, 'target');
  expect(await currentMatchInView(page)).toBe(true);
  await page.keyboard.press('n');
  expect(await currentMatchInView(page)).toBe(true);
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0);
});

test('shows the current match apart on a dark page, which the adaptation inverts', async ({ background, context }) => {
  await setVimNavigation(background, true);
  const page = await open(context, 'dark.html');
  await expect(page.locator('html')).toHaveAttribute('data-ink-display', 'dark');
  await search(page, 'text');
  const highlight = (name: string) =>
    page.locator('#readable').evaluate((el, pseudo) => getComputedStyle(el, pseudo).backgroundColor, `::highlight(${name})`);
  expect(await highlight('ink-display-search-current')).toBe('rgb(255, 255, 255)');
  expect(await highlight('ink-display-search')).toBe('rgb(51, 51, 51)');
});

test('finds phrases that inline elements and non-breaking spaces split', async ({ background, context }) => {
  await setVimNavigation(background, true);
  const page = await open(context, 'search.html');
  await search(page, 'the docs first');
  expect(await currentMatch(page)).toBe('split:the docs first');
  await search(page, 'new york');
  expect(await currentMatch(page)).toBe('split:New\u00a0York');
});

test('highlights the matches around the current one of a query found very many times', async ({ background, context }) => {
  await setVimNavigation(background, true);
  const page = await open(context, 'search.html');
  await page.evaluate(() => {
    const pre = document.createElement('pre');
    pre.textContent = 'q '.repeat(150_000);
    document.body.append(pre);
  });
  await search(page, 'q');
  await expect(page.locator('ink-display-search')).toHaveCount(0);
  expect(await currentMatch(page)).toBe(':q');
  expect(await page.evaluate(() => CSS.highlights.get('ink-display-search')?.size)).toBe(1001);
});

test('skips text the page keeps invisible', async ({ background, context }) => {
  await setVimNavigation(background, true);
  const page = await open(context, 'search.html');
  await page.evaluate(() => {
    document.body.insertAdjacentHTML(
      'afterbegin',
      '<nav><div style="visibility: hidden">zebracorn</div><div style="opacity: 0">zebracorn</div></nav>',
    );
  });
  await search(page, 'zebracorn');
  await expect(page.locator('ink-display-search output')).not.toBeEmpty();
  expect(await currentMatch(page)).toBeNull();
});

test('keeps the search bar at the bottom whatever the page sets for popovers', async ({ background, context }) => {
  await setVimNavigation(background, true);
  const page = await open(context, 'search.html');
  await page.addStyleTag({ content: '[popover] { inset: unset; margin: 0; transform: translate(40px, 40px); }' });
  await openSearch(page);
  const box = (await page.locator('ink-display-search').boundingBox())!;
  expect(box.x).toBe(0);
  expect(box.y + box.height).toBe(await page.evaluate(() => innerHeight));
});

test('searches while a modal dialog is open', async ({ background, context }) => {
  await setVimNavigation(background, true);
  const page = await open(context, 'search.html');
  await page.evaluate(() => {
    const dialog = document.createElement('dialog');
    dialog.innerHTML = '<p id="modal-text">needle in the modal</p><button>ok</button>';
    document.body.append(dialog);
    dialog.showModal();
  });
  await openSearch(page);
  await page.keyboard.type('needle in the modal');
  await expect(page.locator('ink-display-search input')).toHaveValue('needle in the modal');
  await page.keyboard.press('Enter');
  expect(await currentMatch(page)).toBe('modal-text:needle in the modal');
});
