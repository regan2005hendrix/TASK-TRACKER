import React from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.jsx";
import { SharedApp } from "./SharedApp.jsx";
import { supabase } from "./supabaseClient.js";
import "./styles.css";

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    {supabase ? <SharedApp /> : <App />}
  </React.StrictMode>,
);
