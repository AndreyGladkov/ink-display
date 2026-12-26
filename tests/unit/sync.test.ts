import { describe, expect, it, vi } from 'vitest';
import { onMissedToggles } from '../../lib/sync';

function pageshow(persisted: boolean): Event {
  return Object.assign(new Event('pageshow'), { persisted });
}

describe('onMissedToggles', () => {
  it('syncs pages restored from the back/forward cache', () => {
    const win = new EventTarget();
    const sync = vi.fn();
    onMissedToggles(win, new EventTarget(), sync);
    win.dispatchEvent(pageshow(false));
    expect(sync).not.toHaveBeenCalled();
    win.dispatchEvent(pageshow(true));
    expect(sync).toHaveBeenCalledOnce();
  });

  it('syncs prerendered pages once they are shown', () => {
    const doc = new EventTarget();
    const sync = vi.fn();
    onMissedToggles(new EventTarget(), doc, sync);
    doc.dispatchEvent(new Event('prerenderingchange'));
    doc.dispatchEvent(new Event('prerenderingchange'));
    expect(sync).toHaveBeenCalledOnce();
  });

  it('stops syncing once its signal aborts', () => {
    const win = new EventTarget();
    const doc = new EventTarget();
    const sync = vi.fn();
    const controller = new AbortController();
    onMissedToggles(win, doc, sync, controller.signal);
    controller.abort();
    win.dispatchEvent(pageshow(true));
    doc.dispatchEvent(new Event('prerenderingchange'));
    expect(sync).not.toHaveBeenCalled();
  });
});
