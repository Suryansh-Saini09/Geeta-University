"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { AdminUserStatus, AuditAction } from "@prisma/client";

import { prisma } from "@/server/db/client";
import {
  clearAdminSessionCookie,
  createAdminSession,
  deleteCurrentAdminSession,
  setAdminSessionCookie,
} from "@/server/auth/session";
import { institutionalEmail, requiresCode, validSecondFactor } from "@/server/auth/adminPolicy";
import { verifyPassword } from "@/server/auth/password";
import { getClientIp } from "@/server/auth/clientIp";
import { limitRequest, clearRequestLimit } from "@/server/auth/requestLimits";
import { adminLoginSchema } from "@/validations/adminAuth";
import { serverLogger } from "@/lib/security/logger";

export async function loginAction(formData: FormData) {
  const headerList = await headers();
  const clientIp = getClientIp(headerList);

  // Check IP rate limit (max 5 attempts per 15 minutes)
  const ipRateLimit = await limitRequest(`login_ip_${clientIp}`, 5, 900);
  if (!ipRateLimit.success) {
    redirect("/admin/login?error=too-many-attempts");
  }

  const parsed = adminLoginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    redirect("/admin/login?error=invalid-input");
  }

  const normalizedEmail = parsed.data.email.toLowerCase();

  // Check email-specific rate limit
  const emailRateLimit = await limitRequest(`login_email_${normalizedEmail}`, 5, 900);
  if (!emailRateLimit.success) {
    redirect("/admin/login?error=too-many-attempts");
  }

  let user = null;
  let passwordMatches = false;

  try {
    user = await prisma.adminUser.findUnique({
      where: { email: normalizedEmail },
    });

    if (user && user.status === AdminUserStatus.ACTIVE) {
      passwordMatches = await verifyPassword(
        parsed.data.password,
        user.passwordHash
      );
    }
  } catch (error) {
    serverLogger.error("Database error during admin login attempt", error, {
      module: "Auth",
      action: "login",
      clientIp,
    });
    redirect("/admin/login?error=database-error");
  }

  if (!user || user.status !== AdminUserStatus.ACTIVE || !passwordMatches) {
    redirect("/admin/login?error=invalid-credentials");
  }

  const now = Date.now();
  if ((process.env.ADMIN_ENFORCE_EMAIL === "true" && !institutionalEmail(user.email))
      || !validSecondFactor(user.id, formData.get("otp"), now)) {
    redirect("/admin/login?error=invalid-credentials");
  }

  // An atomic update allows only one successful use per authenticator period.
  const claimed = await prisma.adminUser.updateMany({
    where: {
      id: user.id, status: AdminUserStatus.ACTIVE, passwordHash: user.passwordHash, email: user.email,
      ...(requiresCode(user.id) ? { OR: [
        { lastLoginAt: null },
        { lastLoginAt: { lt: new Date(now - now % 30_000) } },
      ] } : {}),
    },
    data: { lastLoginAt: new Date(now) },
  }).catch(() => null);
  if (!claimed) redirect("/admin/login?error=database-error");
  if (!claimed.count) redirect("/admin/login?error=invalid-credentials");

  try {
    // Reset rate limit counters on successful authentication
    await clearRequestLimit(`login_ip_${clientIp}`);
    await clearRequestLimit(`login_email_${normalizedEmail}`);

    const session = await createAdminSession(user.id);

    await prisma.auditLog.create({
      data: {
        actorId: user.id,
        action: AuditAction.LOGIN,
        entityType: "AdminUser",
        entityId: user.id,
      },
    });

    await setAdminSessionCookie(session.token, session.expiresAt);
  } catch (error) {
    serverLogger.error("Session creation error during login", error, {
      module: "Auth",
      action: "createSession",
      userId: user.id,
    });
    redirect("/admin/login?error=session-error");
  }

  redirect("/admin");
}

export async function logoutAction(_previousState: { error: string } | null) {
  try {
    await deleteCurrentAdminSession();
    await clearAdminSessionCookie();
  } catch (error) {
    serverLogger.error("Logout action error", error, { module: "Auth", action: "logout" });
    return { error: "Sign-out couldn’t be completed. Please try again." };
  }
  redirect("/admin/login");
}
