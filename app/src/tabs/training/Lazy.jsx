// Chart helpers shared inside this tab: the lazily loaded chart, and a wrapper that draws its children only while the
// surrounding <details> (a Fold) is open, so closed folds cost nothing and the canvas always gets its real width.
import { lazy, Suspense } from "preact/compat";
import { useEffect, useRef, useState } from "preact/hooks";
import s from "./Lazy.module.css";

const TChartLazy = lazy(() => import("./TChart.jsx"));

export const Chart = (props) => <Suspense fallback={<div class={s.hold} />}><TChartLazy {...props} /></Suspense>;

export function WhenOpen({ children }) {
  const ref = useRef(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const d = ref.current?.closest("details");
    if (!d) { setOpen(true); return undefined; }
    const sync = () => setOpen(d.open);
    sync();
    d.addEventListener("toggle", sync);
    return () => d.removeEventListener("toggle", sync);
  }, []);
  return <div ref={ref}>{open ? children : null}</div>;
}
