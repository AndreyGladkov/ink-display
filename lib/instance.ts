export interface Instance {
  isAlive(): boolean;
  dispose(): void;
}

// A content script is run again in a tab both by a double injection and by an
// update of the extension. Content scripts of one extension share their world,
// so the run that comes first is found under the key: a live one is kept,
// while one orphaned by the update, whose listeners still fire, is taken down.
// A run orphaned by the extension being turned off or removed gets no
// successor to take it down, so its handlers ask whether they are orphaned,
// which takes the run down once it is.
export function startOnce(
  scope: object,
  key: string,
  isAlive: () => boolean,
  start: (isOrphaned: () => boolean) => () => void,
): boolean {
  const slots = scope as Record<symbol, Instance | undefined>;
  const slot = Symbol.for(key);
  const previous = slots[slot];
  if (previous?.isAlive()) return false;
  if (previous) takeDown(previous);
  let dispose: (() => void) | null = null;
  const instance: Instance = {
    isAlive,
    dispose() {
      const disposing = dispose;
      dispose = null;
      disposing?.();
    },
  };
  const isOrphaned = (): boolean => {
    if (isAlive()) return false;
    takeDown(instance);
    return true;
  };
  dispose = start(isOrphaned);
  slots[slot] = instance;
  return true;
}

function takeDown(instance: Instance): void {
  try {
    instance.dispose();
  } catch (error) {
    // An orphan's calls into the extension API throw once its context is gone.
    console.debug(error);
  }
}
