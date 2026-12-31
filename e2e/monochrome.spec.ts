import { expect, type Page } from '@playwright/test';
import { ORIGIN, open, setEnabled, setMonochrome, style, test } from './extension';

const BLACK = 'rgb(0, 0, 0)';
const WHITE = 'rgb(255, 255, 255)';
const TINT = 'rgb(238, 238, 238)';
const DOTTED = `1px dotted ${BLACK}`;
const SOLID = `1px solid ${BLACK}`;

async function openMonochrome(page: Promise<Page>): Promise<Page> {
  const opened = await page;
  await expect(opened.locator('html')).toHaveAttribute('data-ink-monochrome', '');
  return opened;
}

test('paints the tints white and frames the blocks they set apart with dots', async ({ context, background }) => {
  await setMonochrome(background, true);
  const page = await openMonochrome(open(context, 'monochrome.html'));
  for (const id of ['#header', '#panel', '#alert', '#odd-row']) {
    await expect(page.locator(id)).toHaveAttribute('data-ink-frame', 'dotted');
    expect(await style(page.locator(id), 'background-color')).toBe(WHITE);
    expect(await style(page.locator(id), 'outline')).toBe(DOTTED);
  }
});

test('frames a white block on a tint, but not a cell that continues its row', async ({ context, background }) => {
  await setMonochrome(background, true);
  const page = await openMonochrome(open(context, 'monochrome.html'));
  await expect(page.locator('#inner-card')).toHaveAttribute('data-ink-frame', 'dotted');
  await expect(page.locator('#odd-row')).toHaveAttribute('data-ink-frame', 'dotted');
  await expect(page.locator('#odd-cell')).not.toHaveAttribute('data-ink-frame');
});

test('frames buttons and clickable tints with a solid line, faint ones too', async ({ context, background }) => {
  await setMonochrome(background, true);
  const page = await openMonochrome(open(context, 'monochrome.html'));
  for (const id of ['#primary', '#secondary', '#link-button', '#selected']) {
    await expect(page.locator(id)).toHaveAttribute('data-ink-frame', 'solid');
    expect(await style(page.locator(id), 'outline')).toBe(SOLID);
    expect(await style(page.locator(id), 'background-color')).toBe(WHITE);
  }
  await expect(page.locator('#releases')).not.toHaveAttribute('data-ink-frame');
});

test('blackens the borders the page draws, faint ones too, and only in monochrome', async ({ context, background }) => {
  await setMonochrome(background, false);
  const page = await open(context, 'monochrome.html');
  await page.evaluate(() => {
    document.body.insertAdjacentHTML(
      'afterbegin',
      `<aside id="divided" style="border-right: 1px solid rgba(0, 0, 0, 0.04); padding: 8px">sidebar</aside>
      <div id="spaced" style="border: 1px solid transparent; border-bottom-color: #ddd; padding: 8px">tab</div>`,
    );
  });
  await expect(page.locator('#outlined')).toHaveAttribute('data-ink-border', 'top right bottom left');
  expect(await style(page.locator('#outlined'), 'border-top-color')).toBe('rgb(208, 215, 222)');
  await expect(page.locator('#divided')).toHaveAttribute('data-ink-border', 'right');
  await expect(page.locator('#spaced')).toHaveAttribute('data-ink-border', 'bottom');
  await setMonochrome(background, true);
  await expect(page.locator('html')).toHaveAttribute('data-ink-monochrome', '');
  for (const id of ['#outlined', '#field', '#bordered']) {
    await expect.poll(() => style(page.locator(id), 'border-top-color')).toBe(BLACK);
    await expect(page.locator(id)).not.toHaveAttribute('data-ink-frame');
    expect(await style(page.locator(id), 'outline-style')).toBe('none');
  }
  expect(await style(page.locator('#divided'), 'border-right-color')).toBe(BLACK);
  expect(await style(page.locator('#spaced'), 'border-bottom-color')).toBe(BLACK);
  expect(await style(page.locator('#spaced'), 'border-top-color')).toBe('rgba(0, 0, 0, 0)');
  await setMonochrome(background, false);
  await expect.poll(() => style(page.locator('#divided'), 'border-right-color')).toBe('rgba(0, 0, 0, 0.04)');
});

