import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Editor } from "@tiptap/core";
import { autocorrect, correctionKey } from "./autocorrect";
import { enabled } from "./preferences";
import { spellcheck, spellingKey, type Menu } from "./spellcheck";

export function WritingAssistance({ editor }: { editor: Editor | null }) {
  const [menu, show] = useState<Menu | null>(null);
  const [failed, setFailed] = useState(false);
  const popup = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!editor || editor.isDestroyed || !enabled("autocorrect")) return;
    const plugin = autocorrect();
    editor.registerPlugin(plugin, (first, others) => [first, ...others]);
    return () => { editor.unregisterPlugin(correctionKey); };
  }, [editor]);

  useEffect(() => {
    if (!editor || editor.isDestroyed || failed || !enabled("spellcheck")) return;
    editor.registerPlugin(spellcheck(show, () => setFailed(true)));
    return () => { editor.unregisterPlugin(spellingKey); };
  }, [editor, failed]);

  useEffect(() => {
    const element = popup.current;
    if (!element || !menu) return;
    const { top, bottom, left } = menu.anchor;
    element.style.left = Math.max(8, Math.min(left, innerWidth - element.offsetWidth - 8)) + "px";
    element.style.top = (bottom + element.offsetHeight + 12 < innerHeight ? bottom + 6 :
      Math.max(8, top - element.offsetHeight - 6)) + "px";
    element.querySelector("button")?.focus({ preventScroll: true });
    function dismiss(event: Event) {
      if (event.target instanceof Node && !element?.contains(event.target)) show(null);
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("scroll", dismiss, true);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("scroll", dismiss, true);
    };
  }, [menu]);

  if (failed) return <button type="button" className="workspace-button spelling-retry"
    onClick={() => setFailed(false)}>Spellcheck unavailable · Retry</button>;
  if (!menu) return null;
  return createPortal(
    <div ref={popup} className="spelling-menu" role="group" aria-label={"Spelling for " + menu.word}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) show(null); }}
      onKeyDown={event => {
        if (event.key === "Escape") {
          show(null);
          editor?.view.focus();
        } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          const items = Array.from(event.currentTarget.querySelectorAll("button"));
          const index = items.indexOf(event.target as HTMLButtonElement);
          items[(index + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length].focus();
        }
      }}>
      {!menu.choices.length && <span>No suggestions</span>}
      {menu.choices.map(option => <button type="button" key={option}
        onClick={() => menu.choose(option)}>{option}</button>)}
      <button type="button" onClick={() => menu.choose()}>Ignore for session</button>
    </div>, document.body);
}
