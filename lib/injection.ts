export const ADAPTER_KEY = 'ink-display.adapter';
export const MOTION_KEY = 'ink-display.motion';
export const DISPLAY_MODE_FLAG = 'ink-display.mode';
export const SYNC_KEY = 'ink-display.sync';
export const VIM_KEY = 'ink-display.vim';

export const ADAPTER_SCRIPT = '/content-scripts/ink.js';
export const ADAPTER_STYLE = '/content-scripts/ink.css';
export const MOTION_SCRIPT = '/content-scripts/motion.js';
export const MONOCHROME_SCRIPT = '/content-scripts/monochrome.js';
export const KALEIDO_SCRIPT = '/content-scripts/kaleido.js';
export const SYNC_SCRIPT = '/content-scripts/sync.js';
export const VIM_SCRIPT = '/content-scripts/vim.js';
export const VIM_STYLE = '/content-scripts/vim.css';

export const SYNC_MESSAGE = 'ink-display.sync';

export const DISPLAY_MESSAGE = 'ink-display.display';

export interface DisplayMessage {
  type: typeof DISPLAY_MESSAGE;
  enabled: boolean;
  excluded: string[];
}

export interface SyncMessage {
  type: typeof SYNC_MESSAGE;
  adapted: boolean;
}
