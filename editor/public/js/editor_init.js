/* IMPORTANT: NO uses export aquí. Debe ser función global. */

function EditorInit(runtime, element, config) {
  try {
    const root = (element && element.jquery) ? element[0] : element;

    const base = (window.EDITOR_TINYMCE_BASE_URL || "").replace(/\/$/, "");
    const saveUrl = config && config.save_url;
    const uploadUrl = config && config.upload_url;

    if (!base || !window.tinymce || !saveUrl) {
      console.error("[XBLOCK] Falta base/tinymce/saveUrl", { base, hasTiny: !!window.tinymce, saveUrl });
      return;
    }

    // Limpia instancias previas (Studio re-renderiza)
    try { tinymce.remove(); } catch (e) { }

    tinymce.baseURL = base;
    tinymce.suffix = ".min";

    const textarea =
      (root && root.querySelector) ? root.querySelector("#editor-xblock-textarea")
        : (window.jQuery ? window.jQuery(element).find("#editor-xblock-textarea")[0] : null);

    if (!textarea) {
      console.error("[XBLOCK] No se encontró #editor-xblock-textarea");
      return;
    }

    const statusEl =
      (root && root.querySelector) ? root.querySelector("#academus-save-status")
        : (window.jQuery ? window.jQuery(element).find("#academus-save-status")[0] : null);

    const setStatus = (txt) => { if (statusEl) statusEl.textContent = txt; };

    let saveTimer = null;
    let lastPayload = null;
    let lastSavedAt = null;
    let ticker = null;

    const tickSavedAgo = () => {
      if (!lastSavedAt) return;
      const secs = Math.max(0, Math.floor((Date.now() - lastSavedAt) / 1000));
      if (secs < 3) setStatus("Guardado");
      else setStatus(`Guardado hace ${secs}s`);
    };
    const getCSRFToken = () => {
      const match = document.cookie.match(/csrftoken=([^;]+)/);
      return match ? match[1] : "";
    };

    const doSave = async (html) => {
      try {
        setStatus("Guardando...");

        const resp = await fetch(saveUrl, {
          method: "POST",
          credentials: "same-origin",
          headers: {
            "Content-Type": "application/json",
            "X-CSRFToken": getCSRFToken(),
          },
          body: JSON.stringify({ content: html }),
        });

        const data = await resp.json();

        if (!resp.ok || data.ok !== true) {
          throw new Error(data?.error || "Error al guardar");
        }

        lastSavedAt = Date.now();
        setStatus("Guardado ✓");
      } catch (e) {
        console.error("[XBLOCK] Save error", e);
        setStatus("Error al guardar");
      }
    };


    const scheduleSave = (editor) => {
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        editor.save();
        doSave(editor.getContent());
      }, 700);
    };

    // -------------------------
    // Limpieza fuerte para Word/Docs
    // -------------------------
    const stripWordGarbage = (html) => {
      if (!html) return html;

      html = html
        // comentarios
        .replace(/<!--[\s\S]*?-->/g, "")
        // office tags
        .replace(/<o:p>\s*<\/o:p>/gi, "")
        .replace(/<o:p>[\s\S]*?<\/o:p>/gi, " ")
        // meta/style/link
        .replace(/<meta[^>]*>/gi, "")
        .replace(/<link[^>]*>/gi, "")
        .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
        // quita font tag
        .replace(/<\/?font[^>]*>/gi, "")
        // quita atributos basura (Word pega mucho style/class/lang)
        .replace(/\s(class|style|lang|dir|data-[a-z0-9_-]+|aria-[a-z0-9_-]+)="[^"]*"/gi, "")
        // quita spans vacíos
        .replace(/<span>\s*<\/span>/gi, "");

      // Normaliza espacios
      html = html.replace(/\u00A0/g, " ").replace(/[ \t]+\n/g, "\n");

      return html;
    };

    tinymce.init({
      target: textarea,
      license_key: "gpl",
      branding: false,
      height: 560,
      min_height: 560,
      resize: true,

      menubar: "file edit view insert format tools table help",
      plugins: [
        "advlist", "autolink", "lists", "link", "image", "charmap", "preview",
        "anchor", "searchreplace", "visualblocks", "code", "fullscreen",
        "insertdatetime", "media", "table", "help", "wordcount"
      ],
      toolbar:
        "undo redo | blocks | bold italic underline strikethrough | " +
        "alignleft aligncenter alignright alignjustify | bullist numlist outdent indent | " +
        "link image media table | removeformat code fullscreen | save_now",

      // Self-hosted
      base_url: (window.EDITOR_TINYMCE_BASE_URL || ""),
      suffix: ".min",

      // Pegado / URLs
      paste_as_text: false,
      paste_data_images: true,
      browser_spellcheck: true,
      convert_urls: false,
      relative_urls: false,
      remove_script_host: false,

      // Permisivo (si tú ya sanitizas)
      extended_valid_elements: "*[*]",
      valid_elements: "*[*]",

      // Limpieza Word/Docs al pegar
      paste_preprocess: (plugin, args) => {
        args.content = stripWordGarbage(args.content);
      },

      // Subida de imágenes (recomendado: runtime.ajax para cookies/CSRF)
      images_upload_handler: function (blobInfo, progress) {
        return new Promise((resolve, reject) => {
          if (!uploadUrl) {
            reject("No upload_url configurado");
            return;
          }

          const formData = new FormData();
          formData.append("file", blobInfo.blob(), blobInfo.filename());

          // runtime.ajax NO manda FormData bien en algunos setups,
          // por eso aquí usamos fetch pero con same-origin
          fetch(uploadUrl, {
            method: "POST",
            credentials: "same-origin",
            body: formData
          })
            .then((r) => r.json())
            .then((data) => {
              if (data && data.url) resolve(data.url);
              else reject("Respuesta inválida del servidor (faltó 'url')");
            })
            .catch((err) => reject(err?.message || "Error subiendo imagen"));
        });
      },

      setup: (editor) => {
        // Botón de guardar manual
        editor.ui.registry.addButton("save_now", {
          text: "Guardar",
          tooltip: "Guardar ahora",
          onAction: () => {
            const html = stripWordGarbage(editor.getContent());
            editor.setContent(html);
            doSave(html);
          }
        });

        // Cargar contenido guardado al iniciar (lo que viene de Python)
        editor.on("init", () => {
          const initial = (config && typeof config.initial_content === "string")
            ? config.initial_content
            : "";

          editor.setContent(initial);
          setStatus("Listo");
        });

        // Autosave (usa TUS funciones de arriba: scheduleSave + doSave via runtime.ajax)
        editor.on("input change undo redo keyup", () => {
          scheduleSave(editor);
        });
      }
    });


  } catch (e) {
    console.error("[XBLOCK] Error inicializando TinyMCE:", e);
  }
}
