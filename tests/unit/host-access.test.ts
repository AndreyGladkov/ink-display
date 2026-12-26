import { describe, expect, it } from 'vitest';
import { type AccessApi, gainAccess, stateAfterClick } from '../../lib/host-access';

function permissions(held: boolean[], granted: boolean): AccessApi & { order: string[] } {
  const order: string[] = [];
  return {
    order,
    contains: () => {
      order.push('contains');
      return Promise.resolve(held.shift()!);
    },
    request: () => {
      order.push('request');
      return Promise.resolve(granted);
    },
  };
}

describe('gainAccess', () => {
  it('requests access before awaiting anything', () => {
    const api = permissions([false, true], true);
    void gainAccess(api);
    expect(api.order).toEqual(['contains', 'request']);
  });

  it('counts access held after a granted request as gained', async () => {
    expect(await gainAccess(permissions([false, true], true))).toBe(true);
  });

  it('gains nothing when access was already held', async () => {
    expect(await gainAccess(permissions([true, true], true))).toBe(false);
  });

  it('gains nothing when the request is refused', async () => {
    expect(await gainAccess(permissions([false, false], false))).toBe(false);
  });

  it('gains nothing from a granted request that leaves access missing', async () => {
    expect(await gainAccess(permissions([false, false], true))).toBe(false);
  });
});

describe('stateAfterClick', () => {
  it('toggles without gained access', () => {
    expect(stateAfterClick(false, true)).toBe(false);
    expect(stateAfterClick(false, false)).toBe(true);
  });

  it('turns the adaptation on when the click gains site access', () => {
    expect(stateAfterClick(true, true)).toBe(true);
    expect(stateAfterClick(true, false)).toBe(true);
  });
});
