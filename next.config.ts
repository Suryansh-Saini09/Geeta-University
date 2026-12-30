import type { NextConfig } from "next";
import path from "path";
import { execSync } from "child_process";
import { publicReportOnlyContentSecurityPolicy } from "./src/lib/security/csp";

function resolveDeploymentId(): string | undefined {
  let id: string | undefined = undefined;
  if (process.env.NEXT_DEPLOYMENT_ID?.trim()) {
    id = process.env.NEXT_DEPLOYMENT_ID.trim();
  } else if (process.env.DEPLOYMENT_ID?.trim()) {
    id = process.env.DEPLOYMENT_ID.trim();
  } else if (process.env.VERCEL_GIT_COMMIT_SHA?.trim()) {
    id = process.env.VERCEL_GIT_COMMIT_SHA.trim();
  } else {
    try {
      const gitSha = execSync("git rev-parse HEAD", {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      }).trim();
      if (gitSha && gitSha.length >= 7) {
        id = gitSha;
      }
    } catch {
      // Fallback if git is unavailable in the execution environment
    }
  }

  if (!id) return undefined;
  // Vercel deploymentId must be 32 characters or less
  return id.slice(0, 16);
}

const deploymentId = resolveDeploymentId();

const nextConfig: NextConfig = {
  deploymentId,
  generateBuildId: deploymentId ? async () => deploymentId : undefined,
  serverExternalPackages: ["@prisma/adapter-mariadb", "mariadb", "sharp"],
  experimental: {
    agentUpgrade: "security",
    serverActions: {
      // /admin/media uploadMediaAction & uploadCmsAssetAction submit up to 30 MB PDFs via Server Actions.
      bodySizeLimit: "30mb",
      allowedOrigins: [
        "geetauniversity.edu.in",
        "www.geetauniversity.edu.in",
        "mediumspringgreen-buffalo-633359.hostingersite.com",
      ],
    },
    proxyClientMaxBodySize: "30mb",
    cpus: 1,
    workerThreads: false,
    optimizePackageImports: ["lucide-react", "framer-motion"],
  },
  turbopack: {
    root: path.resolve(__dirname),
  },
  outputFileTracingExcludes: {
    "*": ["./public/**/*"],
    "**/*": ["./public/**/*"],
  },
  images: {
    formats: ["image/webp"],
    minimumCacheTTL: 14400,
    contentDispositionType: "inline",
    dangerouslyAllowLocalIP: false,
    dangerouslyAllowSVG: false,
    maximumRedirects: 0,
    maximumResponseBody: 10_000_000,
    maximumDiskCacheSize: 500_000_000,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "spbsb.vercel.app",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "img.youtube.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "i.ytimg.com",
        port: "",
        pathname: "/**",
      },
    ],
    localPatterns: [
      {
        pathname: "/api/media/**",
        search: "",
      },
      {
        pathname: "/uploads/**",
        search: "",
      },
      {
        pathname: "/blog/wp-content/uploads/**",
        search: "",
      },
      {
        pathname: "/images/**",
        search: "",
      },
      {
        pathname: "/about/**",
        search: "",
      },
      {
        pathname: "/campus-life/**",
        search: "",
      },
      {
        pathname: "/careers/**",
        search: "",
      },
      {
        pathname: "/contact-us/**",
        search: "",
      },
      {
        pathname: "/courses/**",
        search: "",
      },
      {
        pathname: "/edge/**",
        search: "",
      },
      {
        pathname: "/faculty/**",
        search: "",
      },
      {
        pathname: "/faq/**",
        search: "",
      },
      {
        pathname: "/fee-and-scholarship/**",
        search: "",
      },
      {
        pathname: "/home/**",
        search: "",
      },
      {
        pathname: "/industry-integration/**",
        search: "",
      },
      {
        pathname: "/international-admissions/**",
        search: "",
      },
      {
        pathname: "/library/**",
        search: "",
      },
      {
        pathname: "/placements/**",
        search: "",
      },
      {
        pathname: "/programs/**",
        search: "",
      },
      {
        pathname: "/recruiters/**",
        search: "",
      },
      {
        pathname: "/scholarship-predictor/**",
        search: "",
      },
      {
        pathname: "/spbs{b-*,p}/**",
        search: "",
      },
      {
        pathname: "/teaching-learning-practices/**",
        search: "",
      },
      {
        pathname: "/ugc/**",
        search: "",
      },
      {
        pathname: "/*",
        search: "",
      },
    ],
  },
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  htmlLimitedBots: /.*/,
  async headers() {


    return [
      {
        source: "/videos/:all*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
      {
        source: "/about/:all*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" },
        ],
      },
      {
        source: "/home/:all*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" },
        ],
      },
      {
        source: "/images/:all*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" },
        ],
      },
      {
        source: "/programs/:all*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" },
        ],
      },
      {
        source: "/recruiters/:all*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" },
        ],
      },
      {
        source: "/:file.(svg|png|jpg|jpeg|gif|webp|ico)",
        headers: [
          { key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" },
        ],
      },
      {
        source: "/uploads/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
      {
        source: "/api/media/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
      {
        source: "/((?!admin(?:/|$)|api/media(?:/|$)|uploads(?:/|$)).*)",
        headers: [
          {
            key: "Content-Security-Policy-Report-Only",
            value: publicReportOnlyContentSecurityPolicy(),
          },
        ],
      },
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },
  async rewrites() {
    // Serve exact legacy URL slugs at HTTP 200 without moving/renaming app folders
    const legacyRewritePairs: ReadonlyArray<readonly [string, string]> = [
      // 1. Legacy program paths missing the /programs prefix
      [
        "/school-of-commerce-and-business-management/bba",
        "/programs/school-of-commerce-and-business-management/bba",
      ],
      [
        "/school-of-computer-science-and-engineering/btech-cse",
        "/programs/school-of-computer-science-and-engineering/btech-cse",
      ],
      [
        "/school-of-forensic-sciences/bsc-forensic-science",
        "/programs/school-of-forensic-sciences/bsc-forensic-science",
      ],
      [
        "/school-of-forensic-sciences/msc-forensic-science",
        "/programs/school-of-forensic-sciences/msc-forensic-science",
      ],

      // 2. Legacy top-level shorthand slugs mapped to active Next.js routes
      ["/best-programs-after-10th", "/programs"],
      ["/best-programs-after-12th", "/programs-after-12th"],
      ["/infrastructure", "/campus-life"],
      ["/international-student", "/international-admissions"],
      ["/phd-admissions-2025", "/phd"],
      ["/recent-placements", "/placements"],
      ["/scholarships", "/fee-and-scholarship"],
      ["/spbschool", "/programs/sp-bansal-school-of-business"],

      // 3. Equivalent non-SDG legacy slugs preserved at HTTP 200
      ["/faculties", "/faculty"],
      ["/school-of-engineering", "/programs/school-of-computer-science-and-engineering"],
    ];

    return {
      afterFiles: legacyRewritePairs.map(([source, destination]) => ({
        source,
        destination,
      })),
    };
  },
  async redirects() {
    // 301 permanent redirects preserving legacy blog & discontinued program hyperlinks
    const permanentRedirectPairs: ReadonlyArray<readonly [string, string]> = [
      ["/about", "/about-us"],
      ["/GUTS", "/guts"],

      // 1. Legacy blog redirects (301 parity with old site)
      [
        "/blog/cbse-board-result-out-2026-how-geeta-university-can-shape-your-future",
        "/blog/cbse-board-result-out-student-guide",
      ],
      [
        "/blog/phd-in-business-management",
        "/blog/phd-in-business-management-eligibility",
      ],
      ["/blog/all-blogs", "/blog"],

      // 2. Discontinued / consolidated program URLs -> closest active program or parent school
      [
        "/programs/geeta-institute-of-pharmacy/m-pharmacy-in-pharmaceutical-chemistry",
        "/programs/geeta-institute-of-pharmacy/m-pharmacy",
      ],
      [
        "/programs/geeta-institute-of-pharmacy/m-pharmacy-in-pharmacology",
        "/programs/geeta-institute-of-pharmacy/m-pharmacy",
      ],
      [
        "/programs/school-of-commerce-and-business-management/mba-executive",
        "/programs/school-of-commerce-and-business-management",
      ],

      // 3. Ph.D. programs -> canonical root /<phd-slug> URLs
      [
        "/programs/school-of-agricultural-studies/phd-agriculture",
        "/phd-agriculture",
      ],
      [
        "/programs/school-of-agricultural-sciences/phd-agriculture",
        "/phd-agriculture",
      ],
      ["/programs/agriculture/phd-agriculture", "/phd-agriculture"],
      [
        "/programs/sp-bansal-school-of-business/phd-commerce",
        "/phd-commerce",
      ],
      [
        "/programs/school-of-commerce-and-business-management/phd-commerce",
        "/phd-commerce",
      ],
      [
        "/programs/sp-bansal-school-of-business/phd-management",
        "/phd-management",
      ],
      [
        "/programs/school-of-commerce-and-business-management/phd-management",
        "/phd-management",
      ],
      [
        "/programs/school-of-computer-science-and-engineering/phd-computer-application",
        "/phd-computer-application",
      ],
      [
        "/programs/school-of-computer-science-and-engineering/phd-cse",
        "/phd-cse",
      ],
      [
        "/programs/school-of-forensic-sciences/phd-forensic-science",
        "/phd-forensic-science",
      ],
      [
        "/programs/forensic-sciences/phd-forensic-science",
        "/phd-forensic-science",
      ],
      ["/programs/geeta-global-law-school/phd-law", "/phd-law"],
      ["/programs/law/phd-law", "/phd-law"],
      [
        "/programs/school-of-health-and-allied-sciences/phd-nutrition-and-dietetics",
        "/phd-nutrition-and-dietetics",
      ],
      [
        "/programs/health-sciences/phd-nutrition-and-dietetics",
        "/phd-nutrition-and-dietetics",
      ],
      ["/programs/geeta-institute-of-pharmacy/phd-pharmacy", "/phd-pharmacy"],
      ["/programs/pharmacy/phd-pharmacy", "/phd-pharmacy"],
      [
        "/programs/school-of-humanities-and-social-science/phd-political-science",
        "/phd-political-science",
      ],
      [
        "/programs/school-of-humanities-and-social-science/phd-psychology",
        "/phd-psychology",
      ],

      // 4. Other legacy shorthand & migrated sitemap PDF redirects
      ["/career-guidance", "/edge/gfs"],
      [
        "/public/uploads/pdf/03-Soft-Copies-of-the-documents-in-support-of-the-information_compressed-compressed.pdf",
        "/uploads/cms/documents/03-soft-copies-ugc-supporting-documents.pdf",
      ],
      [
        "/uploads/all/1149/Academic-Calendar-2025-26-.pdf",
        "/uploads/all/2805/Academic-Calendar-AY2026-27%281%29.pdf",
      ],
      [
        "/uploads/all/1237/GEETA_UNIVERSITY_UGC_APPROVAL.pdf",
        "/uploads/all/360/00-Geeta-University-UGC-Performa-2024-09.07.24.pdf",
      ],
      [
        "/uploads/all/2254/Notification-Re-constitution-equal-opportunity-cell.pdf",
        "/uploads/all/2717/Reconstitution-of-Equal-Opportunity-Cell.pdf",
      ],
      [
        "/uploads/all/2079/Student-Grievance-Redressal-Committee.pdf",
        "/uploads/all/2718/Reconstitution-of-Student-Grievance-Redressal-Committee.pdf",
      ],
    ];

    return permanentRedirectPairs.map(([source, destination]) => ({
      source,
      destination,
      permanent: true,
    }));
  },
};

export default nextConfig;
