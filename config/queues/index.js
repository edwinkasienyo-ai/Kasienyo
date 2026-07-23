"use strict";

module.exports = {
  aiQueueName: process.env.AI_QUEUE_NAME || "imis-ai",
  smsQueueName: process.env.SMS_QUEUE_NAME || "imis-sms",
  emailQueueName: process.env.EMAIL_QUEUE_NAME || "imis-email",
  otpQueueName: process.env.OTP_QUEUE_NAME || "imis-otp",
  uploadsQueueName: process.env.UPLOADS_QUEUE_NAME || "imis-uploads",
  reportsQueueName: process.env.REPORTS_QUEUE_NAME || "imis-reports",
  notificationsQueueName: process.env.NOTIFICATIONS_QUEUE_NAME || "imis-notifications",
  workerConcurrency: Number(process.env.QUEUE_WORKER_CONCURRENCY || 2)
};
