import { describe, expect, it } from 'vitest';
import { hasSameIds, isRegistered } from '../../lib/registration';

const adapter = {
  id: 'ink-display',
  js: ['/content-scripts/ink.js'],
  css: ['/content-scripts/ink.css'],
  matches: ['<all_urls>'],
  allFrames: true,
  runAt: 'document_start',
};
const sync = { id: 'ink-display-sync', js: ['/content-scripts/sync.js'], matches: ['<all_urls>'] };

describe('isRegistered', () => {
  it('accepts the scripts as the browser reports them back', () => {
    const reported = [
      { ...adapter, js: ['content-scripts/ink.js'], css: ['content-scripts/ink.css'], world: 'ISOLATED' },
      { ...sync, js: ['content-scripts/sync.js'], runAt: 'document_idle', allFrames: false },
    ];
    expect(isRegistered(reported, [adapter, sync])).toBe(true);
  });

  it('asks for registration when a script is missing, extra or changed', () => {
    expect(isRegistered([sync], [adapter, sync])).toBe(false);
    expect(isRegistered([adapter, sync], [sync])).toBe(false);
    expect(isRegistered([{ ...adapter, world: 'MAIN' }, sync], [adapter, sync])).toBe(false);
  });
});

describe('hasSameIds', () => {
  it('accepts the same scripts with other files, which can be updated in place', () => {
    const flagged = { ...adapter, js: ['/content-scripts/monochrome.js', '/content-scripts/ink.js'] };
    expect(hasSameIds([sync, adapter], [flagged, sync])).toBe(true);
  });

  it('rejects a set that adds or drops a script', () => {
    expect(hasSameIds([sync], [sync, adapter])).toBe(false);
    expect(hasSameIds([sync, adapter], [sync])).toBe(false);
  });
});
