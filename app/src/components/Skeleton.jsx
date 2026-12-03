// A grey block that holds the place of content that is still loading. Size it with w and h (any CSS length); r = corner radius.
// Hidden from screen readers; the group that uses blocks announces "Loading" once (see tabs/today/Skeleton.jsx).
import s from "./Skeleton.module.css";

export const Skeleton = ({ w = "100%", h = "1em", r }) => <span class={s.block} aria-hidden="true" style={{ width: w, height: h, ...(r ? { borderRadius: r } : {}) }} />;
