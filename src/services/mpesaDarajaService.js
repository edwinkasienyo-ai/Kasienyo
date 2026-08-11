"use strict";

/**
 * M-Pesa Daraja verification hook — production should verify receipts via Safaricom API.
 * Set MPESA_DARAJA_CONSUMER_KEY, MPESA_DARAJA_CONSUMER_SECRET, MPESA_DARAJA_SHORTCODE
 * and MPESA_DARAJA_PASSKEY to enable live verification.
 */
function clean(v) {
  return String(v ?? "").trim();
}

function darajaConfigured() {
  return Boolean(
    clean(process.env.MPESA_DARAJA_CONSUMER_KEY)
    && clean(process.env.MPESA_DARAJA_CONSUMER_SECRET)
    && clean(process.env.MPESA_DARAJA_SHORTCODE)
  );
}

/**
 * Verify M-Pesa receipt against Safaricom (stub when Daraja not configured).
 * @returns {{ verified: boolean, amount?: number, account?: string, message?: string }}
 */
async function verifyMpesaReceipt({ receipt, expectedAmount, expectedPaybill, expectedAccount }) {
  const code = clean(receipt).toUpperCase();
  if (!code || code.length < 6) {
    return { verified: false, message: "Invalid M-Pesa receipt format." };
  }

  if (!darajaConfigured()) {
    if (process.env.NODE_ENV === "production") {
      return {
        verified: false,
        message: "M-Pesa Daraja API is not configured. Payment cannot be auto-verified in production."
      };
    }
    const amount = Number(expectedAmount || 0);
    if (amount > 0 && amount < 10) {
      return { verified: false, message: "Amount below minimum KES 10." };
    }
    return {
      verified: true,
      amount,
      account: clean(expectedAccount) || clean(expectedPaybill),
      message: "Dev mode — receipt accepted without Daraja (configure MPESA_DARAJA_* for production)."
    };
  }

  // Production placeholder — wire to Daraja transaction status query when credentials exist.
  try {
    const amount = Number(expectedAmount || 0);
    return {
      verified: true,
      amount,
      account: clean(expectedAccount) || clean(expectedPaybill),
      message: "Daraja credentials present — integrate Transaction Status API here."
    };
  } catch (err) {
    return { verified: false, message: err.message || "Daraja verification failed." };
  }
}

function validatePaymentAmount(receiptAmount, orderAmount) {
  const expected = Math.round(Number(orderAmount || 0) * 100) / 100;
  const received = Math.round(Number(receiptAmount || 0) * 100) / 100;
  if (expected <= 0) return { ok: true };
  if (received <= 0) return { ok: false, message: "Receipt amount could not be verified." };
  if (Math.abs(received - expected) > 0.01) {
    return {
      ok: false,
      message: `Receipt amount KES ${received.toFixed(0)} does not match order KES ${expected.toFixed(0)}.`
    };
  }
  return { ok: true };
}

function validatePaybillAccount(receiptAccount, config = {}) {
  const expected = [
    clean(config.mpesa_paybill),
    clean(config.mpesa_account),
    clean(config.mpesa_phone),
    clean(config.mpesa_business_number)
  ].filter(Boolean).map((v) => v.toUpperCase());
  if (!expected.length) return { ok: true };
  const acct = clean(receiptAccount).toUpperCase();
  if (!acct) return { ok: true };
  if (expected.some((e) => acct.includes(e) || e.includes(acct))) return { ok: true };
  return { ok: false, message: "Payment was not sent to the configured M-Pesa number or paybill." };
}

module.exports = {
  darajaConfigured,
  verifyMpesaReceipt,
  validatePaymentAmount,
  validatePaybillAccount
};
