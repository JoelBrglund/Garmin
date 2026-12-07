// The verdict hero: a readiness ring (score inside, arc in the level colour) and the sentence behind it. The only big element on the tab.
import { Button } from "../../components/Button.jsx";
import { Card } from "../../components/Card.jsx";
import { CountUp } from "../../components/CountUp.jsx";
import { Ring } from "../../components/Ring.jsx";
import { goTab } from "../../services/motion.js";
import s from "./Hero.module.css";

const COLOR = { go: "--good-text", steady: "--warning", easy: "--serious" };

export function Hero({ verdict }) {
  const { level, score } = verdict;
  return (
    <Card raised class={s.hero} aria-label="Recovery verdict">
      {score === null ? <p class={s.word}>{verdict.word}</p> : (
        <>
          <p class={s.label}>Readiness</p>
          <Ring value={score} color={COLOR[level]} label={`Readiness ${score} out of 100, ${level}`}>
            <span class={s.score}><CountUp value={score} /></span>
            <span class={s.level}>{verdict.word}</span>
          </Ring>
        </>
      )}
      <p class={s.text}>{verdict.text}</p>
      <Button class={s.cta} onClick={() => goTab("recovery")}>See recovery</Button>
    </Card>
  );
}
