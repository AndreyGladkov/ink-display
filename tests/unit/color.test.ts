import { describe, expect, it } from 'vitest';
import { channelDistance, chroma, composite, contrastRatio, grayLevel, hue, isDark, isWarm, parseRgb, pureToneFix, toneFix, WHITE } from '../../lib/color';

const rgb = (r: number, g: number, b: number, a = 1) => ({ r, g, b, a });

describe('parseRgb', () => {
  it('reads legacy comma syntax', () => {
    expect(parseRgb('rgb(10, 20, 30)')).toEqual(rgb(10, 20, 30));
    expect(parseRgb('rgba(10, 20, 30, 0.5)')).toEqual(rgb(10, 20, 30, 0.5));
  });

  it('reads space syntax with slash alpha', () => {
    expect(parseRgb('rgb(10 20 30 / 50%)')).toEqual(rgb(10, 20, 30, 0.5));
  });

  it('rejects other colour functions', () => {
    expect(parseRgb('oklch(0.5 0 0)')).toBeNull();
    expect(parseRgb('transparent')).toBeNull();
  });
});

describe('composite', () => {
  it('keeps an opaque top layer', () => {
    expect(composite(rgb(0, 0, 0), WHITE)).toEqual(rgb(0, 0, 0));
  });

  it('mixes a half transparent layer', () => {
    expect(composite(rgb(0, 0, 0, 0.5), WHITE)).toEqual(rgb(127.5, 127.5, 127.5));
  });
});

describe('contrastRatio', () => {
  it('is 21 between black and white', () => {
    expect(contrastRatio(0, 255)).toBeCloseTo(21);
  });

  it('is symmetric', () => {
    expect(contrastRatio(40, 200)).toBe(contrastRatio(200, 40));
  });
});

describe('grayLevel', () => {
  it('weights green heaviest', () => {
    expect(grayLevel(rgb(0, 255, 0))).toBeGreaterThan(grayLevel(rgb(255, 0, 0)));
  });
});

describe('pureToneFix', () => {
  it('turns readable dark gray text on white black', () => {
    expect(toneFix(rgb(68, 68, 68), WHITE, false)).toBeNull();
    expect(pureToneFix(rgb(68, 68, 68), WHITE, false)).toBe('ink');
  });

  it('leaves text that is already black on white alone', () => {
    expect(pureToneFix(rgb(0, 0, 0), WHITE, false)).toBeNull();
  });

  it('turns light text on a dark background white', () => {
    expect(pureToneFix(rgb(220, 220, 220), rgb(20, 20, 20), false)).toBe('paper');
    expect(pureToneFix(rgb(255, 255, 255), rgb(20, 20, 20), false)).toBeNull();
  });

  it('works in the inverted space of a dark page', () => {
    expect(pureToneFix(rgb(220, 220, 220), rgb(20, 20, 20), true)).toBe('ink');
    expect(pureToneFix(rgb(255, 255, 255), rgb(20, 20, 20), true)).toBeNull();
  });
});

describe('toneFix', () => {
  it('leaves black text on white alone', () => {
    expect(toneFix(rgb(0, 0, 0), WHITE, false)).toBeNull();
  });

  it('darkens light gray text on white', () => {
    expect(toneFix(rgb(170, 170, 170), WHITE, false)).toBe('ink');
  });

  it('accepts AA-only contrast as too low', () => {
    expect(contrastRatio(118, 255)).toBeGreaterThan(4.5);
    expect(toneFix(rgb(118, 118, 118), WHITE, false)).toBe('ink');
  });

  it('fixes red text on green, which collapses to similar grays', () => {
    expect(toneFix(rgb(221, 0, 0), rgb(0, 170, 0), false)).toBe('ink');
  });

  it('lightens dim text on a dark background', () => {
    expect(toneFix(rgb(90, 90, 90), rgb(20, 20, 20), false)).toBe('paper');
  });

  it('works in the inverted space of a dark page', () => {
    expect(toneFix(rgb(90, 90, 90), rgb(20, 20, 20), true)).toBe('ink');
  });
});

describe('isDark', () => {
  it('classifies near-black and near-white', () => {
    expect(isDark(rgb(17, 17, 17))).toBe(true);
    expect(isDark(rgb(240, 240, 240))).toBe(false);
  });
});

describe('channelDistance', () => {
  it('measures the largest difference of a single channel', () => {
    expect(channelDistance(parseRgb('rgb(35, 137, 215)')!, parseRgb('rgb(61, 60, 64)')!)).toBe(151);
    expect(channelDistance(parseRgb('rgb(10, 10, 10)')!, parseRgb('rgb(10, 10, 10)')!)).toBe(0);
  });
});

describe('chroma', () => {
  it('is zero for grays and grows with colour', () => {
    expect(chroma({ r: 250, g: 250, b: 250, a: 1 })).toBe(0);
    expect(chroma({ r: 230, g: 255, b: 236, a: 1 })).toBe(25);
    expect(chroma({ r: 255, g: 0, b: 0, a: 1 })).toBe(255);
  });
});

describe('hue', () => {
  it('places primaries on the colour wheel', () => {
    expect(hue({ r: 255, g: 0, b: 0, a: 1 })).toBe(0);
    expect(hue({ r: 0, g: 255, b: 0, a: 1 })).toBe(120);
    expect(hue({ r: 0, g: 0, b: 255, a: 1 })).toBe(240);
    expect(hue({ r: 255, g: 0, b: 128, a: 1 })).toBeCloseTo(330, 0);
  });
});

describe('isWarm', () => {
  const rgb = (r: number, g: number, b: number) => ({ r, g, b, a: 1 });

  it('counts diff deletions, errors and warnings as warm', () => {
    expect(isWarm(rgb(255, 235, 233))).toBe(true);
    expect(isWarm(rgb(255, 215, 213))).toBe(true);
    expect(isWarm(rgb(255, 248, 197))).toBe(true);
  });

  it('counts diff additions and info as cool', () => {
    expect(isWarm(rgb(230, 255, 236))).toBe(false);
    expect(isWarm(rgb(209, 248, 217))).toBe(false);
    expect(isWarm(rgb(240, 244, 255))).toBe(false);
  });
});
