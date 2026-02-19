/* Student runtime (LMS) for Edwin75206 XBlock
   - Floating quick actions: Print, Back to top, Copy link
*/

function StudentRuntime(runtime, element, config) {
  try {
    const root = (element && element.jquery) ? element[0] : element;

    const container = root.querySelector(".edwin75206-student") || root;
    if (!container) return;

    // Create floating toolbar
    const bar = document.createElement("div");
    bar.className = "edwin75206-floating-bar";
    bar.innerHTML = `
      <button type="button" class="edwin75206-btn" data-action="top" title="Volver arriba">↑</button>
      <button type="button" class="edwin75206-btn" data-action="print" title="Imprimir">🖨</button>
      <button type="button" class="edwin75206-btn" data-action="link" title="Copiar enlace">🔗</button>
    `;

    // Basic styles (inline so it works even without extra CSS)
    const style = document.createElement("style");
    style.textContent = `
      .edwin75206-floating-bar{
        position: fixed;
        right: 18px;
        bottom: 18px;
        display:flex;
        gap:8px;
        z-index: 9999;
        padding: 8px;
        border-radius: 14px;
        background: rgba(255,255,255,.9);
        border: 1px solid rgba(0,0,0,.08);
        box-shadow: 0 8px 24px rgba(0,0,0,.12);
        backdrop-filter: blur(8px);
      }
      .edwin75206-btn{
        border: 1px solid rgba(0,0,0,.12);
        background: white;
        border-radius: 12px;
        padding: 8px 10px;
        cursor: pointer;
        font-size: 14px;
        line-height: 1;
      }
      .edwin75206-btn:hover{
        transform: translateY(-1px);
      }
      .edwin75206-toast{
        position: fixed;
        right: 18px;
        bottom: 78px;
        padding: 8px 10px;
        border-radius: 12px;
        background: rgba(0,0,0,.85);
        color: white;
        font-size: 12px;
        z-index: 9999;
      }
    `;
    document.head.appendChild(style);
    document.body.appendChild(bar);

    const toast = (msg) => {
      const t = document.createElement("div");
      t.className = "edwin75206-toast";
      t.textContent = msg;
      document.body.appendChild(t);
      setTimeout(() => t.remove(), 1400);
    };

    const copyToClipboard = async (text) => {
      try {
        await navigator.clipboard.writeText(text);
        toast("Enlace copiado");
      } catch {
        // fallback
        const ta = document.createElement("textarea");
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
        toast("Enlace copiado");
      }
    };

    bar.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-action]");
      if (!btn) return;

      const action = btn.getAttribute("data-action");

      if (action === "top") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }

      if (action === "print") {
        window.print();
      }

      if (action === "link") {
        copyToClipboard(window.location.href);
      }
    });

    // Hide toolbar until user scrolls a bit (novedad UX)
    const onScroll = () => {
      const y = window.scrollY || document.documentElement.scrollTop;
      bar.style.opacity = y > 180 ? "1" : "0";
      bar.style.pointerEvents = y > 180 ? "auto" : "none";
      bar.style.transform = y > 180 ? "translateY(0)" : "translateY(6px)";
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();

  } catch (e) {
    console.error("[XBLOCK] StudentRuntime error:", e);
  }
}
