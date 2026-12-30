# Ink Display

A browser extension that makes websites readable on e-ink screens.

[Chrome Web Store](https://chromewebstore.google.com/detail/ink-display/lmlhedlohpolmgmikflkebjmlimjohii) · [Firefox Add-ons](https://addons.mozilla.org/firefox/addon/ink-display/) (desktop and Android)

![A page before and after, in grayscale mode](store/chrome-web-store/1-light-page.png)

## What it does

- Adapts pages to pure black and white, grayscale, or Kaleido color
- Makes dark sites light
- Replaces shadows and gradients with plain outlines
- Stops animations and autoplaying video

Alt+Shift+E, or a click on the toolbar icon, switches it on and off.

## Settings

| Setting | Default |
| --- | --- |
| Display mode | Pure black and white |
| Vim navigation | off |
| Page buttons at the bottom of the screen | off |

For a color BOOX with a Kaleido screen, choose **Kaleido color (BOOX)** under **Display mode** in the extension settings or in the toolbar icon's context menu. It keeps color and maps page pixels to a 4,096-color approximation (16 levels per sRGB channel). The actual gamut depends on the device.

With Vim navigation on:

| Key | Action |
| --- | --- |
| `j` / `k` | next / previous page |
| `h` / `l` | page left / right |
| `gg` / `G` | start / end of the page |
| `f` / `Shift+F` | follow a link / open it in a new tab |
| `/`, then `n` / `N` | search, next / previous match |

## Permissions

The extension collects no data and makes no network requests of its own.

| Permission | Why |
| --- | --- |
| Access to all sites | restyles every page you open |
| `storage` | keeps your settings |
| `scripting` | applies and removes the styles in open tabs |
| `contextMenus` | settings in the menu of the toolbar icon |
| `management` (Chrome) | switches the companion Ink Display Theme, if installed, together with the extension |
| `theme` (Firefox) | makes the browser's own interface black and white |

## Development

Requires Node.js and Yarn 1.

```sh
yarn install
yarn dev            # Chrome with live reload
yarn dev:firefox
yarn build          # .output/chrome-mv3
yarn build:firefox  # .output/firefox-mv3
```

To install a build in Chrome, open `chrome://extensions`, turn on developer mode and load `.output/chrome-mv3` as an unpacked extension.

```sh
yarn typecheck
yarn test
npx playwright install chromium
yarn test:e2e
```

The Chrome theme is in `theme/`, and demo pages are in `store/demo/`.

## License

[MIT](LICENSE)
