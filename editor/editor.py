from __future__ import annotations

import os
import re
import uuid
from datetime import datetime

from xblock.core import XBlock
from xblock.fields import String, Scope
from web_fragments.fragment import Fragment
from xblockutils.resources import ResourceLoader

import bleach
from bleach.css_sanitizer import CSSSanitizer

loader = ResourceLoader(__name__)

# -------------------------
# Sanitización (SERVER-SIDE)
# -------------------------

ALLOWED_TAGS = [
    "p", "br",
    "strong", "b", "em", "i", "u", "s", "sub", "sup",
    "h1", "h2", "h3", "h4", "h5", "h6",
    "ul", "ol", "li",
    "blockquote", "pre", "code",
    "a",
    "img",
    "iframe", "video", "source",
    "table", "thead", "tbody", "tfoot", "tr", "th", "td",
    "hr",
    "span",
    "div",
]

ALLOWED_ATTRS = {
    "*": ["class"],
    "a": ["href", "target", "rel"],
    "img": ["src", "alt", "title"],
    "iframe": [
        "src", "width", "height", "title",
        "frameborder", "allow", "allowfullscreen",
        "referrerpolicy", "loading",
    ],
    "video": ["src", "controls", "preload", "width", "height", "poster"],
    "source": ["src", "type"],
    "th": ["colspan", "rowspan"],
    "td": ["colspan", "rowspan"],
    "div": ["class", "style"],
    "span": ["class", "style"],
    "p": ["class", "style"],
}

ALLOWED_PROTOCOLS = ["http", "https", "mailto", "data"]

# ✅ CSS permitido (bloquea mso-*, tab-stops, etc.)
css_sanitizer = CSSSanitizer(
    allowed_css_properties=[
        "text-decoration",     # ✅ underline
        "font-weight",
        "font-style",
        "color",
        "background-color",
        "text-align",
    ]
)

BLEACH_CLEANER = bleach.Cleaner(
    tags=ALLOWED_TAGS,
    attributes=ALLOWED_ATTRS,
    protocols=ALLOWED_PROTOCOLS,
    css_sanitizer=css_sanitizer,
    strip=True,
    strip_comments=True,
)

_ALLOWED_IFRAME_PREFIXES = (
    "https://www.youtube.com/embed/",
    "https://www.youtube-nocookie.com/embed/",
    "https://player.vimeo.com/video/",
)

_IFRAME_RE = re.compile(
    r'<iframe[^>]+src="([^"]+)"[^>]*>\s*</iframe>',
    flags=re.IGNORECASE,
)


def _strip_untrusted_iframes(cleaned: str) -> str:
    def repl(m: re.Match) -> str:
        src = (m.group(1) or "").strip()
        if any(src.startswith(p) for p in _ALLOWED_IFRAME_PREFIXES):
            return m.group(0)
        return ""
    return _IFRAME_RE.sub(repl, cleaned)


def sanitize_html(html: str) -> str:
    if not html:
        return ""
    cleaned = BLEACH_CLEANER.clean(html)

    # ✅ Permitir solo iframes confiables
    cleaned = _strip_untrusted_iframes(cleaned)

    # Forzar rel en links con target=_blank
    cleaned = re.sub(
        r'<a([^>]*?)target="_blank"([^>]*?)>',
        r'<a\1target="_blank"\2 rel="noopener noreferrer">',
        cleaned,
        flags=re.IGNORECASE,
    )
    return cleaned


