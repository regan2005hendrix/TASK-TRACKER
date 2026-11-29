import React from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.jsx";
import { SharedWorkspace } from "./SharedWorkspace.jsx";
import { supabase } from "./supabaseClient.js";
import "./styles.css";

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    {supabase ? <SharedWorkspace /> : <App />}
  </React.StrictMode>,
);
