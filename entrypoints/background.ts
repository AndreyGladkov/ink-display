import { type Browser, browser } from 'wxt/browser';
import {
  ADAPTER_KEY,
  ADAPTER_SCRIPT,
  ADAPTER_STYLE,
  DISPLAY_MESSAGE,
  type DisplayMessage,
  DISPLAY_MODE_FLAG,
  KALEIDO_SCRIPT,
  MONOCHROME_SCRIPT,
  MOTION_SCRIPT,
  SYNC_MESSAGE,
  SYNC_SCRIPT,
  type SyncMessage,
  VIM_SCRIPT,
  VIM_STYLE,
} from '@/lib/injection';
import { FIREFOX_THEME, type FirefoxTheme } from '@/lib/browser-theme';
import { canToggleTheme, THEME_NAME } from '@/lib/chrome-theme';
import { gainAccess, stateAfterClick } from '@/lib/host-access';
import { hasSameIds, isRegistered } from '@/lib/registration';
import { isOpenable, OPEN_TAB_MESSAGE, type OpenTabMessage } from '@/lib/hints';
import { VIM_NAVIGATION_KEY } from '@/lib/vim';
import { DISPLAY_MODE_KEY, DISPLAY_MODE_KEYS, DISPLAY_MODES, type DisplayMode, displayModeOf, isDisplayMode, isSettingOn } from '@/lib/settings';
import { EXCLUDED_SITES_KEY, excludeMatches, isExcluded, sitesOf } from '@/lib/sites';

const ENABLED_KEY = 'enabled';
const ICON_SIZES = [16, 32, 48, 128];
const MODE_SCRIPTS: Record<DisplayMode, string[]> = {
  monochrome: [MONOCHROME_SCRIPT],
  grayscale: [],
  kaleido: [KALEIDO_SCRIPT],
};

const REGISTRATION = {
  matches: ['<all_urls>'],
  runAt: 'document_start',
  allFrames: true,
  persistAcrossSessions: true,
} satisfies Partial<Browser.scripting.RegisteredContentScript>;

const SYNC_CONTENT_SCRIPT: Browser.scripting.RegisteredContentScript = {
  ...REGISTRATION,
  id: 'ink-display-sync',
  js: [SYNC_SCRIPT],
};

// The adapter must know the mode before its first scan, and storage answers
// only after it: a page painted in gray and then repainted flashes on e-ink.
// Firefox keeps the former exclusions of a script updated without any, so an
// empty list is passed too.
function contentScripts(mode: DisplayMode, excluded: string[]): Browser.scripting.RegisteredContentScript[] {
  const adapter = [...MODE_SCRIPTS[mode], ADAPTER_SCRIPT];
  const registration = { ...REGISTRATION, excludeMatches: excludeMatches(excluded) };
  return [
    { ...registration, id: 'ink-display-motion', js: [MOTION_SCRIPT], world: 'MAIN' },
    { ...registration, id: 'ink-display', js: adapter, css: [ADAPTER_STYLE] },
  ];
}

type Target = Browser.scripting.InjectionTarget;

interface FirefoxThemeApi {
  update(theme: FirefoxTheme): Promise<void>;
  reset(): Promise<void>;
}

let queue: Promise<void> = Promise.resolve();

function enqueue(task: () => Promise<void>): void {
  queue = queue.then(task).catch((error: unknown) => console.error(error));
}

const tabQueues = new Map<number, Promise<void>>();

// An injection waits for as long as its tab is frozen or held by an alert, so
// each tab keeps its own order of toggles and the shared queue never waits on
// a tab.
function enqueueInTab(tabId: number, task: () => Promise<void>): void {
  const done = (tabQueues.get(tabId) ?? Promise.resolve()).then(task).catch((error: unknown) => console.debug(error));
  tabQueues.set(tabId, done);
  void done.then(() => {
    if (tabQueues.get(tabId) === done) tabQueues.delete(tabId);
  });
}

