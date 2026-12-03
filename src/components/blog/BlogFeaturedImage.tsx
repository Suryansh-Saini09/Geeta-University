import Image from "next/image";
import { BookOpen } from "lucide-react";
import { selectBlogMediaImage, type BlogMediaLike } from "@/lib/blog/blogMedia";

interface BlogFeaturedImageProps {
  media: BlogMediaLike | null | undefined;
  title: string;
  categoryLabel?: string | null;
  role: "card" | "hero";
  priority?: boolean;
}

export default function BlogFeaturedImage({
  media,
  title,
  categoryLabel,
  role,
  priority = false,
}: BlogFeaturedImageProps) {
  const selected = selectBlogMediaImage(media, {
    role,
    fallbackAlt: title,
  });

  if (!selected) {
    return (
      <div
        className={`relative flex w-full flex-col justify-between overflow-hidden bg-gradient-to-br from-[#0A1F44] via-[#1A3A6B] to-[#2C5282] p-6 text-white ${
          role === "card" ? "aspect-[16/9]" : "aspect-[16/9] rounded-xl"
        }`}
        role="img"
        aria-label={title}
      >
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-[#F5A623]">
          <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
          {categoryLabel || "Geeta University"}
        </span>
        <p className="line-clamp-2 font-serif text-lg font-bold leading-snug text-white/95 sm:text-xl">
          {title}
        </p>
      </div>
    );
  }

  if (role === "hero" && selected.width && selected.height) {
    return (
      <figure className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
        <div className="relative w-full overflow-hidden bg-slate-100">
          <Image
            src={selected.src}
            alt={selected.alt}
            width={selected.width}
            height={selected.height}
            sizes="(max-width: 768px) 100vw, 820px"
            priority={priority}
            className="h-auto max-h-[520px] w-full object-cover"
          />
        </div>
        {selected.caption && (
          <figcaption className="border-t border-[#E2E8F0] bg-[#F7F9FC] px-4 py-2.5 text-sm text-[#64748B]">
            {selected.caption}
          </figcaption>
        )}
      </figure>
    );
  }

  return (
    <div
      className={`relative w-full overflow-hidden bg-slate-100 ${
        role === "hero" ? "aspect-[16/9] rounded-xl border border-[#E2E8F0]" : "aspect-[16/9]"
      }`}
    >
      <Image
        src={selected.src}
        alt={selected.alt}
        fill
        sizes={
          role === "hero"
            ? "(max-width: 768px) 100vw, 820px"
            : "(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 380px"
        }
        priority={priority}
        className="object-cover transition-transform duration-300 group-hover:scale-[1.02]"
      />
    </div>
  );
}
