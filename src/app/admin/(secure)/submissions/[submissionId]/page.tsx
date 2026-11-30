import Link from "next/link";
import { SubmissionStatus } from "@prisma/client";
import { notFound } from "next/navigation";

import {
  retryPhdCrmDeliveryAction,
  updateSubmissionStatusAction,
} from "@/features/admin/submissions/actions";
import { readCrmDeliveryFromPayload } from "@/lib/crm/crmDelivery";
import { hasPermission } from "@/server/auth/permissions";
import { requireAdminSession } from "@/server/auth/session";
import { getContactSubmission } from "@/server/services/contactSubmissions";

export const dynamic = "force-dynamic";

const CRM_STATUS_STYLES: Record<string, string> = {
  SENT: "bg-emerald-50 text-emerald-800 border-emerald-200",
  FAILED: "bg-rose-50 text-rose-800 border-rose-200",
  PENDING: "bg-amber-50 text-amber-800 border-amber-200",
  SKIPPED_UNCONFIGURED: "bg-slate-100 text-slate-700 border-slate-200",
};

export default async function SubmissionPage({
  params,
  searchParams,
}: {
  params: Promise<{ submissionId: string }>;
  searchParams: Promise<{ saved?: string; retried?: string; error?: string }>;
}) {
  const [session, route, query] = await Promise.all([requireAdminSession(), params, searchParams]);
  if (!hasPermission(session.user.role, "viewSubmissions")) notFound();
  const item = await getContactSubmission(route.submissionId);
  if (!item) notFound();

  const crmDelivery = readCrmDeliveryFromPayload(item.payload);
  const canManage = hasPermission(session.user.role, "manageSubmissions");
  const canRetryPhdCrm =
    canManage && item.type === "PHD_ENQUIRY" && crmDelivery?.status !== "SENT";

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <Link href="/admin/submissions" className="text-sm font-semibold text-slate-600 hover:underline">
          Back to submissions
        </Link>
        <h2 className="mt-3 font-serif text-3xl font-bold text-[#0A1F44]">Submission</h2>
        <p className="mt-1 text-sm text-slate-600">
          {item.type} · {item.createdAt.toLocaleString("en-IN")}
        </p>
      </div>

      {query.saved ? (
        <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          Status saved.
        </p>
      ) : null}

      {query.retried === "sent" ? (
        <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          Lead successfully delivered to the Ph.D. CRM.
        </p>
      ) : null}

      {query.error ? (
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
          {query.error}
        </p>
      ) : null}

      <section className="space-y-5 rounded-lg border border-slate-200 bg-white p-5 sm:p-6">
        <div className="grid gap-5 sm:grid-cols-2">
          {([
            ["Name", item.name],
            ["Email", item.email],
            ["Phone", item.phone],
            ["Subject", item.subject],
            ["Source", item.sourcePath],
          ] as const).map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs font-bold uppercase text-slate-500">{label}</dt>
              <dd className="mt-1 break-words text-sm text-slate-950">{value || "-"}</dd>
            </div>
          ))}
        </div>
        <div>
          <h3 className="text-xs font-bold uppercase text-slate-500">Message</h3>
          <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-950">{item.message || "-"}</p>
        </div>
        <div>
          <h3 className="text-xs font-bold uppercase text-slate-500">Additional form data</h3>
          <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap break-all rounded bg-slate-50 p-3 text-xs text-slate-700">
            {JSON.stringify(item.payload, null, 2)}
          </pre>
        </div>
      </section>

      {crmDelivery ? (
        <section className="space-y-4 rounded-lg border border-slate-200 bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold uppercase tracking-wide text-slate-700">CRM Delivery Tracking</h3>
            <span
              className={`rounded-md border px-2.5 py-1 text-xs font-bold ${
                CRM_STATUS_STYLES[crmDelivery.status] ?? "bg-slate-100 text-slate-700 border-slate-200"
              }`}
            >
              {crmDelivery.status.replaceAll("_", " ")}
            </span>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <dt className="text-xs font-bold uppercase text-slate-500">Provider</dt>
              <dd className="mt-1 text-sm text-slate-950">{crmDelivery.provider}</dd>
            </div>
            <div>
              <dt className="text-xs font-bold uppercase text-slate-500">HTTP Status</dt>
              <dd className="mt-1 text-sm text-slate-950">{crmDelivery.httpStatus ?? "-"}</dd>
            </div>
            <div>
              <dt className="text-xs font-bold uppercase text-slate-500">Attempts</dt>
              <dd className="mt-1 text-sm text-slate-950">{crmDelivery.attemptCount}</dd>
            </div>
            <div>
              <dt className="text-xs font-bold uppercase text-slate-500">State Code Sent</dt>
              <dd className="mt-1 text-sm text-slate-950">{crmDelivery.stateCodeSent || "-"}</dd>
            </div>
            <div>
              <dt className="text-xs font-bold uppercase text-slate-500">External Reference</dt>
              <dd className="mt-1 text-sm text-slate-950">{crmDelivery.externalReference || "-"}</dd>
            </div>
            <div>
              <dt className="text-xs font-bold uppercase text-slate-500">Last Attempt</dt>
              <dd className="mt-1 text-sm text-slate-950">
                {crmDelivery.lastAttemptAt
                  ? new Date(crmDelivery.lastAttemptAt).toLocaleString("en-IN")
                  : "-"}
              </dd>
            </div>
          </div>

          {crmDelivery.failureReason ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50/70 p-3 text-xs text-rose-900">
              <strong className="font-semibold">Failure reason:</strong> {crmDelivery.failureReason}
            </div>
          ) : null}

          {canRetryPhdCrm ? (
            <form action={retryPhdCrmDeliveryAction} className="space-y-3 border-t border-slate-100 pt-4">
              <input type="hidden" name="id" value={item.id} />
              {crmDelivery.uncertainTimeout ? (
                <label className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  <input type="checkbox" name="confirmUncertainRetry" value="1" required className="mt-0.5" />
                  <span>
                    The previous request timed out and may have already reached the CRM. Check this box to confirm you
                    verified no duplicate lead exists before retrying.
                  </span>
                </label>
              ) : null}
              <button
                type="submit"
                className="rounded-lg bg-[#E8871A] px-4 py-2 text-sm font-bold text-white hover:bg-[#D47309]"
              >
                Retry Ph.D. CRM Delivery
              </button>
            </form>
          ) : null}
        </section>
      ) : null}

      <form action={updateSubmissionStatusAction} className="flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-white p-5">
        <input type="hidden" name="id" value={item.id} />
        <label className="space-y-1.5 text-sm font-semibold text-slate-700">
          <span className="block">Status</span>
          <select
            name="status"
            defaultValue={item.status}
            className="rounded-lg border border-slate-300 px-3 py-2.5 font-normal"
          >
            {Object.values(SubmissionStatus).map((value) => (
              <option key={value} value={value}>
                {value.replaceAll("_", " ")}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="rounded-lg bg-[#0A1F44] px-5 py-2.5 text-sm font-bold text-white">
          Save status
        </button>
      </form>
    </div>
  );
}