async function isEnabled(): Promise<boolean> {
  const stored = await browser.storage.local.get(ENABLED_KEY);
  return stored[ENABLED_KEY] !== false;
}

async function excludedSites(): Promise<string[]> {
  const stored = await browser.storage.local.get(EXCLUDED_SITES_KEY);
  return sitesOf(stored[EXCLUDED_SITES_KEY]);
}

async function isEnabledAt(url: string | undefined): Promise<boolean> {
  return (await isEnabled()) && !isExcluded(url, await excludedSites());
}

async function displayMode(): Promise<DisplayMode> {
  return displayModeOf(await browser.storage.local.get(DISPLAY_MODE_KEYS));
}

// Registrations persist across sessions, and pages restored at start-up load
// while a re-registration is in flight, so one already in place is kept and
// one that only changes its files is updated in place.
async function syncRegistration(enabled: boolean): Promise<void> {
  const scripts = [SYNC_CONTENT_SCRIPT, ...contentScripts(await displayMode(), await excludedSites())];
  const wanted = enabled ? scripts : [SYNC_CONTENT_SCRIPT];
  const registered = await browser.scripting.getRegisteredContentScripts({ ids: scripts.map(({ id }) => id) });
  if (isRegistered(registered, wanted)) return;
  if (hasSameIds(registered, wanted)) {
    await browser.scripting.updateContentScripts(wanted);
    return;
  }
  if (registered.length > 0) {
    await browser.scripting.unregisterContentScripts({ ids: registered.map(({ id }) => id) });
  }
  await browser.scripting.registerContentScripts(wanted);
}

async function updateAction(enabled: boolean): Promise<void> {
  const state = enabled ? 'on' : 'off';
  const path = Object.fromEntries(ICON_SIZES.map((size) => [size, `icon/${state}-${size}.png`]));
  const title = browser.i18n.getMessage(enabled ? 'titleOn' : 'titleOff');
  await Promise.allSettled([
    settle(() => browser.action.setIcon({ path })),
    settle(() => browser.action.setTitle({ title })),
  ]);
}

// Firefox for Android leaves some action methods undefined, so calling one
// throws before a promise exists for allSettled to catch.
async function settle(call: () => Promise<void>): Promise<void> {
  await call();
}

async function updateBrowserTheme(enabled: boolean): Promise<void> {
  await (import.meta.env.FIREFOX ? updateFirefoxTheme(enabled) : updateChromeTheme(enabled));
}

// Firefox for Android has no theme API.
async function updateFirefoxTheme(enabled: boolean): Promise<void> {
  const theme = (browser as unknown as { theme?: FirefoxThemeApi }).theme;
  if (!theme) return;
  await (enabled ? theme.update(FIREFOX_THEME) : theme.reset());
}

// Chrome themes cannot be set at runtime, so the separately installed
// Ink Display Theme is switched on and off instead.
async function updateChromeTheme(enabled: boolean): Promise<void> {
  if (!canToggleTheme(navigator.userAgent)) return;
  const extensions = await browser.management.getAll();
  const theme = extensions.find(({ type, name }) => type === 'theme' && name === THEME_NAME);
  if (theme && theme.enabled !== enabled) await browser.management.setEnabled(theme.id, enabled);
}

// Read the current mode once this tab's injection gets to run.
async function enableIn(target: Target): Promise<void> {
  await browser.scripting.insertCSS({ target, files: [ADAPTER_STYLE] });
  await browser.scripting.executeScript({ target, files: [MOTION_SCRIPT], world: 'MAIN' });
  await browser.scripting.executeScript({
    target,
    args: [DISPLAY_MODE_FLAG, await displayMode()],
    func: (key: string, value: DisplayMode) => {
      (globalThis as unknown as Record<symbol, DisplayMode>)[Symbol.for(key)] = value;
    },
  });
  await browser.scripting.executeScript({ target, files: [ADAPTER_SCRIPT] });
}

