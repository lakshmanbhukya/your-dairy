"use client";

import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { EditorContent, useEditor, useEditorState, type JSONContent } from "@tiptap/react";
import { TextSelection } from "@tiptap/pm/state";
import { Node } from "@tiptap/pm/model";
import { AlignCenter, AlignJustify, AlignLeft, AlignRight, Bold, CircleAlert, CircleCheck, Clock3, Code, Eraser, Italic, Link, List, ListOrdered, Minus, Pencil, Quote, Redo2, Strikethrough, Trash2, Underline, Undo2 } from "lucide-react";
import { saveEntry, moveEntryToTrash } from "@/app/actions/entries";
import { diaryExtensions, textAlignments } from "./editor-extensions";
import { QuickAppearance } from "./quick-appearance";
import { WritingAssistance } from "./spelling/writing-assistance";
import { createAutosave, type SaveStatus } from "@/lib/autosave";
import { validLink } from "@/lib/entry-fields";
import { wallpaperStyle, wallpaperUrl, type Wallpaper } from "@/lib/wallpaper";
import { pendingDrafts, type Draft } from "./pending-drafts";

const alignmentTools = {
  left: { label: "Align left", icon: AlignLeft },
  center: { label: "Align center", icon: AlignCenter },
  right: { label: "Align right", icon: AlignRight },
  justify: { label: "Justify", icon: AlignJustify },
};

export interface OpenEntry {
  id: string;
  title: string;
  entry_date: string;
  content: JSONContent;
  revision: number;
}

export interface EntryEditorHandle {
  flush: () => Promise<boolean>;
  rename: () => void;
  confirmTrash: () => void;
}

const entryDateFormatter = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" });
const wordCounts = new WeakMap<Node, number>();

function contentJSON(content: Draft["content"]): JSONContent {
  return content instanceof Node ? content.toJSON() : content;
}

interface EntryEditorProps {
  entry: OpenEntry;
  wallpaper: Wallpaper;
  navigationPending: boolean;
  onReady: () => void;
  onTrashed: (entry: { id: string; revision: number }) => void;
  ref: Ref<EntryEditorHandle>;
}

