"use client";

import React, { useEffect, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Subscript from "@tiptap/extension-subscript";
import Superscript from "@tiptap/extension-superscript";
import { TextStyle } from "@tiptap/extension-text-style";
import Color from "@tiptap/extension-color";
import Highlight from "@tiptap/extension-highlight";
import TextAlign from "@tiptap/extension-text-align";
import {
  Table,
  TableCell,
  TableHeader,
  TableRow,
} from "@tiptap/extension-table";
import CharacterCount from "@tiptap/extension-character-count";
import Placeholder from "@tiptap/extension-placeholder";
import Youtube from "@tiptap/extension-youtube";
import {
  AlertTriangle,
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Code2,
  Eraser,
  Highlighter,
  Image as ImageIcon,
  Indent,
  Italic,
  Keyboard,
  Link2,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  Outdent,
  Palette,
  Quote,
  Redo2,
  RotateCcw,
  Strikethrough,
  Subscript as SubscriptIcon,
  Superscript as SuperscriptIcon,
  Table as TableIcon,
  Underline as UnderlineIcon,
  Undo2,
  Unlink,
  Video,
} from "lucide-react";

import { normalizeSafeYouTubeEmbedUrl } from "@/lib/security/blogHtmlSanitizer";
import { uploadBlogMediaAction } from "@/features/admin/blogs/mediaActions";
import {
  BlogMediaPickerModal,
  type SelectedBlogMediaPayload,
} from "./BlogMediaPickerModal";
import { BlogFigureImage } from "./tiptap/BlogFigureImageExtension";
import styles from "./BlogRichTextEditor.module.css";

interface HeadingOutlineNode {
  level: number;
  text: string;
}

interface BlogRichTextEditorProps {
  articleTitle: string;
  initialHtml: string;
  contentFormat?: string;
  hasShortcodes?: boolean;
  detectedShortcodes?: string[];
  detectedBlocks?: string[];
  isLegacyPost?: boolean;
  isContentDirty: boolean;
  onChange: (html: string, dirty: boolean) => void;
  autosaveMessage?: string | null;
}

const TEXT_COLORS = [
  { label: "Navy (Primary)", value: "#0A1F44" },
  { label: "Royal Blue", value: "#1A3A6B" },
  { label: "GU Gold", value: "#E8871A" },
  { label: "Slate Muted", value: "#475569" },
  { label: "Crimson", value: "#DC2626" },
  { label: "Emerald", value: "#059669" },
] as const;

const HIGHLIGHT_COLORS = [
  { label: "Warm Yellow", value: "#FEF08A" },
  { label: "Soft Blue", value: "#DBEAFE" },
  { label: "Soft Green", value: "#D1FAE5" },
  { label: "Soft Orange", value: "#FFEDD5" },
  { label: "Soft Rose", value: "#FCE7F3" },
] as const;

const HEADING_OPTIONS = [
  { value: "paragraph", label: "Paragraph (Body)" },
  { value: "h2", label: "Heading 2 — Major Section" },
  { value: "h3", label: "Heading 3 — Subsection" },
  { value: "h4", label: "Heading 4 — Sub-item" },
  { value: "h5", label: "Heading 5" },
  { value: "h6", label: "Heading 6" },
  { value: "h1", label: "Heading 1 (Title Warning)" },
] as const;

export function BlogRichTextEditor({
  articleTitle,
  initialHtml,
  contentFormat,
  hasShortcodes = false,
  detectedShortcodes = [],
  detectedBlocks = [],
  isLegacyPost = false,
  isContentDirty,
  onChange,
  autosaveMessage,
}: BlogRichTextEditorProps) {
  const [isImageModalOpen, setIsImageModalOpen] = useState(false);
  const [showOutline, setShowOutline] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showColorMenu, setShowColorMenu] = useState(false);
  const [showHighlightMenu, setShowHighlightMenu] = useState(false);
  const [showLinkPopover, setShowLinkPopover] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [linkNewTab, setLinkNewTab] = useState(true);
  const [showVideoPopover, setShowVideoPopover] = useState(false);
  const [videoUrl, setVideoUrl] = useState("");
  const [videoError, setVideoError] = useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [, setSelectionTick] = useState(0);

  const editor = useEditor({
    immediatelyRender: false,
    content: initialHtml || "<p></p>",
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3, 4, 5, 6] },
        link: {
          openOnClick: false,
          autolink: true,
          HTMLAttributes: {
            rel: "noopener noreferrer",
          },
        },
        underline: {},
      }),
      Subscript,
      Superscript,
      TextStyle,
      Color,
      Highlight.configure({ multicolor: true }),
      TextAlign.configure({
        types: ["heading", "paragraph"],
      }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      Youtube.configure({
        nocookie: true,
        width: 640,
        height: 360,
      }),
      CharacterCount,
      Placeholder.configure({
        placeholder:
          "Start writing your university blog article. Use Heading 2 and Heading 3 for clear section structure...",
      }),
      BlogFigureImage,
    ],
    editorProps: {
      handleDrop(view, event) {
        const files = Array.from(event.dataTransfer?.files ?? []).filter((f) =>
          f.type.startsWith("image/")
        );
        if (files.length === 0) return false;
        event.preventDefault();
        void handleDroppedOrPastedImages(files);
        return true;
      },
      handlePaste(view, event) {
        const files = Array.from(event.clipboardData?.files ?? []).filter(
          (f) => f.type.startsWith("image/")
        );
        if (files.length === 0) return false;
        event.preventDefault();
        void handleDroppedOrPastedImages(files);
        return true;
      },
    },
    onUpdate({ editor: ed }) {
      const html = ed.getHTML();
      onChange(html, true);
    },
    onSelectionUpdate() {
      setSelectionTick((t) => t + 1);
    },
    onTransaction() {
      setSelectionTick((t) => t + 1);
    },
  });

  // Sync external initialHtml reset (e.g. revision restore)
  useEffect(() => {
    if (!editor || isContentDirty) return;
    const current = editor.getHTML();
    if (initialHtml && current !== initialHtml) {
      editor.commands.setContent(initialHtml, { emitUpdate: false });
    }
  }, [editor, initialHtml, isContentDirty]);

  async function handleDroppedOrPastedImages(files: File[]) {
    if (!editor) return;
    setUploadNotice("Uploading image via Geeta media pipeline...");
    for (const file of files) {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("purpose", "content");
      const res = await uploadBlogMediaAction(fd);
      if (res.success && res.media) {
        editor
          .chain()
          .focus()
          .setBlogFigureImage({
            src: res.media.publicPath,
            alt: res.media.altText || file.name.replace(/\.[^.]+$/, ""),
            caption: res.media.caption || null,
            align: "center",
          })
          .run();
        setUploadNotice(null);
      } else {
        setUploadNotice(res.error || "Image upload failed.");
      }
    }
  }

  const headingOutline: HeadingOutlineNode[] = (() => {
    if (!editor) return [];
    const nodes: HeadingOutlineNode[] = [];
    editor.state.doc.descendants((node) => {
      if (node.type.name === "heading") {
        const level = Number(node.attrs.level || 2);
        const text = node.textContent.trim();
        if (text) nodes.push({ level, text });
      }
    });
    return nodes;
  })();

  const seoOutlineWarnings: string[] = (() => {
    const warnings: string[] = [];
    const h1Count = headingOutline.filter((h) => h.level === 1).length;
    if (h1Count > 0) {
      warnings.push(
        `Found ${h1Count} H1 heading inside article body. The blog title already renders as the page's primary H1 — prefer H2 for main sections.`
      );
    }
    let prevLevel = 1;
    for (const item of headingOutline) {
      if (item.level > prevLevel + 1) {
        warnings.push(
          `Heading level skipped: H${prevLevel} jumped directly to H${item.level} ("${item.text.slice(0, 40)}").`
        );
        break;
      }
      prevLevel = item.level;
    }
    return warnings;
  })();

  if (!editor) {
    return (
      <div className="min-h-[480px] rounded-xl border border-slate-200 bg-slate-50 p-6 text-sm text-slate-500">
        Loading rich-text editor...
      </div>
    );
  }

  const currentHeadingValue = (() => {
    for (const level of [1, 2, 3, 4, 5, 6] as const) {
      if (editor.isActive("heading", { level })) return `h${level}`;
    }
    return "paragraph";
  })();

  const handleHeadingChange = (val: string) => {
    if (val === "paragraph") {
      editor.chain().focus().setParagraph().run();
      return;
    }
    const level = Number.parseInt(val.replace("h", ""), 10) as
      | 1
      | 2
      | 3
      | 4
      | 5
      | 6;
    editor.chain().focus().toggleHeading({ level }).run();
  };

  const openLinkPopover = () => {
    const existingHref = editor.getAttributes("link").href || "";
    const existingTarget = editor.getAttributes("link").target;
    setLinkUrl(existingHref);
    setLinkNewTab(existingTarget !== "_self");
    setShowLinkPopover((v) => !v);
    setShowVideoPopover(false);
    setShowColorMenu(false);
    setShowHighlightMenu(false);
  };

  const applyLink = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = linkUrl.trim();
    if (!trimmed) {
      editor.chain().focus().unsetLink().run();
      setShowLinkPopover(false);
      return;
    }
    if (/^(javascript|vbscript|data):/i.test(trimmed)) {
      return;
    }
    editor
      .chain()
      .focus()
      .extendMarkRange("link")
      .setLink({
        href: trimmed,
        target: linkNewTab ? "_blank" : null,
        rel: linkNewTab ? "noopener noreferrer" : null,
      })
      .run();
    setShowLinkPopover(false);
  };

  const insertVideoEmbed = (e: React.FormEvent) => {
    e.preventDefault();
    const safeEmbed = normalizeSafeYouTubeEmbedUrl(videoUrl);
    if (!safeEmbed) {
      setVideoError(
        "Enter a valid YouTube or YouTube-nocookie link (e.g. https://www.youtube.com/watch?v=...)."
      );
      return;
    }
    setVideoError(null);
    editor.chain().focus().setYoutubeVideo({ src: safeEmbed }).run();
    setVideoUrl("");
    setShowVideoPopover(false);
  };

  const handleInsertPickedImage = (media: SelectedBlogMediaPayload) => {
    editor
      .chain()
      .focus()
      .setBlogFigureImage({
        src: media.url,
        alt: media.altText || media.fileName,
        caption: media.caption || null,
        width: media.width ? `${Math.min(media.width, 1200)}px` : null,
        height: media.height ? String(media.height) : null,
        align: "center",
      })
      .run();
  };

  const handleRevertToOriginalHtml = () => {
    editor.commands.setContent(initialHtml || "<p></p>", { emitUpdate: false });
    onChange(initialHtml, false);
  };

  const wordCount = editor.storage.characterCount?.words?.() ?? 0;
  const charCount = editor.storage.characterCount?.characters?.() ?? 0;
  const readingMinutes = Math.max(1, Math.ceil(wordCount / 200));
  const insideTable = editor.isActive("table");

  const btnClass = (active = false) =>
    `inline-flex h-8 min-w-8 items-center justify-center rounded-md px-1.5 text-xs font-medium transition ${
      active
        ? "bg-[#0A1F44] text-white"
        : "text-slate-700 hover:bg-slate-200/70 hover:text-slate-950"
    }`;

  const showLegacyBanner = isLegacyPost && contentFormat === "wordpress-html";

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-xs">
      {/* Legacy WordPress Preservation Banner */}
      {showLegacyBanner ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-xl border-b border-amber-200 bg-amber-50/90 px-4 py-2.5 text-xs text-amber-900">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <span className="font-bold">Migrated WordPress HTML:</span>{" "}
              {!isContentDirty ? (
                <span>
                  Original WordPress markup, shortcodes
                  {hasShortcodes && detectedShortcodes.length > 0
                    ? ` (${detectedShortcodes.join(", ")})`
                    : ""}
                  {detectedBlocks.length > 0
                    ? ` and blocks (${detectedBlocks.join(", ")})`
                    : ""}
                  , and <code>[VERIFY]</code> markers will stay untouched unless
                  you edit the article body.
                </span>
              ) : (
                <span>
                  Article body edited — saving will create a pre-edit revision
                  backup of the original WordPress HTML and update{" "}
                  <code>contentFormat</code> to <code>tiptap-html</code>.
                  Preserve any <code>[VERIFY]</code> markers until verified.
                </span>
              )}
            </div>
          </div>
          {isContentDirty ? (
            <button
              type="button"
              onClick={handleRevertToOriginalHtml}
              className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-bold text-amber-900 hover:bg-amber-100"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Keep Original WP HTML</span>
            </button>
          ) : null}
        </div>
      ) : null}

      {uploadNotice ? (
        <div
          className={`${
            showLegacyBanner ? "" : "rounded-t-xl "
          }border-b border-blue-200 bg-blue-50 px-4 py-2 text-xs font-medium text-blue-800`}
        >
          {uploadNotice}
        </div>
      ) : null}

      {/* Formatting Toolbar (static at top of editor) */}
      <div
        className={`flex flex-wrap items-center gap-1 border-b border-slate-200 bg-slate-50 p-2 ${
          !showLegacyBanner && !uploadNotice ? "rounded-t-xl" : ""
        }`}
      >
        {/* Heading Selector */}
        <select
          aria-label="Heading level"
          value={currentHeadingValue}
          onChange={(e) => handleHeadingChange(e.target.value)}
          className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs font-semibold text-[#0A1F44] outline-none focus:border-[#0A1F44]"
        >
          {HEADING_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        <div className="mx-1 h-5 w-px bg-slate-200" />

        {/* Text Formatting */}
        <button
          type="button"
          title="Bold (Ctrl+B)"
          onClick={() => editor.chain().focus().toggleBold().run()}
          className={btnClass(editor.isActive("bold"))}
        >
          <Bold className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="Italic (Ctrl+I)"
          onClick={() => editor.chain().focus().toggleItalic().run()}
          className={btnClass(editor.isActive("italic"))}
        >
          <Italic className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="Underline (Ctrl+U)"
          onClick={() => editor.chain().focus().toggleUnderline().run()}
          className={btnClass(editor.isActive("underline"))}
        >
          <UnderlineIcon className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="Strikethrough"
          onClick={() => editor.chain().focus().toggleStrike().run()}
          className={btnClass(editor.isActive("strike"))}
        >
          <Strikethrough className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="Superscript"
          onClick={() => editor.chain().focus().toggleSuperscript().run()}
          className={btnClass(editor.isActive("superscript"))}
        >
          <SuperscriptIcon className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="Subscript"
          onClick={() => editor.chain().focus().toggleSubscript().run()}
          className={btnClass(editor.isActive("subscript"))}
        >
          <SubscriptIcon className="h-4 w-4" />
        </button>

        {/* Text Color Popover */}
        <div className="relative">
          <button
            type="button"
            title="Text color"
            onClick={() => {
              setShowColorMenu((v) => !v);
              setShowHighlightMenu(false);
            }}
            className={btnClass(showColorMenu)}
          >
            <Palette className="h-4 w-4" />
          </button>
          {showColorMenu ? (
            <div className="absolute left-0 top-9 z-30 w-44 rounded-lg border border-slate-200 bg-white p-2 shadow-lg">
              <p className="mb-1.5 text-[10px] font-bold uppercase text-slate-400">
                Text Color
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {TEXT_COLORS.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    title={c.label}
                    onClick={() => {
                      editor.chain().focus().setColor(c.value).run();
                      setShowColorMenu(false);
                    }}
                    className="flex h-7 items-center justify-center rounded border border-slate-200 text-[11px] font-bold"
                    style={{ color: c.value }}
                  >
                    Aa
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  editor.chain().focus().unsetColor().run();
                  setShowColorMenu(false);
                }}
                className="mt-2 w-full rounded border border-slate-200 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
              >
                Reset Color
              </button>
            </div>
          ) : null}
        </div>

        {/* Highlight Color Popover */}
        <div className="relative">
          <button
            type="button"
            title="Highlight color"
            onClick={() => {
              setShowHighlightMenu((v) => !v);
              setShowColorMenu(false);
            }}
            className={btnClass(editor.isActive("highlight") || showHighlightMenu)}
          >
            <Highlighter className="h-4 w-4" />
          </button>
          {showHighlightMenu ? (
            <div className="absolute left-0 top-9 z-30 w-44 rounded-lg border border-slate-200 bg-white p-2 shadow-lg">
              <p className="mb-1.5 text-[10px] font-bold uppercase text-slate-400">
                Highlight Color
              </p>
              <div className="grid grid-cols-5 gap-1.5">
                {HIGHLIGHT_COLORS.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    title={c.label}
                    onClick={() => {
                      editor
                        .chain()
                        .focus()
                        .toggleHighlight({ color: c.value })
                        .run();
                      setShowHighlightMenu(false);
                    }}
                    className="h-6 rounded border border-slate-300"
                    style={{ backgroundColor: c.value }}
                  />
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  editor.chain().focus().unsetHighlight().run();
                  setShowHighlightMenu(false);
                }}
                className="mt-2 w-full rounded border border-slate-200 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
              >
                Remove Highlight
              </button>
            </div>
          ) : null}
        </div>

        <button
          type="button"
          title="Clear formatting"
          onClick={() =>
            editor.chain().focus().unsetAllMarks().clearNodes().run()
          }
          className={btnClass(false)}
        >
          <Eraser className="h-4 w-4" />
        </button>

        <div className="mx-1 h-5 w-px bg-slate-200" />

        {/* Alignment */}
        <button
          type="button"
          title="Align left"
          onClick={() => editor.chain().focus().setTextAlign("left").run()}
          className={btnClass(editor.isActive({ textAlign: "left" }))}
        >
          <AlignLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="Align center"
          onClick={() => editor.chain().focus().setTextAlign("center").run()}
          className={btnClass(editor.isActive({ textAlign: "center" }))}
        >
          <AlignCenter className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="Align right"
          onClick={() => editor.chain().focus().setTextAlign("right").run()}
          className={btnClass(editor.isActive({ textAlign: "right" }))}
        >
          <AlignRight className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="Justify"
          onClick={() => editor.chain().focus().setTextAlign("justify").run()}
          className={btnClass(editor.isActive({ textAlign: "justify" }))}
        >
          <AlignJustify className="h-4 w-4" />
        </button>

        <div className="mx-1 h-5 w-px bg-slate-200" />

        {/* Lists & Blocks */}
        <button
          type="button"
          title="Bullet list"
          onClick={() => editor.chain().focus().toggleBulletList().run()}
          className={btnClass(editor.isActive("bulletList"))}
        >
          <List className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="Numbered list"
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
          className={btnClass(editor.isActive("orderedList"))}
        >
          <ListOrdered className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="Indent list item"
          disabled={!editor.can().sinkListItem("listItem")}
          onClick={() => editor.chain().focus().sinkListItem("listItem").run()}
          className={`${btnClass(false)} disabled:opacity-40`}
        >
          <Indent className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="Outdent list item"
          disabled={!editor.can().liftListItem("listItem")}
          onClick={() => editor.chain().focus().liftListItem("listItem").run()}
          className={`${btnClass(false)} disabled:opacity-40`}
        >
          <Outdent className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="Blockquote"
          onClick={() => editor.chain().focus().toggleBlockquote().run()}
          className={btnClass(editor.isActive("blockquote"))}
        >
          <Quote className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="Horizontal divider"
          onClick={() => editor.chain().focus().setHorizontalRule().run()}
          className={btnClass(false)}
        >
          <Minus className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="Code block"
          onClick={() => editor.chain().focus().toggleCodeBlock().run()}
          className={btnClass(editor.isActive("codeBlock"))}
        >
          <Code2 className="h-4 w-4" />
        </button>

        <div className="mx-1 h-5 w-px bg-slate-200" />

        {/* Links, Image, Table, YouTube */}
        <button
          type="button"
          title="Insert or edit hyperlink"
          onClick={openLinkPopover}
          className={btnClass(editor.isActive("link") || showLinkPopover)}
        >
          <Link2 className="h-4 w-4" />
        </button>
        {editor.isActive("link") ? (
          <button
            type="button"
            title="Remove hyperlink"
            onClick={() => editor.chain().focus().unsetLink().run()}
            className={btnClass(false)}
          >
            <Unlink className="h-4 w-4" />
          </button>
        ) : null}

        <button
          type="button"
          title="Insert or upload image"
          onClick={() => setIsImageModalOpen(true)}
          className={btnClass(false)}
        >
          <ImageIcon className="h-4 w-4" />
        </button>

        <button
          type="button"
          title="Insert 3x3 table"
          onClick={() =>
            editor
              .chain()
              .focus()
              .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
              .run()
          }
          className={btnClass(insideTable)}
        >
          <TableIcon className="h-4 w-4" />
        </button>

        <button
          type="button"
          title="Embed YouTube video"
          onClick={() => {
            setShowVideoPopover((v) => !v);
            setShowLinkPopover(false);
            setVideoError(null);
          }}
          className={btnClass(showVideoPopover)}
        >
          <Video className="h-4 w-4" />
        </button>

        <div className="mx-1 h-5 w-px bg-slate-200" />

        {/* Undo / Redo / Outline / Shortcuts */}
        <button
          type="button"
          title="Undo (Ctrl+Z)"
          disabled={!editor.can().undo()}
          onClick={() => editor.chain().focus().undo().run()}
          className={`${btnClass(false)} disabled:opacity-40`}
        >
          <Undo2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          title="Redo (Ctrl+Shift+Z)"
          disabled={!editor.can().redo()}
          onClick={() => editor.chain().focus().redo().run()}
          className={`${btnClass(false)} disabled:opacity-40`}
        >
          <Redo2 className="h-4 w-4" />
        </button>

        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            onClick={() => setShowOutline((v) => !v)}
            className={`inline-flex h-8 items-center gap-1 rounded-md border px-2.5 text-xs font-semibold transition ${
              seoOutlineWarnings.length > 0
                ? "border-amber-300 bg-amber-50 text-amber-900"
                : showOutline
                ? "border-[#0A1F44] bg-[#0A1F44] text-white"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
            }`}
          >
            <ListChecks className="h-3.5 w-3.5" />
            <span>Outline</span>
            {seoOutlineWarnings.length > 0 ? (
              <span className="rounded-full bg-amber-600 px-1.5 text-[10px] font-bold text-white">
                {seoOutlineWarnings.length}
              </span>
            ) : null}
          </button>

          <button
            type="button"
            title="Keyboard shortcuts"
            onClick={() => setShowShortcuts((v) => !v)}
            className={btnClass(showShortcuts)}
          >
            <Keyboard className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Contextual Table Controls */}
      {insideTable ? (
        <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 bg-slate-100/80 px-3 py-1.5 text-[11px] font-semibold text-slate-700">
          <span className="text-slate-500">Table:</span>
          <button
            type="button"
            onClick={() => editor.chain().focus().addRowAfter().run()}
            className="rounded border border-slate-300 bg-white px-2 py-0.5 hover:bg-slate-50"
          >
            + Row
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().deleteRow().run()}
            className="rounded border border-slate-300 bg-white px-2 py-0.5 hover:bg-slate-50"
          >
            - Row
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().addColumnAfter().run()}
            className="rounded border border-slate-300 bg-white px-2 py-0.5 hover:bg-slate-50"
          >
            + Col
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().deleteColumn().run()}
            className="rounded border border-slate-300 bg-white px-2 py-0.5 hover:bg-slate-50"
          >
            - Col
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().toggleHeaderRow().run()}
            className="rounded border border-slate-300 bg-white px-2 py-0.5 hover:bg-slate-50"
          >
            Toggle Header
          </button>
          <button
            type="button"
            onClick={() => editor.chain().focus().deleteTable().run()}
            className="rounded border border-rose-200 bg-rose-50 px-2 py-0.5 text-rose-700 hover:bg-rose-100"
          >
            Delete Table
          </button>
        </div>
      ) : null}

      {/* Link Popover */}
      {showLinkPopover ? (
        <form
          onSubmit={applyLink}
          className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-blue-50/50 px-4 py-2.5 text-xs"
        >
          <input
            type="url"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="https://geetauniversity.edu.in/... or /admissions"
            className="min-w-56 flex-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs outline-none focus:border-[#0A1F44]"
          />
          <label className="inline-flex items-center gap-1.5 text-slate-700">
            <input
              type="checkbox"
              checked={linkNewTab}
              onChange={(e) => setLinkNewTab(e.target.checked)}
              className="accent-[#0A1F44]"
            />
            Open in new tab
          </label>
          <button
            type="submit"
            className="rounded-md bg-[#0A1F44] px-3 py-1.5 font-bold text-white hover:bg-[#1A3A6B]"
          >
            Apply Link
          </button>
          <button
            type="button"
            onClick={() => setShowLinkPopover(false)}
            className="px-2 py-1 text-slate-600"
          >
            Cancel
          </button>
        </form>
      ) : null}

      {/* YouTube Popover */}
      {showVideoPopover ? (
        <form
          onSubmit={insertVideoEmbed}
          className="space-y-1.5 border-b border-slate-200 bg-blue-50/50 px-4 py-2.5 text-xs"
        >
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="url"
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              placeholder="Paste YouTube URL (https://www.youtube.com/watch?v=... or youtu.be/...)"
              className="min-w-60 flex-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs outline-none focus:border-[#0A1F44]"
            />
            <button
              type="submit"
              className="rounded-md bg-[#0A1F44] px-3 py-1.5 font-bold text-white hover:bg-[#1A3A6B]"
            >
              Embed Video
            </button>
            <button
              type="button"
              onClick={() => setShowVideoPopover(false)}
              className="px-2 py-1 text-slate-600"
            >
              Cancel
            </button>
          </div>
          {videoError ? (
            <p className="text-[11px] font-medium text-rose-700">{videoError}</p>
          ) : null}
        </form>
      ) : null}

      {/* Shortcuts Drawer */}
      {showShortcuts ? (
        <div className="grid gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3 text-[11px] text-slate-600 sm:grid-cols-3">
          <span><strong>Ctrl/Cmd + B:</strong> Bold</span>
          <span><strong>Ctrl/Cmd + I:</strong> Italic</span>
          <span><strong>Ctrl/Cmd + U:</strong> Underline</span>
          <span><strong>Ctrl/Cmd + Alt + 2..6:</strong> Heading H2–H6</span>
          <span><strong>Ctrl/Cmd + Z / Shift+Z:</strong> Undo / Redo</span>
          <span><strong>Ctrl/Cmd + S:</strong> Save Draft / Changes</span>
        </div>
      ) : null}

      {/* Editor + Optional SEO Outline Split */}
      <div className={showOutline ? "grid lg:grid-cols-[1fr_270px]" : ""}>
        <div className={styles.editorContent} data-lenis-prevent>
          <EditorContent editor={editor} />
        </div>

        {showOutline ? (
          <aside
            data-lenis-prevent
            className="max-h-[clamp(360px,58vh,620px)] overflow-y-auto border-t border-slate-200 bg-slate-50/60 p-4 lg:border-l lg:border-t-0"
          >
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              SEO Heading Outline
            </h4>

            {seoOutlineWarnings.length > 0 ? (
              <div className="mt-2 space-y-1.5">
                {seoOutlineWarnings.map((w, i) => (
                  <p
                    key={i}
                    className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-[11px] leading-snug text-amber-900"
                  >
                    {w}
                  </p>
                ))}
              </div>
            ) : (
              <p className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2 text-[11px] text-emerald-800">
                Heading hierarchy looks clean (Page Title H1 → Sections H2–H6).
              </p>
            )}

            <div className="mt-3 space-y-1 text-xs">
              <div className="truncate font-semibold text-[#0A1F44]">
                <span className="mr-1.5 rounded bg-[#0A1F44] px-1 py-0.5 text-[10px] font-bold text-white">
                  H1
                </span>
                {articleTitle.trim() || "(Article Title)"}
              </div>
              {headingOutline.length === 0 ? (
                <p className="pt-2 text-[11px] text-slate-400">
                  No section headings added yet.
                </p>
              ) : (
                headingOutline.map((item, idx) => (
                  <div
                    key={`${idx}-${item.text.slice(0, 16)}`}
                    style={{ paddingLeft: `${Math.max(0, item.level - 2) * 12 + 8}px` }}
                    className="flex items-center gap-1.5 truncate py-0.5 text-[11px] text-slate-700"
                  >
                    <span className="rounded bg-slate-200 px-1 py-0.5 font-mono text-[10px] font-bold text-slate-700">
                      H{item.level}
                    </span>
                    <span className="truncate">{item.text}</span>
                  </div>
                ))
              )}
            </div>
          </aside>
        ) : null}
      </div>

      {/* Footer Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-b-xl border-t border-slate-200 bg-slate-50 px-4 py-2 text-[11px] text-slate-500">
        <div className="flex items-center gap-4">
          <span>
            <strong className="text-slate-700">{wordCount.toLocaleString()}</strong> words
          </span>
          <span>
            <strong className="text-slate-700">{charCount.toLocaleString()}</strong> characters
          </span>
          <span>~{readingMinutes} min read</span>
        </div>
        <div>
          {autosaveMessage ? (
            <span className="font-medium text-slate-600">{autosaveMessage}</span>
          ) : isContentDirty ? (
            <span className="font-semibold text-amber-700">
              Unsaved body edits
            </span>
          ) : (
            <span className="text-slate-500">In sync with saved version</span>
          )}
        </div>
      </div>

      <BlogMediaPickerModal
        isOpen={isImageModalOpen}
        purpose="content"
        onClose={() => setIsImageModalOpen(false)}
        onSelect={handleInsertPickedImage}
      />
    </div>
  );
}
