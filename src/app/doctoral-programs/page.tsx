import type { Metadata } from "next";
import { generateMetadata as generatePhdMetadata } from "@/app/phd/page";
import { resolveStaticParityTitle } from "@/lib/seo/parityTitles";

export { default } from "@/app/phd/page";

export async function generateMetadata(): Promise<Metadata> {
  const base = await generatePhdMetadata();
  const title = resolveStaticParityTitle(
    "/doctoral-programs",
    "PhD & Doctoral Programs | Research at Geeta University"
  );
  return {
    ...base,
    title,
    openGraph: base.openGraph
      ? {
          ...base.openGraph,
          title: title.absolute,
          url: "https://geetauniversity.edu.in/doctoral-programs",
        }
      : undefined,
  };
}
