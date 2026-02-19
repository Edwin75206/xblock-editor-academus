function AuthorPreview(runtime, element, config) {
  const root = (element && element.jquery) ? element[0] : element;
  if (!root) return;

  const usageId = config && config.usage_id ? String(config.usage_id) : "";
  const body = root.querySelector("[data-edwin75206-preview-body]");

  if (!usageId || !body) return;

  const render = (html) => {
    body.innerHTML = html && html.trim()
      ? html
      : `<div class="edwin75206-empty">Sin contenido aún. Abre “Edit” para escribir.</div>`;
  };

  if (typeof config.initial_html === "string") {
    render(config.initial_html);
  }

  window.addEventListener("message", (ev) => {
    const msg = ev && ev.data;
    if (!msg || msg.type !== "EDWIN75206_CONTENT_UPDATED") return;

    const msgUsageId = (msg.usage_id != null) ? String(msg.usage_id) : "";
    if (msgUsageId !== usageId) return;

    if (typeof msg.html === "string") {
      render(msg.html);
    }
  });
}
