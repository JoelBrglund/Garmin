// The Google Calendar sync card (port of calendarCard() from the old calendar-sync.js; the sync engine is lib/calendar-sync.js).
import { useEffect, useState } from "preact/hooks";
import { Button } from "../../components/Button.jsx";
import { Fold } from "../../components/Fold.jsx";
import { calendarBusy, calendarConfigured, calendarStatusText, calendarSyncNow, calendarTest, subscribeCalendar } from "../../lib/calendar-sync.js";

export function CalendarCard() {
  const [, redraw] = useState(0);
  useEffect(() => subscribeCalendar(() => redraw((n) => n + 1)), []);
  const on = calendarConfigured(), busy = calendarBusy();
  return (
    <Fold id="cal-card" title="Google Calendar" value={<span id="cal-status" role="status">{calendarStatusText()}</span>}>
      {on ? <>
        <p class="note"><Button id="cal-sync" disabled={busy} onClick={calendarSyncNow}>Sync now</Button> <Button id="cal-test" disabled={busy} onClick={calendarTest}>Test connection</Button></p>
      </> : <p class="note">Not connected. Setup steps are in calendar-bridge/SETUP.md.</p>}
    </Fold>
  );
}
