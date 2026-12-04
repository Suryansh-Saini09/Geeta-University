export type CrmDeliveryStatus =
  | "PENDING"
  | "SENT"
  | "FAILED"
  | "SKIPPED_UNCONFIGURED";

export type CrmProviderKey = "geeta_phd_crm" | "geeta_generic_crm";

export interface CrmDeliveryMetadata {
  provider: CrmProviderKey;
  status: CrmDeliveryStatus;
  httpStatus: number | null;
  attemptCount: number;
  lastAttemptAt: string | null;
  failureReason: string | null;
  externalReference: string | null;
  stateCodeSent: string | null;
  uncertainTimeout?: boolean;
}

const VALID_DELIVERY_STATUSES = new Set<CrmDeliveryStatus>([
  "PENDING",
  "SENT",
  "FAILED",
  "SKIPPED_UNCONFIGURED",
]);

/**
 * Safely reads `crmDelivery` tracking metadata from a `ContactSubmission.payload` JSON value.
 */
export function readCrmDeliveryFromPayload(payload: unknown): CrmDeliveryMetadata | null {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return null;
  }

  const raw = (payload as Record<string, unknown>).crmDelivery;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }

  const record = raw as Record<string, unknown>;
  const status = record.status;
  if (typeof status !== "string" || !VALID_DELIVERY_STATUSES.has(status as CrmDeliveryStatus)) {
    return null;
  }

  const provider: CrmProviderKey =
    record.provider === "geeta_generic_crm" ? "geeta_generic_crm" : "geeta_phd_crm";

  return {
    provider,
    status: status as CrmDeliveryStatus,
    httpStatus: typeof record.httpStatus === "number" ? record.httpStatus : null,
    attemptCount: typeof record.attemptCount === "number" ? record.attemptCount : 0,
    lastAttemptAt: typeof record.lastAttemptAt === "string" ? record.lastAttemptAt : null,
    failureReason: typeof record.failureReason === "string" ? record.failureReason : null,
    externalReference: typeof record.externalReference === "string" ? record.externalReference : null,
    stateCodeSent: typeof record.stateCodeSent === "string" ? record.stateCodeSent : null,
    uncertainTimeout: record.uncertainTimeout === true,
  };
}

/**
 * Returns a shallow-cloned payload object with updated `crmDelivery` metadata,
 * preserving all existing submission form fields (`state`, `city`, `course`, etc.).
 */
export function mergeCrmDeliveryIntoPayload(
  payload: unknown,
  crmDelivery: CrmDeliveryMetadata
): Record<string, unknown> {
  const base =
    payload && typeof payload === "object" && !Array.isArray(payload)
      ? { ...(payload as Record<string, unknown>) }
      : {};

  return {
    ...base,
    crmDelivery: {
      provider: crmDelivery.provider,
      status: crmDelivery.status,
      httpStatus: crmDelivery.httpStatus,
      attemptCount: crmDelivery.attemptCount,
      lastAttemptAt: crmDelivery.lastAttemptAt,
      failureReason: crmDelivery.failureReason,
      externalReference: crmDelivery.externalReference,
      stateCodeSent: crmDelivery.stateCodeSent,
      uncertainTimeout: Boolean(crmDelivery.uncertainTimeout),
    },
  };
}
