import type { PageTone } from './attributes';
import { splitTopLevel } from './css-values';

const COMMENTS = /\/\*[\s\S]*?\*\//g;
const RULES = /([^{}]+)\{([^{}]*)\}/g;
const ROOT_COMPOUND = /^html((?:\[[^\]]*\])+)\s*/;
const NEGATIONS = /:not\([^)]*\)/g;
const MARK = /\[data-ink-/;

// The root's filter does not reach the top layer, so a modal dialog or popover
// inside a component takes a filter of its own. The filter comes from the root,
// through inheritance, to follow the tone and to fall away when the adaptation
// is off, even in a sheet left behind by a stale copy of the extension.
const TOP_LAYER_RULE =
  ':is(:modal, :popover-open, :fullscreen):not(ink-display-hints, ink-display-search, ink-display-pager, [data-ink-layer])' +
  ' { filter: var(--ink-display-layer-filter) !important; }';

// The rules of the document reach into no shadow tree, and Firefox has no
// :host-context() to ask there for the state of the root, so the rules of the
// marks are rewritten for the state the root is in.
export function shadowStyle(documentStyle: string, tone: PageTone, monochrome: boolean): string {
  const rules = [...documentStyle.replace(COMMENTS, '').matchAll(RULES)].flatMap(([, prelude, body]) => {
    const selectors = splitTopLevel(prelude!.trim()).flatMap((selector) => selectorInShadow(selector, tone, monochrome) ?? []);
    return selectors.length > 0 ? [`${selectors.join(', ')} {${body}}`] : [];
  });
  return [TOP_LAYER_RULE, ...rules].join('\n');
}

function selectorInShadow(selector: string, tone: PageTone, monochrome: boolean): string | null {
  const conditions = ROOT_COMPOUND.exec(selector)?.[1] ?? '';
  if (conditions.includes("='dark'") && tone !== 'dark') return null;
  if (conditions.includes('[data-ink-monochrome]') && !monochrome) return null;
  const inner = selector.replace(ROOT_COMPOUND, '');
  return MARK.test(inner.replace(NEGATIONS, '')) ? inner : null;
}
