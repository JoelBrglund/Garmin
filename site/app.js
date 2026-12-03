// Garmin Dashboard - entry point. Unlocks data.enc in the browser and draws the dashboard.
// No libraries and no build step: this file is loaded as a module (see index.html), the code lives in js/.
// Charts are plain SVG drawn by chart() in js/charts.js. See CLAUDE.md for the layout.
import { startApp } from "./js/main.js";

startApp();