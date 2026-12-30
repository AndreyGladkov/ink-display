import { cpSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { type BrowserContext, chromium, type Locator, type Page, test as base, type Worker } from '@playwright/test';

const EXTENSION = path.resolve('.output/chrome-mv3');
const THEME = path.resolve('theme');
const FIXTURES = path.resolve('e2e/fixtures');
export const ORIGIN = 'http://ink.test';

export type ExtensionGlobal = typeof globalThis & {
  chrome: {
    storage: { local: { set(items: object): Promise<void> } };
    scripting: { getRegisteredContentScripts(filter?: { ids: string[] }): Promise<{ js: string[] }[]> };
    management: { getAll(): Promise<{ type: string; enabled: boolean }[]> };
  };
};

export const test = base.extend<{ withTheme: boolean; context: BrowserContext; background: Worker }>({
  withTheme: [true, { option: true }],
  context: async ({ withTheme }, use) => {
    const theme = copyTheme();
    const extensions = (withTheme ? [EXTENSION, theme] : [EXTENSION]).join(',');
    const context = await chromium.launchPersistentContext('', {
      channel: 'chromium',
      ignoreDefaultArgs: ['--disable-back-forward-cache'],
      args: [`--disable-extensions-except=${extensions}`, `--load-extension=${extensions}`],
    });
    await context.route(`${ORIGIN}/**`, (route) =>
      route.fulfill({ path: path.join(FIXTURES, new URL(route.request().url()).pathname) }),
    );
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
    await worker.evaluate(async () => {
      const { chrome } = globalThis as ExtensionGlobal;
      while ((await chrome.scripting.getRegisteredContentScripts()).length < 2) {
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
    });
    await use(context);
    await context.close();
    rmSync(theme, { recursive: true, force: true });
  },
  background: async ({ context }, use) => {
    await use(context.serviceWorkers()[0]!);
  },
});

// Chrome writes a cached pack into the folder of an unpacked theme.
function copyTheme(): string {
  const copy = mkdtempSync(path.join(tmpdir(), 'ink-display-theme-'));
  cpSync(THEME, copy, { recursive: true });
  return copy;
}

export async function setEnabled(background: Worker, enabled: boolean): Promise<void> {
  await background.evaluate(
    (value) => (globalThis as ExtensionGlobal).chrome.storage.local.set({ enabled: value }),
    enabled,
  );
}

export async function setVimNavigation(background: Worker, enabled: boolean): Promise<void> {
  await background.evaluate(
    (value) => (globalThis as ExtensionGlobal).chrome.storage.local.set({ vimNavigation: value }),
    enabled,
  );
}

export async function setPageButtons(background: Worker, shown: boolean): Promise<void> {
  await background.evaluate(
    (value) => (globalThis as ExtensionGlobal).chrome.storage.local.set({ pageButtons: value }),
    shown,
  );
}

export async function setMonochrome(background: Worker, monochrome: boolean): Promise<void> {
  await background.evaluate(async (value) => {
    const { chrome } = globalThis as ExtensionGlobal;
    await chrome.storage.local.set({ monochrome: value });
    const isCurrent = async () => {
      const [adapter] = await chrome.scripting.getRegisteredContentScripts({ ids: ['ink-display'] });
      return !adapter || adapter.js.some((file) => file.includes('monochrome')) === value;
    };
    while (!(await isCurrent())) await new Promise((resolve) => setTimeout(resolve, 20));
  }, monochrome);
}

export async function open(context: BrowserContext, fixture: string): Promise<Page> {
  const page = await context.newPage();
  await page.goto(`${ORIGIN}/${fixture}`);
  return page;
}

export function style(locator: Locator, property: string): Promise<string> {
  return locator.evaluate((el, name) => getComputedStyle(el).getPropertyValue(name), property);
}

export async function isThemeEnabled(background: Worker): Promise<boolean | undefined> {
  return background.evaluate(async () => {
    const extensions = await (globalThis as ExtensionGlobal).chrome.management.getAll();
    return extensions.find(({ type }) => type === 'theme')?.enabled;
  });
}
