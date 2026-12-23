import { readJson } from "@/lib/security/requestJson";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getClientIp } from "@/server/auth/clientIp";
import { limitRequest } from "@/server/auth/requestLimits";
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
  const clientIp = getClientIp(request.headers);
  const rateLimit = await limitRequest(`riya_chat_ip_${clientIp}`, 60, 60);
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

  const input = await readJson(request, 10_000);
  if (input.status !== 200) {
    return NextResponse.json({ success: false, message: input.message }, { status: input.status });
  }

  const parsed = chatRequestSchema.safeParse(input.body);
  if (!parsed.success) {
    return NextResponse.json({ success: false, message: "Enter a message of 1 to 500 characters." }, { status: 400 });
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
