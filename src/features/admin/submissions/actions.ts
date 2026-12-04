"use server";

import { AuditAction, SubmissionStatus, type Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { assertPermission } from "@/server/auth/permissions";
import { requireAdminSession } from "@/server/auth/session";
import { prisma } from "@/server/db/client";
import { serverLogger } from "@/lib/security/logger";
import { sanitizeErrorMessage } from "@/lib/cms/errorSanitizer";
import {
  mergeCrmDeliveryIntoPayload,
  readCrmDeliveryFromPayload,
  type CrmDeliveryMetadata,
} from "@/lib/crm/crmDelivery";
import { forwardPhdEnquiryToCrm } from "@/server/integrations/geetaPhdCrm";

export async function updateSubmissionStatusAction(formData: FormData) {
  const session = await requireAdminSession();
  assertPermission(session.user.role, "manageSubmissions");
  const id = formData.get("id");
  const status = formData.get("status");
  if (typeof id !== "string" || !id || typeof status !== "string" || !Object.values(SubmissionStatus).includes(status as SubmissionStatus)) {
    redirect(`/admin/submissions?error=${encodeURIComponent("Invalid submission update.")}`);
  }

  try {
    await prisma.$transaction(async (tx) => {
      const existing = await tx.contactSubmission.findUnique({ where: { id }, select: { status: true } });
      if (!existing) return;
      if (existing.status === status) return;
      await tx.contactSubmission.update({ where: { id }, data: { status: status as SubmissionStatus } });
      await tx.auditLog.create({
        data: {
          actorId: session.user.id,
          action: AuditAction.UPDATE,
          entityType: "ContactSubmission",
          entityId: id,
          before: { status: existing.status },
          after: { status },
        },
      });
    });
    revalidatePath("/admin/submissions");
    revalidatePath(`/admin/submissions/${id}`);
    revalidatePath("/admin");
    redirect(`/admin/submissions/${id}?saved=1`);
  } catch (error: any) {
    if (error?.digest?.startsWith?.("NEXT_REDIRECT")) throw error;
    serverLogger.error("Failed to update submission status", error, { module: "submissions", action: "updateStatus", id });
    redirect(`/admin/submissions/${id}?error=${encodeURIComponent(sanitizeErrorMessage(error))}`);
  }
}

export async function retryPhdCrmDeliveryAction(formData: FormData) {
  const session = await requireAdminSession();
  assertPermission(session.user.role, "manageSubmissions");

  const id = formData.get("id");
  const confirmUncertainRetry = formData.get("confirmUncertainRetry") === "1";

  if (typeof id !== "string" || !id.trim()) {
    redirect(`/admin/submissions?error=${encodeURIComponent("Invalid submission identifier.")}`);
  }

  try {
    const submission = await prisma.contactSubmission.findUnique({
      where: { id },
      select: {
        id: true,
        type: true,
        name: true,
        phone: true,
        subject: true,
        payload: true,
      },
    });

    if (!submission) {
      redirect(`/admin/submissions?error=${encodeURIComponent("Submission not found.")}`);
    }

    if (submission.type !== "PHD_ENQUIRY") {
      redirect(`/admin/submissions/${id}?error=${encodeURIComponent("Manual Ph.D. CRM retry is only supported for Ph.D. enquiries.")}`);
    }

    const existingCrm = readCrmDeliveryFromPayload(submission.payload);
    if (existingCrm?.status === "SENT") {
      redirect(`/admin/submissions/${id}?error=${encodeURIComponent("CRM delivery already succeeded; duplicate retry blocked.")}`);
    }

    if (existingCrm?.uncertainTimeout && !confirmUncertainRetry) {
      redirect(
        `/admin/submissions/${id}?error=${encodeURIComponent(
          "Previous attempt timed out and may have been received by the CRM. Confirm uncertain retry before resending."
        )}`
      );
    }

    const payloadRecord =
      submission.payload && typeof submission.payload === "object" && !Array.isArray(submission.payload)
        ? (submission.payload as Record<string, unknown>)
        : {};

    const state = typeof payloadRecord.state === "string" ? payloadRecord.state : "";
    const city = typeof payloadRecord.city === "string" ? payloadRecord.city : "";
    const course =
      typeof payloadRecord.course === "string"
        ? payloadRecord.course
        : submission.subject || "";
    const discipline =
      typeof payloadRecord.discipline === "string" ? payloadRecord.discipline : undefined;

    const crmResult = await forwardPhdEnquiryToCrm(
      {
        name: submission.name || "",
        mobile: submission.phone || "",
        state,
        city,
        course,
        discipline,
      },
      { submissionId: submission.id }
    );

    const updatedCrm: CrmDeliveryMetadata = {
      provider: "geeta_phd_crm",
      status: crmResult.status,
      httpStatus: crmResult.httpStatus,
      attemptCount: (existingCrm?.attemptCount ?? 0) + 1,
      lastAttemptAt: new Date().toISOString(),
      failureReason: crmResult.failureReason,
      externalReference: crmResult.externalReference,
      stateCodeSent: crmResult.stateCodeSent,
      uncertainTimeout: crmResult.uncertainTimeout,
    };

    const nextPayload = mergeCrmDeliveryIntoPayload(submission.payload, updatedCrm);

    await prisma.$transaction(async (tx) => {
      await tx.contactSubmission.update({
        where: { id: submission.id },
        data: { payload: nextPayload as Prisma.InputJsonValue },
      });

      await tx.auditLog.create({
        data: {
          actorId: session.user.id,
          action: AuditAction.UPDATE,
          entityType: "ContactSubmission",
          entityId: submission.id,
          before: existingCrm ? (existingCrm as unknown as Prisma.InputJsonValue) : undefined,
          after: updatedCrm as unknown as Prisma.InputJsonValue,
        },
      });
    });

    revalidatePath("/admin/submissions");
    revalidatePath(`/admin/submissions/${id}`);

    if (crmResult.delivered) {
      redirect(`/admin/submissions/${id}?retried=sent`);
    }

    redirect(
      `/admin/submissions/${id}?error=${encodeURIComponent(
        crmResult.failureReason || "CRM retry did not succeed."
      )}`
    );
  } catch (error: any) {
    if (error?.digest?.startsWith?.("NEXT_REDIRECT")) throw error;
    serverLogger.error("Failed to retry Ph.D. CRM delivery", error, {
      module: "submissions",
      action: "retryPhdCrmDelivery",
      id,
    });
    redirect(`/admin/submissions/${id}?error=${encodeURIComponent(sanitizeErrorMessage(error))}`);
  }
}
