// Small stroke glyphs for the Schedule tab (plus, three dots, check). Drawn with currentColor, no hard-coded colours.
const base = { viewBox: "0 0 24 24", "aria-hidden": "true", focusable: "false" };

export const PlusGlyph = ({ class: cls }) => <svg {...base} class={cls} fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M12 5v14M5 12h14" /></svg>;
export const DotsGlyph = ({ class: cls }) => <svg {...base} class={cls} fill="currentColor"><circle cx="5" cy="12" r="2.1" /><circle cx="12" cy="12" r="2.1" /><circle cx="19" cy="12" r="2.1" /></svg>;
export const CheckGlyph = ({ class: cls }) => <svg {...base} class={cls} fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>;
