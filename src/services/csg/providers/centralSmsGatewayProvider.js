"use strict";

const { SmsProviderInterface } = require("../smsProviderInterface");
const { AndroidSmsGatewayRelayAdapter } = require("../../comms/adapters/androidSmsGatewayRelayAdapter");

/**
 * Wraps existing Android SMS Gateway relay (Communication Center transport).
 * Registered as provider_key: imis-central-sms-gateway
 */
class CentralSmsGatewayProvider extends SmsProviderInterface {
  constructor(config = {}) {
    super(config);
    this.providerKey = "imis-central-sms-gateway";
    this.adapter = new AndroidSmsGatewayRelayAdapter({
      provider_type: "android_sms_gateway_relay",
      config_json: JSON.stringify(config.relayConfig || config)
    });
  }

  getCapabilities() {
    return {
      bulk: true,
      otp: true,
      transactional: true,
      deliveryReports: false,
      androidRelay: true
    };
  }

  async send(message) {
    const to = message.to || message.recipient_phone;
    const body = message.body || message.rendered_body;
    const meta = message.meta || {};
    const result = await this.adapter.send({
      recipient_phone: to,
      rendered_body: body,
      id: meta.messageId || null
    });
    return {
      success: Boolean(result.success),
      event: result.event || (result.success ? "sent" : "failed"),
      error: result.error || null,
      providerMessageId: result.providerMessageId || null,
      raw: result.raw || null
    };
  }

  async healthCheck() {
    return this.adapter.checkHealth();
  }

  getStatus() {
    return "unknown";
  }
}

module.exports = { CentralSmsGatewayProvider };
