import { Fold } from "../../components/Fold.jsx";
import { HOW_NOTES } from "./copy.js";

export function HowItWorks() {
  return (
    <Fold id="tr-how" title="How this is worked out">
      {HOW_NOTES.map((t) => <p class="note" key={t}>{t}</p>)}
    </Fold>
  );
}
