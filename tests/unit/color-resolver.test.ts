import { describe, expect, it } from 'vitest';
import { createColorResolver } from '../../lib/color-resolver';

describe('createColorResolver', () => {
  const grey = { r: 128, g: 128, b: 128, a: 1 };

  it('parses rgb() without painting it', () => {
    const painted: string[] = [];
    const resolve = createColorResolver((value) => (painted.push(value), grey));
    expect(resolve('rgba(1, 2, 3, 0.5)')).toEqual({ r: 1, g: 2, b: 3, a: 0.5 });
    expect(painted).toEqual([]);
  });

  it('paints each other colour once', () => {
    const painted: string[] = [];
    const resolve = createColorResolver((value) => (painted.push(value), grey));
    expect(resolve('oklch(0.6 0 0)')).toEqual(grey);
    expect(resolve('oklch(0.6 0 0)')).toEqual(grey);
    expect(painted).toEqual(['oklch(0.6 0 0)']);
  });

  it('keeps a bounded number of painted colours, dropping the oldest first', () => {
    const painted: string[] = [];
    const resolve = createColorResolver((value) => (painted.push(value), grey));
    for (let i = 0; i < 1000; i++) resolve(`oklch(0.5 0.1 ${i})`);
    painted.length = 0;
    resolve('oklch(0.5 0.1 999)');
    resolve('oklch(0.5 0.1 0)');
    expect(painted).toEqual(['oklch(0.5 0.1 0)']);
  });
});
