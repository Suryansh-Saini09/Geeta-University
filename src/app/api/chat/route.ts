import { NextResponse } from "next/server";
import { z } from "zod";
import { getClientIp } from "@/server/auth/clientIp";
import { checkRateLimit } from "@/server/auth/rateLimiter";
import { generateRiyaReply } from "@/lib/chat/riyaKnowledge";
import { serverLogger } from "@/lib/security/logger";

const chatRequestSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, "Please enter a question.")
    .max(500, "Message is too long (max 500 characters)."),
});

export async function POST(request: Request) {
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return NextResponse.json(
      { success: false, message: "Expected JSON request body." },
      { status: 415 }
    );
  }

  const contentLength = Number(request.headers.get("content-length"));
  if (contentLength > 10_000) {
    return NextResponse.json(
      { success: false, message: "Request payload is too large." },
      { status: 413 }
    );
  }

  const clientIp = getClientIp(request.headers);
  const rateLimit = checkRateLimit(`riya_chat_ip_${clientIp}`, 60, 60);
  if (!rateLimit.success) {
    return NextResponse.json(
      {
        success: false,
        message: "You're sending messages a bit fast. Please wait a moment and try again.",
      },
      {
        status: 429,
        headers: { "Retry-After": String(rateLimit.resetSeconds) },
      }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, message: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const parsed = chatRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        success: false,
        message: parsed.error.issues[0]?.message || "Please enter a valid message.",
      },
      { status: 400 }
    );
  }

  try {
    const result = await generateRiyaReply(parsed.data.message);
    return NextResponse.json({ success: true, data: result }, { status: 200 });
  } catch (error) {
    serverLogger.error("[/api/chat] Failed to generate Riya reply", error, {
      module: "api-chat",
      action: "POST",
    });
    return NextResponse.json(
      {
        success: false,
        message: "Sorry, I ran into a temporary issue. Please try again or call +91 92787 68000.",
      },
      { status: 500 }
    );
  }
}
