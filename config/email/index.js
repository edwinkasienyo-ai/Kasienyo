"use strict";

module.exports = {
  provider: process.env.EMAIL_PROVIDER || "smtp",
  smtpHost: process.env.SMTP_HOST || "",
  smtpPort: Number(process.env.SMTP_PORT || 465),
  smtpUser: process.env.SMTP_USER || "",
  smtpPass: process.env.SMTP_PASS || "",
  fromAddress: process.env.SMTP_FROM || process.env.EMAIL_FROM || ""
};
