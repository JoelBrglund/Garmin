// The two parts of every tab. Field = the full-width colour block that holds the tab's answer (its colour comes from <html data-field>,
// tokens.css); Body = everything under it, on the light page. From 900 px they sit side by side (shell/App.module.css).
import s from "./Field.module.css";

export const Field = ({ class: cls = "", children, ...rest }) => <div class={`on-field ${s.field} ${cls}`} data-part="field" {...rest}>{children}</div>;

/** cols: two columns on wide screens (each child is a column). */
export const Body = ({ cols = false, children }) => <div class={`${s.body} ${cols ? s.cols : ""}`} data-part="body">{children}</div>;
