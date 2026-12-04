import { env } from "@/lib/env";
import { normalizeIndianStateCode } from "@/lib/locations/indianStateCodes";
import { redactSensitiveData, serverLogger } from "@/lib/security/logger";
import type { CrmDeliveryStatus } from "@/lib/crm/crmDelivery";

export interface PhdCrmForwardInput {
  name: string;
  mobile: string;
  state: string;
  city: string;
  course: string;
  discipline?: string;
}

export interface PhdCrmConfigOverride {
  apiUrl?: string;
  apiKey?: string;
}

export interface PhdCrmForwardOptions {
  submissionId?: string;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
  configOverride?: PhdCrmConfigOverride;
}

export interface PhdCrmForwardResult {
  delivered: boolean;
  status: CrmDeliveryStatus;
  httpStatus: number | null;
  failureReason: string | null;
  externalReference: string | null;
  stateCodeSent: string | null;
  uncertainTimeout: boolean;
}

const DEFAULT_CRM_TIMEOUT_MS = 8000;
const MAX_FAILURE_REASON_LENGTH = 240;

function isAllowedCrmUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === "https:") {
      return true;
    }
    if (
      parsed.protocol === "http:" &&
      (parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost")
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Strips credentials, encoded keys, URLs, and sensitive patterns before
 * storing or logging a CRM failure reason.
 */
function sanitizeCrmFailureReason(rawMessage: string, apiKey?: string): string {
  let clean = rawMessage.trim();

  if (apiKey) {
    clean = clean.split(apiKey).join("[REDACTED]");
    clean = clean.split(encodeURIComponent(apiKey)).join("[REDACTED]");
  }

  clean = String(redactSensitiveData(clean));
  clean = clean.replace(/https?:\/\/[^\s"'<>]+/gi, "[REDACTED_URL]");
  clean = clean.replace(/\s+/g, " ").trim();

  if (clean.length > MAX_FAILURE_REASON_LENGTH) {
    return `${clean.slice(0, MAX_FAILURE_REASON_LENGTH - 3)}...`;
  }

  return clean || "CRM forwarding failed.";
}

function classifyHttpFailure(status: number, upstreamMessage?: string, apiKey?: string): string {
  if (status === 401 || status === 403) {
    return `CRM authentication failed (HTTP ${status}).`;
  }
  if (status === 404) {
    return "CRM endpoint not found (HTTP 404).";
  }
  if (status === 429) {
    return "CRM rate limit exceeded (HTTP 429).";
  }
  if (status === 400 || status === 422) {
    const detail = upstreamMessage ? `: ${sanitizeCrmFailureReason(upstreamMessage, apiKey)}` : ".";
    return `CRM rejected the payload (HTTP ${status})${detail}`;
  }
  if (status >= 500) {
    return `CRM service unavailable (HTTP ${status}).`;
  }
  return `CRM returned HTTP ${status}.`;
}

function extractExternalReference(data: Record<string, unknown>): string | null {
  const candidate =
    data.lead_id ??
    data.id ??
    data.reference ??
    data.ref_id ??
    (data.data && typeof data.data === "object" && !Array.isArray(data.data)
      ? (data.data as Record<string, unknown>).id ??
        (data.data as Record<string, unknown>).lead_id
      : undefined);

  if (typeof candidate === "string" && candidate.trim()) {
    return candidate.trim().slice(0, 120);
  }
  if (typeof candidate === "number" && Number.isFinite(candidate)) {
    return String(candidate);
  }
  return null;
}

/**
 * Maps validated Next.js Ph.D. enquiry fields into the exact legacy PHP Blade
 * `application/x-www-form-urlencoded` payload expected by `Rapi/form/insert`.
 */
export function buildLegacyPhdCrmPayload(
  input: PhdCrmForwardInput,
  apiKey: string,
  stateCode: string
): URLSearchParams {
  return new URLSearchParams({
    api_key: apiKey,
    name: input.name.trim(),
    mobile_number: input.mobile.trim(),
    state: stateCode,
    city: input.city.trim(),
    program: (input.course || input.discipline || "").trim(),
  });
}

/**
 * Forwards a Ph.D. enquiry server-to-server to the dedicated Geeta University
 * Ph.D. CRM API (`GEETA_PHD_LEAD_API_URL` / `GEETA_PHD_LEAD_API_KEY`).
 *
 * Never falls back to the generic `GEETA_LEAD_API_*` configuration and never
 * logs or returns credentials.
 */
export async function forwardPhdEnquiryToCrm(
  input: PhdCrmForwardInput,
  options: PhdCrmForwardOptions = {}
): Promise<PhdCrmForwardResult> {
  const apiUrl = options.configOverride
    ? options.configOverride.apiUrl?.trim()
    : env.GEETA_PHD_LEAD_API_URL?.trim();
  const apiKey = options.configOverride
    ? options.configOverride.apiKey?.trim()
    : env.GEETA_PHD_LEAD_API_KEY?.trim();

  if (!apiUrl || !apiKey) {
    serverLogger.warn("Ph.D. CRM forwarding skipped: dedicated Ph.D. CRM environment variables are not configured.", undefined, {
      module: "CRM",
      action: "forwardPhdEnquiry",
      submissionId: options.submissionId,
    });

    return {
      delivered: false,
      status: "SKIPPED_UNCONFIGURED",
      httpStatus: null,
      failureReason: "Dedicated Ph.D. CRM credentials are not configured.",
      externalReference: null,
      stateCodeSent: null,
      uncertainTimeout: false,
    };
  }

  if (!isAllowedCrmUrl(apiUrl)) {
    serverLogger.error("Invalid Ph.D. CRM URL scheme configured.", undefined, {
      module: "CRM",
      action: "forwardPhdEnquiry",
      submissionId: options.submissionId,
    });

    return {
      delivered: false,
      status: "FAILED",
      httpStatus: null,
      failureReason: "Invalid CRM endpoint configuration.",
      externalReference: null,
      stateCodeSent: null,
      uncertainTimeout: false,
    };
  }

  const stateCode = normalizeIndianStateCode(input.state);
  if (!stateCode) {
    serverLogger.warn("Ph.D. CRM forwarding aborted: state could not be mapped to a legacy CRM code.", undefined, {
      module: "CRM",
      action: "forwardPhdEnquiry",
      submissionId: options.submissionId,
      stateInput: input.state,
    });

    return {
      delivered: false,
      status: "FAILED",
      httpStatus: null,
      failureReason: "Selected state could not be mapped to a valid CRM state code.",
      externalReference: null,
      stateCodeSent: null,
      uncertainTimeout: false,
    };
  }

  const payload = buildLegacyPhdCrmPayload(input, apiKey, stateCode);
  const fetchFn = options.fetchFn ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_CRM_TIMEOUT_MS;

  let response: Response;
  try {
    response = await fetchFn(apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: payload,
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    const errName = error instanceof Error ? error.name : "";
    const errMessage = error instanceof Error ? error.message : String(error);
    const isTimeout =
      errName === "TimeoutError" ||
      errName === "AbortError" ||
      /timeout|timed out|aborted/i.test(errMessage);

    const failureReason = isTimeout
      ? "CRM request timed out before confirmation."
      : "CRM endpoint unreachable due to network or DNS error.";

    serverLogger.error("Ph.D. CRM request failed during network transport.", error, {
      module: "CRM",
      action: "forwardPhdEnquiry",
      submissionId: options.submissionId,
      stateCode,
      isTimeout,
    });

    return {
      delivered: false,
      status: "FAILED",
      httpStatus: null,
      failureReason,
      externalReference: null,
      stateCodeSent: stateCode,
      uncertainTimeout: isTimeout,
    };
  }

  let rawBody = "";
  try {
    rawBody = await response.text();
  } catch {
    rawBody = "";
  }

  let parsedBody: Record<string, unknown> | null = null;
  if (rawBody.trim()) {
    try {
      const candidate = JSON.parse(rawBody);
      if (candidate && typeof candidate === "object" && !Array.isArray(candidate)) {
        parsedBody = candidate as Record<string, unknown>;
      }
    } catch {
      parsedBody = null;
    }
  }

  const upstreamMessage =
    parsedBody && typeof parsedBody.message === "string"
      ? parsedBody.message
      : undefined;

  if (!response.ok) {
    const failureReason = classifyHttpFailure(response.status, upstreamMessage, apiKey);

    serverLogger.error("Ph.D. CRM returned non-2xx HTTP status.", undefined, {
      module: "CRM",
      action: "forwardPhdEnquiry",
      submissionId: options.submissionId,
      httpStatus: response.status,
      stateCode,
      failureReason,
    });

    return {
      delivered: false,
      status: "FAILED",
      httpStatus: response.status,
      failureReason,
      externalReference: null,
      stateCodeSent: stateCode,
      uncertainTimeout: false,
    };
  }

  // Legacy Rapi/form/insert contract requires JSON `{ status: true }` on HTTP 200
  if (!parsedBody || parsedBody.status !== true) {
    const failureReason = parsedBody
      ? sanitizeCrmFailureReason(
          upstreamMessage || "CRM rejected the lead submission.",
          apiKey
        )
      : "Unexpected non-JSON response from CRM.";

    serverLogger.error("Ph.D. CRM rejected submission or returned invalid response format.", undefined, {
      module: "CRM",
      action: "forwardPhdEnquiry",
      submissionId: options.submissionId,
      httpStatus: response.status,
      stateCode,
      failureReason,
    });

    return {
      delivered: false,
      status: "FAILED",
      httpStatus: response.status,
      failureReason,
      externalReference: null,
      stateCodeSent: stateCode,
      uncertainTimeout: false,
    };
  }

  const externalReference = extractExternalReference(parsedBody);

  serverLogger.info("Ph.D. enquiry forwarded to Geeta University CRM.", {
    module: "CRM",
    action: "forwardPhdEnquiry",
    submissionId: options.submissionId,
    httpStatus: response.status,
    stateCode,
    externalReference,
  });

  return {
    delivered: true,
    status: "SENT",
    httpStatus: response.status,
    failureReason: null,
    externalReference,
    stateCodeSent: stateCode,
    uncertainTimeout: false,
  };
}
