"use client";

import { useState, type ClipboardEvent, type DragEvent } from "react";
import { useToast } from "@/components/ui/toast";
import { pasteUrlOverSelection } from "@/lib/editor-keys";
import { hasFrontmatter, parseMarkdownFile } from "@/lib/frontmatter";
import { MAX_INPUT_BYTES, altFromFileName, formatBytes, imageProblem, isImageType } from "@/lib/images";
import { slugify } from "@/lib/text";
import { uploadNoteImage } from "@/lib/upload-image";
import type { useMarkdownEditing } from "./use-markdown-editing";
import type { NoteFields } from "./use-note-fields";

const MAX_IMPORT_BYTES = 1024 * 1024;

/** What can be brought into the text from outside: pasted or dropped images, a .md file, a pasted link or document. */
export function useNoteFiles({ fields, md }: { fields: NoteFields; md: ReturnType<typeof useMarkdownEditing> }) {
  const { toast } = useToast();
  const [uploading, setUploading] = useState(0);
  const { title, slug, slugTouched, content } = fields;

  async function uploadImages(files: File[]) {
    for (const file of files) {
      const problem = imageProblem(file, MAX_INPUT_BYTES);
      if (problem) {
        toast(`${file.name || "Image"}: ${problem}`, "danger");
        continue;
      }
      setUploading((n) => n + 1);
      const res = await uploadNoteImage(file);
      setUploading((n) => n - 1);
      if (!res.ok) {
        toast(res.error, "danger");
        continue;
      }
      md.insertAtCursor(`\n![${altFromFileName(file.name)}](${res.url})\n`);
      if (res.after < res.before * 0.8) toast(`Image optimized: ${formatBytes(res.before)} → ${formatBytes(res.after)}.`, "info");
    }
  }

  function applyImport(text: string) {
    const doc = parseMarkdownFile(text);
    if (doc.title) {
      fields.setTitle(doc.title);
      if (!slugTouched || !slug) fields.setSlug(doc.slug ?? slugify(doc.title, 100));
    }
    if (doc.slug && (!slugTouched || !slug)) fields.setSlug(doc.slug);
    if (doc.tags) fields.setTags(doc.tags.join(", "));
    fields.setContent(doc.body);
    toast("Markdown content imported.", "success");
  }

  async function importFile(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) {
      toast("File is too large (max 1 MB).", "danger");
      return;
    }
    if (content.trim() && !window.confirm("Replace the current content with this file?")) return;
    applyImport(await file.text());
  }

  function onPaste(e: ClipboardEvent<HTMLTextAreaElement>) {
    // Pasting a whole .md file into an empty note fills the title, tags and so on from its front matter.
    const images = Array.from(e.clipboardData.files).filter((f) => isImageType(f.type));
    if (images.length > 0) {
      e.preventDefault();
      void uploadImages(images);
      return;
    }
    const text = e.clipboardData.getData("text/plain");
    const ta = e.currentTarget;
    const linked = pasteUrlOverSelection(ta.value, ta.selectionStart, ta.selectionEnd, text);
    if (linked) {
      e.preventDefault();
      md.applyEdit(ta, linked);
      return;
    }
    if (!content.trim() && !title.trim() && text && (hasFrontmatter(text) || /^\s*#\s+\S/.test(text))) {
      e.preventDefault();
      applyImport(text);
    }
  }

  /** Images are uploaded; anything else is read as a Markdown file. */
  function onDrop(e: DragEvent<HTMLTextAreaElement>) {
    const files = Array.from(e.dataTransfer.files);
    const images = files.filter((f) => isImageType(f.type));
    if (images.length > 0) {
      e.preventDefault();
      void uploadImages(images);
    } else if (files[0]) {
      e.preventDefault();
      void importFile(files[0]);
    }
  }

  return { uploading, uploadImages, importFile, onPaste, onDrop };
}
