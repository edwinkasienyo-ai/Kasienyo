"use strict";

const paths = require("./paths");
const app = require("./app");
const security = require("./security");
const database = require("./database");
const cache = require("./cache");
const queues = require("./queues");
const uploads = require("./uploads");
const tenancy = require("./tenancy");
const sms = require("./sms");
const email = require("./email");

module.exports = {
  paths,
  app,
  security,
  database,
  cache,
  queues,
  uploads,
  tenancy,
  sms,
  email
};
