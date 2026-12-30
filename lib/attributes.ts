export const ROOT_ATTR = 'data-ink-display';
export const FIX_ATTR = 'data-ink-fix';
export const OPAQUE_ATTR = 'data-ink-opaque';
export const SHADOW_ATTR = 'data-ink-shadow';
export const GRADIENT_ATTR = 'data-ink-gradient';
export const DROP_SHADOW_ATTR = 'data-ink-drop-shadow';
export const MEDIA_ATTR = 'data-ink-media';
export const PAPER_ATTR = 'data-ink-paper';
export const TINT_ATTR = 'data-ink-tint';
export const ICON_ATTR = 'data-ink-icon';
export const HOVER_ATTR = 'data-ink-hover';
export const LINK_ATTR = 'data-ink-link';
export const LAYER_ATTR = 'data-ink-layer';
export const FRAME_ATTR = 'data-ink-frame';
export const PHOTO_ATTR = 'data-ink-photo';
export const STILL_ATTR = 'data-ink-still';
export const MASK_ATTR = 'data-ink-mask';
export const BORDER_ATTR = 'data-ink-border';
export const BACKDROP_ATTR = 'data-ink-backdrop';
export const KALEIDO_ATTR = 'data-ink-kaleido';
export const MONOCHROME_ATTR = 'data-ink-monochrome';
export const MONOCHROME_KEY = 'monochrome';
export const SITE_FILTER_PROPERTY = '--ink-display-site-filter';

export const SCAN_ATTRS = [SHADOW_ATTR, GRADIENT_ATTR, DROP_SHADOW_ATTR, MEDIA_ATTR, PAPER_ATTR, TINT_ATTR, ICON_ATTR, LINK_ATTR, LAYER_ATTR, FRAME_ATTR, PHOTO_ATTR, MASK_ATTR, BORDER_ATTR, BACKDROP_ATTR];
export const ALL_MARK_ATTRS = [...SCAN_ATTRS, FIX_ATTR, OPAQUE_ATTR, HOVER_ATTR];

export type PageTone = 'light' | 'dark';

// An anchor without href is a mere placeholder by the HTML spec, yet sites
// such as Bootstrap menus hang click handlers on it; one with a name is an
// old-style fragment target and is left out.
export const SCRIPTED_LINK_SELECTOR = 'a:not([href], [name])';
