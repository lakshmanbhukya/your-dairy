import type { Node } from "@tiptap/pm/model";
import { correction, wordsIn, type Word } from "./words";

export type CheckedWord = Word & { hints?: string[] };

// Only suggest alternatives for valid words in specific phrases. Never use these
// rules for automatic edits. Each occurrence has its own surrounding text.
const rules = new Map<string, (before: string, after: string) => string[]>([
  ["haved", (before, after) => {
    if (/\b(yesterday|last (night|week|month|year)|earlier)\b/.test(before + " " + after) ||
        /\b(before|ago)\b/.test(after)) return ["had", "have"];
    if (/\b(he|she|it) $/.test(before)) return ["has", "had", "have"];
    if (/^(breakfast|lunch|dinner|a great time|a good day)\b/.test(after)) return ["had", "have"];
    return ["have", "had"];
  }],
  ["dairy", (before, after) =>
    (/\bdear $/.test(before) || /\b(write|wrote|writing|written) in (my|a|the) $/.test(before) ||
      /^(entry|entries)\b/.test(after)) && !/^(farm|farmer|milk|products?|cows?|industry)\b/.test(after)
      ? ["diary"] : []],
  ["diary", (_, after) => /^(farm|farmer|milk|products?|cows?|industry)\b/.test(after) ? ["dairy"] : []],
  ["loose", (before, after) =>
    /\b(to|might|will|could|don't|didn't) $/.test(before) && /^(my|your|his|her|the|our|their|weight)\b/.test(after)
      ? ["lose"] : []],
  ["your", (_, after) => /^(going to|doing (well|great)|the best|very kind)\b/.test(after) ? ["you're"] : []],
  ["their", (_, after) => /^(going to|doing (well|great)|coming (home|over))\b/.test(after) ? ["they're"] : []],
  ["of", (before, after) =>
    /\b(could|would|should|must|might) $/.test(before) && /^(been|gone|done|seen|known|said|had|left|taken|told|got|\w+ed)\b/.test(after)
      ? ["have"] : []],
  ["to", (_, after) => /^(tired|busy|late|early|cold|hot|expensive) to\b/.test(after) ? ["too"] : []],
  ["weather", (_, after) => /^(or not|to (go|stay|buy|take|leave|call|tell))\b/.test(after) ? ["whether"] : []],
  ["than", (before, after) => /\band $/.test(before) && /^(i|we|he|she|they|it)\b/.test(after) ? ["then"] : []],
  ["then", (before, after) =>
    /\b(more|less|better|worse|faster|older|younger) $/.test(before) && /^(me|you|him|her|them|usual|ever|expected)\b/.test(after)
      ? ["than"] : []],
]);

function normalize(s: string) {
  return s.toLowerCase().replaceAll("’", "'").replace(/[ \t\u00a0]+/g, " ");
}

export function checkedWords(block: Node): CheckedWord[] {
  const words = wordsIn(block);
  const text = block.textBetween(0, block.content.size, "", "\n");
  return words.map(token => {
    const rule = rules.get(token.word.toLowerCase());
    if (!rule) return token;
    // Slice before lowercasing to preserve editor offsets, even after Unicode.
    const before = normalize(text.slice(Math.max(0, token.from - 80), token.from).split(/[.!?;:\n]/).pop() ?? "");
    const after = normalize(text.slice(token.to, token.to + 80).split(/[.!?;:\n]/)[0]).trimStart();
    const hints = rule(before, after);
    if (!hints.length) return token;
    if (/^[A-Z]/.test(token.word)) {
      return { ...token, hints: hints.map(hint => hint[0].toUpperCase() + hint.slice(1)) };
    }
    return { ...token, hints };
  });
}

export function rankedChoices(token: CheckedWord, suggestions: string[]) {
  const fixed = correction(token.word);
  const preferred = token.hints ?? (fixed ? [fixed] : []);
  return [...new Set([...preferred, ...suggestions])].slice(0, 5);
}
