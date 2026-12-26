const PRESSING = Symbol.for('ink-display.pressing');

type Scope = typeof globalThis & { [PRESSING]?: boolean };

// Link hints dispatch untrusted events on the user's behalf. Content scripts
// of one extension share an isolated world, so the adapter, a separate script,
// reads this flag while the events are dispatched synchronously.
export function pressForUser(press: () => void): void {
  const scope = globalThis as Scope;
  scope[PRESSING] = true;
  try {
    press();
  } finally {
    scope[PRESSING] = false;
  }
}

export function isPressedForUser(): boolean {
  return (globalThis as Scope)[PRESSING] === true;
}
