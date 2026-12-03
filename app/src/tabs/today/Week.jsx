// This week so far against last week. A small table: real semantics, numbers in the display face.
import s from "./Week.module.css";

export function Week({ rows }) {
  return (
    <>
      <table class={s.table}>
        <caption class="sr-only">This week so far against last week</caption>
        <thead><tr><td /><th scope="col">This week</th><th scope="col">Last week</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.label}><th scope="row">{r.label}</th><td>{r.now}</td><td class={s.before}>{r.before}</td></tr>)}</tbody>
      </table>
      <p class="note">This week runs from Monday to today. Last week is the full week.</p>
    </>
  );
}
