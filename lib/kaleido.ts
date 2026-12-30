const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
const LEVELS = 16;
export const KALEIDO_PALETTE_ID = 'ink-display-kaleido-palette';

// The half-width bins at black and white give nearest-level rounding.
// Using the same 16 levels on each sRGB channel approximates Kaleido's 4096
// colors without assuming a calibrated gamut for any particular device.
const TABLE = Array.from({ length: 2 * (LEVELS - 1) }, (_, bin) => Math.round(bin / 2) / (LEVELS - 1)).join(' ');

export function createKaleidoPalette(doc: Document): SVGSVGElement {
  const svg = doc.createElementNS(SVG_NAMESPACE, 'svg');
  svg.id = KALEIDO_PALETTE_ID;
  svg.style.setProperty('position', 'absolute', 'important');
  svg.style.setProperty('width', '0', 'important');
  svg.style.setProperty('height', '0', 'important');
  svg.style.setProperty('overflow', 'hidden', 'important');
  svg.setAttribute('aria-hidden', 'true');

  const filter = doc.createElementNS(SVG_NAMESPACE, 'filter');
  filter.id = 'ink-display-kaleido';
  filter.setAttribute('color-interpolation-filters', 'sRGB');

  const transfer = doc.createElementNS(SVG_NAMESPACE, 'feComponentTransfer');
  for (const tag of ['feFuncR', 'feFuncG', 'feFuncB'] as const) {
    const channel = doc.createElementNS(SVG_NAMESPACE, tag);
    channel.setAttribute('type', 'discrete');
    channel.setAttribute('tableValues', TABLE);
    transfer.append(channel);
  }
  filter.append(transfer);
  svg.append(filter);
  return svg;
}
