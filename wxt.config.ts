import { defineConfig } from 'wxt';

const ICON_SIZES = [16, 32, 48, 128];
const icons = Object.fromEntries(ICON_SIZES.map((size) => [size, `icon/on-${size}.png`]));

const INK_BROWSER = 'ink-browser';

export default defineConfig({
  hooks: {
    'entrypoints:found': (wxt, entrypoints) => {
      const at = entrypoints.findIndex(({ name }) => name === 'native');
      if (at >= 0 && wxt.config.mode !== INK_BROWSER) entrypoints.splice(at, 1);
    },
  },
  manifestVersion: 3,
  zip: { excludeSources: ['store/**'] },
  manifest: ({ browser, mode }) => ({
    name: '__MSG_extName__',
    description: '__MSG_extDescription__',
    default_locale: 'en',
    permissions: [
      ...['storage', 'scripting', 'contextMenus', browser === 'firefox' ? 'theme' : 'management'],
      ...(mode === INK_BROWSER ? ['nativeMessaging', 'nativeMessagingFromContent', 'geckoViewAddons'] : []),
    ],
    host_permissions: ['<all_urls>'],
    icons,
    action: { default_icon: icons, default_title: '__MSG_titleOn__' },
    commands: {
      _execute_action: { suggested_key: { default: 'Alt+Shift+E' } },
    },
    ...(browser === 'firefox' && {
      browser_specific_settings: {
        gecko: {
          id: 'ink-display@andreygladkov',
          strict_min_version: '140.0',
          data_collection_permissions: { required: ['none'] },
        },
        gecko_android: { strict_min_version: '142.0' },
      },
    }),
  }),
});
