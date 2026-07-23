"use strict";

/**
 * Contract every CSG SMS provider must implement.
 * @see IMIS_CentralSMSGateway_CursorInstructions.md Section 2
 */
class SmsProviderInterface {
  constructor(config = {}) {
    this.config = config;
    this.providerKey = config.providerKey || "unknown";
  }

  getCapabilities() {
    return {
      bulk: false,
      otp: true,
      transactional: true,
      deliveryReports: false
    };
  }

  async send({ to, body, meta = {} }) {
    throw new Error(`${this.providerKey}: send() not implemented`);
  }

  async sendBulk(items = []) {
    const results = [];
    for (const item of items) {
      // eslint-disable-next-line no-await-in-loop
      results.push(await this.send(item));
    }
    return results;
  }

  async healthCheck() {
    return { online: false, detail: { note: "healthCheck not implemented" } };
  }

  getStatus() {
    return "unknown";
  }
}

module.exports = { SmsProviderInterface };
