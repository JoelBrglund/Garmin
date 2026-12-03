// Bottom sheet (a modal dialog): open it with openSheet(title, () => <Body/>). Traps focus, closes on Escape or a tap
// on the backdrop, and puts focus back on the control that opened it. Mounted once, in App.
import { useLayoutEffect, useRef } from "preact/hooks";
import { MOTION_MS, reducedMotion, sheetFrom } from "../lib/motion.js";
import { sheet } from "../state/store.js";
import { IconButton } from "./Button.jsx";
import s from "./Sheet.module.css";

export function openSheet(title, body) {
  sheet.value = { title, body, opener: document.activeElement };
}
export function closeSheet() {
  const cur = sheet.value;
  sheet.value = null;
  if (cur?.opener && document.contains(cur.opener)) cur.opener.focus({ preventScroll: true });
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

// The card grows from the tapped row; with no usable row (or on a wide screen, where the card is centred) it slides up a little.
function openFromRow(card, opener) {
  if (!card?.animate || reducedMotion()) return;
  const f = matchMedia("(min-width: 720px)").matches ? null : sheetFrom(opener?.getBoundingClientRect(), card.getBoundingClientRect(), innerHeight);
  const from = f ? { transform: `translate(${f.x}px, ${f.y}px) scale(${f.sx}, ${f.sy})`, opacity: 0.4 } : { transform: "translateY(40px)", opacity: 0.4 };
  card.animate([from, { transform: "none", opacity: 1 }], { duration: MOTION_MS, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" });
}

export function Sheet() {
  const cur = sheet.value;
  const card = useRef(null);
  useLayoutEffect(() => { // layout effect: the trap is live in the same frame the dialog appears
    if (!cur) return;
    card.current?.querySelector("button")?.focus({ preventScroll: true });
    openFromRow(card.current, cur.opener);
    const onKey = (e) => {
      if (e.key === "Escape") { e.preventDefault(); closeSheet(); return; }
      if (e.key !== "Tab" || !card.current) return;
      const items = [...card.current.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null);
      if (!items.length) return;
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [cur]);
  if (!cur) return null;
  return (
    <div id="sheet" class={s.sheet} onClick={(e) => { if (e.target === e.currentTarget) closeSheet(); }}>
      <div class={s.card} ref={card} role="dialog" aria-modal="true" aria-labelledby="sheet-title">
        <div class={s.head}>
          <h2 id="sheet-title">{cur.title}</h2>
          <IconButton label="Close" onClick={closeSheet}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path class="s" d="M6.5 6.5l11 11M17.5 6.5l-11 11" /></svg>
          </IconButton>
        </div>
        <div>{cur.body()}</div>
      </div>
    </div>
  );
}
