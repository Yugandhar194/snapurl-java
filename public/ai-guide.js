(() => {
  const marquee = document.querySelector("#toolChannel");
  const track = marquee?.querySelector(".tool-marquee-track");
  if (marquee && track) {
    [...track.children].forEach((card) => {
      const clone = card.cloneNode(true);
      clone.setAttribute("aria-hidden", "true");
      clone.tabIndex = -1;
      track.appendChild(clone);
    });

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

  const setOpen = (open) => {
    panel.classList.toggle("open", open);
    panel.setAttribute("aria-hidden", String(!open));
    launcher.setAttribute("aria-expanded", String(open));
    if (open) setTimeout(() => input.focus(), 220);
  };

  launcher.addEventListener("click", () => setOpen(!panel.classList.contains("open")));
  close?.addEventListener("click", () => setOpen(false));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") setOpen(false);
  });

  const appendMessage = (role, content, sources = []) => {
    const node = document.createElement("div");
    node.className = `ai-guide-message ai-guide-message-${role}`;
    const sourceLinks = sources.slice(0, 3).map((source) =>
      `<a href="${escapeHtml(source.url)}" target="_blank" rel="noopener">${escapeHtml(source.title || "View source")}</a>`
    ).join(" · ");
    node.innerHTML = `<p>${escapeHtml(content).replace(/\n/g, "<br>")}</p>${sourceLinks ? `<span class="ai-guide-sources">Sources: ${sourceLinks}</span>` : ""}`;
    messages.appendChild(node);
    messages.scrollTop = messages.scrollHeight;
  };

  const ask = async (question) => {
    const clean = question.trim();
    if (!clean) return;
    appendMessage("user", clean);
    input.value = "";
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
        body: JSON.stringify({ message: clean }),
        cache: "no-store"
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "The guide is unavailable.");
      loading.remove();
      appendMessage("assistant", data.answer, data.sources || []);
    } catch (error) {
      loading.textContent = `I couldn't answer that right now. ${error.message || "Please try again."}`;
    }
  };

  form.addEventListener("submit", (event) => {
    event.preventEvent?.();
    event.preventDefault();
    ask(input.value);
  });
  chips?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-question]");
    if (button) ask(button.dataset.question);
  });
})();
