"use strict";

const queueConfig = require("../config/queues");

/** Maps logical queue channels to BullMQ / worker configuration. */
module.exports = {
  sms: { name: queueConfig.smsQueueName, path: "queues/sms" },
  email: { name: queueConfig.emailQueueName, path: "queues/email" },
  uploads: { name: queueConfig.uploadsQueueName, path: "queues/uploads" },
  reports: { name: queueConfig.reportsQueueName, path: "queues/reports" },
  notifications: { name: queueConfig.notificationsQueueName, path: "queues/notifications" },
  otp: { name: queueConfig.otpQueueName, path: "queues/otp" },
  ai: { name: queueConfig.aiQueueName, implementation: "src/services/aiQueueService.js" }
};
