import "./index.css";

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { App } from "./App";
import { ConfigError, getEnv } from "./config/env";
import { ConfigErrorScreen } from "./pages/ConfigErrorScreen";

const container = document.getElementById("root");
if (!container) throw new Error("Missing #root element");
const root = createRoot(container);

try {
  getEnv(); // validate frontend/.env before starting the app
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
} catch (error) {
  if (!(error instanceof ConfigError)) throw error;
  root.render(<ConfigErrorScreen missing={error.missing} />);
}
