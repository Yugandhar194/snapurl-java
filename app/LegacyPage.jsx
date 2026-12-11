"use client";

import { useEffect, useRef, useState } from "react";
import { applyTheme, getPreferredTheme } from "./themePreference";

export default function LegacyPage({ file }) {
  const pageRef = useRef(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    const page = pageRef.current;
    const injectedHeadNodes = [];

    async function loadPage() {
      try {
        const response = await fetch(`/legacy/${file}`);
        if (!response.ok) throw new Error("Page could not be loaded.");

        const source = new DOMParser().parseFromString(await response.text(), "text/html");
        // Legacy tool pages keep page-specific styles in their own <head>.
        // Copy those styles into the real document head before injecting body markup,
        // otherwise the React wrapper renders the raw, unstyled HTML.
        source.head.querySelectorAll('style, link[rel="stylesheet"]').forEach((node) => {
          const clone = node.cloneNode(true);
          clone.dataset.legacyPageStyle = file;
          document.head.appendChild(clone);
          injectedHeadNodes.push(clone);
        });
        const scripts = [...source.body.querySelectorAll("script")];
        scripts.forEach((script) => script.remove());
        document.title = source.title || "SnapURL";
        document.body.className = source.body.className;
        applyTheme(getPreferredTheme());
        page.innerHTML = source.body.innerHTML;
        const aliasInput = page.querySelector("#alias");
        if (aliasInput) aliasInput.pattern = "[A-Za-z0-9_\\-]+";
        const nav = page.querySelector(".navbar, .advanced-nav, .tool-page-nav");
        if (nav && file !== "index.html" && !nav.querySelector("#legacyThemeToggle")) {
          const actions = document.createElement("div");
          actions.className = "nav-actions";
          const button = document.createElement("button");
          button.id = "legacyThemeToggle";
          button.className = "icon-btn";
          button.type = "button";
          button.setAttribute("aria-label", "Toggle theme");
          button.title = "Toggle light/dark mode";
          const updateLabel = () => {
            button.textContent = document.documentElement.dataset.theme === "dark" ? "☀" : "◐";
          };
          button.addEventListener("click", () => {
            applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
            updateLabel();
          });
          updateLabel();
          actions.append(button);
          nav.append(actions);
        }

        for (const original of scripts) {
          if (cancelled) return;
          await new Promise((resolve) => {
            const script = document.createElement("script");
            if (original.src) {
              script.src = original.src;
              script.async = false;
              script.onload = resolve;
              script.onerror = resolve;
            } else {
              script.textContent = original.textContent;
              resolve();
            }
            page.appendChild(script);
          });
        }

        document.dispatchEvent(new Event("DOMContentLoaded", { bubbles: true }));
      } catch (cause) {
        if (!cancelled) setError(cause.message || "Page could not be loaded.");
      }
    }

    loadPage();
    return () => {
      cancelled = true;
      if (page) page.replaceChildren();
      injectedHeadNodes.forEach((node) => node.remove());
      document.body.className = "";
    };
  }, [file]);

  return (
    <>
      {error && <p role="alert">{error}</p>}
      <div ref={pageRef} />
    </>
  );
}