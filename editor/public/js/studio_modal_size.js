function StudioModalSize(runtime, element, config) {
    const apply = () => {
        try {
            const doc = window.parent && window.parent.document;
            if (!doc) return false;

            // Encuentra el iframe que está ejecutando ESTE XBlock
            const currentIframe = Array.from(doc.querySelectorAll("iframe")).find((f) => {
                try { return f.contentWindow === window; } catch { return false; }
            });
            if (!currentIframe) return false;

            // Studio wrapper real (según tu captura)
            const editModal =
                currentIframe.closest(".edit-xblock-modal") ||
                doc.querySelector(".edit-xblock-modal");

            // contenedores secundarios
            const modalContent =
                editModal?.querySelector(".modal-content") ||
                currentIframe.closest(".modal-content") ||
                doc.querySelector(".modal-content");

            // Inyecta CSS en el parent (una sola vez)
            const STYLE_ID = "edwin75206-edit-xblock-modal-size-v1";
            if (!doc.getElementById(STYLE_ID)) {
                const style = doc.createElement("style");
                style.id = STYLE_ID;
                style.textContent = `
          /* ===== Bigger Studio XBlock modal (edit-xblock-modal) ===== */
          .edit-xblock-modal{
            width: 98vw !important;
            max-width: 98vw !important;
            height: 96vh !important;
            max-height: 96vh !important;
            left: 1vw !important;
            top: 2vh !important;
            right: auto !important;
            bottom: auto !important;
            margin: 0 !important;
          }

          .edit-xblock-modal .modal-content{
            height: 96vh !important;
            max-height: 96vh !important;
            display: flex !important;
            flex-direction: column !important;
          }

          /* header + footer ocupan espacio, el body crece */
          .edit-xblock-modal .modal-header{
            flex: 0 0 auto !important;
          }
          .edit-xblock-modal .modal-actions,
          .edit-xblock-modal .modal-footer{
            flex: 0 0 auto !important;
          }

          .edit-xblock-modal .modal-body,
          .edit-xblock-modal .modal-content > .content,
          .edit-xblock-modal .modal-content > .wrapper{
            flex: 1 1 auto !important;
            overflow: hidden !important;
          }

          /* iframe del XBlock (lo que realmente vemos) */
          .edit-xblock-modal iframe{
            width: 100% !important;
            height: calc(96vh - 130px) !important; /* ajusta si necesitas */
            border: 0 !important;
          }
                        /* ===== Paragon / Authoring MFE modal ===== */
            .pgn__modal-dialog{
            width: 98vw !important;
            max-width: 98vw !important;
            height: 96vh !important;
            max-height: 96vh !important;
            margin: 2vh auto !important;
            }

            .pgn__modal-content{
            height: 96vh !important;
            max-height: 96vh !important;
            display: flex !important;
            flex-direction: column !important;
            }

            .pgn__modal-body{
            flex: 1 1 auto !important;
            overflow: hidden !important;
            }

            /* el iframe interno del XBlock */
            .pgn__modal-body iframe{
            width: 100% !important;
            height: calc(96vh - 160px) !important;
            border: 0 !important;
            }
        `;
                doc.head.appendChild(style);
            }

            // Fallback inline (por si hay estilos que pisan)
            if (editModal) {
                editModal.style.width = "98vw";
                editModal.style.maxWidth = "98vw";
                editModal.style.height = "96vh";
                editModal.style.maxHeight = "96vh";
                editModal.style.left = "1vw";
                editModal.style.top = "2vh";
                editModal.style.margin = "0";
            }
            if (modalContent) {
                modalContent.style.height = "96vh";
                modalContent.style.maxHeight = "96vh";
                modalContent.style.display = "flex";
                modalContent.style.flexDirection = "column";
            }

            currentIframe.style.width = "100%";
            currentIframe.style.height = "calc(96vh - 130px)";
            currentIframe.style.border = "0";

            return true;
        } catch (e) {
            console.warn("[XBLOCK] StudioModalSize apply error:", e);
            return false;
        }
    };

    // Reintentos (Studio renderiza tarde)
    let tries = 0;
    const tick = () => {
        tries += 1;
        const ok = apply();
        if (ok || tries > 40) return;
        setTimeout(tick, 150);
    };

    tick();
}
