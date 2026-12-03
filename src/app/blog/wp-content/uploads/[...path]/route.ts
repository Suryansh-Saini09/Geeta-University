import type { NextRequest } from "next/server";
import { handleBlogMediaRequest } from "@/server/media/blogMediaResolver";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ path: string[] }>;
}

export async function GET(request: NextRequest, context: RouteParams) {
  return handleBlogMediaRequest(request, context);
}

export async function HEAD(request: NextRequest, context: RouteParams) {
  return handleBlogMediaRequest(request, context);
}
