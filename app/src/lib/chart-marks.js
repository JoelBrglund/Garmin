// Chart marks from summary.chart_marks ([{ date, kind }], see docs/DATA.md): the notes the shared Chart draws as ticks.
// Pure: takes the loaded data object and the chart's dates, returns [{ x, kind, label }] for the dates that have a mark.
export const MARK_LABELS = { hard: "Hard session", poor_sleep: "Poor sleep" };

export function chartMarks(data, dates) {
  const list = data && data.summary && Array.isArray(data.summary.chart_marks) ? data.summary.chart_marks : [];
  const shown = new Set(dates);
  return list.filter((m) => m && shown.has(m.date) && MARK_LABELS[m.kind]).map((m) => ({ x: m.date, kind: m.kind, label: MARK_LABELS[m.kind] }))
    .sort((a, b) => a.kind.localeCompare(b.kind)); // hard sessions first, so they get the same sign in every chart
}
