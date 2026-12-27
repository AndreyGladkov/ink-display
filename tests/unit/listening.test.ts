import { expect, test } from 'vitest';
import { hear, Listening, shareListening } from '../../lib/listening';

function pageWith(...media: Array<object>) {
  const view = new EventTarget();
  const doc = { hidden: false, defaultView: view, querySelectorAll: () => media.map((one) => ({ localName: 'video', ...one })) };
  const listening = new Listening(doc as unknown as Document);
  listening.start();
  const told: string[] = [];
  view.addEventListener('visibilitychange', () => told.push(listening.visibilityState));
  const turn = (hidden: boolean): void => {
    doc.hidden = hidden;
    view.dispatchEvent(new Event('visibilitychange'));
  };
  return { listening, told, turn };
}

const sounding = { paused: false, muted: false, volume: 1 };

test('a page that sounds is not told it was hidden, nor that it came back', () => {
  const { listening, told, turn } = pageWith({ paused: true }, sounding);
  turn(true);
  expect([listening.hidden, listening.visibilityState]).toEqual([false, 'visible']);
  turn(false);
  expect(told).toEqual([]);
});

test('a silent page is told as ever', () => {
  for (const media of [[], [{ ...sounding, paused: true }], [{ ...sounding, muted: true }], [{ ...sounding, volume: 0 }]]) {
    const { listening, told, turn } = pageWith(...media);
    turn(true);
    expect(listening.hidden).toBe(true);
    turn(false);
    expect(told).toEqual(['hidden', 'visible']);
  }
});

test('a page paused while hidden is told of the next time', () => {
  const media = { ...sounding };
  const { told, turn } = pageWith(media);
  turn(true);
  media.paused = true;
  turn(false);
  turn(true);
  expect(told).toEqual(['hidden']);
});

test('a player inside a component is found', () => {
  const shadow = { querySelectorAll: () => [{ localName: 'audio', ...sounding }] };
  const { told, turn } = pageWith({ localName: 'x-player', openOrClosedShadowRoot: shadow });
  turn(true);
  expect(told).toEqual([]);
});

test('what only the browser hears counts until it falls silent', () => {
  const { listening, told, turn } = pageWith();
  shareListening(listening);
  hear({ sounding: true });
  hear({ turn: 1 });
  turn(true);
  turn(false);
  expect(told).toEqual([]);
  hear({ sounding: false });
  turn(true);
  expect(told).toEqual(['hidden']);
});
