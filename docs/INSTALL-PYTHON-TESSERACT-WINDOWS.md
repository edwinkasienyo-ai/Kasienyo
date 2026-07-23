# Install Python + Tesseract on Windows (for textbook OCR)

Use this guide on your PC so the Pre-Technical PDF textbooks (scanned images) can be read and more **unique** questions with **real textbook images** can be generated.

---

## Step 1 — Install Python 3.12

1. Open: https://www.python.org/downloads/windows/
2. Download **Python 3.12.x** (64-bit).
3. Run the installer.
4. **Important:** tick **“Add python.exe to PATH”** at the bottom, then click **Install Now**.
5. Close and reopen **PowerShell** or **Command Prompt**.
6. Verify:

```powershell
python --version
pip --version
```

You should see `Python 3.12.x` and `pip 24.x`.

If `python` is not found, open **Settings → Apps → Advanced app settings → App execution aliases** and turn **off** the aliases for `python.exe` and `python3.exe` (they point to the Microsoft Store). Then reinstall Python with **Add to PATH** checked.

---

## Step 2 — Install Tesseract OCR

1. Download the Windows installer from:  
   https://github.com/UB-Mannheim/tesseract/wiki  
   (file like `tesseract-ocr-w64-setup-5.x.exe`).
2. Run the installer.
3. Note the install path, usually:  
   `C:\Program Files\Tesseract-OCR`
4. Add Tesseract to PATH (PowerShell **as Administrator**):

```powershell
[Environment]::SetEnvironmentVariable(
  "Path",
  $env:Path + ";C:\Program Files\Tesseract-OCR",
  "Machine"
)
```

5. Close and reopen the terminal, then verify:

```powershell
tesseract --version
```

---

## Step 3 — Install Python packages (project folder)

Open PowerShell in your project:

```powershell
cd "C:\Users\PSC-0013\Desktop\BASIC EDUCATION"
python -m pip install --upgrade pip
pip install -r scripts/requirements-pretechnical-ocr.txt
```

---

## Step 4 — Run OCR + image extraction from your PDFs

```powershell
cd "C:\Users\PSC-0013\Desktop\BASIC EDUCATION"
python scripts/pretechnical_pdf_ocr.py
```

This creates:

- `QuestionBank/Pre-Technical-Studies/_pdf-assets/Grade 7/` (page images + OCR text)
- Same for Grade 8 and Grade 9

Takes roughly **15–40 minutes** for all three books (200+ pages).

---

## Step 5 — Add more questions (keeps existing, no duplicates)

```powershell
npm run generate:pretechnical-bank:append
```

This **adds** new Section A and B items, skips stems already in `questions.json`, and embeds images from `_pdf-assets` where possible.

---

## Quick troubleshooting

| Problem | Fix |
|--------|-----|
| `python` not found | Reinstall Python with **Add to PATH**; disable Store aliases |
| `tesseract` not found | Reinstall Tesseract; add `C:\Program Files\Tesseract-OCR` to PATH |
| `pip install` fails | Run `python -m pip install --upgrade pip` then retry |
| OCR very slow | Normal for scanned books; run overnight if needed |
| Poor OCR quality | Ensure PDF scans are clear; increase DPI in script if needed |

---

## Commands summary

```powershell
# One-time setup
python --version
tesseract --version
pip install -r scripts/requirements-pretechnical-ocr.txt

# Extract images + text from Desktop PDFs
python scripts/pretechnical_pdf_ocr.py

# Extract page images only (Node, no Python)
npm run extract:pretechnical-pdf-images

# Add MORE questions (does not delete existing)
npm run generate:pretechnical-bank:append
```
