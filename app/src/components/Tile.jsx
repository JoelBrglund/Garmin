// Tiles are flat figures: label, big numeral (display face), quiet note. Whitespace separates them.
// Tiles = the grid; Tile = one figure; Hero = the one very large figure of a card.
import s from "./Tile.module.css";

export const Tiles = ({ children }) => <div class={s.tiles}>{children}</div>;

export function Tile({ label, value, unit, sub, children }) {
  return (
    <div class={s.tile}>
      <div class={s.label}>{label}</div>
      <div class={s.value}>{value}{unit && <small>{unit}</small>}</div>
      {sub && <div class={s.sub}>{sub}</div>}
      {children}
    </div>
  );
}

export function Hero({ label, value, unit }) {
  return (
    <div class={s.hero}>
      <div class={s.label}>{label}</div>
      <div class={s.heroValue}>{value}{unit && <small>{unit}</small>}</div>
    </div>
  );
}
