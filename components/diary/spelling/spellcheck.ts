import type { Node } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import type { Reply, Request } from "./check.worker";
import { ignoredWords } from "./preferences";
import { wordsIn, type Word } from "./words";

export interface Menu {
  word: string;
  choices: string[];
  anchor: { left: number; bottom: number; top: number };
  choose: (replacement?: string) => void;
}

export const spellingKey = new PluginKey<DecorationSet>("spelling");

export function spellcheck(show: (menu: Menu | null) => void, failed: () => void) {
  const tokens = new WeakMap<Node, Word[]>();
  const checked = new Map<string, boolean>();
  let timer: number;
  let worker: Worker | undefined;
  let version = 0;
  let suggestion = 0;
  let pending: Word | undefined;
  let current: Word[] = [];

  function draw(view: EditorView) {
    const marks = current.filter(({ word }) => checked.get(word) && !ignoredWords.has(word.toLowerCase()))
      .map(({ from, to, word }) => Decoration.inline(from, to, { class: "misspelling" }, { word }));
    const set = DecorationSet.create(view.state.doc, marks);
    view.dispatch(view.state.tr.setMeta(spellingKey, set).setMeta("addToHistory", false));
  }

  function scan(view: EditorView) {
    if (view.composing || view.isDestroyed) return;
    const { doc, selection } = view.state;
    const missing = new Set<string>();
    current = [];
    doc.descendants((node, pos) => {
      if (!node.isTextblock) return true;
      const words = tokens.get(node) ?? wordsIn(node);
      tokens.set(node, words);
      for (const token of words) {
        const { word } = token;
        const to = pos + 1 + token.to;
        if (view.hasFocus() && selection.empty && selection.from === to &&
            !/\s|[.,!?;:]/.test(node.textBetween(token.to, Math.min(token.to + 1, node.content.size)))) continue;
        if (ignoredWords.has(word.toLowerCase())) continue;
        if (!checked.has(word)) missing.add(word);
        if (checked.get(word) !== false) current.push({ word, from: pos + 1 + token.from, to });
      }
      return false;
    });
    if (!missing.size) return draw(view);
    const words = [...missing];
    const id = version;
    if (!worker) return;
    worker.onmessage = ({ data }: MessageEvent<Reply>) => {
      if ("failed" in data) return failed();
      if ("suggestions" in data) {
        if (pending && data.id === suggestion) openMenu(view, pending, data.suggestions);
        return;
      }
      if (data.id !== version || data.id !== id) return;
      const errors = new Set(data.errors);
      for (const word of words) checked.set(word, errors.has(word));
      draw(view);
    };
    worker.postMessage({ id, words } satisfies Request);
  }

  function schedule(view: EditorView) {
    version++;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => scan(view), 300);
  }

  function openMenu(view: EditorView, token: Word, choices: string[]) {
    const { word, from, to } = token;
    show({
      word, choices, anchor: view.coordsAtPos(from),
      choose(replacement) {
        if (view.isDestroyed || !view.editable || token !== pending ||
            view.state.doc.textBetween(from, to) !== word) return;
        pending = undefined;
        show(null);
        if (replacement) {
          view.dispatch(view.state.tr.insertText(replacement, from, to));
        } else {
          ignoredWords.add(word.toLowerCase());
          schedule(view);
        }
        view.focus();
      },
    });
  }

  function suggest(view: EditorView, pos: number) {
    const mark = spellingKey.getState(view.state)?.find(pos, pos)[0];
    if (!mark || !worker || !view.editable) return false;
    pending = { word: mark.spec.word, from: mark.from, to: mark.to };
    worker.postMessage({ id: ++suggestion, suggest: pending.word } satisfies Request);
    return true;
  }

  return new Plugin<DecorationSet>({
    key: spellingKey,
    state: {
      init: () => DecorationSet.empty,
      apply(tr, set) {
        return tr.getMeta(spellingKey) ?? set.map(tr.mapping, tr.doc);
      },
    },
    props: {
      decorations: state => spellingKey.getState(state),
      handleClick(view, pos, event) {
        return event.target instanceof Element && !!event.target.closest(".misspelling") && suggest(view, pos);
      },
      handleKeyDown(view, event) {
        return event.altKey && event.key === "ArrowDown" && suggest(view, view.state.selection.from);
      },
      handleDOMEvents: {
        blur(view) { schedule(view); },
        compositionend(view) { schedule(view); },
      },
    },
    view(view) {
      try {
        worker = new Worker(new URL("./check.worker.ts", import.meta.url), { type: "module" });
        worker.onerror = failed;
        worker.onmessage = ({ data }: MessageEvent<Reply>) => { if ("failed" in data) failed(); };
        schedule(view);
      } catch {
        failed();
      }
      return {
        update(view, prev) {
          if (prev.doc !== view.state.doc || !prev.selection.eq(view.state.selection)) {
            if (pending) {
              pending = undefined;
              show(null);
            }
            schedule(view);
          }
        },
        destroy() {
          window.clearTimeout(timer);
          worker?.terminate();
        },
      };
    },
  });
}
