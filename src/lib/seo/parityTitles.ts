import "server-only";
import { headers } from "next/headers";

/**
 * Exact character-for-character <title> map derived from audit-reports/url-title-parity.csv.
 * Used to guarantee 1:1 SEO title parity across DB-backed, static, and rewritten routes.
 */
export const EXACT_PARITY_TITLES: Record<string, string> = {
  "/": "Geeta University - Top Private University in Delhi NCR & Haryana",
  "/about-geeta-university": "About Geeta University | Excellence in Education",
  "/about-panipat": "About Panipat - Best Private University in Haryana Delhi NCR - Geeta University",
  "/about-us": "About Geeta University | Best Private University in Haryana & Delhi",
  "/academic-peers-feedback": "Academic Peers Feedback | Quality Enhancement at GU",
  "/admissions": "Admissions - Best Private University in Haryana Delhi NCR - Geeta University",
  "/advisory-board": "Advisory Board - Geeta University",
  "/alumni-feedback-form": "Alumni Feedback | Share Your Experience with Geeta University",
  "/anti-ragging-committee": "Anti-Ragging Committee | Safe & Secure Campus at Geeta University",
  "/best-programs-after-10th": "Best Programs After 10th - Geeta University",
  "/best-programs-after-12th": "Best Programs After 12th - Geeta University",
  "/blog": "Geeta University Blog: Courses, Admissions & Career Guides",
  "/blog/category/b-pharm": "B.Pharm - Geeta University",
  "/blog/category/commerce": "Commerce - Geeta University",
  "/blog/category/m-tech": "M.Tech - Geeta University",
  "/blog/category/marketing": "Marketing - Geeta University",
  "/blog/page/2": "Geeta University Blog: Courses, Admissions & Career Guides",
  "/blog/page/3": "Geeta University Blog: Courses, Admissions & Career Guides",
  "/blog/page/4": "Geeta University Blog: Courses, Admissions & Career Guides",
  "/bsc-psychology": "Top B.Sc Psychology College Near You | GU Delhi NCR",
  "/campus-life": "Geeta University Campus Life | Infrastructure, Sports & Events",
  "/careers": "Careers at Geeta University | Join Top Private University",
  "/confused-about-courses": "Are You Confused About Courses?",
  "/doctoral-programs": "PhD & Doctoral Programs | Research at Geeta University",
  "/edge/gfs": "GFS | Best Industry-Ready Skill Programs at GU",
  "/edge/gth": "Geeta University Global Training Hub (GTH) | Best University in Delhi",
  "/edge/nep": "NEP Implementation | Future-Ready Education at GU",
  "/edge/vocational-skills": "Vocational Skill Programs | Career-Focused Learning at GU",
  "/employer-feedback-form": "Employer Feedback Form | Geeta University",
  "/events": "events",
  "/faculties": "Faculties",
  "/fee-and-scholarship": "Fees Scholarships | Affordable Education at GU",
  "/geeta-in-news": "Geeta University in News | Achievements & Media Coverage",
  "/geeta-nursing-college": "Geeta Nursing College",
  "/gu-global-edge": "Geeta",
  "/icnfpr": "ICNFPR",
  "/industrial-visit": "Industrial Visit",
  "/industry-integration": "Industry Integration - Geeta University",
  "/infrastructure": "Infrastructure - Geeta University",
  "/institutional-social-responsibility": "Institutional Social Responsibility at Geeta University | Impactful Initiatives",
  "/international-student": "International Students at Geeta University | A Global Learning Community",
  "/knowledge-resource-centre-library": "Geeta University Library | Knowledge Resource Centre & Digital Access",
  "/leadership": "Leadership at Geeta University | Guiding Excellence in Education",
  "/library": "Library - Geeta University",
  "/map": "MAP - Best Private University in Haryana Delhi NCR - Geeta University",
  "/medal-policy": "Geeta University Medal Policy",
  "/national-and-international-conferences": "National & International Conferences - Geeta University",
  "/nep": "National Education Policy (NEP) - Geeta University",
  "/ngos-civil-society-feedback": "NGOs & Civil Society Feedback | Geeta University",
  "/phd-admissions-2025": "Ph.D Admission - Best Private University in Haryana Delhi NCR - Geeta University",
  "/phd-agriculture": "PhD in Agriculture | Best Agriculture Research University in Delhi",
  "/phd-commerce": "Ph.D in Commerce | Best Private University in Delhi",
  "/phd-computer-application": "PhD in Computer Application & Computer Science (After MCA)",
  "/phd-cse": "PhD in Computer Science | Top Private University Delhi",
  "/phd-forensic-science": "PhD in Forensic Science in Delhi NCR & Haryana | Get Admissions",
  "/phd-law": "PhD in Law in India | Doctorate of Law (PhD Law Degree) at GU",
  "/phd-management": "PhD in Management | Top Private University in Haryana & Delhi",
  "/phd-nutrition-and-dietetics": "PhD in Nutrition & Dietetics | Best Private University Delhi",
  "/phd-pharmacy": "PhD in Pharmacy | Best Research-Driven Doctoral Program",
  "/phd-political-science": "PhD in Political Science | Best Research University in Delhi",
  "/phd-psychology": "Pursue a PhD in Psychology at GU, Haryana & Delhi NCR",
  "/placements": "Best Private MBA & B.Tech University with Placements in Haryana | Geeta University",
  "/post-graduate-programs": "Post Graduate & Master’s Degree Programs in Delhi NCR | Apply Now 2026",
  "/programs-after-12th": "UG & Diploma Programs After 12th in Delhi NCR | Apply Now",
  "/programs/geeta-global-law-school": "Top BBA LLB Hons College in Haryana & Delhi NCR | Best University for BBA Courses",
  "/programs/school-of-commerce-and-business-management": "Best BBA, B.Com & M.Com College in Delhi NCR with ACCA UK | Get Admissions",
  "/programs/school-of-commerce-and-business-management/bba-banking-and-finance": "BBA in Banking & Finance | Best BBA College in Delhi",
  "/programs/school-of-commerce-and-business-management/bba-digital-marketing": "BBA Digital Marketing",
  "/programs/school-of-commerce-and-business-management/mba-ai-for-business": "MBA – AI for Business",
  "/programs/school-of-commerce-and-business-management/mba-digital-marketing": "MBA – Digital Marketing",
  "/programs/school-of-commerce-and-business-management/mba-entrepreneurship-family-business": "MBA in Entrepreneurship & Family Business",
  "/programs/school-of-commerce-and-business-management/mba-finance": "MBA in Finance | Best MBA Finance College in Delhi NCR",
  "/programs/school-of-commerce-and-business-management/mba-human-resource-management": "MBA in Human Resource Management | Geeta University",
  "/programs/school-of-commerce-and-business-management/mba-marketing": "MBA in Marketing | Best Marketing College in Haryana",
  "/programs/school-of-commerce-and-business-management/mba-supply-chain-management-and-logistics": "MBA in Supply Chain & Logistics | Best MBA Program at GU",
  "/programs/school-of-commerce-and-business-management/mcom": "M.Com Course 2026 | Best Commerce College in Delhi NCR",
  "/programs/school-of-computer-science-and-engineering/bca": "Bachelor of Computer Applications (BCA) | Best College in Delhi NCR",
  "/programs/school-of-computer-science-and-engineering/bca-artificial-intelligence-and-machine-learning": "BCA AI & ML Course | Best BCA College in Haryana & Delhi NCR",
  "/programs/school-of-computer-science-and-engineering/bca-cyber-security": "BCA in Cyber Security | Best College in Haryana & Delhi",
  "/programs/school-of-computer-science-and-engineering/bca-data-science-and-business-analytics": "BCA in Data Science & Analytics | Geeta University Delhi NCR",
  "/programs/school-of-computer-science-and-engineering/btech-data-science-and-business-analytics": "B.Tech Data Science & Business Analytics | Best CSE Program",
  "/programs/school-of-computer-science-and-engineering/btech-full-stack-web-development": "BTech Full Stack Web Development | Best Engg Colleges Delhi",
  "/programs/school-of-computer-science-and-engineering/btech-quantum-computing": "B.Tech CSE in Quantum Computing Degree in Delhi & Haryana",
  "/programs/school-of-computer-science-and-engineering/mca": "Best MCA Colleges in Delhi NCR, India | Admissions Open 2026",
  "/programs/school-of-computer-science-and-engineering/mtech-cse": "M.Tech CSE Course | Best Engg College in Haryana & Delhi NCR",
  "/programs/school-of-computer-science-and-engineering/niat-upskilling": "B.Tech CSE with NIAT Upskilling | Industry-Ready Tech Program",
  "/programs/school-of-hospitality-and-hotel-management/diploma-in-hotel-management": "Diploma in Hotel Management (Residential Program)",
  "/programs/school-of-humanities-and-social-science/ba-economics": "Get a Bachelor’s Degree in Economics | Geeta University",
  "/programs/school-of-humanities-and-social-science/ba-political-science": "Study BA Political Science | Top College in India | GU",
  "/programs/school-of-humanities-and-social-science/ba-psychology": "Top BA Psychology College Near You | GU Delhi NCR",
  "/recent-placements": "Recent Placements - Geeta University",
  "/scholarships": "Scholarships - Geeta University",
  "/skill-centre": "Skill Centre - Geeta University",
  "/school-of-commerce-and-business-management": "Best BBA, B.Com & M.Com College in Delhi NCR with ACCA UK | Get Admissions",
  "/school-of-commerce-and-business-management/bba": "Top BBA College in India | Geeta University Delhi NCR",
  "/school-of-computer-science-and-engineering/btech-cse": "B.Tech CSE | Best Computer Science Engineering College",
  "/school-of-engineering": "Top Engineering College in Haryana for BTech CSE & AI/ML Programs",
  "/school-of-forensic-sciences/bsc-forensic-science": "Best B.Sc. Forensic Science College in Panipat & Delhi NCR | GU",
  "/school-of-forensic-sciences/msc-forensic-science": "M.Sc. Forensic Science Course | Admissions Open at GU",
  "/sitemap": "sitemap - Best Private University in Haryana Delhi NCR - Geeta University",
  "/spbsb": "Best MBA & Ph.D. Programs in Haryana | SP Bansal School of Business",
  "/spbschool": "Best MBA & Ph.D. Programs in Haryana | SP Bansal School of Business",
  "/sustain-ai-international-conference": "SUSTAIN-AI 2026",
  "/teaching-learning-practices": "Teaching & Learning Practices - Geeta University",
  "/technical-events": "Technical Events at Geeta University | Innovate, Compete & Learn",
  "/vision-and-mission": "Vision & Mission of Geeta University | Shaping Future Leaders",
  "/xedge": "XEDGE at Geeta University | Innovative Learning Experiences",
};

