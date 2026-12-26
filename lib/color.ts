export interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

export type Tone = 'ink' | 'paper';

export const WHITE: Rgba = { r: 255, g: 255, b: 255, a: 1 };
export const MIN_CONTRAST = 7;

const TONE_LEVELS: Record<Tone, number> = { ink: 0, paper: 255 };

const RGB_FUNCTION =
  /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+)(%?))?\s*\)$/i;

export function parseRgb(value: string): Rgba | null {
  const match = RGB_FUNCTION.exec(value.trim());
  if (!match) return null;
  const [, r, g, b, alpha, percent] = match;
  const a = alpha === undefined ? 1 : Number(alpha) / (percent ? 100 : 1);
  return { r: Number(r), g: Number(g), b: Number(b), a };
}

export function composite(top: Rgba, bottom: Rgba): Rgba {
  const a = top.a + bottom.a * (1 - top.a);
  if (a === 0) return { r: 0, g: 0, b: 0, a: 0 };
  const mix = (front: number, back: number) =>
    (front * top.a + back * bottom.a * (1 - top.a)) / a;
  return { r: mix(top.r, bottom.r), g: mix(top.g, bottom.g), b: mix(top.b, bottom.b), a };
}

// Weights of the CSS grayscale(1) matrix (Filter Effects spec), applied by
// browsers to sRGB channel values without linearisation.
export function grayLevel({ r, g, b }: Rgba): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function displayedGray(color: Rgba, inverted: boolean): number {
  const level = grayLevel(color);
  return inverted ? 255 - level : level;
}

export function luminance(level: number): number {
  const channel = level / 255;
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

export function contrastRatio(levelA: number, levelB: number): number {
  const a = luminance(levelA);
  const b = luminance(levelB);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

export function toneFix(text: Rgba, background: Rgba, inverted: boolean): Tone | null {
  const backgroundLevel = displayedGray(background, inverted);
  if (contrastRatio(displayedGray(text, inverted), backgroundLevel) >= MIN_CONTRAST) return null;
  return toneOn(backgroundLevel);
}

export function pureToneFix(text: Rgba, background: Rgba, inverted: boolean): Tone | null {
  const tone = toneOn(displayedGray(background, inverted));
  return Math.round(displayedGray(text, inverted)) === TONE_LEVELS[tone] ? null : tone;
}

function toneOn(backgroundLevel: number): Tone {
  return contrastRatio(0, backgroundLevel) >= contrastRatio(255, backgroundLevel) ? 'ink' : 'paper';
}

export function channelDistance(a: Rgba, b: Rgba): number {
  return Math.max(Math.abs(a.r - b.r), Math.abs(a.g - b.g), Math.abs(a.b - b.b));
}

export function chroma({ r, g, b }: Rgba): number {
  return Math.max(r, g, b) - Math.min(r, g, b);
}

export function hue({ r, g, b }: Rgba): number {
  const max = Math.max(r, g, b);
  const range = max - Math.min(r, g, b);
  if (range === 0) return 0;
  const sector = max === r ? (g - b) / range : max === g ? (b - r) / range + 2 : (r - g) / range + 4;
  return (sector * 60 + 360) % 360;
}

// Reds, oranges and yellows: deletions, errors and warnings across sites.
export function isWarm(color: Rgba): boolean {
  const angle = hue(color);
  return angle < 70 || angle >= 330;
}

export function isDark(background: Rgba): boolean {
  return contrastRatio(255, grayLevel(background)) > contrastRatio(0, grayLevel(background));
}
