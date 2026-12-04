import { allFaqs } from "@/data/faqData";
import { contactMainInfo } from "@/data/contactUsData";
import {
  HOSTEL_DATA,
  PROGRAMS_FEE_DATABASE,
  TRANSPORT_ROUTES,
} from "@/data/feeAndScholarshipData";
import { gutsScholarshipSlabs } from "@/data/gutsData";
import { placementStats } from "@/data/placements";
import { getAuthoritativeSearchDocuments } from "@/lib/search/searchRepository";
import { searchWebsite } from "@/lib/search/searchEngine";

export interface ChatLink {
  label: string;
  href: string;
  external?: boolean;
}

export interface RiyaChatReply {
  reply: string;
  links: ChatLink[];
  suggestions: string[];
  showEnquiryForm?: boolean;
}

const DEFAULT_SUGGESTIONS = [
  "Programs & Courses",
  "Fee & Scholarships",
  "Admissions 2026",
  "Hostel & Transport",
  "Placements",
  "Talk to Counselor",
];

function formatInr(amount: number): string {
  return `₹${amount.toLocaleString("en-IN")}`;
}

function findMatchingFeePrograms(query: string) {
  const q = query.toLowerCase();
  const stop = new Set([
    "fee",
    "fees",
    "structure",
    "cost",
    "charges",
    "tuition",
    "semester",
    "per",
    "year",
    "annual",
    "program",
    "programs",
    "course",
    "courses",
    "what",
    "is",
    "the",
    "for",
    "of",
    "in",
    "at",
    "gu",
    "geeta",
    "university",
    "tell",
    "me",
    "about",
  ]);

  const tokens = q
    .replace(/[^a-z0-9\s.&+-]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !stop.has(t));

  if (tokens.length === 0) return [];

  const matches: { school: string; program: string; level: string; fee: number; tuition: number }[] = [];

  for (const [school, data] of Object.entries(PROGRAMS_FEE_DATABASE)) {
    const schoolLower = school.toLowerCase();
    for (const p of data.programs) {
      const progLower = p.program.toLowerCase();
      const haystack = `${schoolLower} ${progLower} ${p.level.toLowerCase()}`;

      let score = 0;
      for (const token of tokens) {
        if (progLower.includes(token)) score += 3;
        else if (haystack.includes(token)) score += 1;
      }

      if (score >= Math.min(3, tokens.length * 2) || (tokens.length === 1 && score >= 3)) {
        matches.push({
          school,
          program: p.program,
          level: p.level,
          fee: p.prog_fee_per_sem,
          tuition: p.tuition_fee,
        });
      }
    }
  }

  return matches.slice(0, 5);
}

function findMatchingFaqs(query: string) {
  const tokens = query
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 3);

  if (tokens.length === 0) return [];

  return allFaqs
    .map((faq) => {
      const text = `${faq.question} ${faq.answer} ${faq.category}`.toLowerCase();
      const hits = tokens.reduce((acc, t) => (text.includes(t) ? acc + 1 : acc), 0);
      return { faq, hits };
    })
    .filter((item) => item.hits >= Math.min(2, tokens.length))
    .sort((a, b) => b.hits - a.hits)
    .slice(0, 2)
    .map((item) => item.faq);
}