async function disableIn(target: Target): Promise<void> {
  await browser.scripting.executeScript({
    target,
    args: [ADAPTER_KEY],
    func: (key: string) => {
      const scope = globalThis as unknown as Record<symbol, { disable(): void } | undefined>;
      scope[Symbol.for(key)]?.disable();
    },
  });
  await browser.scripting.removeCSS({ target, files: [ADAPTER_STYLE] });
}

async function applyToOpenTabs(enabled: boolean): Promise<void> {
  const excluded = await excludedSites();
  for (const { id, url } of await browser.tabs.query({})) {
    if (id === undefined) continue;
    const target = { tabId: id, allFrames: true };
    const adapts = enabled && !isExcluded(url, excluded);
    enqueueInTab(id, () => (adapts ? enableIn(target) : disableIn(target)));
  }
}

// Chrome runs declared and registered content scripts only in pages loaded
// after the install or update, and the scripts of the former version are cut
// off from it; tabs already open get them here.
async function injectIntoOpenTabs(): Promise<void> {
  for (const { id } of await browser.tabs.query({})) {
    if (id === undefined) continue;
    const target = { tabId: id, allFrames: true };
    enqueueInTab(id, async () => {
      await Promise.allSettled([
        browser.scripting.executeScript({ target, files: [SYNC_SCRIPT] }),
        browser.scripting.insertCSS({ target, files: [VIM_STYLE] }),
        browser.scripting.executeScript({ target, files: [VIM_SCRIPT] }),
      ]);
    });
  }
}

// A frame goes by the site of its tab, not by its own.
async function syncFrame(tabId: number, url: string | undefined, frameId: number, adapted: boolean): Promise<void> {
  const enabled = await isEnabledAt(url);
  if (enabled === adapted) return;
  const target = { tabId, frameIds: [frameId] };
  await (enabled ? enableIn(target) : disableIn(target));
}

function isSyncMessage(message: unknown): message is SyncMessage {
  return (message as SyncMessage | undefined)?.type === SYNC_MESSAGE;
}

function isDisplayMessage(message: unknown): message is DisplayMessage {
  return (message as DisplayMessage | undefined)?.type === DISPLAY_MESSAGE;
}

// Every page passes on what Ink Browser is set to, so only a change is stored.
async function takeDisplay({ enabled, excluded }: DisplayMessage): Promise<void> {
  const before = await excludedSites();
  if (enabled !== (await isEnabled())) await browser.storage.local.set({ [ENABLED_KEY]: enabled });
  if (JSON.stringify(before) !== JSON.stringify(excluded)) await browser.storage.local.set({ [EXCLUDED_SITES_KEY]: excluded });
}

function isOpenTabMessage(message: unknown): message is OpenTabMessage {
  return (message as OpenTabMessage | undefined)?.type === OPEN_TAB_MESSAGE;
}

// Firefox for Android has no menus API.
async function createMenu(): Promise<void> {
  if (!browser.contextMenus) return;
  const stored = await browser.storage.local.get([VIM_NAVIGATION_KEY, ...DISPLAY_MODE_KEYS]);
  const mode = displayModeOf(stored);
  await browser.contextMenus.removeAll();
  browser.contextMenus.create({
    id: VIM_NAVIGATION_KEY,
    type: 'checkbox',
    title: browser.i18n.getMessage(VIM_NAVIGATION_KEY),
    contexts: ['action'],
    checked: isSettingOn(VIM_NAVIGATION_KEY, stored[VIM_NAVIGATION_KEY]),
  });
  for (const choice of DISPLAY_MODES) {
    browser.contextMenus.create({
      id: choice,
      type: 'radio',
      title: browser.i18n.getMessage(choice),
      contexts: ['action'],
      checked: choice === mode,
    });
  }
}

async function apply(enabled: boolean, includeOpenTabs: boolean, includeTheme = true): Promise<void> {
  await syncRegistration(enabled);
  await updateAction(enabled);
  if (includeTheme) await updateBrowserTheme(enabled).catch((error: unknown) => console.error(error));
  if (includeOpenTabs) await applyToOpenTabs(enabled);
}

