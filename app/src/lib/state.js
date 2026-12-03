// The loaded data for the pure modules in this folder (util, schedule ...). They read `DATA` through this live binding,
// so a unit test can call setData(fixture) and then call them. In the app the one writer is state/store.js
// (setData there updates both the signal the UI reads and this variable), so there is still exactly one place that changes it.
export let DATA = null;
export const setData = (d) => { DATA = d; };
