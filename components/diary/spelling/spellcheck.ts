import type { Node } from "@tiptap/pm/model";
import { Plugin, PluginKey, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import type { Reply, Request } from "./check.worker";
import { ignoredWords } from "./preferences";
import { checkedWords, rankedChoices, type CheckedWord } from "./context";

export interface Menu {
  word: string;
  choices: string[];
  anchor: { left: number; bottom: number; top: number };
  choose: (replacement?: string) => void;
}

export const spellingKey = new PluginKey<DecorationSet>("spelling");

let dictionaryWorker: Worker | undefined;
let requestId = 0;

function acquireWorker() {
  if (dictionaryWorker) return dictionaryWorker;
  const worker = new Worker(new URL("./check.worker.ts", import.meta.url), { type: "module" });
  function reset() {
    if (dictionaryWorker === worker) dictionaryWorker = undefined;
    worker.terminate();
  }
  worker.addEventListener("error", reset);
  worker.addEventListener("message", ({ data }: MessageEvent<Reply>) => {
    if ("failed" in data) reset();
  });
  dictionaryWorker = worker;
  return worker;
}

export function spellcheck(show: (menu: Menu | null) => void, failed: () => void) {
  const tokens = new WeakMap<Node, CheckedWord[]>();
  const checked = new Map<string, boolean>();
  let timer: number;
  let worker: Worker | undefined;
  let version = 0;
  let suggestion = 0;
  let pending: CheckedWord | undefined;
  let current: CheckedWord[] = [];
  let scanRequest: { id: number; version: number; words: string[] } | undefined;

  function blockWords(node: Node) {
    const words = tokens.get(node) ?? checkedWords(node);
    tokens.set(node, words);
    return words;
  }

  function unfinishedWord(state: EditorState) {
    const { selection } = state;
    if (!selection.empty || !selection.$from.parent.isTextblock) return false;
    const { parent, parentOffset } = selection.$from;
    return blockWords(parent).some(token => token.to === parentOffset) &&
      !/\s|[.,!?;:]/.test(parent.textBetween(parentOffset, Math.min(parentOffset + 1, parent.content.size)));
  }

  function draw(view: EditorView) {
    const marks = current.filter(({ word, hints }) => (hints || checked.get(word)) && !ignoredWords.has(word.toLowerCase()))
      .map(({ from, to, word, hints }) => Decoration.inline(from, to, { class: "misspelling" }, { word, hints }));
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
      const words = blockWords(node);
      for (const token of words) {
        const { word } = token;
        const to = pos + 1 + token.to;
        if (view.hasFocus() && selection.empty && selection.from === to &&
            !/\s|[.,!?;:]/.test(node.textBetween(token.to, Math.min(token.to + 1, node.content.size)))) continue;
        if (ignoredWords.has(word.toLowerCase())) continue;
        if (!checked.has(word)) missing.add(word);
        if (token.hints || checked.get(word) !== false) current.push({ ...token, from: pos + 1 + token.from, to });
      }
      return false;
    });
    if (!missing.size) return draw(view);
    const words = [...missing];
    if (!worker) return;
    const id = ++requestId;
    scanRequest = { id, version, words };
    worker.postMessage({ id, words } satisfies Request);
  }

  function schedule(view: EditorView) {
    version++;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => scan(view), 300);
  }

  function openMenu(view: EditorView, token: CheckedWord, suggestions: string[]) {
    const { word, from, to } = token;
    show({
      word, choices: rankedChoices(token, suggestions), anchor: view.coordsAtPos(from),
      choose(replacement) {
        if (view.isDestroyed || !view.editable || token !== pending ||
            view.state.doc.textBetween(from, to) !== word) return;
        pending = undefined;
        show(null);
        if (replacement) {
          // A replacement can inherit the old underline until the next scan.
          // Drop it immediately so a second click targets the next occurrence.
          const set = spellingKey.getState(view.state) ?? DecorationSet.empty;
          const remaining = set.remove(set.find(from, to));
          const tr = view.state.tr.insertText(replacement, from, to);
          view.dispatch(tr.setMeta(spellingKey, remaining.map(tr.mapping, tr.doc)));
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
    if (!mark || !worker || !view.editable ||
        view.state.doc.textBetween(mark.from, mark.to) !== mark.spec.word) return false;
    pending = { word: mark.spec.word, hints: mark.spec.hints, from: mark.from, to: mark.to };
    suggestion = ++requestId;
    worker.postMessage({ id: suggestion, suggest: pending.word } satisfies Request);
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
        focus(view) { schedule(view); },
        compositionend(view) { schedule(view); },
      },
    },
    view(view) {
      function receive({ data }: MessageEvent<Reply>) {
        if ("failed" in data) return failed();
        if ("suggestions" in data) {
          if (pending && data.id === suggestion) openMenu(view, pending, data.suggestions);
          return;
        }
        if (!scanRequest || data.id !== scanRequest.id || scanRequest.version !== version) return;
        const errors = new Set(data.errors);
        for (const word of scanRequest.words) checked.set(word, errors.has(word));
        draw(view);
      }
      try {
        worker = acquireWorker();
        worker.addEventListener("error", failed);
        worker.addEventListener("message", receive);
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
            if (prev.doc !== view.state.doc || unfinishedWord(prev) || unfinishedWord(view.state)) {
              schedule(view);
            }
          }
        },
        destroy() {
          window.clearTimeout(timer);
          worker?.removeEventListener("error", failed);
          worker?.removeEventListener("message", receive);
        },
      };
    },
  });
}
