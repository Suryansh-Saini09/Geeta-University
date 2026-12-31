import type { Metadata } from "next";

export const metadata: Metadata = {
  // Override the root layout's Google Search Console verification tag on all /admin routes.
  verification: {},
};

export default function AdminRootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return children;
}
