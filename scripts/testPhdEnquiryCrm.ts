/**
 * Automated Verification Suite: Ph.D. Enquiry Legacy CRM Integration
 *
 * Tests against mocked CRM endpoints and mocked persistence callbacks
 * (never sends fabricated leads to the live university CRM).
 */

import http from "node:http";
import fs from "node:fs";
import path from "node:path";

import { admissionEnquirySchema } from "../src/validations/admissionEnquiry";
import { INDIAN_STATES } from "../src/data/indianLocations";
import {
  INDIAN_STATE_TO_CRM_CODE,
  normalizeIndianStateCode,
} from "../src/lib/locations/indianStateCodes";
import { readCrmDeliveryFromPayload } from "../src/lib/crm/crmDelivery";
import { forwardPhdEnquiryToCrm } from "../src/server/integrations/geetaPhdCrm";
import { processEnquirySubmission } from "../src/server/services/enquirySubmission";

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function assert(condition: boolean, testName: string, details?: string) {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  [PASS] ${testName}`);
  } else {
    failedTests++;
    console.error(`  [FAIL] ${testName}${details ? ` -> ${details}` : ""}`);
  }
}

const FAKE_PHD_KEY = "test_phd_secret_key_never_leak_12345";
const FAKE_GENERIC_KEY = "test_generic_secret_key_99999";

async function startMockCrmServer(
  handler: (reqBody: string, contentType: string | undefined) => { status: number; body: string }
): Promise<{ url: string; close: () => Promise<void>; requests: Array<{ body: string; contentType?: string }> }> {
  const requests: Array<{ body: string; contentType?: string }> = [];

  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const body = Buffer.concat(chunks).toString("utf8");
      requests.push({ body, contentType: req.headers["content-type"] });
      const result = handler(body, req.headers["content-type"]);
      res.writeHead(result.status, { "Content-Type": "application/json" });
      res.end(result.body);
    });
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;

  return {
    url: `http://127.0.0.1:${port}/Rapi/form/insert`,
    requests,
    close: () => new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve()))),
  };
}

