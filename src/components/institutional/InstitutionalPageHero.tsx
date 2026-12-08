import React from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, ExternalLink } from "lucide-react";

export interface InstitutionalHeroData {
  badge?: string;
  title?: string;
  subtitle?: string;
  heroImage?: string;
  heroImageAlt?: string;
  ctaLabel?: string;
  ctaHref?: string;
  secondaryCtaLabel?: string;
  secondaryCtaHref?: string;
}

interface InstitutionalPageHeroProps {
  hero?: InstitutionalHeroData | null;
  fallback: Required<Pick<InstitutionalHeroData, "title" | "subtitle" | "heroImage" | "heroImageAlt">> &
    Partial<InstitutionalHeroData>;
}

function isExternalHref(href?: string): boolean {
  return Boolean(href && /^https?:\/\//i.test(href));
}

export default function InstitutionalPageHero({
  hero,
  fallback,
}: InstitutionalPageHeroProps) {
  const badge = hero?.badge || fallback.badge;
  const title = hero?.title || fallback.title;
  const subtitle = hero?.subtitle || fallback.subtitle;
  const heroImage = hero?.heroImage || fallback.heroImage;
  const heroImageAlt = hero?.heroImageAlt || fallback.heroImageAlt;
  const ctaLabel = hero?.ctaLabel ?? fallback.ctaLabel;
  const ctaHref = hero?.ctaHref ?? fallback.ctaHref;
  const secondaryCtaLabel =
    hero?.secondaryCtaLabel ?? fallback.secondaryCtaLabel;
  const secondaryCtaHref = hero?.secondaryCtaHref ?? fallback.secondaryCtaHref;

  return (
    <section className="relative overflow-hidden bg-[#0A1F44] pt-28 pb-16 text-white sm:pt-32 sm:pb-20 md:pt-36 md:pb-24">
      <div className="absolute inset-0 z-0">
        <Image
          src={heroImage}
          alt={heroImageAlt}
          fill
          priority
          sizes="100vw"
          className="object-cover opacity-20"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#0A1F44]/90 via-[#0A1F44]/80 to-[#0A1F44]" />
      </div>

      <div className="gu-container relative z-10">
        <div className="mx-auto max-w-4xl text-center">
          {badge && (
            <span className="inline-flex items-center rounded-full border border-[#E8871A]/35 bg-[#E8871A]/15 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#F7B267]">
              {badge}
            </span>
          )}

          <h1 className="mt-5 font-serif text-3xl font-bold leading-tight tracking-tight text-white sm:text-4xl md:text-5xl lg:text-[52px]">
            {title}
          </h1>

          {subtitle && (
            <p className="mx-auto mt-5 max-w-3xl text-base leading-relaxed text-slate-200 sm:text-lg">
              {subtitle}
            </p>
          )}

          {(ctaLabel && ctaHref) || (secondaryCtaLabel && secondaryCtaHref) ? (
            <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
              {ctaLabel && ctaHref &&
                (isExternalHref(ctaHref) ? (
                  <a
                    href={ctaHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-full bg-[#E8871A] px-6 py-3 text-sm font-semibold text-white shadow-lg transition hover:bg-[#d27512]"
                  >
                    <span>{ctaLabel}</span>
                    <ExternalLink className="h-4 w-4" />
                  </a>
                ) : (
                  <Link
                    href={ctaHref}
                    className="inline-flex items-center gap-2 rounded-full bg-[#E8871A] px-6 py-3 text-sm font-semibold text-white shadow-lg transition hover:bg-[#d27512]"
                  >
                    <span>{ctaLabel}</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                ))}

              {secondaryCtaLabel && secondaryCtaHref &&
                (isExternalHref(secondaryCtaHref) ? (
                  <a
                    href={secondaryCtaHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/10 px-6 py-3 text-sm font-semibold text-white transition hover:bg-white/20"
                  >
                    <span>{secondaryCtaLabel}</span>
                    <ExternalLink className="h-4 w-4" />
                  </a>
                ) : (
                  <Link
                    href={secondaryCtaHref}
                    className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/10 px-6 py-3 text-sm font-semibold text-white transition hover:bg-white/20"
                  >
                    <span>{secondaryCtaLabel}</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                ))}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