export async function generateRiyaReply(rawMessage: string): Promise<RiyaChatReply> {
  const message = rawMessage.trim();
  const q = message.toLowerCase();

  // 1. Greetings
  if (/^(hi|hello|hey|namaste|good\s*(morning|afternoon|evening)|hii+|helo+)\b/i.test(q) && q.split(/\s+/).length <= 4) {
    return {
      reply:
        "Hi! I'm Riya, your Geeta University Admissions Assistant. I can help you explore 70+ programs, fee structures, GUTS scholarships, hostel & transport details, placements, or connect you with an admissions counselor. What would you like to know?",
      links: [
        { label: "Explore Programs", href: "/programs-after-12th" },
        { label: "Apply Online", href: "https://admissions.geetauniversity.edu.in/", external: true },
      ],
      suggestions: DEFAULT_SUGGESTIONS,
    };
  }

  // 2. Talk to Counselor / Callback / Enquiry
  if (/(counselor|counsellor|callback|call\s*back|call\s*me|talk\s*to|speak\s*to|enquiry|inquiry|admission\s*help|human|agent)/i.test(q)) {
    return {
      reply: `I'd be happy to connect you with a Geeta University admissions counselor! Share your details below for a quick callback, or call our helpline directly at ${contactMainInfo.phonePrimary}.`,
      links: [
        { label: "Apply Online Portal", href: "https://admissions.geetauniversity.edu.in/", external: true },
        { label: "Contact Us", href: "/contact-us" },
      ],
      suggestions: ["Fee & Scholarships", "Programs & Courses", "Hostel & Transport"],
      showEnquiryForm: true,
    };
  }

  // 3. Hostel & Transport
  if (/(hostel|accommodation|room|mess|boarding|transport|bus|route|shuttle)/i.test(q)) {
    const matchedRoutes = TRANSPORT_ROUTES.filter((r) => q.includes(r.route.toLowerCase()));
    const minHostel = Math.min(...HOSTEL_DATA.map((h) => h.annualFee));
    const maxHostel = Math.max(...HOSTEL_DATA.map((h) => h.annualFee));

    if (matchedRoutes.length > 0) {
      const routeLines = matchedRoutes
        .slice(0, 4)
        .map((r) => `• ${r.route} (${r.km} km): ${r.charge}/year`)
        .join("\n");
      return {
        reply: `Here are the Geeta University bus route charges for your area:\n${routeLines}\n\nCampus hostel facilities are also available starting from ${formatInr(minHostel)}/year.`,
        links: [
          { label: "Fee & Scholarship Details", href: "/fee-and-scholarship" },
          { label: "How to Reach Us", href: "/how-to-reach-us" },
        ],
        suggestions: ["Hostel room options", "Fee & Scholarships", "Talk to Counselor"],
      };
    }

    return {
      reply: `Geeta University provides separate boys' and girls' hostels on campus (3-seater and 4-seater, AC & Non-AC, attached/common washrooms) ranging from ${formatInr(minHostel)} to ${formatInr(maxHostel)} per year.\n\nUniversity AC/Non-AC buses also cover Panipat (₹29,000/yr), Karnal & Sonipat (₹35,000/yr), Kurukshetra & Rohtak (₹38,000/yr), Delhi (₹52,000/yr), and 20+ nearby routes.`,
      links: [
        { label: "Calculate Hostel & Transport", href: "/fee-and-scholarship" },
        { label: "Campus Life", href: "/campus-life" },
      ],
      suggestions: ["Programs & Courses", "Fee & Scholarships", "Talk to Counselor"],
    };
  }

  // 4. Fees (specific program or general)
  if (/(fee|fees|tuition|cost|charges|structure|semester)/i.test(q)) {
    const matchedFees = findMatchingFeePrograms(q);
    if (matchedFees.length > 0) {
      const lines = matchedFees
        .map(
          (m) =>
            `• ${m.program} (${m.level}): ${formatInr(m.fee)}/semester (Tuition: ${formatInr(m.tuition)}/sem)`
        )
        .join("\n");
      return {
        reply: `Here are the semester fee details I found:\n${lines}\n\nYou can also reduce your tuition fee by up to 100% through GUTS, merit, CUET, or national entrance exam scholarships!`,
        links: [
          { label: "Calculate Scholarship", href: "/scholarship-predictor" },
          { label: "Full Fee Structure", href: "/fee-and-scholarship" },
        ],
        suggestions: ["Scholarship slabs", "Hostel & Transport", "Talk to Counselor"],
      };
    }

    return {
      reply:
        "Tuition and program fees at Geeta University vary by discipline (ranging from ₹30,000 to ₹1,62,500 per semester depending on UG, PG, Diploma, or Ph.D. specialization). Ask me about a specific course like \"B.Tech CSE fees\" or \"MBA fees\", or use our interactive calculator!",
      links: [
        { label: "Fee & Scholarship Guide", href: "/fee-and-scholarship" },
        { label: "Scholarship Predictor", href: "/scholarship-predictor" },
      ],
      suggestions: ["B.Tech CSE fees", "BBA / MBA fees", "GUTS Scholarship"],
    };
  }

  // 5. Scholarships & GUTS
  if (/(scholarship|guts|discount|waiver|merit|cuet|predictor)/i.test(q) && !/(cuet\s*program|what\s*is\s*cuet)/i.test(q)) {
    const slabSummary = gutsScholarshipSlabs
      .map((s) => `• ${s.scoreCriteria}: ${s.scholarshipPercentage}`)
      .join("\n");

    return {
      reply: `Geeta University offers up to 100% tuition fee scholarships via merit, GUTS (Geeta University Test of Scholarship), National Tests (JEE, CUET, NEET, CLAT, CAT), Sports, and Social Responsibility!\n\nGUTS / Merit Slabs:\n${slabSummary}`,
      links: [
        { label: "Scholarship Predictor", href: "/scholarship-predictor" },
        { label: "Apply for GUTS", href: "/guts" },
      ],
      suggestions: ["Fee & Scholarships", "Programs & Courses", "Talk to Counselor"],
    };
  }

  // 6. Placements
  if (/(placement|package|recruit|company|companies|salary|job|career|highest|average)/i.test(q)) {
    const statsLine = placementStats.map((s) => `${s.label}: ${s.value}`).join(" • ");
    return {
      reply: `Geeta University's Career Development Cell provides 100% placement assistance with top recruiters like Amazon, TCS, Infosys, Wipro, IBM, Capgemini, HCL, and Axis Bank.\n\nHighlights: ${statsLine}.`,
      links: [
        { label: "Explore Placements", href: "/placements" },
        { label: "Industry Integration", href: "/industry-integration" },
      ],
      suggestions: ["Programs & Courses", "Fee & Scholarships", "Talk to Counselor"],
    };
  }

  // 7. Admissions / Apply / Eligibility
  if (/(admission|apply|enroll|enrol|registration|eligibility|2026|last\s*date|process)/i.test(q)) {
    return {
      reply: `Admissions for Session 2026–27 are open across Diploma, UG, PG, and Ph.D. programs! The process is 100% online:\n1. Submit your application at admissions.geetauniversity.edu.in\n2. Upload qualifying exam / entrance documents\n3. Check scholarship eligibility & confirm admission.\n\nNeed help choosing a program? You can call us at ${contactMainInfo.phonePrimary} or request a callback.`,
      links: [
        { label: "Apply Online Now", href: "https://admissions.geetauniversity.edu.in/", external: true },
        { label: "Programs After 12th", href: "/programs-after-12th" },
        { label: "Postgraduate Programs", href: "/post-graduate-programs" },
      ],
      suggestions: ["Programs & Courses", "Fee & Scholarships", "Talk to Counselor"],
      showEnquiryForm: true,
    };
  }

  // 8. Location / Campus / Contact / Offices
  if (/(where|location|address|panipat|delhi|reach|map|office|phone|email|helpline|timing|hours)/i.test(q)) {
    return {
      reply: `Geeta University is located at ${contactMainInfo.location} (${contactMainInfo.locationDetails}).\n\n• Admissions Helpline: ${contactMainInfo.phonePrimary} / ${contactMainInfo.phoneSecondary}\n• Email: ${contactMainInfo.emailAdmissions}\n• Timings: ${contactMainInfo.workingHours}`,
      links: [
        { label: "Contact & Offices", href: "/contact-us" },
        { label: "How to Reach Us", href: "/how-to-reach-us" },
      ],
      suggestions: ["Hostel & Transport", "Admissions 2026", "Talk to Counselor"],
    };
  }

  // 9. Programs & Courses overview
  if (/^(programs?|courses?|schools?|disciplines?|programs\s*&\s*courses)$/i.test(q)) {
    return {
      reply:
        "Geeta University offers 70+ UGC-recognized programs across Engineering & CSE (B.Tech, BCA, MCA, M.Tech), Management & Commerce (BBA, B.Com, MBA), Law (BA/BBA LL.B, LL.M), Pharmacy (D.Pharm, B.Pharm, M.Pharm), Forensic Sciences, Agriculture, Health & Allied Sciences, Nursing, Hospitality, Humanities, and Ph.D.\n\nAsk me about any specific course (e.g., \"B.Tech CSE\", \"BBA Fintech\", \"D.Pharmacy\")!",
      links: [
        { label: "Programs After 12th", href: "/programs-after-12th" },
        { label: "Postgraduate Programs", href: "/post-graduate-programs" },
        { label: "Ph.D. Programs", href: "/phd" },
      ],
      suggestions: ["B.Tech CSE", "BBA / MBA", "Law & Pharmacy", "Confused About Courses?"],
    };
  }

  // 10. Search authoritative site index + FAQs for specific queries (e.g. "B.Tech CSE", "BBA Fintech", "Ph.D", "UGC", "Library")
  const documents = await getAuthoritativeSearchDocuments();
  const searchResult = searchWebsite(message, 1, 3, documents);
  const faqMatches = findMatchingFaqs(message);

  if (searchResult.results.length > 0) {
    const top = searchResult.results[0];
    const links: ChatLink[] = searchResult.results.slice(0, 3).map((r) => ({
      label:
        r.document.title.length > 42
          ? `${r.document.title.slice(0, 39)}...`
          : r.document.title,
      href: r.document.href,
    }));

    const summary =
      faqMatches.length > 0
        ? `${faqMatches[0].answer}\n\nRelated page: ${top.document.title}`
        : `${top.snippet || `Here is what I found about ${top.document.title} at Geeta University.`}`;

    return {
      reply: summary,
      links,
      suggestions: ["Fee & Scholarships", "Admissions 2026", "Talk to Counselor"],
    };
  }

  if (faqMatches.length > 0) {
    return {
      reply: faqMatches[0].answer,
      links: [
        { label: "Browse All FAQs", href: "/faq" },
        { label: "Apply Online", href: "https://admissions.geetauniversity.edu.in/", external: true },
      ],
      suggestions: DEFAULT_SUGGESTIONS.slice(0, 4),
    };
  }

  // 11. Graceful fallback
  return {
    reply: `I couldn't find an exact match for "${message}", but I'd love to help! You can ask me about specific courses (like B.Tech CSE, MBA, Law, Pharmacy), fees, GUTS scholarships, hostel/bus charges, or connect with an admissions counselor.`,
    links: [
      { label: "Explore All Programs", href: "/programs-after-12th" },
      { label: "Browse FAQs", href: "/faq" },
      { label: "Contact Admissions", href: "/contact-us" },
    ],
    suggestions: DEFAULT_SUGGESTIONS,
    showEnquiryForm: true,
  };
}
