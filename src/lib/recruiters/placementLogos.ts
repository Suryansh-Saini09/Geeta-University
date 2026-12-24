import type { RecruiterItem } from "@/data/programs/types";
import { recruiters as defaultRecruiters } from "@/data/recruiters";

/**
 * Canonical logo lookup keyed by normalized company identifier (`normalizeRecruiterKey`).
 * Only includes crisp, verified local assets that read clearly on white `#FFFFFF` cards
 * (excluding white-on-white logos or tiny 16px/32px favicons).
 */
export const KNOWN_RECRUITER_LOGOS: Record<string, { name: string; logo: string }> = {
  amazon: { name: "Amazon", logo: "/recruiters/amazon_clean.png" },
  amazonaws: { name: "Amazon AWS", logo: "/aws.svg" },
  cipla: { name: "Cipla", logo: "/recruiters/cipla.webp" },
  capgemini: { name: "Capgemini", logo: "/recruiters/capgemini_clean.png" },
  alembic: { name: "Alembic", logo: "/recruiters/alembic.webp" },
  ibm: { name: "IBM", logo: "/recruiters/ibm_clean.png" },
  synokem: { name: "Synokem", logo: "/recruiters/synokem.webp" },
  tcs: { name: "TCS", logo: "/recruiters/tcs_clean.png" },
  mcafee: { name: "McAfee", logo: "/recruiters/mcafee.png" },
  cadila: { name: "Cadila", logo: "/recruiters/cadila.webp" },
  infosys: { name: "Infosys", logo: "/recruiters/infosys_clean.png" },
  prograd: { name: "ProGrad", logo: "/images/recruiters/prograd.png" },
  centaur: { name: "Centaur", logo: "/recruiters/centaur.webp" },
  techmahindra: { name: "Tech Mahindra", logo: "/recruiters/tech_mahindra_clean.png" },
  philips: { name: "Philips", logo: "/recruiters/philips_clean.png" },
  ceph: { name: "Ceph", logo: "/recruiters/ceph.webp" },
  hcl: { name: "HCL", logo: "/recruiters/hcl_clean.png" },
  centralpark: { name: "Central Park", logo: "/images/recruiters/central-park.png" },
  vardhman: { name: "Vardhman", logo: "/recruiters/vardhman.webp" },
  hp: { name: "HP", logo: "/recruiters/hp_clean.png" },
  hawkins: { name: "Hawkins", logo: "/recruiters/hawkins.png" },
  zantac: { name: "Zantac", logo: "/recruiters/zantac.webp" },
  apisero: { name: "Apisero", logo: "/recruiters/apisero.png" },
  geminisolutions: { name: "Gemini Solutions", logo: "/images/recruiters/gemini-solutions.png" },
  aimil: { name: "Aimil", logo: "/recruiters/aimil.webp" },
  bluestar: { name: "BlueStar", logo: "/recruiters/bluestar.png" },
  jaroeducation: { name: "Jaro Education", logo: "/recruiters/jaro_education.png" },
  ubiquiti: { name: "Ubiquiti Networks", logo: "/images/recruiters/ubiquiti.png" },
  aiman: { name: "Aiman", logo: "/recruiters/aiman.webp" },
  zomato: { name: "Zomato", logo: "/images/recruiters/zomato.png" },
  paytm: { name: "PayTM", logo: "/images/recruiters/paytm.png" },
  hdfclife: { name: "HDFC Life", logo: "/images/recruiters/hdfc-life.png" },
  indiamart: { name: "IndiaMART", logo: "/images/recruiters/indiamart.png" },
  bajajcapital: { name: "Bajaj Capital", logo: "/images/recruiters/bajaj-capital.png" },
  policybazaar: { name: "Policy Bazaar", logo: "/images/recruiters/policybazaar.png" },
  upgrad: { name: "upGrad", logo: "/images/recruiters/upgrad.png" },
  chegg: { name: "Chegg", logo: "/images/recruiters/chegg.png" },
  cheggindia: { name: "Chegg India", logo: "/chegg.svg" },
  eduversity: { name: "Edu-Versity", logo: "/edu_versity.svg" },
  centricitywealthtech: { name: "Centricity Wealth Tech", logo: "/centricity.svg" },
  profunnel: { name: "Profunnel Technologies", logo: "/profunnel.svg" },
  learningroutes: { name: "Learning Routes", logo: "/recruiters/learning-routes.svg" },
  naukri: { name: "Naukri", logo: "/spbsb-placement-logos/naukri.png" },
  google: { name: "Google", logo: "/recruiters/google_logo.png" },
  microsoft: { name: "Microsoft", logo: "/recruiters/microsoft_logo.png" },
  wipro: { name: "Wipro", logo: "/recruiters/wipro.png" },
  accenture: { name: "Accenture", logo: "/recruiters/accenture.png" },
  adobe: { name: "Adobe", logo: "/recruiters/adobe_logo.png" },
  bosch: { name: "Bosch", logo: "/recruiters/bosch_logo.png" },
  nvidia: { name: "NVIDIA", logo: "/recruiters/nvidia_logo.png" },
  samsung: { name: "Samsung", logo: "/recruiters/samsung_logo.png" },
  genpact: { name: "Genpact", logo: "/recruiters/genpact.svg" },
  hikeeducation: { name: "Hike Education", logo: "/recruiters/hike_education.png" },
  flipkart: { name: "Flipkart", logo: "/spbsb-placement-logos/flipkart.png" },
  indusindbank: { name: "IndusInd Bank", logo: "/spbsb-placement-logos/indusind-bank.png" },
  fedex: { name: "FedEx", logo: "/spbsb-placement-logos/fedex.svg" },
  vivo: { name: "Vivo", logo: "/spbsb-placement-logos/vivo.svg" },
  jsw: { name: "JSW", logo: "/spbsb-placement-logos/jsw.png" },
  planetspark: { name: "PlanetSpark", logo: "/spbsb-placement-logos/planet-spark.png" },
  cloudanalogy: { name: "Cloud Analogy", logo: "/spbsb-placement-logos/cloud-analogy.png" },
  kalvium: { name: "Kalvium", logo: "/spbsb-placement-logos/kalvium.png" },
  opkey: { name: "Opkey", logo: "/spbsb-placement-logos/opkey.png" },
  bolt: { name: "Bolt", logo: "/spbsb-placement-logos/bolt.png" },
  ace: { name: "ACE", logo: "/spbsb-placement-logos/ace.png" },
  mediology: { name: "Mediology", logo: "/spbsb-placement-logos/mediology.png" },
  payupayments: { name: "PayU Payments", logo: "/payu.svg" },
  cisco: { name: "Cisco", logo: "/cisco.svg" },
  oracle: { name: "Oracle", logo: "/oracle.svg" },
  sap: { name: "SAP", logo: "/sap.svg" },
  github: { name: "GitHub", logo: "/github.svg" },
  redhat: { name: "Red Hat", logo: "/redhat.svg" },
  thales: { name: "Thales", logo: "/thales.svg" },
  hopingminds: { name: "Hoping Minds", logo: "/hoping_minds.png" },
  tenhardindia: { name: "Tenhard India", logo: "/tenhard_india.svg" },
  academoredutech: { name: "Academor Edutech", logo: "/academor.svg" },
};

