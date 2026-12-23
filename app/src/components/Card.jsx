// Card = a section of the page (heading, content, space above). raised = the same on a white panel.
// SectionTitle = a heading between groups of cards. head = a short note or control on the right of the heading.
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
