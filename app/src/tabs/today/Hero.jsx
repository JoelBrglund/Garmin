// The verdict: one large status word in the level colour and the sentence behind it. The only big element on the tab.
import { Button } from "../../components/Button.jsx";
import { Card } from "../../components/Card.jsx";
import { tab } from "../../state/store.js";
import s from "./Hero.module.css";

export function Hero({ verdict }) {
  return (
    <Card raised class={`${s.hero} ${s[verdict.tone]}`} aria-label="Recovery verdict">
      <p class={`${s.word} ${verdict.level === "unknown" ? s.small : ""}`}>{verdict.word}</p>
      <p class={s.text}>{verdict.text}</p>
      <Button class={s.cta} onClick={() => { tab.value = "recovery"; }}>See recovery</Button>
    </Card>
  );
}
