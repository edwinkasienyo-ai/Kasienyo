"use strict";

const STORAGE_DRIVER = String(process.env.STORAGE_DRIVER || "local").toLowerCase();

function getStorageAdapter() {
  switch (STORAGE_DRIVER) {
    case "s3":
    case "r2":
    case "minio":
      return require("./drivers/s3");
    case "local":
    default:
      return require("./drivers/local");
  }
}

module.exports = { getStorageAdapter, STORAGE_DRIVER };
