import { Node, mergeAttributes } from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";
import { BlogFigureImageNodeView } from "./BlogFigureImageNodeView";

export type BlogImageAlign = "left" | "center" | "right" | "full";

export interface BlogFigureImageAttributes {
  src: string;
  alt: string;
  title: string | null;
  caption: string | null;
  width: string | null;
  height: string | null;
  align: BlogImageAlign;
}

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    blogFigureImage: {
      setBlogFigureImage: (options: Partial<BlogFigureImageAttributes> & { src: string }) => ReturnType;
      updateBlogFigureImage: (options: Partial<BlogFigureImageAttributes>) => ReturnType;
    };
  }
}

function extractAlignFromElement(el: HTMLElement | null): BlogImageAlign {
  if (!el) return "center";
  const dataAlign = el.getAttribute("data-align")?.toLowerCase();
  if (
    dataAlign === "left" ||
    dataAlign === "center" ||
    dataAlign === "right" ||
    dataAlign === "full"
  ) {
    return dataAlign;
  }
  const cls = el.className || "";
  if (/\b(?:gu-align-left|alignleft)\b/i.test(cls)) return "left";
  if (/\b(?:gu-align-right|alignright)\b/i.test(cls)) return "right";
  if (/\b(?:gu-align-full|alignfull|alignwide)\b/i.test(cls)) return "full";
  return "center";
}

function extractWidthFromImg(img: HTMLImageElement): string | null {
  const styleWidth = img.style?.width?.trim();
  if (styleWidth && /^(?:[1-9]\d{1,3}px|(?:100|[1-9]?\d)%)$/i.test(styleWidth)) {
    return styleWidth;
  }
  const attrWidth = img.getAttribute("width")?.trim();
  if (attrWidth && /^\d{1,5}$/.test(attrWidth)) {
    return `${attrWidth}px`;
  }
  return null;
}

export const BlogFigureImage = Node.create({
  name: "blogFigureImage",
  group: "block",
  atom: true,
  draggable: true,
  selectable: true,

  addAttributes() {
    return {
      src: { default: "" },
      alt: { default: "" },
      title: { default: null },
      caption: { default: null },
      width: { default: null },
      height: { default: null },
      align: { default: "center" as BlogImageAlign },
    };
  },

  parseHTML() {
    return [
      {
        tag: "figure",
        priority: 60,
        getAttrs: (node) => {
          if (typeof node === "string") return false;
          const fig = node as HTMLElement;
          const img = fig.querySelector("img");
          if (!img) return false;
          const src = img.getAttribute("src");
          if (!src) return false;
          const figcaption = fig.querySelector("figcaption");
          const alignFromFig = extractAlignFromElement(fig);
          const alignFromImg = extractAlignFromElement(img);
          const align =
            alignFromFig !== "center" ? alignFromFig : alignFromImg;

          return {
            src,
            alt: img.getAttribute("alt") ?? "",
            title: img.getAttribute("title"),
            caption: figcaption?.textContent?.trim() || null,
            width: extractWidthFromImg(img),
            height: img.getAttribute("height"),
            align,
          };
        },
      },
      {
        tag: "img[src]",
        priority: 50,
        getAttrs: (node) => {
          if (typeof node === "string") return false;
          const img = node as HTMLImageElement;
          const src = img.getAttribute("src");
          if (!src) return false;
          return {
            src,
            alt: img.getAttribute("alt") ?? "",
            title: img.getAttribute("title"),
            caption: null,
            width: extractWidthFromImg(img),
            height: img.getAttribute("height"),
            align: extractAlignFromElement(img),
          };
        },
      },
    ];
  },

  renderHTML({ HTMLAttributes }) {
    const src = String(HTMLAttributes.src || "");
    const alt = String(HTMLAttributes.alt || "");
    const title = HTMLAttributes.title ? String(HTMLAttributes.title) : undefined;
    const caption = HTMLAttributes.caption
      ? String(HTMLAttributes.caption).trim()
      : "";
    const align: BlogImageAlign =
      HTMLAttributes.align === "left" ||
      HTMLAttributes.align === "right" ||
      HTMLAttributes.align === "full"
        ? HTMLAttributes.align
        : "center";
    const widthVal = HTMLAttributes.width ? String(HTMLAttributes.width) : "";
    const heightVal = HTMLAttributes.height
      ? String(HTMLAttributes.height)
      : undefined;

    const alignClass = `gu-align-${align}`;
    const imgStyleParts: string[] = [];
    if (widthVal && /^(?:[1-9]\d{1,3}px|(?:100|[1-9]?\d)%)$/i.test(widthVal)) {
      imgStyleParts.push(`width: ${widthVal}`);
      imgStyleParts.push("max-width: 100%");
    }

    const numericWidth =
      widthVal && /^(\d{1,5})px$/i.test(widthVal)
        ? widthVal.replace(/px$/i, "")
        : undefined;

    const imgAttrs = mergeAttributes({
      src,
      alt,
      ...(title ? { title } : {}),
      ...(numericWidth ? { width: numericWidth } : {}),
      ...(heightVal && /^\d{1,5}$/.test(heightVal) ? { height: heightVal } : {}),
      ...(imgStyleParts.length > 0 ? { style: imgStyleParts.join("; ") } : {}),
      ...(!caption ? { class: alignClass, "data-align": align } : {}),
    });

    if (caption) {
      return [
        "figure",
        { class: alignClass, "data-align": align },
        ["img", imgAttrs],
        ["figcaption", {}, caption],
      ];
    }

    return ["img", imgAttrs];
  },

  addNodeView() {
    return ReactNodeViewRenderer(BlogFigureImageNodeView);
  },

  addCommands() {
    return {
      setBlogFigureImage:
        (options) =>
        ({ commands }) => {
          return commands.insertContent({
            type: this.name,
            attrs: {
              src: options.src,
              alt: options.alt ?? "",
              title: options.title ?? null,
              caption: options.caption ?? null,
              width: options.width ?? null,
              height: options.height ?? null,
              align: options.align ?? "center",
            },
          });
        },
      updateBlogFigureImage:
        (options) =>
        ({ commands }) => {
          return commands.updateAttributes(this.name, options);
        },
    };
  },
});
