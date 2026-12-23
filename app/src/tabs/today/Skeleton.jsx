// Quiet blocks in the shape of the Today tab, shown while the data unlocks.
import { Body, Field } from "../../components/Field.jsx";
import { Skeleton } from "../../components/Skeleton.jsx";
import s from "./Skeleton.module.css";

export const TodaySkeleton = () => (
  <>
    <Field class={s.field}><Skeleton w="60%" h="2.4rem" /><Skeleton w="216px" h="216px" r="50%" /><Skeleton w="80%" h="2.4rem" /></Field>
    <Body><div class={s.rows} role="status" aria-busy="true" aria-label="Loading"><Skeleton w="30%" h="1.6rem" /><Skeleton h="56px" r="12px" /><Skeleton h="56px" r="12px" /></div></Body>
  </>
);