const ALIAS_TO_CANONICAL_KEY: Record<string, string> = {
  hcltechnologies: "hcl",
  ubiquitinetworks: "ubiquiti",
  profunneltechnology: "profunnel",
  profunneltechnologies: "profunnel",
  naukri123: "naukri",
  hikeedu: "hikeeducation",
  microsoftazure: "microsoft",
  aws: "amazonaws",
};

/**
 * Normalize a recruiter company name into its canonical lookup key.
 */
export function normalizeRecruiterKey(name: string): string {
  const cleaned = name.toLowerCase().replace(/[^a-z0-9]/g, "");
  return ALIAS_TO_CANONICAL_KEY[cleaned] ?? cleaned;
}

/**
 * Resolve a local logo path for a company name when one is verified on disk.
 */
export function resolveKnownRecruiterLogo(name: string): string | undefined {
  if (!name) return undefined;
  const canonical = normalizeRecruiterKey(name);
  return KNOWN_RECRUITER_LOGOS[canonical]?.logo;
}

const SUPPLEMENTAL_MARQUEE_KEYS = [
  "zomato",
  "hdfclife",
  "paytm",
  "indiamart",
  "policybazaar",
  "bajajcapital",
  "google",
  "microsoft",
  "wipro",
  "accenture",
  "adobe",
  "nvidia",
  "samsung",
  "bosch",
  "flipkart",
  "genpact",
  "indusindbank",
  "fedex",
  "vivo",
  "upgrad",
  "chegg",
  "hikeeducation",
  "learningroutes",
  "naukri",
  "planetspark",
  "jsw",
  "centricitywealthtech",
  "profunnel",
  "eduversity",
];

