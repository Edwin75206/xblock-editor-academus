function EditorEditXBlockInit(runtime, element, data) {
  const base = (data.tinymce_base || "").replace(/\/$/, "");

  console.log("[XBLOCK] tinymce_base =", base);
  console.log("[XBLOCK] textarea exists =", !!element.querySelector("#editor-xblock-textarea"));

  if (!base) {
    console.error("[XBLOCK] tinymce_base vacío. No se puede inicializar.");
    return;
  }
  if (!window.tinymce) {
    console.error("[XBLOCK] window.tinymce no existe. tinymce.min.js no cargó desde:", `${base}/tinymce.min.js`);
    return;
  }

  // Limpia instancias previas (Studio re-renderiza)
  try { tinymce.remove(); } catch (e) {}

  // Fuerza la base real dentro de TinyMCE (evita que use bundles)
  try {
    tinymce.baseURL = base;
    tinymce.baseURI = new tinymce.util.URI(base);
  } catch (e) {
    console.warn("[XBLOCK] No pude forzar baseURL/baseURI:", e);
  }

  const textarea = element.querySelector("#editor-xblock-textarea");

  // Plugins que quieres usar (ajusta a tu gusto)
  const plugins = ["lists", "link", "image", "code", "table"];

  // Fuerza carga absoluta de plugins (nada de rutas relativas)
  const external_plugins = {};
  plugins.forEach((p) => {
    external_plugins[p] = `${base}/plugins/${p}/plugin.min.js`;
  });

  tinymce.init({
    target: textarea,

    // Aunque no los use, los dejamos por claridad
    base_url: base,
    suffix: ".min",

    // FORZADO ABSOLUTO (aquí está la diferencia)
    theme: "silver",
    theme_url: `${base}/themes/silver/theme.min.js`,
    skin_url: `${base}/skins/ui/oxide`,
    icons_url: `${base}/icons/default/icons.min.js`,
    content_css: `${base}/skins/content/default/content.min.css`,

    // Plugins forzados
    plugins: plugins.join(" "),
    external_plugins,

    toolbar: "undo redo | bold italic | bullist numlist | link image | table | code",

    setup: function (ed) {
      ed.on("change keyup", function () {
        ed.save(); // sincroniza al textarea
      });
    }
  });
}
