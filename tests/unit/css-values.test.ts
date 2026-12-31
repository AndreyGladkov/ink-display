import { describe, expect, it } from 'vitest';
import {
  backgroundUrls,
  colorAlpha,
  gradientColors,
  hasDropShadow,
  hasUrlImage,
  isGradientOnly,
  isJpegSource,
  isSvgSource,
  shadowTreatment,
  splitTopLevel,
} from '../../lib/css-values';

describe('splitTopLevel', () => {
  it('ignores commas inside functions', () => {
    expect(splitTopLevel('rgba(0, 0, 0, 0.2) 0px 2px 4px 0px, rgb(1, 2, 3) 0px 0px 0px 1px')).toEqual([
      'rgba(0, 0, 0, 0.2) 0px 2px 4px 0px',
      'rgb(1, 2, 3) 0px 0px 0px 1px',
    ]);
  });
});

describe('shadowTreatment', () => {
  it('ignores none', () => {
    expect(shadowTreatment('none')).toBeNull();
  });

  it('turns a blurred elevation shadow into a ring', () => {
    expect(shadowTreatment('rgba(0, 0, 0, 0.3) 0px 2px 8px 0px')).toBe('ring');
  });

  it('leaves crisp shadows used as borders', () => {
    expect(shadowTreatment('rgb(204, 204, 204) 0px 0px 0px 1px')).toBeNull();
    expect(shadowTreatment('rgb(204, 204, 204) 0px -1px 0px 0px inset')).toBeNull();
  });

  it('removes blurred inset shadows', () => {
    expect(shadowTreatment('rgba(0, 0, 0, 0.3) 0px 2px 6px 0px inset')).toBe('none');
  });

  it('keeps the edge that a crisp inset ring draws beside a blurred inner shadow', () => {
    expect(shadowTreatment('rgb(209, 213, 219) 0px 0px 0px 1px inset, rgba(0, 0, 0, 0.06) 0px 2px 4px 0px inset')).toBe('ring');
    expect(shadowTreatment('rgba(0, 0, 0, 0) 0px 0px 0px 1px inset, rgba(0, 0, 0, 0.06) 0px 2px 4px 0px inset')).toBe('none');
  });

  it('ignores fully transparent shadows', () => {
    expect(shadowTreatment('rgba(0, 0, 0, 0) 0px 4px 12px 0px')).toBeNull();
    expect(shadowTreatment('oklch(0 0 0 / 0) 0px 4px 12px 0px')).toBeNull();
    expect(shadowTreatment('oklab(0 0 0 / 0%) 0px 4px 12px 0px')).toBeNull();
    expect(shadowTreatment('oklch(0 0 0 / 0.2) 0px 4px 12px 0px')).toBe('ring');
  });

  it('rings an element mixing a border shadow with elevation', () => {
    expect(shadowTreatment('rgb(0, 0, 0) 0px 0px 0px 1px, rgba(0, 0, 0, 0.2) 0px 4px 12px 0px')).toBe('ring');
  });

  it('reads shadows with modern colour syntax', () => {
    expect(shadowTreatment('oklch(0 0 0 / 0.2) 0px 4px 12px 0px')).toBe('ring');
  });
});

describe('isGradientOnly', () => {
  it('lists the colours of a gradient', () => {
    expect(gradientColors('linear-gradient(to top, rgb(255, 255, 255) 35%, rgba(0, 0, 0, 0) 90%)')).toEqual([
      'rgb(255, 255, 255)',
      'rgba(0, 0, 0, 0)',
    ]);
    expect(gradientColors('radial-gradient(oklch(0.7 0.1 200 / 0.5), color(srgb 1 0 0))')).toEqual([
      'oklch(0.7 0.1 200 / 0.5)',
      'color(srgb 1 0 0)',
    ]);
    expect(gradientColors('none')).toEqual([]);
  });

  it('detects gradient layers', () => {
    expect(isGradientOnly('linear-gradient(rgb(255, 0, 0), rgb(0, 0, 255))')).toBe(true);
    expect(isGradientOnly('radial-gradient(red, blue), repeating-linear-gradient(red, blue 10px)')).toBe(true);
  });

  it('keeps layers with images', () => {
    expect(isGradientOnly('linear-gradient(red, blue), url("a.png")')).toBe(false);
    expect(isGradientOnly('none')).toBe(false);
  });
});

describe('hasUrlImage', () => {
  it('finds url layers', () => {
    expect(hasUrlImage('url("a.png")')).toBe(true);
    expect(hasUrlImage('linear-gradient(red, blue)')).toBe(false);
  });
});

describe('hasDropShadow', () => {
  it('finds drop-shadow among filters', () => {
    expect(hasDropShadow('blur(1px) drop-shadow(rgb(0, 0, 0) 0px 1px 2px)')).toBe(true);
    expect(hasDropShadow('none')).toBe(false);
  });
});

describe('isSvgSource', () => {
  it('recognises svg files and data urls', () => {
    expect(isSvgSource('https://x.test/logo.svg?v=2')).toBe(true);
    expect(isSvgSource('data:image/svg+xml;base64,AAA')).toBe(true);
    expect(isSvgSource('https://x.test/photo.jpg')).toBe(false);
  });
});

describe('colorAlpha', () => {
  it('reads the alpha after a slash in any colour function', () => {
    expect(colorAlpha('oklch(0.5 0.1 200 / 0.25)')).toBe(0.25);
    expect(colorAlpha('rgb(0 0 0 / 40%)')).toBe(0.4);
    expect(colorAlpha('color(srgb 0 0 0 / none)')).toBe(0);
  });

  it('reads the fourth argument of the comma syntax and takes the rest as opaque', () => {
    expect(colorAlpha('rgba(0, 0, 0, 0.5)')).toBe(0.5);
    expect(colorAlpha('rgb(0, 0, 0)')).toBe(1);
    expect(colorAlpha('oklch(0.5 0.1 200)')).toBe(1);
  });
});

describe('backgroundUrls', () => {
  it('reads the urls of every layer, quoted or not', () => {
    expect(backgroundUrls('linear-gradient(red, blue), url("a.jpg"), url(b.svg), url(\'c.png\')')).toEqual([
      'a.jpg',
      'b.svg',
      'c.png',
    ]);
    expect(backgroundUrls('none')).toEqual([]);
  });
});

describe('isJpegSource', () => {
  it('tells JPEG, which keeps no transparency, from formats that may carry it or are not named', () => {
    expect(isJpegSource('/img/hero.jpg')).toBe(true);
    expect(isJpegSource('https://x.test/photo.JPEG?w=800')).toBe(true);
    expect(isJpegSource('data:image/jpeg;base64,/9j/')).toBe(true);
    expect(isJpegSource('/img/logo.png')).toBe(false);
    expect(isJpegSource('/img/cutout.webp')).toBe(false);
    expect(isJpegSource('/img/cutout.avif#a')).toBe(false);
    expect(isJpegSource('https://cdn.example.com/photo?id=12')).toBe(false);
  });
});