@XBlock.needs("i18n")
class EditorEditXBlock(XBlock):
    """
    XBlock Editor (Academus Digital)
    - Studio: TinyMCE + autosave + paste clean + imágenes a Course Assets (Files & Uploads real)
    - Studio card: preview en author_view + update live (postMessage)
    - LMS: render del contenido guardado (sanitizado)
    """

    display_name = String(default="Texto Academus Digital", scope=Scope.settings)

    content = String(default="", scope=Scope.content)
    academus_brand = String(default="Academus Digital", scope=Scope.settings)

    # ---------- LMS ----------
    def student_view(self, context=None):
        frag = Fragment()
        safe = sanitize_html(self.content or "")

        frag.add_content(
            loader.render_django_template(
                "public/html/student_view.html",
                {"content": safe, "brand": self.academus_brand},
            )
        )

        frag.add_css(loader.load_unicode("public/css/student.css"))
        return frag

    # ---------- CMS (modal editor) ----------
    def studio_view(self, context=None):
        frag = Fragment()

        usage_id = str(self.scope_ids.usage_id)

        frag.add_content(
            loader.render_django_template(
                "public/html/studio_view.html",
                {"brand": self.academus_brand},
            )
        )

        frag.add_css(loader.load_unicode("public/css/studio.css"))

        tinymce_base = self.runtime.local_resource_url(self, "public/vendor/tinymce").rstrip("/")
        frag.add_javascript(f"window.EDITOR_TINYMCE_BASE_URL='{tinymce_base}';")

        frag.add_javascript_url(self.runtime.local_resource_url(self, "public/js/studio_modal_size.js"))
        frag.initialize_js("StudioModalSize", {})

        frag.add_javascript_url(f"{tinymce_base}/tinymce.min.js")

        frag.add_javascript_url(self.runtime.local_resource_url(self, "public/js/studio_editor.js"))

        try:
            from cms.djangoapps.contentstore.utils import reverse_course_url
            upload_asset_url = reverse_course_url('assets_handler', self.location.course_key)
        except Exception:
            upload_asset_url = ""

        frag.initialize_js(
            "StudioEditor",
            {
                "save_url": self.runtime.handler_url(self, "save_content"),
                "course_asset_upload_url": upload_asset_url,
                "upload_url": self.runtime.handler_url(self, "upload_image"),
                "initial_content": self.content or "",
                "brand": self.academus_brand,
                "usage_id": usage_id,
            },
        )

        return frag

    # ---------- CMS (preview card) ----------
    def author_view(self, context=None):
        frag = Fragment()

        usage_id = str(self.scope_ids.usage_id)
        safe = sanitize_html(self.content or "")

        frag.add_content(
            loader.render_django_template(
                "public/html/author_view.html",
                {
                    "content": safe,
                    "has_content": bool((safe or "").strip()),
                    "brand": self.academus_brand,
                    "usage_id": usage_id,
                },
            )
        )

        frag.add_css(loader.load_unicode("public/css/preview.css"))

        frag.add_javascript_url(self.runtime.local_resource_url(self, "public/js/author_preview.js"))
        frag.initialize_js(
            "AuthorPreview",
            {
                "usage_id": usage_id,
                "initial_html": safe,
            },
        )

        return frag

    # ---------- Guardado ----------
    @XBlock.json_handler
    def save_content(self, data, suffix=""):
        raw_html = (data.get("content") or "")
        safe_html = sanitize_html(raw_html)
        self.content = safe_html

        self.save()

        return {"ok": True, "saved_at": datetime.utcnow().isoformat() + "Z"}

    # ---------- Upload imágenes (fallback; NO es el principal) ----------
    @XBlock.handler
    def upload_image(self, request, suffix=""):
        try:
            from django.core.files.storage import default_storage
            from django.core.files.base import ContentFile
            from django.conf import settings
        except Exception:
            return self.runtime.make_response(
                '{"error":"No Django storage"}',
                headers={"Content-Type": "application/json"},
                status=500,
            )

        upload = None
        if hasattr(request, "FILES"):
            upload = request.FILES.get("file")

        if upload is None:
            return self.runtime.make_response(
                '{"error":"No file"}',
                headers={"Content-Type": "application/json"},
                status=400,
            )

        filename = upload.name or "image"
        ext = os.path.splitext(filename)[1].lower()
        allowed = {".png", ".jpg", ".jpeg", ".gif", ".webp"}

        if ext not in allowed:
            return self.runtime.make_response(
                '{"error":"Invalid file type"}',
                headers={"Content-Type": "application/json"},
                status=400,
            )

        key = f"editor_uploads/{uuid.uuid4().hex}{ext}"

        content = ContentFile(upload.read())
        saved_path = default_storage.save(key, content)

        try:
          url = default_storage.url(saved_path)
        except Exception:
            media_url = getattr(settings, "MEDIA_URL", "/media/")
            url = (media_url.rstrip("/") + "/" + saved_path.lstrip("/"))

        resp = f'{{"location":"{url}","url":"{url}"}}'
        return self.runtime.make_response(
            resp,
            headers={"Content-Type": "application/json"},
            status=200,
        )
