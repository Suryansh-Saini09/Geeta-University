import test from "node:test";
import assert from "node:assert/strict";
import { Secret, TOTP } from "otpauth";
import { validSecondFactor, institutionalEmail, requiresCode } from "../src/server/auth/adminPolicy";
import { readJson } from "../src/lib/security/requestJson";
import { contentSecurityPolicy } from "../src/lib/security/csp";
import { hasPermission } from "../src/server/auth/permissions";
import { limitRequest, clearRequestLimit } from "../src/server/auth/requestLimits";
import { careerApplicationSchema } from "../src/validations/careerApplication";
import { admissionEnquirySchema } from "../src/validations/admissionEnquiry";

test("staged enrollment, strict enforcement and invalid configuration", () => {
  const secret = new Secret({ size: 20 });
  const timestamp = 1700000000000;
  const code = new TOTP({ secret }).generate({ timestamp });
  process.env.ADMIN_TOTP_KEYS = JSON.stringify({ a: secret.base32 });
  process.env.ADMIN_MFA_REQUIRED = "false";
  assert.equal(requiresCode("a"), true);
  assert.equal(validSecondFactor("a", code, timestamp), true);
  assert.equal(validSecondFactor("a", null, timestamp), false);
  assert.equal(validSecondFactor("a", "12345", timestamp), false);
  assert.equal(validSecondFactor("b", null, timestamp), true);
  process.env.ADMIN_MFA_REQUIRED = "true";
  assert.equal(validSecondFactor("b", code, timestamp), false);
  process.env.ADMIN_TOTP_KEYS = "malformed";
  assert.equal(validSecondFactor("a", code, timestamp), false);
});

test("role and institutional email policy", () => {
  process.env.ADMIN_EMAIL_DOMAINS = "geetauniversity.edu.in";
  assert.ok(institutionalEmail("user@GEETAUNIVERSITY.EDU.IN"));
  assert.ok(!institutionalEmail("user@geetauniversity.local"));
  assert.ok(!institutionalEmail("user@gmail.com"));
  assert.ok(!hasPermission("EDITOR", "manageNavigation"));
  assert.ok(hasPermission("ADMIN", "manageNavigation"));
  assert.ok(!hasPermission("ADMIN", "viewAuditLogs"));
  assert.ok(hasPermission("SUPER_ADMIN", "viewAuditLogs"));
});

test("JSON limits count UTF-8 bytes without a length header", async () => {
  const request = (body: string, type = "application/json; charset=utf-8") =>
    new Request("http://localhost", { method: "POST", headers: { "content-type": type }, body });
  assert.equal((await readJson(request('"é"'), 4)).status, 200);
  assert.equal((await readJson(request('"é"'), 3)).status, 413);
  assert.equal((await readJson(request("{"), 4)).status, 400);
  assert.equal((await readJson(request("{}", "text/plain"), 4)).status, 415);
});

test("form URLs and empty optional fields", () => {
  const profile = careerApplicationSchema.shape.linked_in_profile;
  assert.ok(profile.safeParse("").success);
  assert.ok(profile.safeParse("https://www.linkedin.com/in/example").success);
  assert.ok(!profile.safeParse("https://example.org/").success);
  assert.ok(!admissionEnquirySchema.shape.page_url.safeParse("file:///tmp/example").success);
});

test("nonce policy keeps the widget hosts and blocks arbitrary inline scripts", () => {
  const policy = contentSecurityPolicy("example");
  const script = policy.split("; ").find(item => item.startsWith("script-src"))!;
  assert.match(script, /'nonce-example'/);
  assert.match(script, /enrolyx/);
  assert.doesNotMatch(script, /unsafe-inline/);
  assert.match(policy, /frame-ancestors 'self'/);
});

test("local request windows enforce the limit and clear on successful login", async () => {
  delete process.env.DATABASE_URL;
  assert.equal((await limitRequest("test", 1, 60)).success, true);
  assert.equal((await limitRequest("test", 1, 60)).success, false);
  await clearRequestLimit("test");
  assert.equal((await limitRequest("test", 1, 60)).success, true);
});

test("page attribution strips credentials, query parameters and fragments", () => {
  const schema = admissionEnquirySchema.shape.page_url;
  assert.equal(schema.parse("https://demo@example.org/apply?contact=test#info"), "https://example.org/apply");
  assert.equal(schema.parse(""), undefined);
  assert.equal(schema.safeParse("https://").success, false);
});

test("webhook vendor JSON stays opt-in and actual stream size is bounded", async () => {
  const request = () => new Request("http://localhost", { method: "POST", headers: {
    "content-type": "application/vnd.cms+json", "content-length": "2",
  }, body: '{"value":true}' });
  assert.equal((await readJson(request(), 100)).status, 415);
  assert.equal((await readJson(request(), 100, true)).status, 200);
  assert.equal((await readJson(request(), 10, true)).status, 413);
});

test("publish, deletion and diagnostics stay outside the Editor role", () => {
  assert.ok(hasPermission("EDITOR", "manageContent"));
  for (const action of ["publishContent", "deleteContent", "manageSettings"] as const) {
    assert.equal(hasPermission("EDITOR", action), false);
  }
  assert.ok(hasPermission("ADMIN", "publishContent"));
  assert.ok(hasPermission("ADMIN", "deleteContent"));
  assert.ok(!hasPermission("ADMIN", "manageSettings"));
  assert.ok(hasPermission("SUPER_ADMIN", "manageSettings"));
});
