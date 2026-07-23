"use strict";

const logger = require("../logging/loggerService");

module.exports = {
  logger,
  log(action, meta = {}) {
    logger.audit(action, meta);
  }
};