test('keeps the text of a button whose colour has a transition black through later scans', async ({ context, background }) => {
  await setMonochrome(background, true);
  const page = await openMonochrome(open(context, 'monochrome.html'));
  const button = page.locator('#outlined');
  await expect(button).toHaveAttribute('data-ink-fix', 'ink');
  await page.evaluate(() => document.head.append(document.createElement('style')));
  await page.waitForTimeout(800);
  await button.hover();
  await page.locator('#secondary').hover();
  await expect(button).not.toHaveAttribute('data-ink-hover');
  await page.waitForTimeout(300);
  await expect(button).toHaveAttribute('data-ink-fix', 'ink');
  expect(await style(button, 'color')).toBe(BLACK);
});

test('adds no frame to a block that has a border or a shadow of its own', async ({ context, background }) => {
  await setMonochrome(background, true);
  const page = await openMonochrome(open(context, 'monochrome.html'));
  await expect(page.locator('#shadowed')).toHaveAttribute('data-ink-shadow', 'ring');
  await expect(page.locator('#bordered')).toHaveAttribute('data-ink-tint', '');
  for (const id of ['#bordered', '#shadowed']) {
    await expect(page.locator(id)).not.toHaveAttribute('data-ink-frame');
    expect(await style(page.locator(id), 'outline-style')).toBe('none');
  }
});

test('turns all text black, gray text that reads well too', async ({ context, background }) => {
  await setMonochrome(background, true);
  const page = await openMonochrome(open(context, 'monochrome.html'));
  for (const id of ['#muted', '#header-title', '#primary', '#alert', '#releases']) {
    await expect(page.locator(id)).toHaveAttribute('data-ink-fix', 'ink');
    expect(await style(page.locator(id), 'color')).toBe(BLACK);
  }
});

test('thickens the hover frame and keeps its line', async ({ context, background }) => {
  await setMonochrome(background, true);
  const page = await openMonochrome(open(context, 'monochrome.html'));
  await page.locator('#primary').hover();
  await expect(page.locator('#primary')).toHaveAttribute('data-ink-hover', '');
  expect(await style(page.locator('#primary'), 'outline')).toBe(`2px solid ${BLACK}`);
  await page.locator('#releases').hover();
  await expect(page.locator('#releases')).toHaveAttribute('data-ink-frame', 'solid');
  expect(await style(page.locator('#releases'), 'outline')).toBe(`2px solid ${BLACK}`);
  await page.locator('#muted').hover();
  await expect(page.locator('#releases')).not.toHaveAttribute('data-ink-frame');
});

for (const chosen of [true, false]) {
  test(`adapts a page it loads in monochrome from the first scan, without a gray pass${chosen ? '' : ', before the user has chosen a mode'}`, async ({
    context,
    background,
  }) => {
    if (chosen) await setMonochrome(background, true);
    const page = await context.newPage();
    await page.addInitScript(() => {
      const seen: string[] = [];
      (window as unknown as { rootStates: string[] }).rootStates = seen;
      new MutationObserver(() => {
        const root = document.documentElement;
        seen.push(`${root.getAttribute('data-ink-display')}|${root.hasAttribute('data-ink-monochrome')}`);
      }).observe(document, { attributes: true, subtree: true, attributeFilter: ['data-ink-display', 'data-ink-monochrome'] });
    });
    await page.goto(`${ORIGIN}/monochrome.html`);
    await expect(page.locator('html')).toHaveAttribute('data-ink-monochrome', '');
    const states = await page.evaluate(() => (window as unknown as { rootStates: string[] }).rootStates);
    expect(states.length).toBeGreaterThan(0);
    expect(states.filter((state) => state.endsWith('|false'))).toEqual([]);
  });
}

