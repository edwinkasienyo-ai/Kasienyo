#!/usr/bin/env bash
set -euo pipefail
cd /var/www/imis

echo "[staging-ocr] OCR smoke + provider check"
node scripts/generate-ocr-smoke-xlsx.js 2>/dev/null || true
npm run test:ocr-marks 2>&1 || node scripts/test-ocr-marks-upload.js

if [ -f scripts/data/joel-ocr-smoke-sample.xlsx ]; then
  echo "[staging-ocr] XLSX sample test"
  node scripts/test-ocr-marks-upload.js --file scripts/data/joel-ocr-smoke-sample.xlsx 2>&1 || true
fi

if grep -q '^OCR_PROVIDER=google' .env 2>/dev/null; then
  echo "[staging-ocr] OCR_PROVIDER=google is set"
else
  echo "[staging-ocr] NOTE: OCR_PROVIDER not google — image OCR needs GOOGLE_CLOUD_VISION_API_KEY"
  grep '^OCR_PROVIDER' .env 2>/dev/null || echo "OCR_PROVIDER=none (default)"
fi

echo "[staging-ocr] done"
