import { expect, type Page } from '@playwright/test';
import { open, setMonochrome, style, test } from './extension';

const WHITE = 'rgb(255, 255, 255)';
const PLATE = 'background: rgba(8, 8, 8, 0.75); color: #fff';
const BLANK = '<path fill="none" d="M0 0h24v24H0z"/>';
const GLYPH = '<path fill="#fff" d="M4 4h16v16H4z"/>';
const PICTURE = 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22400%22 height=%22200%22/%3E';

function icon(id: string, shapes: string, attributes = ''): string {
  return `<svg id="${id}" width="24" height="24" viewBox="0 0 24 24" ${attributes}>${shapes}</svg>`;
}

function grayButton(content: string, attributes = ''): string {
  return `<button ${attributes} style="border: 0; background: #888">${content}</button>`;
}

async function insert(page: Page, html: string): Promise<void> {
  await page.evaluate((content) => {
    document.body.insertAdjacentHTML('afterbegin', `${content}<p id="scanned" style="background: #ddd">scanned</p>`);
  }, html);
  await expect(page.locator('#scanned')).toHaveAttribute('data-ink-paper');
}

function shownFill(page: Page, id: string): Promise<string> {
  return page.locator(`#${id}`).evaluate((svg) => {
    const { fill } = getComputedStyle(svg.querySelector('path:last-of-type')!);
    return `${fill} ${getComputedStyle(svg).filter}`;
  });
}

const UNTOUCHED = {
  'a white wave between sections': `<div style="background: #4a90e2">
    <svg id="icon" width="800" height="120" viewBox="0 0 24 24" preserveAspectRatio="none">${GLYPH}</svg></div>`,
  'an icon with a background of its own': `<p>${icon('icon', GLYPH, 'style="background: #999"')}</p>`,
  'an icon the site inverts itself': grayButton(icon('icon', BLANK + GLYPH, 'style="filter: invert(1)"')),
  'an icon on a gradient disc': grayButton(
    icon('icon', `<defs><linearGradient id="g"><stop stop-color="#00f"/></linearGradient></defs><circle cx="12" cy="12" r="12" fill="url(#g)"/>${GLYPH}`),
  ),
  'a photo with a white outline': grayButton(
    icon('icon', `<image href="${PICTURE}" width="24" height="24"/><circle cx="12" cy="12" r="11" fill="none" stroke="#fff"/>`),
  ),
  'a sprite': grayButton(
    icon('icon', '<use href="#badge" fill="#fff"/>') +
      '<svg width="0" height="0"><symbol id="badge"><circle r="9" fill="#00f"/></symbol></svg>',
  ),
  'an icon over a picture on a gray card': `<div style="position: relative; width: 400px; height: 200px; background: #ccc">
    <img src="${PICTURE}" style="position: absolute; inset: 0" /><button style="position: absolute; border: 0; background: none">${icon('icon', GLYPH)}</button></div>`,
};

for (const [name, html] of Object.entries(UNTOUCHED)) {
  test(`does not invert ${name}`, async ({ context }) => {
    const page = await open(context, 'monochrome.html');
    await insert(page, html);
    await expect(page.locator('#icon')).not.toHaveAttribute('data-ink-icon');
  });
}

test('does not invert icons over a video or a lightbox on a light gray page', async ({ context }) => {
  const page = await open(context, 'monochrome.html');
  await page.evaluate(() => (document.body.style.background = '#e4e6e9'));
  await insert(
    page,
    `<div style="position: relative; width: 400px; height: 200px"><video style="width: 100%; height: 100%"></video>
      <button style="position: absolute; left: 0; top: 0; border: 0; background: none">${icon('settings', GLYPH)}</button></div>
    <div style="position: fixed; inset: 0; background: rgba(0, 0, 0, 0.9)">${icon('close', GLYPH)}</div>`,
  );
  for (const id of ['settings', 'close']) await expect(page.locator(`#${id}`)).not.toHaveAttribute('data-ink-icon');
});

test('blackens an icon in the text colour of its button once', async ({ context }) => {
  const page = await open(context, 'monochrome.html');
  await insert(
    page,
    `<button style="border: 0; background: #888; color: #fff">${icon('icon', `${BLANK}<path d="M4 4h16v16H4z"/>`, 'fill="currentColor"')}Play</button>`,
  );
  await expect.poll(() => shownFill(page, 'icon')).toBe('rgb(0, 0, 0) none');
});

test('follows an icon whose colour fades on hover', async ({ context }) => {
  const page = await open(context, 'monochrome.html');
  await insert(
    page,
    `<style>#fading path { fill: #fff; transition: fill 300ms } #fading:hover path { fill: #111 }</style>
    ${grayButton(icon('icon', GLYPH), 'id="fading"')}`,
  );
  await expect.poll(() => shownFill(page, 'icon')).toBe('rgb(255, 255, 255) invert(1)');
  await page.locator('#fading').hover();
  await expect.poll(() => shownFill(page, 'icon')).toBe('rgb(17, 17, 17) none');
  await page.mouse.move(700, 590);
  await expect.poll(() => shownFill(page, 'icon')).toBe('rgb(255, 255, 255) invert(1)');
});

test('follows an icon whose shapes a script replaces', async ({ context }) => {
  const page = await open(context, 'monochrome.html');
  await insert(page, grayButton(icon('icon', GLYPH)));
  const svg = page.locator('#icon');
  await expect(svg).toHaveAttribute('data-ink-icon', '');
  await svg.evaluate((el) => (el.innerHTML = '<path fill="#8b0000" d="M4 4h16v16H4z"/>'));
  await expect(svg).not.toHaveAttribute('data-ink-icon');
  await svg.evaluate((el) => (el.innerHTML = '<path fill="#fff" d="M4 4h16v16H4z"/>'));
  await expect(svg).toHaveAttribute('data-ink-icon', '');
});

