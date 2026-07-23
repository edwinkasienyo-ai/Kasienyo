"use strict";

const { SmsProviderInterface } = require("../smsProviderInterface");
const smsService = require("../../smsService");

class AfricasTalkingProvider extends SmsProviderInterface {
  constructor(config = {}) {
    super(config);
    this.providerKey = "africas-talking";
  }

  getCapabilities() {
    return { bulk: true, otp: true, transactional: true, deliveryReports: true, apiGateway: true };
  }

  async send({ to, body }) {
    try {
      const result = await smsService.sendTransactionalSms({ to, text: body, skipQueue: true });
      return { success: true, event: "sent", provider: result?.provider || "africas_talking", raw: result?.response || null };
    } catch (err) {
      return { success: false, event: "failed", error: err.message || String(err) };
    }
  }

  async healthCheck() {
    const ready = smsService.africasTalkingReady();
    return { online: ready, detail: { provider: "africas_talking", ready } };
  }

  getStatus() {
    return smsService.africasTalkingReady() ? "online" : "offline";
  }
}

module.exports = { AfricasTalkingProvider };