export function normalizeParityPathname(pathname: string | null | undefined): string {
  if (!pathname) return "/";
  const clean = pathname.split("?")[0].trim();
  if (!clean || clean === "/") return "/";
  const withLeading = clean.startsWith("/") ? clean : `/${clean}`;
  return withLeading.length > 1 && withLeading.endsWith("/") ? withLeading.slice(0, -1) : withLeading;
}

export function getExactParityTitle(pathname: string | null | undefined): string | undefined {
  return EXACT_PARITY_TITLES[normalizeParityPathname(pathname)];
}

export async function getOriginalRequestPathname(fallbackPathname: string): Promise<string> {
  const hdrs = await headers();
  const orig = hdrs.get("x-original-pathname");
  if (orig) return normalizeParityPathname(orig);
  return normalizeParityPathname(fallbackPathname);
}

export async function resolveParityTitle(
  defaultPathname: string,
  fallbackTitle?: string | null
): Promise<{ absolute: string }> {
  const requestPathname = await getOriginalRequestPathname(defaultPathname);
  const exact = getExactParityTitle(requestPathname) ?? getExactParityTitle(defaultPathname);
  return { absolute: exact ?? fallbackTitle ?? "Geeta University" };
}

export function resolveStaticParityTitle(
  pathname: string,
  fallbackTitle?: string | null
): { absolute: string } {
  return { absolute: getExactParityTitle(pathname) ?? fallbackTitle ?? "Geeta University" };
}
