import { readJson } from "@/lib/security/requestJson";
import { NextResponse } from "next/server";
import { getClientIp } from "@/server/auth/clientIp";
import { limitRequest } from "@/server/auth/requestLimits";
import { admissionEnquirySchema } from "@/validations/admissionEnquiry";
import { createSafeApiResponse } from "@/lib/cms/errorSanitizer";
import { processEnquirySubmission } from "@/server/services/enquirySubmission";

export async function POST(request: Request) {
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
    return NextResponse.json({ success: false, message: input.message }, { status: input.status });
  }

  const parsed = admissionEnquirySchema.safeParse(input.body);
  if (!parsed.success) {
    return NextResponse.json({ success: false, message: "Check all required enquiry fields and contact details." }, { status: 400 });
  }

  const { page_url } = parsed.data;
  let sourcePath: string | null = null;
  if (page_url) {
    try {
      const url = new URL(page_url);
      sourcePath = url.pathname;
    } catch {
      sourcePath = String(page_url).slice(0, 500);
    }
  }

  const userAgent = request.headers.get("user-agent") || null;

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
