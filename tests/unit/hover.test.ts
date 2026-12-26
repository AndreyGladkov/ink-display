import { describe, expect, it } from 'vitest';
import { FORCED_HOVER_ATTR, forcedHoverRules, type RuleLike } from '../../lib/hover';

const FORCED = `[${FORCED_HOVER_ATTR}]`;

function forcedFromSheet(rules: Iterable<RuleLike>) {
  return forcedHoverRules([{ cssRules: rules }]);
}

function styleRule(selectorText: string, declarations: Record<string, string>) {
  const body = Object.entries(declarations)
    .map(([property, value]) => `${property}: ${value};`)
    .join(' ');
  return {
    selectorText,
    cssText: `${selectorText} { ${body} }`,
    style: { getPropertyValue: (property: string) => declarations[property] ?? '' },
  };
}

describe('forced hover', () => {
  it('copies only rules that use :hover, with the attribute in its place', () => {
    const rules = forcedFromSheet([
      styleRule('.item', { color: 'red' }),
      styleRule('.item:hover', { color: 'blue' }),
      styleRule('li:not(:hover) > ul', { display: 'none' }),
    ]);
    expect(rules.css).toEqual([`.item${FORCED} { color: blue; }`, `li:not(${FORCED}) > ul { display: none; }`]);
  });

  it('leaves the escaped colons of class names such as Tailwind variants alone', () => {
    const rules = forcedFromSheet([
      styleRule('.md\\:hover\\:block:hover', { display: 'block' }),
      styleRule('.text-\\[\\:hover\\]', { color: 'red' }),
    ]);
    expect(rules.css).toEqual([`.md\\:hover\\:block${FORCED} { display: block; }`]);
    expect(rules.revealing).toEqual([`.md\\:hover\\:block${FORCED}`]);
  });

  it('tells rules that show or hide something from those that only restyle', () => {
    const rules = forcedFromSheet([
      styleRule('.item:hover', { color: 'blue' }),
      styleRule('.submenu:hover > .dropdown-menu', { display: 'block' }),
      styleRule('.card:hover .tip', { opacity: '1' }),
    ]);
    expect(rules.revealing).toEqual([`.submenu${FORCED} > .dropdown-menu`, `.card${FORCED} .tip`]);
  });

  it('keeps hover rules inside their at-rules and leaves the rest of the block out', () => {
    const media = {
      cssText: '@media (min-width: 992px) { .a { color: red; } .submenu:hover > ul { display: block; } }',
      cssRules: [styleRule('.a', { color: 'red' }), styleRule('.submenu:hover > ul', { display: 'block' })],
    };
    const keyframes = { cssText: '@keyframes spin { to { rotate: 1turn; } }', cssRules: [{ cssText: 'to { rotate: 1turn; }' }] };
    const rules = forcedFromSheet([media, keyframes]);
    expect(rules.css).toEqual([`@media (min-width: 992px) {\n.submenu${FORCED} > ul { display: block; }\n}`]);
    expect(rules.revealing).toEqual([`.submenu${FORCED} > ul`]);
  });

  it('reads rules that can be walked only once, as a document yields them', () => {
    function* sheet() {
      yield styleRule('li:hover > ul', { display: 'block' });
    }
    expect(forcedFromSheet(sheet())).toEqual({
      css: [`li${FORCED} > ul { display: block; }`],
      revealing: [`li${FORCED} > ul`],
    });
  });

  it('reads hover rules of imported stylesheets', () => {
    const imported = { cssText: '@import url(menu.css);', styleSheet: { cssRules: [styleRule('li:hover > ul', { display: 'block' })] } };
    expect(forcedFromSheet([imported]).css).toEqual([`li${FORCED} > ul { display: block; }`]);
  });

  it('skips imported stylesheets whose rules another origin keeps from scripts', () => {
    const crossOrigin = {
      get cssRules(): never {
        throw new DOMException('Cannot access rules', 'SecurityError');
      },
    };
    const rules = forcedFromSheet([
      { cssText: '@import url(https://fonts.example/css);', styleSheet: crossOrigin },
      styleRule('li:hover > ul', { display: 'block' }),
    ]);
    expect(rules.css).toEqual([`li${FORCED} > ul { display: block; }`]);
    expect(rules.revealing).toEqual([`li${FORCED} > ul`]);
  });

  it('resolves nested rules against the selector they are nested in', () => {
    const menu = {
      ...styleRule('.menu', { color: 'black' }),
      cssText: '.menu { color: black; & li:hover > ul { display: block; } }',
      cssRules: [
        styleRule('& li:hover > ul', { display: 'block' }),
        styleRule('a:hover', { color: 'blue' }),
        styleRule('.tip:hover', { opacity: '1' }),
      ],
    };
    const card = {
      ...styleRule('.card:hover', {}),
      cssRules: [
        {
          cssText: '@media (hover: hover) { visibility: visible; }',
          cssRules: [{ cssText: 'visibility: visible;', style: { getPropertyValue: (p: string) => (p === 'visibility' ? 'visible' : '') } }],
        },
      ],
    };
    expect(forcedFromSheet([menu, card]).revealing).toEqual([
      `:is(.menu) li${FORCED} > ul`,
      `:is(.menu) :is(.tip${FORCED})`,
      `.card${FORCED}`,
    ]);
  });

  it('copies no rules of sheets switched off or meant for other media, imported ones included', () => {
    const rule = styleRule('li:hover > ul', { display: 'block' });
    const printImport = { cssText: '@import url(print.css) print;', styleSheet: { cssRules: [rule], media: { mediaText: 'print' } } };
    const rules = forcedHoverRules(
      [
        { cssRules: [rule], disabled: true },
        { cssRules: [rule], media: { mediaText: 'print' } },
        { cssRules: [printImport], media: { mediaText: '' } },
        { cssRules: [styleRule('a:hover', { opacity: '1' })], media: { mediaText: 'screen' } },
      ],
      (media) => media === 'screen',
    );
    expect(rules.css).toEqual([`a${FORCED} { opacity: 1; }`]);
    expect(rules.revealing).toEqual([`a${FORCED}`]);
  });

  it('resolves urls against the sheet they come from, an imported one against its own', () => {
    const menu = {
      selectorText: '.menu:hover .sub',
      cssText: `.menu:hover .sub { background: url("../img/bg.png"), url(data:image/gif;base64,R0lG); cursor: url('/c.cur'), auto; }`,
    };
    const imported = {
      cssText: '@import url(parts/tip.css);',
      styleSheet: { href: 'https://cdn.example.com/css/parts/tip.css', cssRules: [styleRule('.tip:hover', { background: 'url("tip.png")' })] },
    };
    const rules = forcedHoverRules([
      { href: 'https://cdn.example.com/css/site.css', cssRules: [imported, menu] },
      { href: null, cssRules: [styleRule('.own:hover', { background: 'url("own.png")' })] },
    ]);
    expect(rules.css).toEqual([
      `.tip${FORCED} { background: url("https://cdn.example.com/css/parts/tip.png"); }`,
      `.menu${FORCED} .sub { background: url("https://cdn.example.com/img/bg.png"), url("data:image/gif;base64,R0lG"); cursor: url("https://cdn.example.com/c.cur"), auto; }`,
      `.own${FORCED} { background: url("own.png"); }`,
    ]);
  });
});
