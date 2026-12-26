import { expect, test } from 'vitest';
import { excludeMatches, isExcluded, sitesOf } from '../../lib/sites';

test('a site is excluded with its subdomains and nothing that only ends alike', () => {
  const sites = ['example.com', '192.168.1.1'];
  expect(excludeMatches(sites)).toEqual(['*://*.example.com/*', '*://192.168.1.1/*']);
  for (const url of ['https://example.com/', 'http://maps.example.com/a?b', 'http://192.168.1.1:8080/']) expect(isExcluded(url, sites)).toBe(true);
  for (const url of ['https://notexample.com/', 'about:blank', 'nonsense', undefined, 'https://example.com.org/']) expect(isExcluded(url, sites)).toBe(false);
});

test('anything stored but site names is left out', () => {
  expect(sitesOf(undefined)).toEqual([]);
  expect(sitesOf('example.com')).toEqual([]);
  expect(sitesOf(['example.com', 5, ''])).toEqual(['example.com']);
});
