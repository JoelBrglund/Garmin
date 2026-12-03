// Card = a flush section with a hairline above it (the default surface). raised = the one filled object per screen area.
// SectionTitle = the display-face header between groups of cards (sentence case, space above instead of a label style).
import s from "./Card.module.css";

export function Card({ raised = false, title, head, class: cls = "", children, ...rest }) {
  return (
    <section class={`${s.card} ${raised ? s.raised : ""} ${cls}`} {...rest}>
      {(title || head) && <div class={s.head}>{title && <h2>{title}</h2>}{head}</div>}
      {children}
    </section>
  );
}

export function SectionTitle({ children }) {
  return <h2 class={s.title} data-section-title>{children}</h2>;
}

/** A responsive two-column layout inside a card (one column on phones). */
export const Grid2 = ({ children }) => <div class={s.grid2}>{children}</div>;
