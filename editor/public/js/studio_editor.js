function StudioEditor(runtime, element, config) {
  try {
    const root = (element && element.jquery) ? element[0] : element;

    const textarea = root.querySelector("#editor-xblock-textarea");
    const statusEl = root.querySelector("#academus-save-status");
    const setStatus = (t) => { if (statusEl) statusEl.textContent = t; };

    const saveUrl = config && config.save_url;
    const usageId = config && config.usage_id;

    if (!textarea || !saveUrl) {
      console.error("[XBLOCK] Falta textarea o save_url");
      return;
    }

    const getCSRFToken = () => {
      const m = document.cookie.match(/csrftoken=([^;]+)/);
      return m ? m[1] : "";
    };

    // Limpieza ligera (para autosave)
    const stripWordGarbage = (html) => {
      if (!html) return html;
      return html
        .replace(/<!--[\s\S]*?-->/g, "")
        .replace(/<meta[^>]*>/gi, "")
        .replace(/<link[^>]*>/gi, "")
        .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
        .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "")
        .replace(/<\/?font[^>]*>/gi, "")
        .replace(/<\/?o:p[^>]*>/gi, "")
        .replace(/\u00A0/g, " ");
    };

    // Limpieza fuerte SOLO al pegar (Word/Chrome)
    const cleanWordHtml = (html) => {
      if (!html) return html;

      html = html
        .replace(/<!--[\s\S]*?-->/g, "")
        .replace(/<meta[^>]*>/gi, "")
        .replace(/<link[^>]*>/gi, "")
        .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
        .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "")
        .replace(/<\/?o:p[^>]*>/gi, "")
        .replace(/\u00A0/g, " ");

      const parser = new DOMParser();
      const doc = parser.parseFromString(`<div>${html}</div>`, "text/html");
      const container = doc.body.firstChild;

      const ALLOWED_STYLE_PROPS = new Set([
        "text-decoration",
        "font-weight",
        "font-style",
        "color",
        "background-color",
        "text-align",
      ]);

      const normalizeStyle = (styleValue) => {
        if (!styleValue) return "";
        const kept = [];
        styleValue.split(";").forEach((chunk) => {
          const parts = chunk.split(":");
          if (parts.length < 2) return;
          const prop = parts[0].trim().toLowerCase();
          const val = parts.slice(1).join(":").trim();
          if (!ALLOWED_STYLE_PROPS.has(prop)) return;
          if (!val) return;
          kept.push(`${prop}: ${val}`);
        });
        return kept.join("; ");
      };

      const all = container.querySelectorAll("*");
      all.forEach((el) => {
        if (el.hasAttribute("class")) el.removeAttribute("class");

        if (el.hasAttribute("style")) {
          const cleanedStyle = normalizeStyle(el.getAttribute("style"));
          if (cleanedStyle) el.setAttribute("style", cleanedStyle);
          else el.removeAttribute("style");
        }

        if (el.tagName === "IMG") {
          const src = el.getAttribute("src") || "";
          if (src.startsWith("data:")) {
            el.remove();
            return;
          }
        }

        if (el.tagName === "SPAN" && !el.getAttribute("style") && !el.textContent.trim() && el.children.length === 0) {
          el.remove();
        }
      });

      return container.innerHTML;
    };

    let timer = null;

    let lastSaved = (config && typeof config.initial_content === "string")
      ? config.initial_content
      : "";

    let isDirty = false;
    let isSaving = false;

    let autosaveEnabled = true;

    // ✅ Broadcast: manda a top + todos los iframes (por eso ahora SÍ llega al author_view)
    const broadcastToAllFrames = (payload) => {
      try {
        const w = window.top || window;
        // top
        try { w.postMessage(payload, "*"); } catch (e) { }

        // todos los iframes dentro del top
        try {
          const frames = w.frames;
          for (let i = 0; i < frames.length; i += 1) {
            try { frames[i].postMessage(payload, "*"); } catch (e) { }
          }
        } catch (e) { }

        // además parent (por compatibilidad)
        try {
          if (window.parent && window.parent !== window) {
            window.parent.postMessage(payload, "*");
          }
        } catch (e) { }
      } catch (e) { }
    };

    const notifyPreview = (html) => {
      try {
        if (!usageId) return;
        const payload = {
          type: "EDWIN75206_CONTENT_UPDATED",
          usage_id: String(usageId),
          html: html || ""
        };

        broadcastToAllFrames(payload);

        // reintento rápido (a veces el modal se desmonta muy rápido)
        setTimeout(() => broadcastToAllFrames(payload), 150);
      } catch (e) { }
    };

    const doSave = async (html, opts = {}) => {
      const { silent = false } = opts;
      try {
        isSaving = true;
        if (!silent) setStatus("Guardando...");

        const csrf = getCSRFToken();

        const resp = await fetch(saveUrl, {
          method: "POST",
          credentials: "same-origin",
          headers: {
            "Content-Type": "application/json",
            ...(csrf ? { "X-CSRFToken": csrf } : {}),
          },
          body: JSON.stringify({ content: html }),
        });

        const data = await resp.json().catch(() => ({}));
        if (!resp.ok || data.ok !== true) throw new Error(data?.error || "No se pudo guardar");

        lastSaved = html;
        isDirty = false;

        if (!silent) setStatus("Guardado ✓");
        notifyPreview(html);

        return true;
      } catch (e) {
        console.error("[XBLOCK] Save error", e);
        if (!silent) setStatus("Error al guardar");
        return false;
      } finally {
        isSaving = false;
      }
    };

    const scheduleSave = (editor) => {
      if (!autosaveEnabled) return;

      if (timer) clearTimeout(timer);
      setStatus("Editando...");
      isDirty = true;

      timer = setTimeout(() => {
        const html = stripWordGarbage(editor.getContent());
        if (html === lastSaved) {
          isDirty = false;
          setStatus("Sin cambios");
          return;
        }
        doSave(html);
      }, 700);
    };

    const wireActionButtons = (editor) => {
      const saveBtn = root.querySelector("#xblock-save-btn");
      const cancelBtn = root.querySelector("#xblock-cancel-btn");
      const autosaveToggle = root.querySelector("#xblock-autosave-toggle");

      if (autosaveToggle && !autosaveToggle.__bound) {
        autosaveToggle.__bound = true;
        autosaveToggle.checked = true;
        autosaveEnabled = true;
        setStatus("Autosave activado");

        autosaveToggle.addEventListener("change", () => {
          autosaveEnabled = !!autosaveToggle.checked;
          setStatus(autosaveEnabled ? "Autosave activado" : "Autosave desactivado");
        });
      }

      if (saveBtn && !saveBtn.__bound) {
        saveBtn.__bound = true;
        saveBtn.addEventListener("click", async () => {
          try {
            if (isSaving) return;

            const html = stripWordGarbage(editor.getContent());
            if (html === lastSaved) {
              setStatus("Sin cambios");
              if (runtime && runtime.notify) runtime.notify("save", { state: "end" });
              return;
            }

            const ok = await doSave(html);
            if (!ok) return;

            if (runtime && runtime.notify) runtime.notify("save", { state: "end" });
          } catch (e) {
            console.error("[XBLOCK] save button error", e);
          }
        });
      }

      if (cancelBtn && !cancelBtn.__bound) {
        cancelBtn.__bound = true;
        cancelBtn.addEventListener("click", () => {
          try {
            if (isSaving) return;

            editor.setContent(lastSaved || "");
            isDirty = false;
            setStatus("Cancelado");

            if (runtime && runtime.notify) runtime.notify("cancel", {});
          } catch (e) {
            console.error("[XBLOCK] cancel button error", e);
          }
        });
      }
    };

    const hookStudioClose = (editor) => {
      try {
        const parentDoc =
          (window.top && window.top.document) ? window.top.document :
            (window.parent && window.parent.document) ? window.parent.document :
              null;

        if (!parentDoc) return;

        const findCloseBtn = () => {
          return parentDoc.querySelector(
            "div.modal-window a.button.action-cancel.action-primary"
          );
        };

        const bind = (btn) => {
          if (!btn || btn.__edwin75206_bound) return;
          btn.__edwin75206_bound = true;

          btn.addEventListener("click", async (ev) => {
            try {
              ev.preventDefault();
              ev.stopPropagation();

              if (isSaving) return;

              // 🔹 Si había cambios y autosave activo → terminar el autosave
              if (autosaveEnabled && isDirty) {
                if (timer) { clearTimeout(timer); timer = null; }

                const html = stripWordGarbage(editor.getContent());
                if (html !== lastSaved) {
                  const ok = await doSave(html, { silent: true });
                  if (!ok) {
                    setStatus("No se pudo guardar.");
                    return;
                  }
                } else {
                  isDirty = false;
                }
              }

              // 🔥 ESTO es lo que realmente refresca el author_view
              if (runtime && runtime.notify) {
                runtime.notify("save", { state: "end" });
              }

            } catch (e) {
              console.error("[XBLOCK] close error", e);
            }
          }, true);
        };

        let tries = 0;
        const tick = () => {
          tries += 1;
          const btn = findCloseBtn();
          if (btn) bind(btn);
          if (tries > 40) return;
          setTimeout(tick, 150);
        };
        tick();

      } catch (e) {
        console.error("[XBLOCK] hookStudioClose error", e);
      }
    };

    try { window.tinymce && window.tinymce.remove(); } catch (e) { }

    window.tinymce.init({
      target: textarea,
      license_key: "gpl",
      branding: false,

      height: 650,
      min_height: 600,
      resize: true,

      menubar: "file edit view insert format tools table help",

      plugins: [
        "advlist", "autolink", "lists", "link", "image", "charmap",
        "preview", "anchor", "searchreplace", "visualblocks", "visualchars",
        "code", "fullscreen", "insertdatetime", "media", "table", "help", "wordcount",
        "quickbars", "directionality", "autoresize",
        "emoticons", "template"
      ],

      toolbar:
        "undo redo | blocks fontfamily fontsize | " +
        "bold italic underline strikethrough | forecolor backcolor | " +
        "alignleft aligncenter alignright alignjustify | " +
        "bullist numlist outdent indent | " +
        "link image media table | " +
        "emoticons | " +
        "ltr rtl | removeformat | code fullscreen preview | save_now",

      quickbars_selection_toolbar:
        "bold italic underline | forecolor backcolor | quicklink | bullist numlist | blockquote",

      font_family_formats:
        "System Font=system-ui,-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,Arial,sans-serif;" +
        "Arial=arial,helvetica,sans-serif;" +
        "Calibri=calibri,sans-serif;" +
        "Cambria=cambria,serif;" +
        "Georgia=georgia,serif;" +
        "Helvetica=helvetica,arial,sans-serif;" +
        "Times New Roman='Times New Roman',times,serif;" +
        "Trebuchet MS='Trebuchet MS',sans-serif;" +
        "Verdana=verdana,geneva,sans-serif;" +
        "Courier New='Courier New',courier,monospace",

      fontsize_formats: "8pt 9pt 10pt 11pt 12pt 14pt 16pt 18pt 20pt 24pt 28pt 32pt 36pt 48pt 72pt",

      convert_urls: false,
      relative_urls: false,
      remove_script_host: false,
      browser_spellcheck: true,

      paste_data_images: false,

      formats: {
        underline: { inline: "u" },
        strikethrough: { inline: "s" }
      },

      paste_preprocess: (plugin, args) => {
        args.content = cleanWordHtml(args.content);
      },

      base_url: (window.EDITOR_TINYMCE_BASE_URL || ""),
      suffix: ".min",

      image_uploadtab: false,
      automatic_uploads: false,

      setup: (editor) => {
        editor.on("PreInit", () => {
          editor.formatter.register("underline", { inline: "u" });
          editor.formatter.register("strikethrough", { inline: "s" });
        });

        editor.ui.registry.addButton("save_now", {
          text: "Guardar",
          tooltip: "Guardar ahora (no cierra)",
          onAction: async () => {
            const html = stripWordGarbage(editor.getContent());
            if (html === lastSaved) { setStatus("Sin cambios"); return; }
            await doSave(html);
          }
        });

        editor.on("init", () => {
          editor.setContent(lastSaved || "");
          setStatus("Listo");
          wireActionButtons(editor);
          hookStudioClose(editor);
        });

        editor.on("input change undo redo keyup", () => {
          isDirty = true;
          setStatus("Editando...");
          scheduleSave(editor);
        });
      }
    });

  } catch (e) {
    console.error("[XBLOCK] Error inicializando StudioEditor:", e);
  }
}
