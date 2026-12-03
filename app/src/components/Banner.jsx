// A notice strip with a warning edge (e.g. "no data for today yet").
import s from "./Banner.module.css";

export const Banner = ({ children, ...rest }) => <div class={s.banner} {...rest}>{children}</div>;
