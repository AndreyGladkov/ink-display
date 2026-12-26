// Chrome holds <all_urls> without its file scheme while access to file URLs is
// off: it reports such a pattern as not held, yet grants a request for it
// without asking. So web access is what is checked, and only access held after
// the request counts as gained.
export const HOST_ACCESS = { origins: ['*://*/*'] };

export interface AccessApi {
  contains(permissions: typeof HOST_ACCESS): Promise<boolean>;
  request(permissions: typeof HOST_ACCESS): Promise<boolean>;
}

// Firefox grants a request only while the click is being handled, so both
// calls are made before the first await.
export async function gainAccess(permissions: AccessApi): Promise<boolean> {
  const [held, granted] = await Promise.all([permissions.contains(HOST_ACCESS), permissions.request(HOST_ACCESS)]);
  return !held && granted && (await permissions.contains(HOST_ACCESS));
}

// The click that grants missing site access turns the adaptation on rather
// than toggling it: it was meant to make the extension work. A refused request
// still toggles, so access granted to some sites only does not lock the state.
export function stateAfterClick(gained: boolean, enabled: boolean): boolean {
  return gained || !enabled;
}
