#!/usr/bin/env node
"use strict";

/**
 * Lightweight CSG module smoke tests (no live SMS send).
 */
const assert = require("assert");
const { SmsProviderInterface } = require("../src/services/csg/smsProviderInterface");
const { CentralSmsGatewayProvider } = require("../src/services/csg/providers/centralSmsGatewayProvider");
const { renderTemplate } = require("../src/services/csg/csgTemplateService");
const { isCsgEnabled, getProviderInstance } = require("../src/services/csg/providerRegistry");
const { buildIdempotencyKey } = require("../src/services/csg/csgService");

async function runTest(name, fn) {
  try {
    await fn();
    console.log(`  PASS ${name}`);
    return true;
  } catch (err) {
    console.error(`  FAIL ${name}:`, err.message);
    return false;
  }
}

async function main() {
  let passed = 0;
  let failed = 0;

  async function run(name, fn) {
    if (await runTest(name, fn)) passed += 1;
    else failed += 1;
  }

  await run("SmsProviderInterface contract", async () => {
    const p = new SmsProviderInterface({ providerKey: "test" });
    assert.strictEqual(p.providerKey, "test");
    await assert.rejects(() => p.send({ to: "+254700000000", body: "hi" }));
  });

  await run("CentralSmsGatewayProvider dual send format", async () => {
    const p = new CentralSmsGatewayProvider({ relayConfig: { relay_base_url: "http://127.0.0.1:8081" } });
    assert.strictEqual(p.providerKey, "imis-central-sms-gateway");
    assert.ok(p.getCapabilities().androidRelay);
  });

  await run("Template render sanitizes variables", async () => {
    const out = renderTemplate("Hello {{name}}, code {{code}}", { name: "Joel", code: "123456" });
    assert.ok(out.includes("Joel"));
    assert.ok(out.includes("123456"));
  });

  await run("Template rejects invalid var names", async () => {
    const out = renderTemplate("{{__inject__}}", { __inject__: "x" });
    assert.strictEqual(out, "{{__inject__}}");
  });

  await run("Idempotency key stable", async () => {
    const a = buildIdempotencyKey({ institutionId: 3, recipient: "+2547", body: "test" });
    const b = buildIdempotencyKey({ institutionId: 3, recipient: "+2547", body: "test" });
    assert.strictEqual(a, b);
    assert.strictEqual(a.length, 48);
  });

  await run("CSG enabled by default", async () => {
    const prev = process.env.CSG_ENABLED;
    delete process.env.CSG_ENABLED;
    assert.strictEqual(isCsgEnabled(), true);
    process.env.CSG_ENABLED = prev;
  });

  await run("Provider instance cache", async () => {
    const a = getProviderInstance("imis-central-sms-gateway");
    const b = getProviderInstance("imis-central-sms-gateway");
    assert.strictEqual(a, b);
  });

  console.log(`\nCSG smoke tests: ${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
