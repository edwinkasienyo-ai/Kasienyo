"use strict";

const REV = "rev-ec-v1";
const svc = require("../src/services/enterpriseCommunicationService");

function mountEnterpriseCommunicationRoutes(app, deps = {}) {
  const { auth, asyncHandler, enforceRole, query, sendTransactionalEmail, sendTransactionalSms } = deps;
  if (!app || !auth) return;

  const guard = [
    auth,
    enforceRole ? enforceRole(svc.SSD_ROLES) : null
  ].filter(Boolean);

  app.get(
    "/api/enterprise-communication/institutions",
    ...guard,
    asyncHandler(async (_req, res) => {
      await svc.ensureTables();
      const items = await svc.listInstitutions();
      res.json({ rev: REV, items });
    })
  );

  app.get(
    "/api/enterprise-communication/recipients",
    ...guard,
    asyncHandler(async (req, res) => {
      await svc.ensureTables();
      const ids = String(req.query?.institution_ids || "")
        .split(",")
        .map((x) => Number(x.trim()))
        .filter((n) => n > 0);
      const items = await svc.listHoiRecipients(ids);
      res.json({ rev: REV, items });
    })
  );

  app.get(
    "/api/enterprise-communication/messages",
    ...guard,
    asyncHandler(async (req, res) => {
      await svc.ensureTables();
      const items = await svc.listCommunications(req.query?.limit);
      res.json({ rev: REV, items });
    })
  );

  app.post(
    "/api/enterprise-communication/send",
    ...guard,
    asyncHandler(async (req, res) => {
      const result = await svc.createAndSend(req.body || {}, req.user || {}, {
        sendEmail: sendTransactionalEmail,
        sendSms: sendTransactionalSms,
        queueStaffSms: deps.queueStaffSms
      });
      res.json({ rev: REV, success: true, ...result });
    })
  );
}

module.exports = { mountEnterpriseCommunicationRoutes };
