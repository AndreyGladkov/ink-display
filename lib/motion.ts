const REDUCE = /\(\s*prefers-reduced-motion(?:\s*:\s*reduce)?\s*\)/gi;
const NO_PREFERENCE = /\(\s*prefers-reduced-motion\s*:\s*no-preference\s*\)/gi;
const ALWAYS = '(min-width: 0px)';
const NEVER = '((max-width: 0px) and (min-width: 1px))';

export function forceReducedMotion(query: string): string {
  return query.replace(NO_PREFERENCE, NEVER).replace(REDUCE, ALWAYS);
}

export function withoutSmoothScroll<T>(arg: T): T {
  if (arg && typeof arg === 'object' && (arg as ScrollOptions).behavior === 'smooth') {
    return { ...arg, behavior: 'auto' };
  }
  return arg;
}

type Method = (this: unknown, ...args: unknown[]) => unknown;

function wrap(target: object, name: string, transform: (args: unknown[]) => unknown[]): void {
  const original = (target as Record<string, unknown>)[name];
  if (typeof original !== 'function') return;
  (target as Record<string, Method>)[name] = function (this: unknown, ...args: unknown[]) {
    return (original as Method).apply(this, transform(args));
  };
}

export function installMotionOverrides(win: Window & typeof globalThis, isActive: () => boolean): void {
  wrap(win, 'matchMedia', (args) =>
    isActive() && typeof args[0] === 'string' ? [forceReducedMotion(args[0]), ...args.slice(1)] : args,
  );
  const scrollArgs = (args: unknown[]) => (isActive() ? args.map(withoutSmoothScroll) : args);
  for (const name of ['scroll', 'scrollTo', 'scrollBy']) {
    wrap(win, name, scrollArgs);
    wrap(win.Element.prototype, name, scrollArgs);
  }
  wrap(win.Element.prototype, 'scrollIntoView', scrollArgs);
}
