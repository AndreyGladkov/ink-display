export const FORCED_HOVER_ATTR = 'data-ink-forced-hover';

const FORCED_HOVER = `[${FORCED_HOVER_ATTR}]`;
// An escaped colon is part of a class name, as in Tailwind's md:hover:block.
const HOVER = /(?<!\\):hover/;
const HOVERS = new RegExp(HOVER.source, 'g');
const REVEALING_PROPERTIES = ['display', 'visibility', 'opacity'];
const URL_VALUE = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^\s"')]*))\s*\)/g;

export interface RuleLike {
  cssText: string;
  selectorText?: string;
  style?: { getPropertyValue(property: string): string };
  cssRules?: Iterable<RuleLike>;
  styleSheet?: SheetLike | null;
}

interface SheetLike {
  cssRules: Iterable<RuleLike>;
  href?: string | null;
  disabled?: boolean;
  media?: { mediaText: string };
}

interface SheetRules {
  rules: RuleLike[];
  base: string | null;
}

export interface ForcedHoverRules {
  css: string[];
  // Selectors of the rules that show or hide something on hover, rewritten
  // to the forced state, to tell whether forcing it revealed anything.
  revealing: string[];
}

export function forcedHoverRules(
  sheets: Iterable<SheetLike>,
  applies: (media: string) => boolean = () => true,
): ForcedHoverRules {
  const inEffect = [...sheets].flatMap((sheet) => [...sheetsInEffect(sheet, null, applies)]);
  return {
    css: inEffect.flatMap(({ rules, base }) => forcedCss(rules, base)),
    revealing: inEffect.flatMap(({ rules }) => revealingSelectors(rules)).map((selector) => forced(selector, null)),
  };
}

// The copies go into a sheet of the page, which carries neither the media
// nor the switch of the sheet they come from; so only sheets in effect are
// copied, imported ones first, as they cascade.
function* sheetsInEffect(sheet: SheetLike, base: string | null, applies: (media: string) => boolean): Generator<SheetRules> {
  const media = sheet.media?.mediaText;
  if (sheet.disabled || (media && !applies(media))) return;
  const own = sheet.href ?? base;
  const rules: RuleLike[] = [];
  for (const rule of rulesOf(sheet)) {
    if (rule.styleSheet) yield* sheetsInEffect(rule.styleSheet, own, applies);
    else rules.push(rule);
  }
  yield { rules, base: own };
}

function forcedCss(rules: Iterable<RuleLike>, base: string | null): string[] {
  const css: string[] = [];
  for (const rule of rules) {
    if (rule.selectorText !== undefined) {
      if (HOVER.test(rule.cssText)) css.push(forced(rule.cssText, base));
    } else if (rule.cssRules) {
      const inner = forcedCss(rule.cssRules, base);
      if (inner.length === 0) continue;
      const prelude = rule.cssText.slice(0, rule.cssText.indexOf('{'));
      css.push(`${prelude}{\n${inner.join('\n')}\n}`);
    }
  }
  return css;
}

// Nested style rules carry their own selector relative to the enclosing one,
// and declarations nested in an at-rule apply to the enclosing selector.
function revealingSelectors(rules: Iterable<RuleLike>, parent?: string): string[] {
  const selectors: string[] = [];
  for (const rule of rules) {
    if (rule.selectorText !== undefined) {
      const selector = parent === undefined ? rule.selectorText : nestedSelector(rule.selectorText, parent);
      if (reveals(selector, rule)) selectors.push(selector);
      if (rule.cssRules) selectors.push(...revealingSelectors(rule.cssRules, selector));
    } else if (rule.cssRules) {
      selectors.push(...revealingSelectors(rule.cssRules, parent));
    } else if (parent !== undefined && reveals(parent, rule)) {
      selectors.push(parent);
    }
  }
  return selectors;
}

function nestedSelector(selector: string, parent: string): string {
  return selector.includes('&') ? selector.replaceAll('&', `:is(${parent})`) : `:is(${parent}) :is(${selector})`;
}

function reveals(selector: string, rule: RuleLike): boolean {
  return HOVER.test(selector) && REVEALING_PROPERTIES.some((p) => rule.style?.getPropertyValue(p));
}

function forced(cssText: string, base: string | null): string {
  const hovered = cssText.replace(HOVERS, FORCED_HOVER);
  return base === null ? hovered : withAbsoluteUrls(hovered, base);
}

// A rule serializes its urls as written, relative to the sheet it came from;
// in a sheet of the page they would resolve against the page instead.
function withAbsoluteUrls(cssText: string, base: string): string {
  return cssText.replace(URL_VALUE, (whole, double?: string, single?: string, bare?: string) => {
    try {
      return `url("${new URL(double ?? single ?? bare ?? '', base).href}")`;
    } catch {
      return whole;
    }
  });
}

// Stylesheets from other origins without CORS, imported ones included, keep
// their rules from scripts; their hover menus stay out of reach.
function rulesOf(sheet: SheetLike): Iterable<RuleLike> {
  try {
    return sheet.cssRules;
  } catch {
    return [];
  }
}

// Scripts cannot put an element into :hover, so menus that CSS opens on hover
// stay shut for link hints. The page's :hover rules are copied with the
// pseudo-class swapped for an attribute, which is set on the target and its
// ancestors as a pointer resting on the target would hover them all. The real
// pointer takes over as soon as the user moves or presses it.
export class ForcedHover {
  private style: HTMLStyleElement | null = null;
  private chain: Element[] = [];

  constructor(private readonly doc: Document) {}

  get active(): boolean {
    return this.chain.length > 0;
  }

  // Returns whether hovering the target revealed elements beyond the target
  // and its ancestors, such as a submenu.
  hover(target: Element): boolean {
    const view = this.doc.defaultView!;
    const rules = forcedHoverRules(this.doc.styleSheets, (media) => view.matchMedia(media).matches);
    const before = this.matching(rules.revealing);
    this.unmark();
    for (let el: Element | null = target; el; el = el.parentElement) {
      el.setAttribute(FORCED_HOVER_ATTR, '');
      this.chain.push(el);
    }
    this.install(rules.css.join('\n'));
    view.addEventListener('pointermove', this.onPointer, true);
    view.addEventListener('pointerdown', this.onPointer, true);
    return [...this.matching(rules.revealing)].some((el) => !before.has(el) && !this.chain.includes(el));
  }

  readonly clear = (): void => {
    this.unmark();
    this.style?.remove();
    this.style = null;
    const view = this.doc.defaultView!;
    view.removeEventListener('pointermove', this.onPointer, true);
    view.removeEventListener('pointerdown', this.onPointer, true);
  };

  private readonly onPointer = (event: Event): void => {
    if (event.isTrusted) this.clear();
  };

  private unmark(): void {
    for (const el of this.chain) el.removeAttribute(FORCED_HOVER_ATTR);
    this.chain = [];
  }

  private install(css: string): void {
    this.style ??= this.doc.createElement('style');
    this.style.textContent = css;
    if (!this.style.isConnected) (this.doc.head ?? this.doc.documentElement).append(this.style);
  }

  private matching(selectors: string[]): Set<Element> {
    const found = new Set<Element>();
    for (const selector of selectors) {
      try {
        for (const el of this.doc.querySelectorAll(selector)) found.add(el);
      } catch {
        // Selectors with pseudo-elements, or syntax newer than this browser,
        // select no element to compare.
      }
    }
    return found;
  }
}
