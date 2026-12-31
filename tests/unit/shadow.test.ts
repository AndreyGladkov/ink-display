import { describe, expect, it } from 'vitest';
import { shadowRootOf } from '../../lib/shadow';

const root = {} as ShadowRoot;

function elementWith(properties: object): Element {
  return { shadowRoot: null, ...properties } as unknown as Element;
}

describe('shadowRootOf', () => {
  it('returns an open shadow root', () => {
    expect(shadowRootOf(elementWith({ shadowRoot: root }))).toBe(root);
  });

  it('reads a closed shadow root from the property Firefox gives extensions', () => {
    expect(shadowRootOf(elementWith({ openOrClosedShadowRoot: root }))).toBe(root);
    expect(shadowRootOf(elementWith({ openOrClosedShadowRoot: null }))).toBeNull();
  });
});
