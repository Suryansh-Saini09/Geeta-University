import { prisma, type Prisma } from "@/server/db/client";
import { env } from "@/lib/env";
import { serverLogger } from "@/lib/security/logger";
import type { AdmissionEnquiryInput } from "@/validations/admissionEnquiry";
import {
  mergeCrmDeliveryIntoPayload,
  type CrmDeliveryMetadata,
} from "@/lib/crm/crmDelivery";
import {
  forwardPhdEnquiryToCrm,
  type PhdCrmForwardOptions,
  type PhdCrmForwardResult,
} from "@/server/integrations/geetaPhdCrm";

export interface EnquirySubmissionContext {
  sourcePath: string | null;
  ipAddress: string | null;
  userAgent: string | null;
}

export interface EnquirySubmissionResult {
  leadId: string;
  crmDelivered?: boolean;
  message: string;
}

export interface EnquirySubmissionDependencies {
  createSubmission?: (data: {
    type: string;
    name: string;
    email: string | null;
    phone: string;
    subject: string;
    message?: string | null;
    payload: Prisma.InputJsonValue;
    sourcePath: string | null;
    ipAddress: string | null;
    userAgent: string | null;
  }) => Promise<{ id: string }>;
  updateSubmissionPayload?: (
    id: string,
    payload: Prisma.InputJsonValue
  ) => Promise<void>;
  forwardPhdCrm?: (
    input: {
      name: string;
      mobile: string;
      state: string;
      city: string;
      course: string;
      discipline?: string;
    },
    options?: PhdCrmForwardOptions
  ) => Promise<PhdCrmForwardResult>;
  genericRelayConfig?: () => { url?: string; key?: string };
  genericFetchFn?: typeof fetch;
}

/**
 * Persists an enquiry in MySQL and routes CRM forwarding by `type`:
 * - `PHD_ENQUIRY`: uses the dedicated `GEETA_PHD_LEAD_API_*` integration and records delivery tracking.
 * - Other types: preserves the existing generic `GEETA_LEAD_API_*` relay behavior.
 */
export async function processEnquirySubmission(
  input: AdmissionEnquiryInput,
  context: EnquirySubmissionContext,
  deps: EnquirySubmissionDependencies = {}
): Promise<EnquirySubmissionResult> {
  const { type = "ADMISSION_ENQUIRY", ...fields } = input;
  const resolvedType = type || "ADMISSION_ENQUIRY";

  const createSubmission =
    deps.createSubmission ??
    ((data) =>
      prisma.contactSubmission.create({
        data,
        select: { id: true },
      }));

  const updateSubmissionPayload =
    deps.updateSubmissionPayload ??
    (async (id, payload) => {
      await prisma.contactSubmission.update({
        where: { id },
        data: { payload },
      });
    });

  const basePayload: Record<string, unknown> = {
    state: fields.state || null,
    city: fields.city || null,
    discipline: fields.discipline || null,
    course: fields.course || null,
    consent: fields.agree ?? true,
  };

  if (resolvedType === "CONTACT_US") {
    const submission = await createSubmission({
      type: resolvedType,
      name: fields.name,
      email: fields.email || null,
      phone: fields.mobile,
      subject: fields.course || "General Contact Enquiry",
      message: fields.message || null,
      payload: {
        program: fields.course || null,
        message: fields.message || null,
        consent: fields.agree ?? true,
      } as Prisma.InputJsonValue,
      sourcePath: context.sourcePath || "/contact-us",
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });

    return {
      leadId: submission.id,
      message: "Your enquiry has been received. Our team will get back to you shortly.",
    };
  }

  if (resolvedType === "PHD_ENQUIRY") {
    const initialCrmDelivery: CrmDeliveryMetadata = {
      provider: "geeta_phd_crm",
      status: "PENDING",
      httpStatus: null,
      attemptCount: 0,
      lastAttemptAt: null,
      failureReason: null,
      externalReference: null,
      stateCodeSent: null,
      uncertainTimeout: false,
    };

    const initialPayload = mergeCrmDeliveryIntoPayload(basePayload, initialCrmDelivery);

    const submission = await createSubmission({
      type: resolvedType,
      name: fields.name,
      email: fields.email || null,
      phone: fields.mobile,
      subject: fields.course || fields.discipline || "Ph.D. Enquiry",
      payload: initialPayload as Prisma.InputJsonValue,
      sourcePath: context.sourcePath,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });

    const forwardPhd = deps.forwardPhdCrm ?? forwardPhdEnquiryToCrm;
    const crmResult = await forwardPhd(
      {
        name: fields.name,
        mobile: fields.mobile,
        state: fields.state || "",
        city: fields.city || "",
        course: fields.course || "",
        discipline: fields.discipline,
      },
      { submissionId: submission.id }
    );

    const updatedCrmDelivery: CrmDeliveryMetadata = {
      provider: "geeta_phd_crm",
      status: crmResult.status,
      httpStatus: crmResult.httpStatus,
      attemptCount: 1,
      lastAttemptAt: new Date().toISOString(),
      failureReason: crmResult.failureReason,
      externalReference: crmResult.externalReference,
      stateCodeSent: crmResult.stateCodeSent,
      uncertainTimeout: crmResult.uncertainTimeout,
    };

    try {
      await updateSubmissionPayload(
        submission.id,
        mergeCrmDeliveryIntoPayload(basePayload, updatedCrmDelivery) as Prisma.InputJsonValue
      );
    } catch (updateErr) {
      serverLogger.error("Failed to persist Ph.D. CRM delivery tracking metadata", updateErr, {
        module: "API",
        action: "persistPhdCrmStatus",
        submissionId: submission.id,
      });
    }

    return {
      leadId: submission.id,
      crmDelivered: crmResult.delivered,
      message: crmResult.delivered
        ? "Your enquiry has been received."
        : "Your enquiry has been received. Our admissions team will process it shortly.",
    };
  }

  // Generic / non-Ph.D. enquiries: preserve existing database + relay behavior
  const submission = await createSubmission({
    type: resolvedType,
    name: fields.name,
    email: fields.email || null,
    phone: fields.mobile,
    subject: fields.course || fields.discipline || "Admission Enquiry",
    payload: basePayload as Prisma.InputJsonValue,
    sourcePath: context.sourcePath,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });

  const genericConfig = deps.genericRelayConfig
    ? deps.genericRelayConfig()
    : { url: env.GEETA_LEAD_API_URL, key: env.GEETA_LEAD_API_KEY };

  if (genericConfig.url && genericConfig.key) {
    try {
      const leadPayload = new URLSearchParams({
        api_key: genericConfig.key,
        name: fields.name,
        mobile_number: fields.mobile,
        state: fields.state || "",
        city: fields.city || "",
        program: fields.course || fields.discipline || "Admission Enquiry",
      });

      const fetchFn = deps.genericFetchFn ?? fetch;
      // Fire-and-forget relay forwarding with timeout to avoid slowing down user response
      fetchFn(genericConfig.url, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: leadPayload,
        signal: AbortSignal.timeout(5000),
      }).catch((err) => {
        serverLogger.error("Failed to push lead to CRM relay", err, {
          module: "API",
          action: "merittoRelay",
        });
      });
    } catch (relayErr) {
      serverLogger.error("Meritto relay exception", relayErr, {
        module: "API",
        action: "merittoRelay",
      });
    }
  }

  return {
    leadId: submission.id,
    message: "Your enquiry has been received.",
  };
}