test('is on in the settings until the user turns it off there', async ({ context, background }) => {
  const page = await openMonochrome(open(context, 'monochrome.html'));
  const settings = await context.newPage();
  await settings.goto(new URL('/options.html', background.url()).href);
  const box = settings.locator('[data-setting=monochrome]');
  await expect(box).toBeChecked();
  await box.uncheck();
  await expect(page.locator('html')).not.toHaveAttribute('data-ink-monochrome');
  await expect.poll(() => style(page.locator('#header'), 'background-color')).toBe(TINT);
  await box.check();
  await expect(page.locator('html')).toHaveAttribute('data-ink-monochrome', '');
  await expect.poll(() => style(page.locator('#header'), 'background-color')).toBe(WHITE);
});

test('switches between gray and pure black and white live', async ({ context, background }) => {
  await setMonochrome(background, false);
  const page = await open(context, 'monochrome.html');
  await expect(page.locator('#header')).toHaveAttribute('data-ink-tint', '');
  expect(await style(page.locator('#header'), 'background-color')).toBe(TINT);
  expect(await style(page.locator('#header'), 'outline-style')).toBe('none');
  await expect(page.locator('#muted')).not.toHaveAttribute('data-ink-fix');
  await setMonochrome(background, true);
  await expect(page.locator('html')).toHaveAttribute('data-ink-monochrome', '');
  expect(await style(page.locator('#header'), 'background-color')).toBe(WHITE);
  expect(await style(page.locator('#header'), 'outline')).toBe(DOTTED);
  await expect(page.locator('#muted')).toHaveAttribute('data-ink-fix', 'ink');
  await setMonochrome(background, false);
  await expect(page.locator('html')).not.toHaveAttribute('data-ink-monochrome');
  expect(await style(page.locator('#header'), 'background-color')).toBe(TINT);
  expect(await style(page.locator('#header'), 'outline-style')).toBe('none');
  await expect(page.locator('#muted')).not.toHaveAttribute('data-ink-fix');
  expect(await style(page.locator('#muted'), 'color')).toBe('rgb(85, 85, 85)');
});

test('leaves no trace when the adaptation is turned off', async ({ context, background }) => {
  await setMonochrome(background, true);
  const page = await openMonochrome(open(context, 'monochrome.html'));
  await expect(page.locator('#header')).toHaveAttribute('data-ink-frame', 'dotted');
  await setEnabled(background, false);
  await expect(page.locator('html')).not.toHaveAttribute('data-ink-monochrome');
  await expect(page.locator('[data-ink-frame]')).toHaveCount(0);
  expect(await style(page.locator('#header'), 'background-color')).toBe('rgb(7, 71, 166)');
});

for (const monochrome of [false, true]) {
  test(`paints icons drawn through a mask black, not as a block${monochrome ? ', in monochrome' : ''}`, async ({
    context,
    background,
  }) => {
    await setMonochrome(background, monochrome);
    const page = await open(context, 'monochrome.html');
    await page.evaluate(() => {
      const icon = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path d="M2 2h12v12H2z"/></svg>';
      document.body.insertAdjacentHTML(
        'afterbegin',
        `<div role="button" id="icon-button" style="display: inline-flex; padding: 4px; border-radius: 8px; cursor: pointer">
          <span id="masked" style="display: inline-block; width: 16px; height: 16px; background-color: rgb(129, 133, 140);
            mask-image: url('data:image/svg+xml;utf8,${encodeURIComponent(icon)}'); mask-size: contain"></span></div>`,
      );
    });
    const masked = page.locator('#masked');
    await expect(masked).toHaveAttribute('data-ink-fix', 'ink');
    expect(await style(masked, 'background-color')).toBe('rgb(0, 0, 0)');
    for (const attr of ['data-ink-paper', 'data-ink-tint', 'data-ink-frame']) await expect(masked).not.toHaveAttribute(attr);
  });
}

