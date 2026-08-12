"use strict";

const { query } = require("../config/db");
const { isImageMime } = require("./uploadValidationService");

async function registerUploadRecord({
  storedPath,
  institutionId = null,
  uploadedByUserId = null,
  uploadedByIp = null,
  mimeType = null,
  originalFilename = null,
  sizeBytes = null,
  sourceTable = null,
  sourceId = null
}) {
  const reviewStatus = isImageMime(mimeType) ? "pending" : "approved";
  const result = await query(
    `INSERT INTO uploads
      (stored_path, institution_id, uploaded_by_user_id, uploaded_by_ip, mime_type,
       original_filename, size_bytes, review_status, source_table, source_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      storedPath,
      institutionId || null,
      uploadedByUserId || null,
      uploadedByIp || null,
      mimeType || null,
      originalFilename || null,
      sizeBytes != null ? Number(sizeBytes) : null,
      reviewStatus,
      sourceTable || null,
      sourceId != null ? Number(sourceId) : null
    ]
  );
  return { id: result.insertId, review_status: reviewStatus };
}

module.exports = {
  registerUploadRecord,
  isImageMime
};