export function EntryEditor({ entry, wallpaper, navigationPending, onReady, onTrashed, ref }: EntryEditorProps) {
  const [recovered] = useState(() => pendingDrafts.get(entry.id));
  const [title, setTitle] = useState(recovered?.draft.title ?? entry.title);
  const [status, setStatus] = useState<SaveStatus>({ kind: "saved" });
  const [deleting, setDeleting] = useState(false);
  const [actionError, setActionError] = useState("");
  const [link, setLink] = useState("");
  const [linkError, setLinkError] = useState(false);
  const [formatOpen, setFormatOpen] = useState(false);
  const [navigationBlocked, setNavigationBlocked] = useState(false);
  const [preview, setPreview] = useState<Wallpaper>();
  const [applied, setApplied] = useState<{ before: Wallpaper; after: Wallpaper }>();
  const appearance = preview ?? (applied?.before === wallpaper ? applied.after : wallpaper);
  const wallpaperImage = wallpaperUrl(appearance);
  const paperStyle = wallpaperStyle(appearance);
  const formatButton = useRef<HTMLButtonElement>(null);
  const draft = useRef<Draft>({ title, content: recovered?.draft.content ?? entry.content });
  const [autosave] = useState(() => createAutosave<Draft>(
    recovered?.revision ?? entry.revision,
    // ProseMirror's attribute objects can have null prototypes, which Server Actions cannot serialize.
    (next, revision) => saveEntry({
      ...next, content: structuredClone(contentJSON(next.content)), id: entry.id, revision,
    }).then((result) => {
      if ("revision" in result && typeof result.revision === "number") {
        const pending = pendingDrafts.get(entry.id);
        if (pending?.draft === next) pendingDrafts.delete(entry.id);
        else if (pending?.revision === revision) pending.revision = result.revision;
        return { revision: result.revision };
      }
      if (result.conflict) return { conflict: true };
      return { error: result.error ?? "The entry could not be saved." };
    }),
    (nextStatus) => {
      setStatus(nextStatus);
      if (nextStatus.kind === "saved") setNavigationBlocked(false);
    },
  ));
  const dialog = useRef<HTMLDialogElement>(null);
  const appearanceDialog = useRef<HTMLDialogElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const lastWallpaper = useRef(wallpaperImage);
  const linkDialog = useRef<HTMLDialogElement>(null);
  const reloadDialog = useRef<HTMLDialogElement>(null);
  const titleField = useRef<HTMLTextAreaElement>(null);
  const lastWritingField = useRef<HTMLElement>(null);
  const locked = deleting || navigationPending;

  function stage(updates: Partial<Draft>) {
    draft.current = { ...draft.current, ...updates };
    pendingDrafts.set(entry.id, { draft: draft.current, revision: autosave.revision() });
    autosave.stage(draft.current);
  }

  const editor = useEditor({
    extensions: diaryExtensions,
    immediatelyRender: false,
    editorProps: { attributes: {
      "aria-label": "Diary content", "aria-placeholder": "Start writing…",
      role: "textbox", "aria-multiline": "true", class: "diary-prose",
      spellcheck: "false", autocorrect: "off", "aria-keyshortcuts": "Alt+ArrowDown",
    } },
    onBeforeCreate: ({ editor }) => editor.setOptions({ content: contentJSON(draft.current.content) }),
    onUpdate: ({ editor }) => stage({ content: editor.state.doc }),
    // Rebuild the schema and commands if Fast Refresh changes the extensions.
  }, [diaryExtensions]);
  const editorState = useEditorState({
    editor,
    // The editor is available before its first transaction updates the hook's snapshot.
    selector: () => ({
      empty: editor?.isEmpty,
      words: editor ? countWords(editor.state.doc, () => editor.getText()) : 0,
      bold: editor?.isActive("bold"), italic: editor?.isActive("italic"),
      underline: editor?.isActive("underline"), strike: editor?.isActive("strike"),
      heading: editor?.isActive("heading") ? Number(editor.getAttributes("heading").level) : 0,
      alignment: editor && textAlignments.find((textAlign) => editor.isActive({ textAlign })),
      bullet: editor?.isActive("bulletList"), ordered: editor?.isActive("orderedList"),
      quote: editor?.isActive("blockquote"), code: editor?.isActive("code"),
      link: editor?.isActive("link"),
      undo: editor?.can().undo(), redo: editor?.can().redo(),
    }),
  });

  useImperativeHandle(ref, () => ({
    async flush() {
      const saved = !autosave.dirty() || await autosave.flush();
      setNavigationBlocked(!saved);
      return saved;
    },
    rename() {
      if (locked) return;
      titleField.current?.focus();
      titleField.current?.select();
    },
    confirmTrash() {
      if (!locked) dialog.current?.showModal();
    },
  }), [autosave, locked]);
  useEffect(() => {
    if (recovered) autosave.stage(recovered.draft);
  }, [autosave, recovered]);
  useEffect(() => {
    if (editor && !locked) onReady();
  }, [editor, locked, onReady]);

  useEffect(() => {
    if (lastWallpaper.current === wallpaperImage) return;
    lastWallpaper.current = wallpaperImage;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const animation = paper.current?.animate({ "--wallpaper-fade": ["1", "0"] }, 180);
    return () => animation?.cancel();
  }, [wallpaperImage]);

  useEffect(() => {
    function keyboardSave(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "s") {
        event.preventDefault();
        if (!event.repeat && autosave.dirty()) void autosave.flush();
      }
    }
    window.addEventListener("keydown", keyboardSave);
    return () => {
      window.removeEventListener("keydown", keyboardSave);
      autosave.dispose();
    };
  }, [autosave]);

  // Changing editability must not stage an autosave or advance the entry revision.
  useEffect(() => { editor?.setEditable(!locked, false); }, [editor, locked]);

  async function remove() {
    setDeleting(true);
    setActionError("");
    try {
      if (autosave.dirty() && !(await autosave.flush())) {
        setActionError("Resolve the unsaved changes before moving this entry to Trash.");
        return;
      }
      const result = await moveEntryToTrash(entry.id, autosave.revision());
      if (result.error) setActionError(result.error);
      else if (result.entry) onTrashed(result.entry);
    } catch {
      setActionError("The move to Trash could not be confirmed. Reload to verify.");
    } finally {
      setDeleting(false);
      dialog.current?.close();
    }
  }

  function downloadDraft() {
    const blob = new Blob([JSON.stringify({ version: 1, ...draft.current, content: contentJSON(draft.current.content), date: entry.entry_date }, null, 2)], { type: "application/json" });
    const href = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = href;
    link.download = "diary-draft.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  }

  const statusText = status.kind === "error" ? status.message : {
    saved: "All changes saved", dirty: "Unsaved changes", saving: "Saving…", conflict: "The saved version changed while you were editing.",
  }[status.kind];
  const needsRecovery = status.kind === "error" || status.kind === "conflict";
  const slideToSaved = status.kind === "saved" && autosave.draft() !== undefined;
  const StatusIcon = needsRecovery ? CircleAlert : status.kind === "saved" ? CircleCheck : Clock3;
  const words = editorState?.words ?? 0;

  return (
    <article className="diary-editor" aria-label="Writing workspace">
      <div className="editor-toolbar">
        <fieldset className="editor-formatting" aria-label="Text formatting" disabled={locked || !editor}
          onKeyDown={(event) => {
            if (event.key !== "Escape" || !formatOpen || !formatButton.current?.getClientRects().length) return;
            event.preventDefault();
            setFormatOpen(false);
            formatButton.current.focus();
          }}>
          <div className="editor-tool-group" role="group" aria-label="Basic formatting">
            <Tool label="Bold" icon={Bold} pressed={editorState?.bold} run={() => editor?.chain().focus().toggleBold().run()} />
            <Tool label="Italic" icon={Italic} pressed={editorState?.italic} run={() => editor?.chain().focus().toggleItalic().run()} />
            <Tool label="Undo" icon={Undo2} disabled={!editorState?.undo} run={() => editor?.chain().focus().undo().run()} />
          </div>
          <button ref={formatButton} type="button" className="workspace-button editor-format-toggle"
            aria-expanded={formatOpen} aria-controls="entry-format-options" onClick={() => setFormatOpen(!formatOpen)}>
            Format
          </button>
          <div id="entry-format-options" className="editor-format-options" data-expanded={formatOpen}>
            <select aria-label="Paragraph style" value={editorState?.heading ?? 0} onChange={(event) => {
              const level = Number(event.target.value) as 0 | 1 | 2 | 3 | 4 | 5 | 6;
              const commands = editor?.chain().focus();
              if (level) commands?.setHeading({ level }).run();
              else commands?.setParagraph().run();
            }}>
              <option value={0}>Paragraph</option>
              {[1, 2, 3, 4, 5, 6].map((level) => <option key={level} value={level}>Heading {level}</option>)}
            </select>
            <div className="editor-tool-group" role="group" aria-label="Text alignment">
              {textAlignments.map((alignment) => (
                <Tool key={alignment} {...alignmentTools[alignment]} pressed={editorState?.alignment === alignment}
                  run={() => editor?.chain().focus().setTextAlign?.(alignment).run()} />
              ))}
            </div>
            <div className="editor-tool-group" role="group" aria-label="Inline formatting">
              <Tool label="Underline" icon={Underline} pressed={editorState?.underline} run={() => editor?.chain().focus().toggleUnderline().run()} />
              <Tool label="Strikethrough" icon={Strikethrough} pressed={editorState?.strike} run={() => editor?.chain().focus().toggleStrike().run()} />
              <Tool label="Inline code" icon={Code} pressed={editorState?.code} run={() => editor?.chain().focus().toggleCode().run()} />
              <Tool label="Link" icon={Link} pressed={editorState?.link} run={() => {
                setLink(editor?.getAttributes("link").href ?? "");
                setLinkError(false);
                linkDialog.current?.showModal();
              }} />
            </div>
            <div className="editor-tool-group" role="group" aria-label="Lists and blocks">
              <Tool label="Bulleted list" icon={List} pressed={editorState?.bullet} run={() => editor?.chain().focus().toggleBulletList().run()} />
              <Tool label="Numbered list" icon={ListOrdered} pressed={editorState?.ordered} run={() => editor?.chain().focus().toggleOrderedList().run()} />
              <Tool label="Quote" icon={Quote} pressed={editorState?.quote} run={() => editor?.chain().focus().toggleBlockquote().run()} />
              <Tool label="Insert divider" icon={Minus} run={() => editor?.chain().focus().setHorizontalRule().run()} />
            </div>
            <div className="editor-tool-group" role="group" aria-label="Editing">
              <Tool label="Redo" icon={Redo2} disabled={!editorState?.redo} run={() => editor?.chain().focus().redo().run()} />
              <Tool label="Clear formatting" icon={Eraser} run={() => {
                if (!editor) return;
                const commands = editor.chain().focus();
                const { empty, $from } = editor.state.selection;
                const hasCaret = empty && $from.parent.isTextblock;
                if (hasCaret) {
                  commands.setTextSelection({ from: $from.start(), to: $from.end() });
                }
                commands.unsetAllMarks({ ignoreClearable: true });
                commands.unsetTextAlign?.();
                commands.clearNodes();
                if (hasCaret) {
                  commands.command(({ tr }) => {
                    tr.setSelection(TextSelection.near(tr.doc.resolve(tr.mapping.map($from.pos))));
                    return true;
                  });
                }
                commands.run();
              }} />
            </div>
          </div>
        </fieldset>
        <button type="button" className="editor-appearance" title="Notebook appearance"
          aria-label="Notebook appearance" disabled={locked} onClick={() => appearanceDialog.current?.showModal()}>
          <Pencil size={17} aria-hidden="true" />
        </button>
        <button type="button" className="editor-appearance" title="Move to Trash" aria-label="Move to Trash"
          disabled={locked} onClick={() => dialog.current?.showModal()}>
          <Trash2 size={17} aria-hidden="true" />
        </button>
      </div>
      <div ref={paper} className="editor-paper paper-texture" data-paper-texture={appearance.texture}
        data-wallpaper={Boolean(wallpaperImage)} data-wallpaper-source={appearance.source} style={{
          ...paperStyle,
          backgroundImage: `linear-gradient(var(--paper-fade-color), var(--paper-fade-color))${paperStyle.backgroundImage ? `, ${paperStyle.backgroundImage}` : ""}`,
          backgroundSize: `100% 100%${paperStyle.backgroundSize ? `, ${paperStyle.backgroundSize}` : ""}`,
          backgroundPosition: wallpaperImage ? `center, center, var(--wallpaper-x, center) ${appearance.position}` : "center",
        }}>
        <div className="editor-page" onFocus={(event) => { lastWritingField.current = event.target; }}>
          <textarea ref={titleField} id="diary-entry-title" className="entry-title" aria-label="Entry title" placeholder="Untitled entry"
            rows={1} value={title} maxLength={200} disabled={locked || !editor}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                event.preventDefault();
                editor?.commands.focus("start");
              }
            }}
            onChange={(event) => {
              const nextTitle = event.target.value.replace(/\n/g, " ");
              setTitle(nextTitle);
              stage({ title: nextTitle });
            }} />
          <time className="entry-date" dateTime={entry.entry_date}>
            {entryDateFormatter.format(new Date(entry.entry_date))}
          </time>
          <div className="entry-body">
            {editorState?.empty && <span className="entry-placeholder" aria-hidden="true">Start writing…</span>}
            <EditorContent editor={editor} className="entry-content" />
            <WritingAssistance editor={editor} />
          </div>
        </div>
      </div>
      <footer className="editor-footer" data-recovery={needsRecovery}>
        <span className="editor-footer-word-count">{words} {words === 1 ? "word" : "words"}</span>
        <div className="editor-save-status" data-status={status.kind} data-slide={slideToSaved || undefined}>
          <span role="status"><StatusIcon size={15} aria-hidden="true" />{statusText}</span>
          {slideToSaved && <span className="editor-save-status-outgoing" aria-hidden="true"><Clock3 size={15} />Saving…</span>}
          {needsRecovery && navigationBlocked &&
            <p role="alert">Resolve the unsaved changes before leaving this entry.</p>}
        </div>
        <div className="editor-save-actions">
          {(status.kind === "dirty" || status.kind === "error") && <button type="button" onClick={() => void autosave.flush()}
            disabled={locked}
            aria-keyshortcuts="Control+S Meta+S">{status.kind === "error" ? "Retry" : "Save now"}</button>}
          {needsRecovery &&
            <button type="button" onClick={downloadDraft}>Download draft</button>}
          {status.kind === "conflict" &&
            <button type="button" onClick={() => reloadDialog.current?.showModal()}>Reload saved version</button>}
        </div>
      </footer>
      {actionError && <p role="alert" className="workspace-message">{actionError}</p>}
      <QuickAppearance dialog={appearanceDialog} draft={appearance} onPreview={setPreview}
        onApplied={(next) => setApplied({ before: wallpaper, after: next })}
        onClose={() => {
          setPreview(undefined);
          if (lastWritingField.current && lastWritingField.current !== editor?.view.dom) {
            lastWritingField.current.focus({ preventScroll: true });
          } else editor?.commands.focus(undefined, { scrollIntoView: false });
        }} />
      <dialog ref={linkDialog} className="workspace-dialog" aria-labelledby="link-title">
        <h2 id="link-title">Entry link</h2>
        <form onSubmit={(event) => {
          event.preventDefault();
          const href = link.trim();
          if (href && !validLink(href)) {
            setLinkError(true);
            return;
          }
          linkDialog.current?.close();
          const selection = editor?.chain().focus().extendMarkRange("link");
          if (href) {
            if (editor?.state.selection.empty && !editor.isActive("link")) {
              selection?.insertContent({ type: "text", text: href, marks: [{ type: "link", attrs: { href } }] }).run();
            } else {
              selection?.setLink({ href }).run();
            }
          } else selection?.unsetLink().run();
        }}>
          <label className="link-field">Address
            <input type="text" autoFocus value={link} onChange={(event) => setLink(event.target.value)} />
          </label>
          {linkError && <p role="alert">Use an address beginning with https:, http:, or mailto:.</p>}
          <button className="workspace-button" type="button" onClick={() => linkDialog.current?.close()}>Cancel</button>
          <button className="workspace-button primary" type="submit">{link.trim() ? "Apply link" : "Remove link"}</button>
        </form>
      </dialog>
      <dialog ref={dialog} className="workspace-dialog" aria-labelledby="delete-title"
        onCancel={(event) => { if (deleting) event.preventDefault(); }}>
        <h2 id="delete-title">Move this entry to Trash?</h2>
        <p>You can restore it from Trash.</p>
        <form method="dialog">
          <button className="workspace-button" value="cancel" disabled={deleting} autoFocus>Cancel</button>
          <button type="button" className="workspace-button destructive" disabled={deleting}
            onClick={() => void remove()}>Move to Trash</button>
        </form>
      </dialog>
      <dialog ref={reloadDialog} className="workspace-dialog" aria-labelledby="reload-title">
        <h2 id="reload-title">Reload the saved version?</h2>
        <p>Download a copy of your draft before discarding it and reloading.</p>
        <form method="dialog">
          <button className="workspace-button" autoFocus>Cancel</button>
          <button className="workspace-button" type="button" onClick={downloadDraft}>Download draft</button>
          <button className="workspace-button destructive" type="button" onClick={() => {
            pendingDrafts.delete(entry.id);
            window.location.reload();
          }}>Discard draft and reload</button>
        </form>
      </dialog>
    </article>
  );
}

function countWords(doc: Node, getText: () => string) {
  const cached = wordCounts.get(doc);
  if (cached !== undefined) return cached;
  const words = getText().trim().split(/\s+/).filter(Boolean).length;
  wordCounts.set(doc, words);
  return words;
}

function Tool({ label, icon: Icon, pressed, disabled, run }: {
  label: string; icon: typeof Bold; pressed?: boolean; disabled?: boolean; run: () => void;
}) {
  return <button type="button" aria-label={label} title={label} aria-pressed={pressed}
    disabled={disabled} onClick={run}><Icon size={17} aria-hidden="true" /></button>;
}
