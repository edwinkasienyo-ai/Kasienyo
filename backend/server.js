"use strict";

/**
 * Enterprise backend entry — boots the existing Express application.
 * Implementation lives in /src (compat) while modules migrate into /backend/src.
 */
require("../config/paths").ensureEnterpriseLayout();
require("../src/server.js");
