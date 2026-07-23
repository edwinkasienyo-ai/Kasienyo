#!/usr/bin/env python3
"""
OCR scanned Pre-Technical textbook PDFs and save page images + text.
Run after installing Python, Tesseract, and: pip install -r scripts/requirements-pretechnical-ocr.txt
"""

from __future__ import annotations

import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

try:
    import fitz  # pymupdf
except ImportError:
    print("Missing pymupdf. Run: pip install -r scripts/requirements-pretechnical-ocr.txt")
    sys.exit(1)

try:
    import pytesseract
    from PIL import Image
except ImportError:
    print("Missing pytesseract/Pillow. Run: pip install -r scripts/requirements-pretechnical-ocr.txt")
    sys.exit(1)

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "QuestionBank" / "Pre-Technical-Studies" / "_pdf-assets"

PDFS = [
    ("Grade 7", Path(r"C:\Users\PSC-0013\Desktop\Grade 7.pdf")),
    ("Grade 8", Path(r"C:\Users\PSC-0013\Desktop\Grade 8 Pre.pdf")),
    ("Grade 9", Path(r"C:\Users\PSC-0013\Desktop\Grade 9 Pre.pdf")),
]

DPI = 200


def clean_line(text: str) -> str:
    return re.sub(r"\s+", " ", (text or "")).strip()


def ocr_page(pix) -> str:
    img = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
    return pytesseract.image_to_string(img, lang="eng")


def process_pdf(grade_label: str, pdf_path: Path) -> dict:
    if not pdf_path.is_file():
        return {"grade": grade_label, "error": f"PDF not found: {pdf_path}", "pages": []}

    grade_dir = OUT / grade_label
    pages_dir = grade_dir / "pages"
    figures_dir = grade_dir / "figures"
    pages_dir.mkdir(parents=True, exist_ok=True)
    figures_dir.mkdir(parents=True, exist_ok=True)

    doc = fitz.open(pdf_path)
    pages_out = []
    figure_count = 0

    for i in range(len(doc)):
        page = doc[i]
        page_no = i + 1
        mat = fitz.Matrix(DPI / 72, DPI / 72)
        pix = page.get_pixmap(matrix=mat, alpha=False)
        page_png = pages_dir / f"page-{page_no:04d}.png"
        pix.save(str(page_png))

        text_native = clean_line(page.get_text("text"))
        text_ocr = ""
        if len(text_native) < 40:
            try:
                text_ocr = clean_line(ocr_page(pix))
            except Exception as exc:  # noqa: BLE001
                text_ocr = f"[ocr_error:{exc}]"

        text = text_ocr if len(text_ocr) > len(text_native) else text_native

        for img_index, img in enumerate(page.get_images(full=True)):
            try:
                xref = img[0]
                base = doc.extract_image(xref)
                ext = base.get("ext", "png")
                figure_count += 1
                fig_path = figures_dir / f"fig-p{page_no:04d}-{img_index + 1:02d}.{ext}"
                fig_path.write_bytes(base["image"])
            except Exception:
                pass

        pages_out.append(
            {
                "page": page_no,
                "image": str(page_png.relative_to(ROOT)).replace("\\", "/"),
                "text": text[:8000],
                "chars": len(text),
            }
        )
        print(f"  {grade_label} page {page_no}/{len(doc)}", flush=True)

    doc.close()
    manifest = {
        "grade": grade_label,
        "source_pdf": str(pdf_path),
        "processed_at": datetime.now(timezone.utc).isoformat(),
        "page_count": len(pages_out),
        "figure_count": figure_count,
        "pages": pages_out,
    }
    (grade_dir / "ocr-manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    return manifest


def main() -> None:
    print("Pre-Technical PDF OCR — output:", OUT)
    OUT.mkdir(parents=True, exist_ok=True)
    summaries = []
    for grade, pdf in PDFS:
        print(f"\nProcessing {grade} …")
        summaries.append(process_pdf(grade, pdf))
    (OUT / "all-grades-ocr.json").write_text(json.dumps(summaries, indent=2), encoding="utf-8")
    print("\nDone. Assets saved under QuestionBank/Pre-Technical-Studies/_pdf-assets/")
    print("Next: npm run generate:pretechnical-bank:append")


if __name__ == "__main__":
    main()
