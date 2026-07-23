"use strict";

/**
 * API surface map — routes remain registered in src/app.js for compatibility.
 * New modular routers can mount under these prefixes incrementally.
 */
module.exports = {
  public: {
    prefix: "/api/public",
    description: "Unauthenticated or optional-auth portals (registration meta, health)"
  },
  private: {
    prefix: "/api",
    description: "Authenticated institution APIs (default — current app.js routes)"
  },
  admin: {
    prefix: "/api/admin",
    description: "Institution admin / HoI operations"
  },
  system: {
    prefix: "/api/system",
    description: "Super/System developer configuration and health"
  },
  mobile: {
    prefix: "/api/mobile",
    description: "Mobile-optimized endpoints (future)"
  },
  integrations: {
    prefix: "/api/integrations",
    description: "External webhooks and partner APIs (future)"
  }
};
