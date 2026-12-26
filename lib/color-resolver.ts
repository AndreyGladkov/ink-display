import { parseRgb, type Rgba } from './color';

export type ColorResolver = (value: string) => Rgba | null;

const CACHE_LIMIT = 512;

// Computed styles keep modern colour syntaxes (oklch(), color(display-p3 ...))
// as authored, so anything that is not rgb()/rgba() is converted by painting a
// pixel and reading it back. Only those conversions are kept: an rgb() parses
// faster than it is looked up, and the colours of a page that animates them
// would otherwise fill the cache without end.
export function createColorResolver(paint: (value: string) => Rgba | null = rasterizer()): ColorResolver {
  const cache = new Map<string, Rgba | null>();
  return (value) => {
    const rgb = parseRgb(value);
    if (rgb) return rgb;
    if (cache.has(value)) return cache.get(value)!;
    if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value!);
    const painted = paint(value);
    cache.set(value, painted);
    return painted;
  };
}

function rasterizer(): (value: string) => Rgba | null {
  let context: OffscreenCanvasRenderingContext2D | null | undefined;
  return (value) => {
    context ??= new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
    if (!context) return null;
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = 'rgba(0, 0, 0, 0)';
    context.fillStyle = value;
    context.fillRect(0, 0, 1, 1);
    const [r = 0, g = 0, b = 0, a = 0] = context.getImageData(0, 0, 1, 1).data;
    return { r, g, b, a: a / 255 };
  };
}
