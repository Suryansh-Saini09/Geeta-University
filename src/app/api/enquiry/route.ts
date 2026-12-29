import { readJson } from "@/lib/security/requestJson";
import { NextResponse } from "next/server";
import { getClientIp } from "@/server/auth/clientIp";
import { limitRequest } from "@/server/auth/requestLimits";
import { admissionEnquirySchema } from "@/validations/admissionEnquiry";
import { createSafeApiResponse } from "@/lib/cms/errorSanitizer";
import { processEnquirySubmission } from "@/server/services/enquirySubmission";
import {
  PUBLIC_POST_VARY_HEADERS,
  verifyOptionalTurnstile,
  verifyPublicPostCsrf,
} from "@/lib/security/publicPostGuard";

export async function POST(request: Request) {
  const csrfRejection = verifyPublicPostCsrf(request);
  if (csrfRejection) return csrfRejection;

  const clientIp = getClientIp(request.headers);
  const ipAddress = clientIp !== "unknown-ip" ? clientIp : null;

  // Rate limit: 10 submissions per hour per IP
  const rateLimit = await limitRequest(`enquiry_ip_${clientIp}`, 10, 3600);
  if (!rateLimit.success) {
    return NextResponse.json(
      {
        success: false,
        message: `Too many enquiry submissions from your network. Please try again in ${Math.ceil(rateLimit.resetSeconds / 60)} minutes.`,
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(rateLimit.resetSeconds),
        },
      }
    );
  }

  const input = await readJson(request, 10_000);
  if (input.status !== 200) {
    return NextResponse.json(
      { success: false, message: input.message },
      { status: input.status, headers: PUBLIC_POST_VARY_HEADERS }
    );
  }

  const turnstileRejection = await verifyOptionalTurnstile(input.body, clientIp);
  if (turnstileRejection) return turnstileRejection;

  const parsed = admissionEnquirySchema.safeParse(input.body);
  if (!parsed.success) {
    return NextResponse.json({ success: false, message: "Check all required enquiry fields and contact details." }, { status: 400 });
  }

  const { page_url } = parsed.data;
  const sourcePath = page_url ? new URL(page_url).pathname.slice(0, 191) : null;

  const userAgent = request.headers.get("user-agent")?.slice(0, 191) || null;

  try {
    const result = await processEnquirySubmission(parsed.data, {
      sourcePath,
      ipAddress,
      userAgent,
    });

    return NextResponse.json(
      {
        success: true,
        leadId: result.leadId,
        ...(typeof result.crmDelivered === "boolean"
          ? { crmDelivered: result.crmDelivered }
          : {}),
        message: result.message,
      },
      { status: 201 }
    );
  } catch (error) {
    return createSafeApiResponse(error, {
      status: 500,
      fallbackMessage: "We could not submit your enquiry. Please try again.",
      context: { module: "API", action: "submitEnquiry" },
    });
  }
}
