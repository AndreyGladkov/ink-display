export type ShadowTreatment = 'ring' | 'none';

export function splitTopLevel(value: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < value.length; i++) {
    const char = value[i];
    if (char === '(') depth++;
    else if (char === ')') depth--;
    else if (char === ',' && depth === 0) {
      parts.push(value.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(value.slice(start).trim());
  return parts.filter(Boolean);
}

interface Shadow {
  inset: boolean;
  blur: number;
  visible: boolean;
}

const COLOR_FUNCTION = /[a-z-]+\([^)]*\)/i;
const LENGTH = /-?[\d.]+px/g;

function parseShadow(layer: string): Shadow {
  const color = COLOR_FUNCTION.exec(layer)?.[0];
  const rest = color ? layer.replace(color, '') : layer;
  const lengths = (rest.match(LENGTH) ?? []).map(parseFloat);
  return {
    inset: /\binset\b/.test(rest),
    blur: lengths[2] ?? 0,
    visible: (color === undefined || colorAlpha(color) > 0) && !/\btransparent\b/.test(rest),
  };
}

// Computed styles keep modern colour syntaxes as authored, oklch(0 0 0 / 0)
// among them, so the alpha is read from any colour function: after a slash,
// or as the fourth argument of the legacy comma syntax.
export function colorAlpha(color: string): number {
  const args = /\(([^)]*)\)/.exec(color)?.[1];
  if (args === undefined) return 1;
  const commaArgs = args.split(',');
  const alpha = args.includes('/') ? args.slice(args.lastIndexOf('/') + 1) : commaArgs.length === 4 ? commaArgs[3]! : null;
  if (alpha === null) return 1;
  const value = alpha.trim();
  if (value === 'none') return 0;
  const number = parseFloat(value);
  if (Number.isNaN(number)) return 1;
  return value.endsWith('%') ? number / 100 : number;
}

export function shadowTreatment(boxShadow: string): ShadowTreatment | null {
  if (!boxShadow || boxShadow === 'none') return null;
  const visible = splitTopLevel(boxShadow)
    .map(parseShadow)
    .filter((shadow) => shadow.visible);
  const blurred = visible.filter((shadow) => shadow.blur > 0);
  if (blurred.length === 0) return null;
  if (blurred.some((shadow) => !shadow.inset)) return 'ring';
  // A crisp layer beside blurred inset ones is the element's edge, as with an
  // inset ring and an inner shadow; removing the blur must not remove it.
  return blurred.length < visible.length ? 'ring' : 'none';
}

export function isGradientOnly(backgroundImage: string): boolean {
  if (!backgroundImage || backgroundImage === 'none') return false;
  return splitTopLevel(backgroundImage).every((layer) => /gradient\(/.test(layer));
}

// Computed values spell every colour of a gradient as a function.
export function gradientColors(backgroundImage: string): string[] {
  return backgroundImage.match(/\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([^()]*\)/g) ?? [];
}

export function backgroundUrls(backgroundImage: string): string[] {
  return [...backgroundImage.matchAll(/url\(\s*(["']?)(.*?)\1\s*\)/g)].map((match) => match[2]!);
}

// An icon drawn through a mask is painted with the background colour, which is
// then its ink rather than a surface.
export function isMasked(style: CSSStyleDeclaration): boolean {
  const mask = style.maskImage || style.webkitMaskImage;
  return !!mask && mask !== 'none';
}

export function hasUrlImage(backgroundImage: string): boolean {
  return /url\(/.test(backgroundImage);
}

export function hasDropShadow(filter: string): boolean {
  return /drop-shadow\(/.test(filter);
}

// Splits at white space outside parentheses, as filter functions are listed.
function splitFunctions(value: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (const char of value) {
    if (char === '(') depth++;
    else if (char === ')') depth--;
    if (depth === 0 && /\s/.test(char)) {
      if (current) parts.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  if (current) parts.push(current);
  return parts;
}

export function withoutDropShadows(filter: string): string {
  if (!filter || filter === 'none') return '';
  return splitFunctions(filter)
    .filter((part) => !part.startsWith('drop-shadow('))
    .join(' ');
}

// JPEG keeps no transparency, so it cannot hold an icon cut out to sit on a
// coloured bar; whatever its size, it is a photo.
export function isJpegSource(src: string): boolean {
  return /^data:image\/jpe?g/i.test(src) || /\.jpe?g(?:[?#]|$)/i.test(src);
}

export function isSvgSource(src: string): boolean {
  return /^data:image\/svg/i.test(src) || /\.svg(?:[?#]|$)/i.test(src);
}
