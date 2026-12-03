// Grey blocks in the shape of the Today tab (day picker, verdict, four readings, workouts), shown while the data unlocks.
import { Card } from "../../components/Card.jsx";
import { Skeleton } from "../../components/Skeleton.jsx";
import s from "./Today.module.css";
import k from "./Skeleton.module.css";

const Reading = () => (
  <div class={k.reading}><Skeleton w="60%" h="0.8rem" /><Skeleton w="70%" h="2.5rem" /><Skeleton w="45%" h="1rem" /><Skeleton h="16px" /></div>
);

export function TodaySkeleton() {
  return (
    <div class={s.page} role="status" aria-busy="true" aria-label="Loading">
      <div class={`${s.picker} ${k.picker}`}><Skeleton w="44px" h="44px" r="14px" /><Skeleton w="8rem" h="1.5rem" /><Skeleton w="44px" h="44px" r="14px" /></div>
      <div class={s.hero}>
        <Card raised class={k.hero}><Skeleton w="55%" h="4.5rem" /><Skeleton w="85%" h="1.1rem" /><Skeleton w="60%" h="1.1rem" /><Skeleton w="9rem" h="44px" r="10px" /></Card>
      </div>
      <Card class={s.readings}><Skeleton w="7rem" h="1.4rem" /><div class={k.grid}><Reading /><Reading /><Reading /><Reading /></div></Card>
      <Card class={s.workouts}><Skeleton w="8rem" h="1.4rem" /><div class={k.rows}><Skeleton h="44px" r="12px" /><Skeleton h="44px" r="12px" /></div></Card>
    </div>
  );
}