for (const monochrome of [false, true]) {
  test(`repaints the empty layer that paints the background of a small button${monochrome ? ', in monochrome' : ''}`, async ({
    context,
    background,
  }) => {
    await setMonochrome(background, monochrome);
    const page = await open(context, 'monochrome.html');
    await page.evaluate(() => {
      const icon = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path d="M8 2l5 6H3z"/></svg>';
      document.body.insertAdjacentHTML(
        'afterbegin',
        `<div role="button" id="send" style="position: relative; display: inline-flex; width: 34px; height: 34px; border-radius: 50%;
            align-items: center; justify-content: center; cursor: pointer; background-color: rgb(57, 100, 254)">
          <div id="send-background" style="position: absolute; inset: 0; border-radius: inherit; background-color: rgb(57, 100, 254)"></div>
          <span id="send-icon" style="position: relative; width: 16px; height: 16px; background-color: #fff;
            mask-image: url('data:image/svg+xml;utf8,${encodeURIComponent(icon)}'); mask-size: contain"></span></div>
        <span id="dot" style="display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: #d00"></span>
        <div style="width: 200px; height: 6px; background: #ddd"><div id="full-progress" style="width: 100%; height: 100%; background: #333"></div></div>`,
      );
    });
    const layer = page.locator('#send-background');
    await expect(layer).toHaveAttribute('data-ink-paper', 'dark');
    expect(await style(layer, 'background-color')).toBe(monochrome ? 'rgb(255, 255, 255)' : 'rgb(238, 238, 238)');
    await expect(page.locator('#send-icon')).toHaveAttribute('data-ink-fix', 'ink');
    await expect(page.locator('#dot')).not.toHaveAttribute('data-ink-paper');
    await expect(page.locator('#full-progress')).not.toHaveAttribute('data-ink-paper');
  });
}


test('frames a button whose background a pseudo-element draws, and whitens that background', async ({ context, background }) => {
  await setMonochrome(background, true);
  const page = await openMonochrome(open(context, 'backdrop.html'));
  const button = page.locator('#primary');
  await expect(button).toHaveAttribute('data-ink-frame', 'solid');
  expect(await button.evaluate((el) => getComputedStyle(el, '::before').backgroundColor)).toBe(WHITE);
  expect(await style(button, 'color')).toBe(BLACK);
});

for (const monochrome of [false, true]) {
  test(`blackens white icons on a translucent button over a video${monochrome ? ', in monochrome' : ''}`, async ({
    context,
    background,
  }) => {
    await setMonochrome(background, monochrome);
    const page = await open(context, 'monochrome.html');
    await page.evaluate(() => {
      const icon = (id: string, shapes: string) => `<svg id="${id}" width="24" height="24" viewBox="0 0 24 24">${shapes}</svg>`;
      const button = (content: string, fill: string) =>
        `<button style="width: 56px; height: 56px; border: 0; border-radius: 50%; background: ${fill}">${content}</button>`;
      const white = '<path fill="none" d="M0 0h24v24H0z"/><path fill="#fff" d="M4 4h16v16H4z"/>';
      document.body.insertAdjacentHTML(
        'afterbegin',
        `<div style="position: relative; width: 400px; height: 200px">
          <video style="position: absolute; inset: 0; width: 100%; height: 100%; background: #000"></video>
          <div style="position: absolute; inset: 0">
            ${button(icon('play', white), 'rgba(0, 0, 0, 0.3)')}
            ${button(icon('two-tone', '<circle cx="12" cy="12" r="12" fill="#00f"/><path fill="#fff" d="M8 8h8v8H8z"/>'), 'rgba(0, 0, 0, 0.3)')}
            ${button(icon('faint', white), '#f5f5f5')}
            ${button(icon('settings', white), 'transparent')}
          </div></div>`,
      );
    });
    const play = page.locator('#play');
    await expect(play).toHaveAttribute('data-ink-icon', '');
    expect(await style(play, 'filter')).toBe('invert(1)');
    for (const id of ['two-tone', 'faint', 'settings']) await expect(page.locator(`#${id}`)).not.toHaveAttribute('data-ink-icon');
  });
}

