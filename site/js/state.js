// The shared mutable state of the page. Other modules read DATA and PASS through live imports; only this module
// assigns them (via setData / setPass), so there is exactly one place where they change.
// Calculation modules (analysis.js, hevy.js, schedule.js ...) take the data from here, so a test can call
// setData(fixture) and then call them.
export let DATA = null;
export let PASS = null; // passphrase of the unlocked session, kept in memory for refreshing
export const setData = (d) => { DATA = d; };
export const setPass = (p) => { PASS = p; };

export const state = { tab: "today", day: null, night: null, range: 30, actType: "all", lift: null };
export const byDate = new Map();
// Refresh bookkeeping shared by the unlock, refresh and update code.
export const sync = { lastCheck: 0, refreshing: false };
