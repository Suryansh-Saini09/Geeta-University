/**
 * Canonical Indian State & Union Territory code mapping for the legacy
 * Geeta University Ph.D. CRM endpoint (`Rapi/form/insert`).
 *
 * Codes match the `INDIA_STATES` table in the legacy PHP Blade Ph.D. page
 * (`HR`, `DL`, `OR`, `TG`, `UK`, `CT`, `DH`, etc.), plus `ML` for Meghalaya.
 */
export const INDIAN_STATE_TO_CRM_CODE: Record<string, string> = {
  "Andhra Pradesh": "AP",
  "Arunachal Pradesh": "AR",
  Assam: "AS",
  Bihar: "BR",
  Chandigarh: "CH",
  Chhattisgarh: "CT",
  "Dadra and Nagar Haveli and Daman and Diu": "DH",
  Delhi: "DL",
  Goa: "GA",
  Gujarat: "GJ",
  Haryana: "HR",
  "Himachal Pradesh": "HP",
  "Jammu and Kashmir": "JK",
  Jharkhand: "JH",
  Karnataka: "KA",
  Kerala: "KL",
  Ladakh: "LA",
  Lakshadweep: "LD",
  "Madhya Pradesh": "MP",
  Maharashtra: "MH",
  Manipur: "MN",
  Meghalaya: "ML",
  Mizoram: "MZ",
  Nagaland: "NL",
  Odisha: "OR",
  Puducherry: "PY",
  Punjab: "PB",
  Rajasthan: "RJ",
  Sikkim: "SK",
  "Tamil Nadu": "TN",
  Telangana: "TG",
  Tripura: "TR",
  "Uttar Pradesh": "UP",
  Uttarakhand: "UK",
  "West Bengal": "WB",
  "Andaman and Nicobar Islands": "AN",
};

const STATE_ALIAS_TO_CRM_CODE: Record<string, string> = {
  "jammu & kashmir": "JK",
  "nct of delhi": "DL",
  "new delhi": "DL",
  orissa: "OR",
  pondicherry: "PY",
  uttaranchal: "UK",
  "andaman & nicobar islands": "AN",
  "dadra and nagar haveli": "DH",
  "daman and diu": "DH",
  "dadra & nagar haveli and daman & diu": "DH",
};

const NORMALIZED_NAME_TO_CODE = new Map<string, string>();
const VALID_CRM_CODES = new Set<string>();

for (const [stateName, code] of Object.entries(INDIAN_STATE_TO_CRM_CODE)) {
  NORMALIZED_NAME_TO_CODE.set(stateName.toLowerCase(), code);
  VALID_CRM_CODES.add(code);
}

for (const [alias, code] of Object.entries(STATE_ALIAS_TO_CRM_CODE)) {
  NORMALIZED_NAME_TO_CODE.set(alias, code);
}

/**
 * Normalizes a full state/UT name (or an already-valid 2-letter CRM code)
 * into the legacy 2-letter CRM state code.
 *
 * Returns `null` for `"Other"`, empty values, or unrecognized states so
 * callers never silently forward a guessed or invalid code.
 */
export function normalizeIndianStateCode(stateInput: string | null | undefined): string | null {
  if (!stateInput || typeof stateInput !== "string") {
    return null;
  }

  const collapsed = stateInput.trim().replace(/\s+/g, " ");
  if (!collapsed) {
    return null;
  }

  const lower = collapsed.toLowerCase();
  if (lower === "other") {
    return null;
  }

  const byName = NORMALIZED_NAME_TO_CODE.get(lower);
  if (byName) {
    return byName;
  }

  const upper = collapsed.toUpperCase();
  if (VALID_CRM_CODES.has(upper)) {
    return upper;
  }

  return null;
}
