import { ROOT_ATTR } from '@/lib/attributes';
import { MOTION_KEY } from '@/lib/injection';
import { installMotionOverrides } from '@/lib/motion';

export default defineContentScript({
  matches: ['<all_urls>'],
  registration: 'runtime',
  world: 'MAIN',
  noScriptStartedPostMessage: true,
  main() {
    const scope = window as unknown as Record<symbol, boolean | undefined>;
    if (scope[Symbol.for(MOTION_KEY)]) return;
    scope[Symbol.for(MOTION_KEY)] = true;
    installMotionOverrides(window, () => document.documentElement?.hasAttribute(ROOT_ATTR) ?? false);
  },
});
