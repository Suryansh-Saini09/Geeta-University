import { TOTP } from "otpauth";

export function institutionalEmail(email: string) {
  const domains = (process.env.ADMIN_EMAIL_DOMAINS || "geetauniversity.edu.in")
    .toLowerCase().split(",").map(domain => domain.trim()).filter(Boolean);
  return domains.includes(email.toLowerCase().split("@")[1]);
}

// Keep secrets outside the user database and bind them to immutable account IDs.
export function validSecondFactor(id: string, code: unknown, timestamp: number) {
  try {
    const keys = JSON.parse(process.env.ADMIN_TOTP_KEYS || "{}");
    if (!keys || typeof keys !== "object" || Array.isArray(keys)) return false;
    if (!Object.hasOwn(keys, id)) {
      return !process.env.ADMIN_MFA_REQUIRED || process.env.ADMIN_MFA_REQUIRED === "false";
    }
    const secret = keys[id];
    if (typeof secret !== "string" || !/^[A-Z2-7]{32}$/.test(secret)) return false;
    if (typeof code !== "string" || !/^\d{6}$/.test(code)) return false;
    return new TOTP({ secret }).validate({ token: code, timestamp, window: 0 }) === 0;
  } catch {
    return false;
  }
}

export function requiresCode(id: string) {
  try {
    return Object.hasOwn(JSON.parse(process.env.ADMIN_TOTP_KEYS || "{}"), id)
      || process.env.ADMIN_MFA_REQUIRED === "true";
  } catch {
    return true;
  }
}
