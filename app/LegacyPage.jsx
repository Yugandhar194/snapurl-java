"use client";

import { useEffect, useRef, useState } from "react";
import { applyTheme, getPreferredTheme } from "./themePreference";

const AI_GUIDE_MARKUP = '<button class="ai-guide-launcher" id="aiGuideLauncher" type="button" aria-controls="aiGuidePanel" aria-expanded="false"><span class="ai-guide-launcher-dot"></span><span>AI Guide</span></button><aside class="ai-guide-panel" id="aiGuidePanel" aria-label="SnapURL AI Guide" aria-hidden="true"><header class="ai-guide-header"><div><span class="ai-guide-status"><i></i> READY TO HELP</span><h2>Ask SnapURL</h2></div><button class="ai-guide-close" id="aiGuideClose" type="button" aria-label="Close AI Guide">×</button></header><div class="ai-guide-messages" id="aiGuideMessages" aria-live="polite"><div class="ai-guide-message ai-guide-message-assistant"><p>Hey there! I’m your SnapURL AI Guide. I can walk you through this tool, explain its options, and help you discover other SnapURL features.</p></div></div><div class="ai-guide-chips" id="aiGuideChips"><button type="button" data-question="How do I use this tool?">How do I use this tool?</button><button type="button" data-question="What else can SnapURL do?">Explore SnapURL</button></div><form class="ai-guide-form" id="aiGuideForm"><label class="sr-only" for="aiGuideInput">Ask the SnapURL AI Guide</label><input id="aiGuideInput" maxlength="500" autocomplete="off" placeholder="Ask about this tool…" /><button type="submit" aria-label="Send message">↑</button></form></aside>';

export default function LegacyPage({ file }) {
  const pageRef = useRef(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    const page = pageRef.current;
    const injectedHeadNodes = [];

    async function loadPage() {
      try {
        const response = await fetch("/legacy/" + file);
        if (!response.ok) throw new Error("Page could not be loaded.");

        const source = new DOMParser().parseFromString(await response.text(), "text/html");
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

        const isToolPage = file.startsWith("tools/");
        if (isToolPage && !page.querySelector("#aiGuideLauncher")) {
          page.insertAdjacentHTML("beforeend", AI_GUIDE_MARKUP);
        }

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

        if (isToolPage && !cancelled) {
          await new Promise((resolve) => {
            const script = document.createElement("script");
            script.src = "/ai-guide.js";
            script.onload = resolve;
            script.onerror = resolve;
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