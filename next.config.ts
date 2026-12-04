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
  async headers() {
    const isDev = process.env.NODE_ENV === "development";
    const cspDirectives = [
      "default-src 'self'",
      `script-src 'self' 'unsafe-inline' https://enrolyx.in https://v093rne98r.in6.widgets.nopaperforms.com https://widgets.in6.nopaperforms.com${isDev ? " 'unsafe-eval'" : ""}`,
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://enrolyx.in",
      "font-src 'self' https://fonts.gstatic.com data:",
      "img-src 'self' data: blob: https://images.unsplash.com https://geetauniversity.edu.in https://spbsb.vercel.app https://i.ytimg.com https://img.youtube.com https://enrolyx.in",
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
  async redirects() {
    return [
      {
        source: "/about",
        destination: "/about-us",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
