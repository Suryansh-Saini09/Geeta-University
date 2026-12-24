import { NextResponse, type NextRequest } from "next/server";
import { getAdminSession } from "@/server/auth/session";
import { hasPermission } from "@/server/auth/permissions";
import {
  runStorageDiagnostic,
  inspectAssetStorage,
} from "@/server/media/storageDiagnostic";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    // Restrict access strictly to authenticated administrators with manageSettings authorization
    const session = await getAdminSession();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!hasPermission(session.user.role, "manageSettings")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const assetQuery = searchParams.get("asset") || searchParams.get("key");

    if (assetQuery) {
      const assetResult = await inspectAssetStorage(assetQuery);
      return NextResponse.json(assetResult, {
        status: assetResult.existsOnDisk ? 200 : 404,
      });
    }

    const result = await runStorageDiagnostic();
    return NextResponse.json(result, { status: result.healthy ? 200 : 500 });
  } catch {
    return NextResponse.json({ error: "Diagnostic unavailable" }, { status: 500 });
  }
}

