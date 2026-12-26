export interface ContentScript {
  id: string;
  js?: string[];
  css?: string[];
  matches?: string[];
  excludeMatches?: string[];
  allFrames?: boolean;
  runAt?: string;
  world?: string;
}

// Browsers report file paths without the leading slash they were registered
// with and leave defaults out.
function signature(script: ContentScript): string {
  const files = (paths: string[] = []) => paths.map((path) => path.replace(/^\//, ''));
  return JSON.stringify([
    script.id,
    files(script.js),
    files(script.css),
    script.matches ?? [],
    script.excludeMatches ?? [],
    script.allFrames ?? false,
    script.runAt ?? 'document_idle',
    script.world ?? 'ISOLATED',
  ]);
}

export function isRegistered(registered: ContentScript[], wanted: ContentScript[]): boolean {
  const present = new Set(registered.map(signature));
  return registered.length === wanted.length && wanted.every((script) => present.has(signature(script)));
}

export function hasSameIds(registered: ContentScript[], wanted: ContentScript[]): boolean {
  const ids = new Set(registered.map(({ id }) => id));
  return registered.length === wanted.length && wanted.every(({ id }) => ids.has(id));
}
