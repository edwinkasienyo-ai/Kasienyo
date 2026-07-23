"use strict";

const { SmsProviderInterface } = require("../smsProviderInterface");
const smsService = require("../../smsService");

class TwilioProvider extends SmsProviderInterface {
  constructor(config = {}) {
    super(config);
    this.providerKey = "twilio";
  }

  getCapabilities() {
    return { bulk: false, otp: true, transactional: true, deliveryReports: true, apiGateway: true };
  }

  async send({ to, body }) {
    try {
      const result = await smsService.sendTransactionalSms({ to, text: body, skipQueue: true });
      return { success: true, event: "sent", provider: "twilio", raw: result?.response || null };
    } catch (err) {
      return { success: false, event: "failed", error: err.message || String(err) };
    }
  }

  async healthCheck() {
    const ready = smsService.twilioSmsReady();
    return { online: ready, detail: { provider: "twilio", ready } };
  }

  getStatus() {
    return smsService.twilioSmsReady() ? "online" : "offline";
  }
}

module.exports = { TwilioProvider };
