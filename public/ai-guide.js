(() => {
  const marquee = document.querySelector("#toolChannel");
  const track = marquee?.querySelector(".tool-marquee-track");
  if (marquee && track && !track.dataset.cloned) {
    [...track.children].forEach((card) => {
      const clone = card.cloneNode(true);
      clone.setAttribute("aria-hidden", "true");
      clone.tabIndex = -1;
      track.appendChild(clone);
    });
    track.dataset.cloned = "true";
  }

  const launcher = document.querySelector("#aiGuideLauncher");
  const panel = document.querySelector("#aiGuidePanel");
  const close = document.querySelector("#aiGuideClose");
  const form = document.querySelector("#aiGuideForm");
  const input = document.querySelector("#aiGuideInput");
  const messages = document.querySelector("#aiGuideMessages");
  const chips = document.querySelector("#aiGuideChips");
  if (!launcher || !panel || !form || !input || !messages) return;

  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;"
  })[char]);

  const safeSourceUrl = (value) => {
    const url = String(value || "");
    if (url.startsWith("/") && !url.startsWith("//")) return url;
    try {
      const parsed = new URL(url, window.location.origin);
      return parsed.protocol === "https:" ? parsed.href : "";
    } catch {
      return "";
    }
  };

  const setOpen = (open) => {
    panel.classList.toggle("open", open);
    panel.setAttribute("aria-hidden", String(!open));
    launcher.setAttribute("aria-expanded", String(open));
    if (open) window.setTimeout(() => input.focus(), 220);
  };

  launcher.addEventListener("click", () => setOpen(!panel.classList.contains("open")));
  close?.addEventListener("click", () => setOpen(false));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") setOpen(false);
  });

  const appendMessage = (role, content, sources = [], image = null) => {
    const node = document.createElement("div");
    node.className = "ai-guide-message ai-guide-message-" + role;
    const sourceLinks = sources.slice(0, 3).map((source) => {
      const href = safeSourceUrl(source.url);
      return href
        ? '<a href="' + escapeHtml(href) + '" target="_blank" rel="noopener noreferrer">' +
          escapeHtml(source.title || "View source") + "</a>"
        : "";
    }).filter(Boolean).join(" · ");
    let imageMarkup = "";
    if (image?.base64 && /^[A-Za-z0-9+/=\r\n]+$/.test(image.base64)) {
      const mimeType = image.mimeType === "image/jpeg" ? "image/jpeg" : "image/png";
      imageMarkup = '<img class="ai-guide-generated-image" alt="Generated result" src="data:' +
        mimeType + ";base64," + image.base64.replace(/\s/g, "") + '" />';
    } else if (image?.url) {
      try {
        const parsed = new URL(image.url);
        if (parsed.protocol === "https:") {
          imageMarkup = '<img class="ai-guide-generated-image" alt="Generated result" src="' +
            escapeHtml(parsed.href) + '" />';
        }
      } catch {}
    }
    node.innerHTML = "<p>" + escapeHtml(content).replace(/\n/g, "<br>") + "</p>" +
      imageMarkup +
      (sourceLinks ? '<span class="ai-guide-sources">Sources: ' + sourceLinks + "</span>" : "");
    messages.appendChild(node);
    messages.scrollTop = messages.scrollHeight;
  };

  let pending = false;
  const ask = async (question) => {
    const clean = question.trim();
    if (!clean || pending) return;
    pending = true;
    appendMessage("user", clean);
    input.value = "";
    input.disabled = true;
    if (chips) chips.hidden = true;

    const loading = document.createElement("div");
    loading.className = "ai-guide-message ai-guide-message-assistant";
    loading.textContent = "Checking the SnapURL guide…";
    messages.appendChild(loading);
    messages.scrollTop = messages.scrollHeight;

    try {
      const response = await fetch("/api/ai-guide/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: clean,
          pagePath: window.location.pathname,
          pageTitle: document.title
        }),
        cache: "no-store"
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "The guide is unavailable.");
      loading.remove();
      appendMessage("assistant", data.answer, data.sources || [], data.image || null);
    } catch (error) {
      loading.textContent = "I couldn’t answer that right now. " + (error.message || "Please try again.");
    } finally {
      pending = false;
      input.disabled = false;
      input.focus();
    }
  };

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    ask(input.value);
  });
  chips?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-question]");
    if (button) ask(button.dataset.question);
  });
})();