/**
 * Build the curated, deduplicated list of recruiters that have verified logo images
 * for the /placements Top Recruiters marquee.
 */
export function buildPlacementMarqueeRecruiters(options: {
  dbRecruiters?: Array<{ name?: string | null; logo?: string | null }>;
  sectionCompanies?: Array<string | { name?: string | null; logo?: string | null }>;
}): RecruiterItem[] {
  const seenKeys = new Set<string>();
  const result: RecruiterItem[] = [];

  const addItem = (name: string, logo?: string | null) => {
    const trimmedName = name.trim();
    if (!trimmedName) return;

    const resolvedLogo = (logo && logo.trim()) || resolveKnownRecruiterLogo(trimmedName);
    if (!resolvedLogo) return;

    const key = normalizeRecruiterKey(trimmedName);
    if (!key || seenKeys.has(key)) return;

    seenKeys.add(key);
    result.push({ name: trimmedName, logo: resolvedLogo });
  };

  // 1. Primary published DB recruiters (falls back to static recruiter logos if DB is empty/unavailable)
  const primaryList =
    options.dbRecruiters && options.dbRecruiters.length > 0
      ? options.dbRecruiters
      : defaultRecruiters;

  for (const item of primaryList) {
    if (item?.name) {
      addItem(item.name, item.logo);
    }
  }

  // 2. Any Placements CMS companies that carry an explicit logo or match a verified local asset
  for (const entry of options.sectionCompanies || []) {
    if (typeof entry === "string") {
      addItem(entry);
    } else if (entry?.name) {
      addItem(entry.name, entry.logo);
    }
  }

  // 3. Verified local partner/recruiter logos from public assets
  for (const key of SUPPLEMENTAL_MARQUEE_KEYS) {
    const known = KNOWN_RECRUITER_LOGOS[key];
    if (known) {
      addItem(known.name, known.logo);
    }
  }

  return result;
}

/**
 * Extract clean company name strings for the Placement Snapshot directory so
 * text-only CMS entries remain visible even when filtered out of the logo marquee.
 */
export function normalizeDirectoryCompanies(
  sectionCompanies: unknown,
  fallbackCompanies: string[]
): string[] {
  if (!Array.isArray(sectionCompanies) || sectionCompanies.length === 0) {
    return fallbackCompanies;
  }

  const names = sectionCompanies
    .map((entry) => {
      if (typeof entry === "string") return entry.trim();
      if (entry && typeof entry === "object" && "name" in entry && typeof entry.name === "string") {
        return entry.name.trim();
      }
      return "";
    })
    .filter(Boolean);

  return names.length > 0 ? names : fallbackCompanies;
}