export default defineBackground(() => {
  // Firefox lets the user withhold site access. A browser that rejects the
  // request outright still gets a plain toggle.
  // A changed setting is applied by the storage listener; only access granted
  // without a change needs the open tabs adapted here.
  browser.action.onClicked.addListener(() => {
    const access = gainAccess(browser.permissions).catch(() => false);
    enqueue(async () => {
      const gained = await access;
      const before = await isEnabled();
      const enabled = stateAfterClick(gained, before);
      await browser.storage.local.set({ [ENABLED_KEY]: enabled });
      if (gained && enabled === before) await apply(enabled, true);
    });
  });
  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (ENABLED_KEY in changes) enqueue(() => apply(changes[ENABLED_KEY]?.newValue !== false, true));
    if (EXCLUDED_SITES_KEY in changes) {
      enqueue(async () => {
        const enabled = await isEnabled();
        await syncRegistration(enabled);
        await applyToOpenTabs(enabled);
      });
    }
    if (DISPLAY_MODE_KEYS.some((key) => key in changes)) {
      enqueue(async () => {
        await syncRegistration(await isEnabled());
        if (browser.contextMenus) await browser.contextMenus.update(await displayMode(), { checked: true });
      });
    }
    if (VIM_NAVIGATION_KEY in changes) {
      void browser.contextMenus?.update(VIM_NAVIGATION_KEY, { checked: isSettingOn(VIM_NAVIGATION_KEY, changes[VIM_NAVIGATION_KEY]?.newValue) });
    }
  });
  browser.runtime.onMessage.addListener((message: unknown, sender) => {
    const tab = sender.tab;
    if (!isOpenTabMessage(message) || !tab || !isOpenable(message.url)) return;
    void browser.tabs.create({ url: message.url, active: false, index: tab.index + 1, openerTabId: tab.id, windowId: tab.windowId });
  });
  browser.runtime.onMessage.addListener((message: unknown, sender) => {
    const tabId = sender.tab?.id;
    if (!isSyncMessage(message) || tabId === undefined || sender.frameId === undefined) return;
    const { frameId } = sender;
    enqueueInTab(tabId, () => syncFrame(tabId, sender.tab?.url, frameId, message.adapted));
  });
  browser.runtime.onMessage.addListener((message: unknown) => {
    if (isDisplayMessage(message)) enqueue(() => takeDisplay(message));
  });
  browser.contextMenus?.onClicked.addListener((info) => {
    if (info.menuItemId === VIM_NAVIGATION_KEY) {
      void browser.storage.local.set({ [VIM_NAVIGATION_KEY]: info.checked === true });
    } else if (info.checked && isDisplayMode(info.menuItemId)) {
      void browser.storage.local.set({ [DISPLAY_MODE_KEY]: info.menuItemId });
    }
  });
  // Firefox restarts an add-on that is re-enabled or allowed into private
  // windows without firing onInstalled or onStartup, and the icon, frame and
  // menu fall back to the manifest's defaults; so every load of this script
  // brings them in line with the stored state. onStartup stays registered for
  // the browser to load the script at start-up. Firefox drops a theme set at
  // runtime with the add-on, while Chrome keeps the Ink Display Theme on or
  // off as the user last left it: a worker Chrome stops when idle and starts
  // again must not undo a theme the user changed meanwhile.
  enqueue(async () => apply(await isEnabled(), false, import.meta.env.FIREFOX));
  enqueue(createMenu);
  browser.runtime.onInstalled.addListener(({ reason }) => {
    enqueue(injectIntoOpenTabs);
    enqueue(async () => applyToOpenTabs(await isEnabled()));
    if (reason === 'install') enqueue(async () => updateBrowserTheme(await isEnabled()).catch((error: unknown) => console.error(error)));
  });
  browser.runtime.onStartup.addListener(() => {});
});
