import { closeHistory, undo } from "@tiptap/pm/history";
import { Plugin, PluginKey, TextSelection } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";
import { correction, wordsIn } from "./words";

// Track only the end of a newly typed word. Moving the cursor, pasting and
// reopening an entry must never change an existing typo on the next space.
export const correctionKey = new PluginKey("autocorrect");
export function autocorrect() {
  let typedEnd = -1;
  let reversible = false;
  let correcting = false;

  function correct(view: EditorView, delimiter: string) {
    const { state } = view;
    const { $from, empty } = state.selection;
    if (!view.editable || view.composing || !empty || typedEnd !== $from.pos) return false;
    const word = wordsIn($from.parent).find(token => token.to === $from.parentOffset);
    if (!word) return false;
    const replacement = correction(word.word);
    if (!replacement) return false;

    const from = $from.start() + word.from;
    const tr = closeHistory(state.tr).insertText(replacement + delimiter, from, $from.pos);
    tr.setSelection(TextSelection.create(tr.doc, from + replacement.length + delimiter.length));
    correcting = true;
    view.dispatch(tr.scrollIntoView());
    correcting = false;
    reversible = true;
    return true;
  }

  return new Plugin({
    key: correctionKey,
    state: {
      init: () => null,
      apply(tr) {
        if (!tr.docChanged && !tr.selectionSet) return null;
        typedEnd = -1;
        reversible = false;
        if (!correcting && tr.docChanged && tr.selection.empty && !tr.getMeta("paste") &&
            !tr.getMeta("uiEvent") && tr.getMeta("composition") === undefined) {
          tr.steps.at(-1)?.getMap().forEach((start, end, newStart, newEnd) => {
            if (start === end && newEnd === newStart + 1 && newEnd === tr.selection.from &&
                /[a-z]/i.test(tr.doc.textBetween(newStart, newEnd))) typedEnd = newEnd;
          });
        }
        return null;
      },
    },
    props: {
      handleTextInput(view, from, to, text) {
        return from === to && from === typedEnd && /^[ \u00a0.,!?;:…)”"]$/.test(text) && correct(view, text);
      },
      handleKeyDown(view, event) {
        if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return false;
        if (event.key === "Backspace" && reversible) return undo(view.state, view.dispatch);
        if (event.key === "Enter" && correct(view, "")) {
          // Let the editor's regular Enter handling split paragraphs and lists.
          const before = view.state.doc;
          queueMicrotask(() => {
            if (!view.isDestroyed && view.state.doc !== before) reversible = true;
          });
        }
        return false;
      },
    },
  });
}
