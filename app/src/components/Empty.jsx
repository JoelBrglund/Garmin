// What a tab shows when it has no data: a small solid glyph above one short sentence.
import { Icon } from "./Icon.jsx";
import s from "./Empty.module.css";

export const Empty = ({ children }) => <div class={s.empty}><Icon name="generic" class={s.glyph} /><p class="empty">{children}</p></div>;
