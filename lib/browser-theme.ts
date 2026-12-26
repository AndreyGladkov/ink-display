const INK = '#000000';
const PAPER = '#ffffff';

export interface FirefoxTheme {
  colors: Record<string, string>;
}

export const FIREFOX_THEME: FirefoxTheme = {
  colors: {
    frame: PAPER,
    frame_inactive: PAPER,
    tab_selected: PAPER,
    tab_text: INK,
    tab_background_text: INK,
    tab_line: INK,
    toolbar: PAPER,
    toolbar_text: INK,
    toolbar_top_separator: INK,
    toolbar_bottom_separator: INK,
    toolbar_field: PAPER,
    toolbar_field_text: INK,
    toolbar_field_border: INK,
    toolbar_field_focus: PAPER,
    toolbar_field_text_focus: INK,
    toolbar_field_border_focus: INK,
    bookmark_text: INK,
    icons: INK,
    icons_attention: INK,
    popup: PAPER,
    popup_text: INK,
    popup_border: INK,
    popup_highlight: INK,
    popup_highlight_text: PAPER,
    sidebar: PAPER,
    sidebar_text: INK,
    sidebar_border: INK,
    ntp_background: PAPER,
    ntp_text: INK,
  },
};
