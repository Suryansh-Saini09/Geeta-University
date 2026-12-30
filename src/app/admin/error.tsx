"use client";

import { useEffect, useMemo } from "react";
import Link from "next/link";
import { AlertTriangle, RotateCcw, LockKeyhole, ArrowLeft, RefreshCw } from "lucide-react";

export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const isVersionMismatch = useMemo(() => {
    const msg = (error?.message || "").toLowerCase();
    const digest = (error?.digest || "").toLowerCase();
    return (
      error?.name === "UnrecognizedActionError" ||
      msg.includes("was not found on the server") ||
      msg.includes("failed to find server action") ||
      digest.includes("unrecognizedactionerror")
    );
  }, [error]);

  useEffect(() => {
    if (process.env.NODE_ENV === "development") {
      console.error(error);
    }
    // Safely record error reference without dumping raw stack or database details to browser console
    if (isVersionMismatch) {
      console.warn(`[Notice] Admin portal deployment version mismatch detected (Ref: ${error.digest || "action-skew"})`);
    } else if (error.digest) {
      console.error(`[Notice] Admin portal route failure (Ref: ${error.digest})`);
    } else {
      console.error("[Notice] Admin portal route failure");
    }
  }, [error, isVersionMismatch]);

  return (
    <main className="min-h-screen bg-[#F7F9FC] px-4 py-12 flex items-center justify-center">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 sm:p-10 shadow-xl shadow-slate-200/70 text-center">
        <div className="mx-auto mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/10 text-amber-600">
          <AlertTriangle className="h-7 w-7" />
        </div>

        <p className="text-xs font-bold uppercase tracking-[0.2em] text-slate-700">
          Admin Portal Alert
        </p>

        <h1 className="mt-2 font-serif text-2xl sm:text-3xl font-bold text-[#0A1F44]">
          {isVersionMismatch ? "Deployment Version Updated" : "Unable to Load Admin Service"}
        </h1>

        <p className="mt-3 text-sm leading-6 text-slate-600">
          {isVersionMismatch
            ? "A newer version of the website was deployed to the server while your administrative session was active. Please reload the page to synchronize with the latest server build."
            : "A server or database connection issue occurred while loading this section. If this is on a live deployment, please verify that your database environment variables are configured."}
        </p>

        {error.digest && (
          <div className="mt-4 rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs font-mono text-slate-500">
            Error reference: {error.digest}
          </div>
        )}

        <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center">
          {isVersionMismatch ? (
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0A1F44] px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-orange-200 transition hover:bg-[#F5A623] cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" />
              Reload Page (Get Latest Build)
            </button>
          ) : (
            <button
              type="button"
              onClick={() => reset()}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0A1F44] px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-orange-200 transition hover:bg-[#F5A623] cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              Try again
            </button>
          )}

          <Link
            href="/admin/login"
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-5 py-2.5 text-sm font-bold text-[#0A1F44] hover:bg-slate-50 transition"
          >
            <LockKeyhole className="h-4 w-4" />
            Go to Login
          </Link>

          <Link
            href="/"
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-5 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50 transition"
          >
            <ArrowLeft className="h-4 w-4" />
            Main site
          </Link>
        </div>
      </div>
    </main>
  );
}
