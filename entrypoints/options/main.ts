import { browser } from 'wxt/browser';
import { isSettingOn } from '@/lib/settings';

type MessageName = Parameters<typeof browser.i18n.getMessage>[0];

for (const el of document.querySelectorAll<HTMLElement>('[data-message]')) {
  el.textContent = browser.i18n.getMessage(el.dataset.message as MessageName);
}

const boxes = [...document.querySelectorAll<HTMLInputElement>('input[data-setting]')];
const keys = boxes.map((box) => box.dataset.setting!);

void browser.storage.local.get(keys).then((stored) => {
  for (const box of boxes) box.checked = isSettingOn(box.dataset.setting!, stored[box.dataset.setting!]);
});

for (const box of boxes) {
  box.addEventListener('change', () => void browser.storage.local.set({ [box.dataset.setting!]: box.checked }));
}

browser.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  for (const box of boxes) {
    const change = changes[box.dataset.setting!];
    if (change) box.checked = isSettingOn(box.dataset.setting!, change.newValue);
  }
});
