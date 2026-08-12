#!/usr/bin/env node
"use strict";
const fs = require("fs");
const path = require("path");

// Re-run audit logic inline to list unprotected prefixes
require("./audit-route-coverage.js");