test('draws no dotted frame around captions over a video', async ({ context, background }) => {
  await setMonochrome(background, true);
  const page = await open(context, 'monochrome.html');
  await page.evaluate(() => {
    const plate = 'background: rgba(8, 8, 8, 0.75); color: #fff';
    document.body.insertAdjacentHTML(
      'afterbegin',
      `<div style="position: relative; width: 400px; height: 220px">
        <video style="position: absolute; inset: 0; width: 100%; height: 100%; background: #000"></video>
        <div style="position: absolute; inset: 0">
          <span id="caption" style="${plate}">caption</span>
          <button id="chapter" style="border: 0; ${plate}">chapter</button>
          <div style="margin: 20px; padding: 8px; background: #fff"><p id="menu-row" style="background: #ddd">menu row</p></div>
        </div></div>
      <p id="below" style="${plate}">below the video</p>`,
    );
  });
  const caption = page.locator('#caption');
  await expect(caption).toHaveAttribute('data-ink-fix', 'ink');
  expect(await style(caption, 'background-color')).toBe(WHITE);
  await expect(caption).not.toHaveAttribute('data-ink-frame');
  await expect(page.locator('#chapter')).toHaveAttribute('data-ink-frame', 'solid');
  for (const id of ['menu-row', 'below']) await expect(page.locator(`#${id}`)).toHaveAttribute('data-ink-frame', 'dotted');
});

const HIGHLIGHT = `
  <div id="comment" style="position: relative; margin: 20px; width: 340px">
    <div id="gutter" style="position: absolute; left: 0; top: 0; width: 12px; height: 60px; box-sizing: border-box; border-left: 1px solid #ccc; background: #fdf0d5"></div>
    <div id="name" style="margin-left: 12px; height: 20px; background: #fdf0d5">name</div>
    <div id="body" style="margin-left: 12px; height: 40px; background: #fdf0d5">body</div>
    <div id="actions" style="position: relative; margin-left: 12px; height: 20px; background: #fdf0d5">
      <div id="corner" style="position: absolute; left: -12px; top: 0; width: 12px; height: 20px; box-sizing: border-box; border-left: 1px solid #ccc; background: #fdf0d5"></div>
      <div id="badge" style="position: absolute; right: 4px; top: 4px; width: 30px; height: 12px; background: #fdf0d5">new</div>
    </div>
    <button id="less" style="float: left; width: 40px; height: 20px; border: 0; background: #ddd">-</button>
    <button id="more" style="float: left; width: 40px; height: 20px; border: 0; background: #ddd">+</button>
  </div>`;

test('frames the blocks of one highlight as a whole', async ({ context, background }) => {
  await setMonochrome(background, true);
  const page = await openMonochrome(open(context, 'monochrome.html'));
  await page.evaluate((html) => document.body.insertAdjacentHTML('afterbegin', html), HIGHLIGHT);
  const expectOneFrame = async () => {
    await expect(page.locator('#gutter')).toHaveAttribute('data-ink-frame', 'top');
    await expect(page.locator('#name')).toHaveAttribute('data-ink-frame', 'top right');
    await expect(page.locator('#body')).toHaveAttribute('data-ink-frame', 'right');
    await expect(page.locator('#actions')).toHaveAttribute('data-ink-frame', 'right bottom');
    await expect(page.locator('#corner')).toHaveAttribute('data-ink-frame', 'bottom');
    await expect(page.locator('#badge')).not.toHaveAttribute('data-ink-frame');
  };
  await expectOneFrame();
  expect(await style(page.locator('#name'), 'outline-style')).toBe('none');
  expect(await style(page.locator('#name'), 'box-shadow')).toBe(`${BLACK} 0px 1px 0px 0px inset, ${BLACK} -1px 0px 0px 0px inset`);

  await page.locator('#body').evaluate((el) => el.classList.add('touched'));
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await expectOneFrame();

  await page.locator('#name').evaluate((el) => (el.style.background = 'none'));
  await expect(page.locator('#name')).not.toHaveAttribute('data-ink-frame');
  await expect(page.locator('#body')).toHaveAttribute('data-ink-frame', 'top right');
});

test('keeps the border between adjoining buttons', async ({ context, background }) => {
  await setMonochrome(background, true);
  const page = await openMonochrome(open(context, 'monochrome.html'));
  await page.evaluate((html) => document.body.insertAdjacentHTML('afterbegin', html), HIGHLIGHT);
  for (const id of ['#less', '#more']) await expect(page.locator(id)).toHaveAttribute('data-ink-frame', 'solid');
});
