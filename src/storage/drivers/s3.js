"use strict";

/** S3/R2 driver stub — enable with STORAGE_DRIVER=s3 and AWS_* env vars. */
function notConfigured() {
  const err = new Error("S3 storage driver not configured. Set AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_S3_BUCKET.");
  err.code = "STORAGE_NOT_CONFIGURED";
  throw err;
}

module.exports = {
  put: notConfigured,
  get: notConfigured,
  exists: notConfigured,
  remove: notConfigured,
  getStream: notConfigured
};
