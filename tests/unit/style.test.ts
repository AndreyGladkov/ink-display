import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { KALEIDO_ATTR, MONOCHROME_ATTR, ROOT_ATTR } from '../../lib/attributes';
import { splitTopLevel } from '../../lib/css-values';

const ROOT_ONLY_ATTRS = [ROOT_ATTR, MONOCHROME_ATTR, KALEIDO_ATTR];
const CUSTOM_PROPERTY = /(^|[;\s])--[\w-]+\s*:/;

interface Rule {
  selectors: string[];
  body: string;
}

function rulesOf(css: string): Rule[] {
  const rules = css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g);
  return [...rules]
    .filter(([, prelude]) => !prelude!.trim().startsWith('@'))
    .map(([, prelude, body]) => ({ selectors: splitTopLevel(prelude!.trim()), body: body! }));
}

function compoundsOf(selector: string): string[] {
  const compounds: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < selector.length; i++) {
    const char = selector[i]!;
    if (char === '(' || char === '[') depth++;
    else if (char === ')' || char === ']') depth--;
    else if (depth === 0 && /[\s>+~]/.test(char)) {
      compounds.push(selector.slice(start, i));
      start = i + 1;
    }
  }
  compounds.push(selector.slice(start));
  return compounds.filter((compound) => compound.trim());
}

function attributesIn(compound: string): string[] {
  return [...compound.matchAll(/\[([\w-]+)/g)].map(([, name]) => name!);
}

function isMarkedElement(compound: string): boolean {
  return attributesIn(compound).some((attr) => !ROOT_ONLY_ATTRS.includes(attr));
}

describe('content style', () => {
  const rules = rulesOf(readFileSync('entrypoints/ink.content/style.css', 'utf8'));

  it('styles descendants only through attributes of the root, not through the marks of elements', () => {
    const ancestors = rules.flatMap(({ selectors }) => selectors.flatMap((selector) => compoundsOf(selector).slice(0, -1)));
    expect(ancestors.filter(isMarkedElement)).toEqual([]);
  });

  // A custom property inherits, so one a mark sets restyles the whole subtree
  // of the marked element each time a scan takes the mark off and puts it back.
  // The top layer holds only dialogs and popovers, small trees.
  it('sets custom properties only on the root and inside the top layer', () => {
    const marked = rules
      .filter(({ body }) => CUSTOM_PROPERTY.test(body))
      .flatMap(({ selectors }) => selectors)
      .filter((selector) => isMarkedElement(compoundsOf(selector).at(-1)!) && !selector.includes(':modal'));
    expect(marked).toEqual([]);
  });

  it('reads the compounds of selectors', () => {
    expect(compoundsOf("html[data-ink-display] :is(:modal, :popover-open) [data-ink-border~='top']")).toEqual([
      'html[data-ink-display]',
      ':is(:modal, :popover-open)',
      "[data-ink-border~='top']",
    ]);
  });
});
