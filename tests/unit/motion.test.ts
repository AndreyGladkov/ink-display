import { describe, expect, it } from 'vitest';
import { forceReducedMotion, withoutSmoothScroll } from '../../lib/motion';

describe('forceReducedMotion', () => {
  it('makes reduce queries always match', () => {
    expect(forceReducedMotion('(prefers-reduced-motion: reduce)')).toBe('(min-width: 0px)');
    expect(forceReducedMotion('(prefers-reduced-motion)')).toBe('(min-width: 0px)');
  });

  it('makes no-preference queries never match', () => {
    expect(forceReducedMotion('screen and (prefers-reduced-motion: no-preference)')).toBe(
      'screen and ((max-width: 0px) and (min-width: 1px))',
    );
  });

  it('leaves unrelated queries untouched', () => {
    expect(forceReducedMotion('(max-width: 600px)')).toBe('(max-width: 600px)');
  });
});

describe('withoutSmoothScroll', () => {
  it('replaces smooth behaviour', () => {
    expect(withoutSmoothScroll({ top: 10, behavior: 'smooth' })).toEqual({ top: 10, behavior: 'auto' });
  });

  it('passes other arguments through', () => {
    expect(withoutSmoothScroll(10)).toBe(10);
    expect(withoutSmoothScroll(true)).toBe(true);
    const options = { top: 10 };
    expect(withoutSmoothScroll(options)).toBe(options);
  });
});
