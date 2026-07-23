"use strict";

module.exports = {
  provider: process.env.SMS_PROVIDER || "africastalking",
  apiKey: process.env.SMS_API_KEY || process.env.AFRICASTALKING_API_KEY || "",
  username: process.env.SMS_USERNAME || process.env.AFRICASTALKING_USERNAME || "",
  senderId: process.env.SMS_SENDER_ID || process.env.AFRICASTALKING_SENDER_ID || ""
};
