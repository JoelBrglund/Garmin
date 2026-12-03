// Entry point: styles, the service worker, start-up unlock, and the Preact root.
import { render } from "preact";
import "./styles/tokens.css";
import "./styles/base.css";
import { App } from "./shell/App.jsx";
import { bindRefreshEvents } from "./services/refresh.js";
import { start } from "./services/session.js";
import { registerServiceWorker } from "./services/updates.js";

registerServiceWorker();
bindRefreshEvents();
render(<App />, document.getElementById("root"));
start();