async function runSuite() {
  console.log("=================================================================");
  console.log(" Ph.D. Enquiry CRM Integration Test Suite (Mocked CRM & Storage)");
  console.log("=================================================================\n");

  // -------------------------------------------------------------------------
  // H. State Normalization
  // -------------------------------------------------------------------------
  console.log("Suite H: Indian State Code Normalization");
  assert(normalizeIndianStateCode("Haryana") === "HR", "Haryana maps to HR");
  assert(normalizeIndianStateCode("Delhi") === "DL", "Delhi maps to DL");
  assert(normalizeIndianStateCode("  haryana  ") === "HR", "Case-insensitive & trimmed state maps to HR");
  assert(normalizeIndianStateCode("Odisha") === "OR", "Odisha maps to legacy code OR");
  assert(normalizeIndianStateCode("Telangana") === "TG", "Telangana maps to legacy code TG");
  assert(normalizeIndianStateCode("Uttarakhand") === "UK", "Uttarakhand maps to legacy code UK");
  assert(normalizeIndianStateCode("Chhattisgarh") === "CT", "Chhattisgarh maps to legacy code CT");
  assert(
    normalizeIndianStateCode("Dadra and Nagar Haveli and Daman and Diu") === "DH",
    "Dadra and Nagar Haveli and Daman and Diu maps to legacy code DH"
  );
  assert(normalizeIndianStateCode("Meghalaya") === "ML", "Meghalaya maps to ML");
  assert(normalizeIndianStateCode("hr") === "HR", "Valid 2-letter code normalizes to uppercase HR");

  const supportedWithoutOther = INDIAN_STATES.filter((s) => s !== "Other");
  const allMapped = supportedWithoutOther.every((state) => {
    const code = normalizeIndianStateCode(state);
    return typeof code === "string" && /^[A-Z]{2}$/.test(code) && INDIAN_STATE_TO_CRM_CODE[state] === code;
  });
  assert(allMapped, `All ${supportedWithoutOther.length} states/UTs in INDIAN_STATES map cleanly`);
  assert(normalizeIndianStateCode("Other") === null, "'Other' returns null safely");
  assert(normalizeIndianStateCode("Atlantis") === null, "Unknown state returns null safely");
  assert(normalizeIndianStateCode("") === null, "Empty state returns null safely");

  // -------------------------------------------------------------------------
  // A. Valid Ph.D. Enquiry (Wire-level HTTP mock + DB save + Tracking)
  // -------------------------------------------------------------------------
  console.log("\nSuite A: Valid Ph.D. Enquiry End-to-End (Mocked HTTP CRM + DB)");
  const mockSuccessServer = await startMockCrmServer(() => ({
    status: 200,
    body: JSON.stringify({ status: true, message: "Inserted", lead_id: "GU-PHD-777" }),
  }));

  try {
    const validInput = admissionEnquirySchema.parse({
      name: "Aarav Sharma",
      email: "aarav@example.com",
      mobile: "9876543210",
      state: "Haryana",
      city: "Panipat",
      discipline: "Doctoral Programs (Ph.D.)",
      course: "Ph.D. in Computer Science and Engineering",
      type: "PHD_ENQUIRY",
      page_url: "https://geetauniversity.edu.in/phd",
    });

    const dbRecords = new Map<string, { payload: unknown; state?: string }>();
    const resultA = await processEnquirySubmission(
      validInput,
      { sourcePath: "/phd", ipAddress: "127.0.0.1", userAgent: "TestRunner/1.0" },
      {
        createSubmission: async (data) => {
          dbRecords.set("sub_1", { payload: data.payload });
          return { id: "sub_1" };
        },
        updateSubmissionPayload: async (id, payload) => {
          dbRecords.set(id, { payload });
        },
        forwardPhdCrm: (input, opts) =>
          forwardPhdEnquiryToCrm(input, {
            ...opts,
            configOverride: { apiUrl: mockSuccessServer.url, apiKey: FAKE_PHD_KEY },
          }),
      }
    );

    assert(resultA.leadId === "sub_1", "DB record created with leadId");
    assert(resultA.crmDelivered === true, "Reports crmDelivered=true on { status: true }");
    assert(mockSuccessServer.requests.length === 1, "Dedicated Ph.D. CRM endpoint received 1 POST request");

    const sentReq = mockSuccessServer.requests[0];
    assert(
      Boolean(sentReq.contentType?.includes("application/x-www-form-urlencoded")),
      "Request Content-Type is application/x-www-form-urlencoded"
    );
    const parsedParams = new URLSearchParams(sentReq.body);
    assert(parsedParams.get("api_key") === FAKE_PHD_KEY, "Ph.D.-specific api_key sent in form body");
    assert(parsedParams.get("name") === "Aarav Sharma", "Exact legacy field 'name' matches");
    assert(parsedParams.get("mobile_number") === "9876543210", "Exact legacy field 'mobile_number' matches");
    assert(parsedParams.get("state") === "HR", "Exact legacy field 'state' normalized to HR");
    assert(parsedParams.get("city") === "Panipat", "Exact legacy field 'city' matches");
    assert(
      parsedParams.get("program") === "Ph.D. in Computer Science and Engineering",
      "Exact legacy field 'program' matches"
    );
    assert(Array.from(parsedParams.keys()).length === 6, "Exactly 6 legacy fields sent (no unexpected fields)");

    const savedPayloadA = dbRecords.get("sub_1")?.payload as Record<string, unknown>;
    assert(savedPayloadA?.state === "Haryana", "MySQL retains normalized full state name 'Haryana'");
    const trackedA = readCrmDeliveryFromPayload(savedPayloadA);
    assert(trackedA?.status === "SENT", "DB tracks CRM status as SENT");
    assert(trackedA?.httpStatus === 200, "DB tracks CRM HTTP status 200");
    assert(trackedA?.attemptCount === 1, "DB tracks attemptCount=1");
    assert(trackedA?.externalReference === "GU-PHD-777", "DB stores external CRM reference");
    assert(trackedA?.stateCodeSent === "HR", "DB tracks stateCodeSent=HR");
    assert(!JSON.stringify(savedPayloadA).includes(FAKE_PHD_KEY), "API key is never stored in DB payload");
  } finally {
    await mockSuccessServer.close();
  }

  // -------------------------------------------------------------------------
  // B. Invalid Submission
  // -------------------------------------------------------------------------
  console.log("\nSuite B: Invalid Submission Rejection");
  const invalidParse = admissionEnquirySchema.safeParse({
    name: "",
    mobile: "123",
    state: "Haryana",
    city: "Panipat",
    course: "",
    type: "PHD_ENQUIRY",
  });
  assert(!invalidParse.success, "Validation rejects invalid enquiry fields before DB or CRM");

  // -------------------------------------------------------------------------
  // C. Missing Ph.D. API Configuration (No generic fallback)
  // -------------------------------------------------------------------------
  console.log("\nSuite C: Missing Ph.D. API Configuration (No Generic Fallback)");
  let genericFetchCalled = false;
  const savedUnconfigured = new Map<string, unknown>();
  const validPhdParsed = admissionEnquirySchema.parse({
    name: "Priya Verma",
    mobile: "9811122233",
    state: "Delhi",
    city: "New Delhi",
    course: "Ph.D. in Management",
    type: "PHD_ENQUIRY",
  });

  const resultC = await processEnquirySubmission(
    validPhdParsed,
    { sourcePath: "/phd", ipAddress: null, userAgent: null },
    {
      createSubmission: async (data) => {
        savedUnconfigured.set("sub_c", data.payload);
        return { id: "sub_c" };
      },
      updateSubmissionPayload: async (id, payload) => {
        savedUnconfigured.set(id, payload);
      },
      forwardPhdCrm: (input, opts) =>
        forwardPhdEnquiryToCrm(input, {
          ...opts,
          configOverride: { apiUrl: undefined, apiKey: undefined },
          fetchFn: async () => {
            genericFetchCalled = true;
            return new Response("{}");
          },
        }),
      genericRelayConfig: () => ({
        url: "https://generic.example.com/insert",
        key: FAKE_GENERIC_KEY,
      }),
    }
  );

  assert(!genericFetchCalled, "Missing Ph.D. config does NOT fall back to generic CRM");
  assert(resultC.leadId === "sub_c", "Enquiry is still saved locally in DB");
  assert(resultC.crmDelivered === false, "Reports crmDelivered=false when unconfigured");
  assert(
    resultC.message === "Your enquiry has been received. Our admissions team will process it shortly.",
    "Returns safe user confirmation message"
  );
  const trackedC = readCrmDeliveryFromPayload(savedUnconfigured.get("sub_c"));
  assert(trackedC?.status === "SKIPPED_UNCONFIGURED", "DB records SKIPPED_UNCONFIGURED status");

  // -------------------------------------------------------------------------
  // D. CRM Authentication Failure (HTTP 401)
  // -------------------------------------------------------------------------
  console.log("\nSuite D: CRM Authentication Failure (HTTP 401)");
  const savedAuthFail = new Map<string, unknown>();
  const resultD = await processEnquirySubmission(
    validPhdParsed,
    { sourcePath: "/phd", ipAddress: null, userAgent: null },
    {
      createSubmission: async (data) => {
        savedAuthFail.set("sub_d", data.payload);
        return { id: "sub_d" };
      },
      updateSubmissionPayload: async (id, payload) => {
        savedAuthFail.set(id, payload);
      },
      forwardPhdCrm: (input, opts) =>
        forwardPhdEnquiryToCrm(input, {
          ...opts,
          configOverride: { apiUrl: "https://crm.test.local/Rapi/form/insert", apiKey: FAKE_PHD_KEY },
          fetchFn: async () =>
            new Response(JSON.stringify({ status: false, message: `Invalid key ${FAKE_PHD_KEY}` }), {
              status: 401,
              headers: { "Content-Type": "application/json" },
            }),
        }),
    }
  );

  assert(resultD.leadId === "sub_d", "DB submission remains intact on HTTP 401");
  assert(resultD.crmDelivered === false, "Reports crmDelivered=false on HTTP 401");
  const trackedD = readCrmDeliveryFromPayload(savedAuthFail.get("sub_d"));
  assert(trackedD?.status === "FAILED", "DB records FAILED on HTTP 401");
  assert(trackedD?.httpStatus === 401, "DB records httpStatus=401");
  assert(!JSON.stringify(trackedD).includes(FAKE_PHD_KEY), "API key is scrubbed from recorded failure");

  // -------------------------------------------------------------------------
  // E. CRM Unavailable (HTTP 503, Network Failure, Timeout, Non-JSON HTTP 200)
  // -------------------------------------------------------------------------
  console.log("\nSuite E: CRM Unavailable / Timeout / Non-JSON / Unknown State");
  const res503 = await forwardPhdEnquiryToCrm(
    { name: "Rohan", mobile: "9876500000", state: "Delhi", city: "New Delhi", course: "Ph.D. in Law" },
    {
      configOverride: { apiUrl: "https://crm.test.local/Rapi/form/insert", apiKey: FAKE_PHD_KEY },
      fetchFn: async () => new Response("Service Unavailable", { status: 503 }),
    }
  );
  assert(!res503.delivered && res503.status === "FAILED" && res503.httpStatus === 503, "Handles HTTP 503 gracefully");

  const resTimeout = await forwardPhdEnquiryToCrm(
    { name: "Rohan", mobile: "9876500000", state: "Delhi", city: "New Delhi", course: "Ph.D. in Law" },
    {
      configOverride: { apiUrl: "https://crm.test.local/Rapi/form/insert", apiKey: FAKE_PHD_KEY },
      fetchFn: async () => {
        const err = new Error("The operation was aborted due to timeout");
        err.name = "TimeoutError";
        throw err;
      },
    }
  );
  assert(
    !resTimeout.delivered && resTimeout.status === "FAILED" && resTimeout.uncertainTimeout === true,
    "Marks network timeout with uncertainTimeout=true"
  );

  const resBadJson200 = await forwardPhdEnquiryToCrm(
    { name: "Rohan", mobile: "9876500000", state: "Delhi", city: "New Delhi", course: "Ph.D. in Law" },
    {
      configOverride: { apiUrl: "https://crm.test.local/Rapi/form/insert", apiKey: FAKE_PHD_KEY },
      fetchFn: async () => new Response("<html>OK</html>", { status: 200 }),
    }
  );
  assert(
    !resBadJson200.delivered && resBadJson200.status === "FAILED",
    "Does not treat HTTP 200 non-JSON as success"
  );

  const resAppRejected200 = await forwardPhdEnquiryToCrm(
    { name: "Rohan", mobile: "9876500000", state: "Delhi", city: "New Delhi", course: "Ph.D. in Law" },
    {
      configOverride: { apiUrl: "https://crm.test.local/Rapi/form/insert", apiKey: FAKE_PHD_KEY },
      fetchFn: async () => new Response(JSON.stringify({ status: false, message: "Duplicate lead" }), { status: 200 }),
    }
  );
  assert(
    !resAppRejected200.delivered &&
      resAppRejected200.status === "FAILED" &&
      resAppRejected200.failureReason === "Duplicate lead",
    "Treats HTTP 200 with { status: false } as FAILED"
  );

  const resUnknownState = await forwardPhdEnquiryToCrm(
    { name: "Rohan", mobile: "9876500000", state: "Other", city: "Outside India", course: "Ph.D. in Law" },
    {
      configOverride: { apiUrl: "https://crm.test.local/Rapi/form/insert", apiKey: FAKE_PHD_KEY },
      fetchFn: async () => {
        throw new Error("Should not call CRM for unmapped state");
      },
    }
  );
  assert(
    !resUnknownState.delivered && resUnknownState.status === "FAILED" && resUnknownState.stateCodeSent === null,
    "Does not send unmapped state ('Other') to CRM"
  );

  // -------------------------------------------------------------------------
  // F. Other Enquiry Types Preserve Generic Forwarding
  // -------------------------------------------------------------------------
  console.log("\nSuite F: Other Enquiry Types Preserve Generic Relay");
  let capturedGenericUrl = "";
  let capturedGenericBody = "";
  let phdCrmCalledForGeneric = false;

  const genericInput = admissionEnquirySchema.parse({
    name: "Neha Gupta",
    mobile: "9988776655",
    state: "Haryana",
    city: "Karnal",
    course: "B.Tech CSE",
    type: "ADMISSION_ENQUIRY",
  });

  const resultF = await processEnquirySubmission(
    genericInput,
    { sourcePath: "/admissions", ipAddress: null, userAgent: null },
    {
      createSubmission: async () => ({ id: "sub_f" }),
      forwardPhdCrm: async () => {
        phdCrmCalledForGeneric = true;
        return {
          delivered: true,
          status: "SENT",
          httpStatus: 200,
          failureReason: null,
          externalReference: null,
          stateCodeSent: "HR",
          uncertainTimeout: false,
        };
      },
      genericRelayConfig: () => ({
        url: "https://generic.test.local/Rapi/form/insert",
        key: FAKE_GENERIC_KEY,
      }),
      genericFetchFn: async (inputUrl, init) => {
        capturedGenericUrl = String(inputUrl);
        capturedGenericBody = String(init?.body ?? "");
        return new Response(JSON.stringify({ status: true }), { status: 200 });
      },
    }
  );

  assert(!phdCrmCalledForGeneric, "ADMISSION_ENQUIRY does NOT invoke Ph.D. CRM integration");
  assert(capturedGenericUrl === "https://generic.test.local/Rapi/form/insert", "Generic URL preserved");
  assert(
    new URLSearchParams(capturedGenericBody).get("api_key") === FAKE_GENERIC_KEY,
    "Generic api_key preserved"
  );
  assert(
    new URLSearchParams(capturedGenericBody).get("state") === "Haryana",
    "Generic relay preserves existing state value"
  );
  assert(resultF.leadId === "sub_f", "Generic enquiry saved to DB");

  // -------------------------------------------------------------------------
  // G. Secret Handling Verification (Frontend, Logs, Public Responses)
  // -------------------------------------------------------------------------
  console.log("\nSuite G: Secret Handling & Log Redaction");
  const frontendSource = fs.readFileSync(
    path.resolve(process.cwd(), "src/components/phd/PhdAboutAndEnquiry.tsx"),
    "utf8"
  );
  const envExampleSource = fs.readFileSync(path.resolve(process.cwd(), ".env.example"), "utf8");
  const realKeyPattern = /phddfgj@[a-z0-9!]+/i;
  const envPhdKey = process.env.GEETA_PHD_LEAD_API_KEY;

  assert(!realKeyPattern.test(frontendSource), "Frontend component contains no hardcoded Ph.D. API key");
  assert(
    !envPhdKey || !frontendSource.includes(envPhdKey),
    "Frontend component does not expose configured GEETA_PHD_LEAD_API_KEY"
  );
  assert(!frontendSource.includes("geetauniversity.com/Rapi"), "Frontend component does not call legacy Rapi URL directly");
  assert(!frontendSource.includes("GEETA_PHD_LEAD_API"), "Frontend component does not reference server env vars");
  assert(!realKeyPattern.test(envExampleSource), ".env.example contains no real secret");

  const capturedLogs: string[] = [];
  const origErr = console.error;
  const origWarn = console.warn;
  console.error = (...args: unknown[]) => capturedLogs.push(args.map(String).join(" "));
  console.warn = (...args: unknown[]) => capturedLogs.push(args.map(String).join(" "));

  try {
    await forwardPhdEnquiryToCrm(
      { name: "Test", mobile: "9876543210", state: "Haryana", city: "Panipat", course: "Ph.D. in Commerce" },
      {
        configOverride: { apiUrl: "https://crm.test.local/Rapi/form/insert", apiKey: FAKE_PHD_KEY },
        fetchFn: async () => {
          throw new Error(`Connection error for api_key=${FAKE_PHD_KEY}`);
        },
      }
    );
  } finally {
    console.error = origErr;
    console.warn = origWarn;
  }

  assert(
    capturedLogs.every((line) => !line.includes(FAKE_PHD_KEY)),
    "Console error/warn logs never contain the CRM API key"
  );

  // Summary
  console.log("\n=================================================================");
  console.log(` Total: ${totalTests} | Passed: ${passedTests} | Failed: ${failedTests}`);
  console.log("=================================================================");

  if (failedTests > 0) {
    process.exit(1);
  }
}

runSuite().catch((err) => {
  console.error("Test suite crashed:", err);
  process.exit(1);
});
