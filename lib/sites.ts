export const EXCLUDED_SITES_KEY = 'excludedSites';

const ADDRESS = /^[\d.]+$|:/;

// A site stands for its subdomains too, save for a bare IP address, which has none.
export function excludeMatches(sites: string[]): string[] {
  return sites.map((site) => (ADDRESS.test(site) ? `*://${site}/*` : `*://*.${site}/*`));
}

export function isExcluded(url: string | undefined, sites: string[]): boolean {
  if (!url || !URL.canParse(url)) return false;
  const { hostname } = new URL(url);
  return sites.some((site) => hostname === site || (!ADDRESS.test(site) && hostname.endsWith(`.${site}`)));
}

export function sitesOf(stored: unknown): string[] {
  return Array.isArray(stored) ? stored.filter((site): site is string => typeof site === 'string' && site !== '') : [];
}
