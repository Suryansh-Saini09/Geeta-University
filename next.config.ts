import type { NextConfig } from "next";
import path from "path";
import { execSync } from "child_process";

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
      bodySizeLimit: "30mb",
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
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "geetauniversity.edu.in",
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
        hostname: "mediumspringgreen-buffalo-633359.hostingersite.com",
        port: "",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "*.hostingersite.com",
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
    const isDev = process.env.NODE_ENV === "development";
    const cspDirectives = [
      "default-src 'self'",
      `script-src 'self' 'unsafe-inline' https://enrolyx.in https://*.enrolyx.in https://v093rne98r.in6.widgets.nopaperforms.com https://widgets.in6.nopaperforms.com${isDev ? " 'unsafe-eval'" : ""}`,
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://enrolyx.in https://*.enrolyx.in",
      "font-src 'self' https://fonts.gstatic.com data:",
      "img-src 'self' data: blob: https://images.unsplash.com https://geetauniversity.edu.in https://spbsb.vercel.app https://i.ytimg.com https://img.youtube.com https://enrolyx.in https://*.enrolyx.in",
      "connect-src 'self' https://script.google.com https://script.googleusercontent.com https://enrolyx.in https://*.enrolyx.in",
      "frame-src 'self' https://enrolyx.in https://*.enrolyx.in https://v093rne98r.in6.widgets.nopaperforms.com https://widgets.in6.nopaperforms.com https://www.youtube.com https://www.youtube-nocookie.com https://www.google.com https://maps.google.com",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self' https://script.google.com https://enrolyx.in https://*.enrolyx.in",
      "frame-ancestors 'self'",
      ...(isDev ? [] : ["upgrade-insecure-requests"]),
    ];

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
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: cspDirectives.join("; ") },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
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
      [
        "/programs/school-of-computer-science-and-engineering/niat-upskilling",
        "/programs/school-of-computer-science-and-engineering",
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

      // 4. Other legacy shorthand redirects
      ["/career-guidance", "/edge/gfs"],
    ];

    return permanentRedirectPairs.map(([source, destination]) => ({
      source,
      destination,
      permanent: true,
    }));
  },
};

export default nextConfig;