const FRAMED = {
  'the container of a video': `<div id="block" style="width: 400px; background: #000"><video style="display: block; width: 100%; height: 200px"></video></div>`,
  'a block under an invisible video': `<div style="position: fixed; inset: 0; opacity: 0; pointer-events: none"><video style="width: 100%; height: 100%"></video></div>
    <p id="block" style="background: #ddd">callout</p>`,
  'a block under a floating video': `<div style="position: fixed; left: 0; top: 0"><video style="width: 500px; height: 300px"></video></div>
    <p><code id="block" style="background: #ddd">code</code></p><div style="height: 3000px"></div>`,
  'a hidden block': `<video hidden></video><div style="display: none"><p id="block" style="background: #ddd">tab</p></div>`,
  'a menu row whose panel is a layer beside it': `<div style="position: relative; width: 400px; height: 200px"><video style="width: 100%; height: 100%"></video>
    <div style="position: absolute; left: 20px; top: 20px"><div style="position: absolute; inset: 0; background: #fff"></div>
      <p id="block" style="position: relative; margin: 0; background: #ddd">row</p></div></div>`,
};

for (const [name, html] of Object.entries(FRAMED)) {
  test(`keeps the dotted frame of ${name}`, async ({ context, background }) => {
    await setMonochrome(background, true);
    const page = await open(context, 'monochrome.html');
    await insert(page, html);
    await expect(page.locator('#block')).toHaveAttribute('data-ink-frame', 'dotted');
  });
}

for (const [name, vanish] of Object.entries({
  hidden: (video: HTMLElement): void => video.style.setProperty('visibility', 'hidden'),
  removed: (video: HTMLElement): void => video.remove(),
})) {
  test(`frames a plate again once its video is ${name}`, async ({ context, background }) => {
    await setMonochrome(background, true);
    const page = await open(context, 'monochrome.html');
    await insert(
      page,
      `<div style="position: relative; width: 400px; height: 200px"><div><video id="video" style="width: 400px; height: 200px"></video></div>
        <span id="plate" style="position: absolute; left: 20px; top: 20px; ${PLATE}">Up next</span></div>`,
    );
    const plate = page.locator('#plate');
    expect(await style(plate, 'background-color')).toBe(WHITE);
    await expect(plate).not.toHaveAttribute('data-ink-frame');
    await page.locator('#video').evaluate(vanish);
    await expect(plate).toHaveAttribute('data-ink-frame', 'dotted');
  });
}

for (const backing of ['transparent', 'black']) {
  test(`leaves the controls inside the components of a player on a ${backing} block as drawn for the picture`, async ({ context, background }) => {
    await setMonochrome(background, true);
    const page = await open(context, 'monochrome.html');
    await page.evaluate(({ glyph, backing }) => {
      const define = (name: string, content: string): void =>
        customElements.define(
          name,
          class extends HTMLElement {
            connectedCallback(): void {
              this.attachShadow({ mode: 'open' }).innerHTML = content;
            }
          },
        );
      const svg = (id: string, attributes = '') =>
        `<svg id="${id}" width="24" height="24" viewBox="0 0 24 24" ${attributes} style="color: #fff; fill: #fff">${glyph}</svg>`;
      define(
        'x-controls',
        `<div id="scrim" style="position: absolute; inset: 0; background-image: linear-gradient(to top, rgba(0, 0, 0, 0.4) 40px, transparent)"></div>
        <div style="position: absolute; left: 0; bottom: 0; width: 100%">
          <button style="border: 0; background: none">${svg('play')}${svg('pause', 'display="none"')}<svg id="logo" width="24" height="24" viewBox="0 0 24 24"><path d="M4 4h16v16H4z" fill="#fff"/></svg></button>
          <div id="track" style="width: 95px; height: 4px; background: rgb(67, 67, 67)"><div style="width: 30px; height: 4px; background: #fff"></div></div>
          <span id="time" style="color: #fff">0:00</span>
          <span id="badge" style="color: #fff; background: rgba(0, 0, 0, 0.55)">LIVE</span></div>`,
      );
      define(
        'x-player',
        `<video style="width: 100%; height: 100%; background: #000"></video><x-controls style="position: absolute; inset: 0"></x-controls>`,
      );
      document.body.insertAdjacentHTML(
        'afterbegin',
        `<div style="width: 400px; background: ${backing}"><x-player style="display: block; position: relative; width: 400px; height: 300px"></x-player></div><p id="scanned" style="background: #ddd">scanned</p>`,
      );
    }, { glyph: GLYPH, backing });
    await expect(page.locator('#badge')).toHaveAttribute('data-ink-fix', 'ink');
    expect(await style(page.locator('#badge'), 'background-color')).toBe(WHITE);
    for (const id of ['play', 'pause', 'time']) await expect(page.locator(`#${id}`)).not.toHaveAttribute('data-ink-fix');
    for (const id of ['play', 'pause', 'logo']) await expect(page.locator(`#${id}`)).not.toHaveAttribute('data-ink-icon');
    expect(await style(page.locator('#time'), 'color')).toBe(WHITE);
    expect(await style(page.locator('#track'), 'background-color')).toBe('rgb(67, 67, 67)');
    expect(await style(page.locator('#scrim'), 'background-image')).toContain('linear-gradient');
  });
}
