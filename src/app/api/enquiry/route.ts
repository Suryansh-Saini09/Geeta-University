import { NextResponse } from "next/server";
import { getClientIp } from "@/server/auth/clientIp";
import { checkRateLimit } from "@/server/auth/rateLimiter";
import { admissionEnquirySchema } from "@/validations/admissionEnquiry";
import { createSafeApiResponse } from "@/lib/cms/errorSanitizer";
import { processEnquirySubmission } from "@/server/services/enquirySubmission";

export async function POST(request: Request) {
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return NextResponse.json({ success: false, message: "Expected JSON form data." }, { status: 415 });
  }
  const contentLength = Number(request.headers.get("content-length"));
  if (contentLength > 10_000) {
    return NextResponse.json({ success: false, message: "Enquiry is too large." }, { status: 413 });
  }

  const clientIp = getClientIp(request.headers);
  const ipAddress = clientIp !== "unknown-ip" ? clientIp : null;

  // Rate limit: 10 submissions per hour per IP
  const rateLimit = checkRateLimit(`enquiry_ip_${clientIp}`, 10, 3600);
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, message: "Invalid JSON form data." }, { status: 400 });
  }
  const parsed = admissionEnquirySchema.safeParse(body);
  if (!parsed.success) {
    const errorMsg = parsed.error.issues[0]?.message || "Please check all required enquiry fields.";
    return NextResponse.json({ success: false, message: errorMsg }, { status: 400 });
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
