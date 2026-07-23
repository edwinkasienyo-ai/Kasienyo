/**
 * IMIS SMS Configuration API — Super System Developer only.
 */
const smsService = require("../src/services/smsService");
const { getSmsConfigForApi } = require("../src/services/smsEnvConfig");
const { normalizeSmsDestination, smsChannelReady } = require("../src/services/otpService");

function mountSmsConfig(app, deps = {}) {
  const { auth, asyncHandler, enforceRole, ROLES } = deps;
  if (!app || !auth) return;

  const ssdOnly = [ROLES?.SUPER_SYSTEM_DEVELOPER].filter(Boolean);

  app.get(
    "/api/security/sms/config",
    auth,
    enforceRole?.(ssdOnly),
    asyncHandler(async (_req, res) => {
      res.json(getSmsConfigForApi());
    })
  );

  app.get(
    "/api/security/sms/health",
    auth,
    enforceRole?.(ssdOnly),
    asyncHandler(async (_req, res) => {
      const health = await smsService.getHealthStatus();
      res.json(health);
    })
  );

  app.post(
    "/api/security/sms/test",
    auth,
    enforceRole?.(ssdOnly),
    asyncHandler(async (req, res) => {
      const phone = normalizeSmsDestination(req.body?.phone || req.body?.to || "");
      const message = String(req.body?.message || "").trim() || `IMIS SMS test OK at ${new Date().toISOString()}`;
      if (!phone) {
        return res.status(400).json({ success: false, error: "Valid phone number is required (+2547... or 07...)." });
      }
      if (!smsService.isValidKenyanPhone(phone)) {
        return res.status(400).json({ success: false, error: "Invalid Kenyan phone number." });
      }
      if (!smsChannelReady()) {
        const health = await smsService.getHealthStatus();
        return res.status(503).json({
          success: false,
          error: "SMS service is not initialized. Check startup_errors in health.",
          health
        });
      }
      try {
        const result = await smsService.sendTransactionalSmsDirect({ to: phone, text: message });
        const recipients = result?.response?.SMSMessageData?.Recipients || [];
        const delivery = recipients[0] || {};
        res.json({
          success: true,
          message: result.sender_fallback
            ? `Test SMS sent using platform default sender (${result.sender_pending_approval || "THEIMIS"} pending approval).`
            : "Test SMS dispatched.",
          destination: smsService.maskPhoneInLog(phone),
          provider: result?.provider || "africas_talking",
          sender_used: result?.sender_used || null,
          sender_fallback: Boolean(result?.sender_fallback),
          sender_pending_approval: result?.sender_pending_approval || null,
          provider_response: {
            status: delivery.status || result.delivery_status || "Submitted",
            status_code: delivery.statusCode || null,
            message_id: delivery.messageId || null,
            cost: delivery.cost || null
          },
          delivery_status: delivery.status || result.delivery_status || "Submitted"
        });
      } catch (err) {
        const health = await smsService.getHealthStatus().catch(() => null);
        res.status(502).json({
          success: false,
          error: String(err?.message || err),
          provider_response: err?.providerResponse || null,
          delivery_status: "failed",
          health
        });
      }
    })
  );
}

module.exports = { mountSmsConfig };
