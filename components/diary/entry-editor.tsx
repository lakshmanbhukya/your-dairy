"use client";

import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { useRouter } from "next/navigation";
import { EditorContent, useEditor, useEditorState, type JSONContent } from "@tiptap/react";
import { Bold, Code, Ellipsis, Eraser, Italic, Link, List, ListOrdered, Minus, Quote, Redo2, Strikethrough, Trash2, Underline, Undo2 } from "lucide-react";
import { saveEntry, deleteEntry } from "@/app/actions/entries";
import { diaryExtensions } from "./editor-extensions";
import { createAutosave, type SaveStatus } from "@/lib/autosave";
import { validLink } from "@/lib/entry-validation";

export interface OpenEntry {
  id: string;
  title: string;
  entry_date: string;
  content: JSONContent;
  revision: number;
}

export interface EntryEditorHandle { flush: () => Promise<boolean> }

interface Draft { title: string; date: string; content: JSONContent }
const pendingDrafts = new Map<string, { draft: Draft; revision: number }>();
export const hasPendingDrafts = () => pendingDrafts.size > 0;

interface EntryEditorProps {
  entry: OpenEntry;
  navigationPending: boolean;
  onDeleted: () => void;
  ref: Ref<EntryEditorHandle>;
}

export function EntryEditor({ entry, navigationPending, onDeleted, ref }: EntryEditorProps) {
  const router = useRouter();
  const [recovered] = useState(() => pendingDrafts.get(entry.id));
  const [title, setTitle] = useState(recovered?.draft.title ?? entry.title);
  const [date, setDate] = useState(recovered?.draft.date ?? entry.entry_date);
  const [status, setStatus] = useState<SaveStatus>({ kind: "saved" });
  const [deleting, setDeleting] = useState(false);
  const [actionError, setActionError] = useState("");
  const [link, setLink] = useState("");
  const [linkError, setLinkError] = useState(false);
  const [formatOpen, setFormatOpen] = useState(false);
  const [navigationBlocked, setNavigationBlocked] = useState(false);
  const formatButton = useRef<HTMLButtonElement>(null);
  const draft = useRef<Draft>({ title, date, content: recovered?.draft.content ?? entry.content });
  const [autosave] = useState(() => createAutosave<Draft>(
    recovered?.revision ?? entry.revision,
    // ProseMirror's attribute objects can have null prototypes, which Server Actions cannot serialize.
    (next, revision) => saveEntry({
      ...next, content: structuredClone(next.content), id: entry.id, revision,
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
  const linkDialog = useRef<HTMLDialogElement>(null);
  const reloadDialog = useRef<HTMLDialogElement>(null);
  const entryMenu = useRef<HTMLDetailsElement>(null);

  function stage(updates: Partial<Draft>) {
    draft.current = { ...draft.current, ...updates };
    pendingDrafts.set(entry.id, { draft: draft.current, revision: autosave.revision() });
    autosave.stage(draft.current);
  }

  const editor = useEditor({
    extensions: diaryExtensions,
    content: recovered?.draft.content ?? entry.content,
    immediatelyRender: false,
    editorProps: { attributes: {
      "aria-label": "Diary content", role: "textbox", "aria-multiline": "true", class: "diary-prose",
    } },
    onUpdate: ({ editor }) => stage({ content: editor.getJSON() }),
  });
  const editorState = useEditorState({
    editor,
    // The editor is available before its first transaction updates the hook's snapshot.
    selector: () => ({
      words: editor?.getText().trim().split(/\s+/).filter(Boolean).length ?? 0,
      bold: editor?.isActive("bold"), italic: editor?.isActive("italic"),
      underline: editor?.isActive("underline"), strike: editor?.isActive("strike"),
      heading: editor?.isActive("heading") ? Number(editor.getAttributes("heading").level) : 0,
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
  }), [autosave]);
  useEffect(() => {
    if (recovered) autosave.stage(recovered.draft);
  }, [autosave, recovered]);

  const savedRevision = status.kind === "saved" ? autosave.revision() : null;
  useEffect(() => {
    if (savedRevision !== null && savedRevision !== entry.revision) router.refresh();
  }, [savedRevision, entry.revision, router]);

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

  const locked = deleting || navigationPending;
  // Changing editability must not stage an autosave or advance the entry revision.
  useEffect(() => { editor?.setEditable(!locked, false); }, [editor, locked]);

  async function remove() {
    setDeleting(true);
    setActionError("");
    try {
      if (autosave.dirty() && !(await autosave.flush())) {
        setActionError("Resolve the unsaved changes before deleting this entry.");
        return;
      }
      const result = await deleteEntry(entry.id, autosave.revision());
      if (result.error) setActionError(result.error);
      else onDeleted();
    } catch {
      setActionError("Deletion could not be confirmed. Reload to verify.");
    } finally {
      setDeleting(false);
      dialog.current?.close();
    }
  }

  function downloadDraft() {
    const blob = new Blob([JSON.stringify({ version: 1, ...draft.current }, null, 2)], { type: "application/json" });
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
              <Tool label="Clear formatting" icon={Eraser} run={() => editor?.chain().focus().unsetAllMarks().clearNodes().run()} />
            </div>
          </div>
        </fieldset>
        <details className="editor-entry-menu" ref={entryMenu} onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
        }} onKeyDown={(event) => {
          if (event.key === "Escape" && event.currentTarget.open) {
            event.preventDefault();
            event.currentTarget.open = false;
            event.currentTarget.querySelector("summary")?.focus();
          }
        }}>
          <summary title="Entry menu">
            <Ellipsis size={20} aria-hidden="true" /><span className="sr-only">Entry menu</span>
          </summary>
          <div>
            <button type="button" disabled={locked} onClick={() => {
              if (entryMenu.current) {
                entryMenu.current.open = false;
                entryMenu.current.querySelector("summary")?.focus();
              }
              dialog.current?.showModal();
            }}><Trash2 size={16} aria-hidden="true" /> Delete entry</button>
          </div>
        </details>
      </div>
      <div className="editor-paper">
        <div className="editor-page">
          <input id="diary-entry-title" className="entry-title" aria-label="Entry title" placeholder="Untitled entry"
            value={title} maxLength={200} disabled={locked} onChange={(event) => {
              setTitle(event.target.value);
              stage({ title: event.target.value });
            }} />
          <input className="entry-date" aria-label="Diary date" type="date" value={date}
            disabled={locked} onChange={(event) => {
              setDate(event.target.value);
              stage({ date: event.target.value });
            }} />
          <EditorContent editor={editor} className="entry-content" />
        </div>
      </div>
      <footer className="editor-footer" data-recovery={needsRecovery}>
        <span className="editor-footer-word-count">{editorState?.words ?? 0} words</span>
        <div className="editor-save-status">
          <span role="status">{statusText}</span>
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
      <dialog ref={dialog} className="workspace-dialog" aria-labelledby="delete-title">
        <h2 id="delete-title">Delete this entry?</h2>
        <p>This permanently removes the entry from your diary.</p>
        <form method="dialog">
          <button className="workspace-button" value="cancel" autoFocus>Cancel</button>
          <button type="button" className="workspace-button destructive" disabled={deleting}
            onClick={() => void remove()}>Delete entry</button>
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

function Tool({ label, icon: Icon, pressed, disabled, run }: {
  label: string; icon: typeof Bold; pressed?: boolean; disabled?: boolean; run: () => void;
}) {
  return <button type="button" aria-label={label} title={label} aria-pressed={pressed}
    disabled={disabled} onClick={run}><Icon size={17} aria-hidden="true" /></button>;
}
