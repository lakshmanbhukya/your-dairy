import type { Node } from "@tiptap/pm/model";

const corrections = new Map(Object.entries({
  teh: "the", recieve: "receive", recieved: "received", definately: "definitely",
  seperate: "separate", occured: "occurred", occurrance: "occurrence", tommorow: "tomorrow",
  becuase: "because", becasue: "because", thier: "their", freind: "friend",
  wierd: "weird", taht: "that", adn: "and", wiht: "with", writting: "writing",
  beleive: "believe", acheive: "achieve", untill: "until",
  alwyas: "always", happend: "happened", realy: "really", embarassed: "embarrassed",
  langauge: "language", rememeber: "remember", diffrent: "different", yesturday: "yesterday",
}));

export function correction(word: string) {
  if (!/^[A-Z]?[a-z]+$/.test(word)) return;
  const fixed = corrections.get(word.toLowerCase());
  if (fixed) return word[0] === word[0].toUpperCase() ? fixed[0].toUpperCase() + fixed.slice(1) : fixed;
}

export interface Word { from: number; to: number; word: string }

export function wordsIn(block: Node) {
  const result: Word[] = [];
  if (block.type.spec.code) return result;
  const text = block.textBetween(0, block.content.size, "", "\n");
  // Consume addresses and identifiers whole so their individual parts aren't flagged.
  const tokens = /(?:https?:\/\/|www\.)\S+|[^\s@]+@\S+|[\w-]+(?:\.[\w-]+)+(?:\/\S*)?|[\p{L}\p{M}\p{N}_]+(?:['’][\p{L}\p{M}]+)*/giu;
  for (const match of text.matchAll(tokens)) {
    const word = match[0];
    if (word.length > 40 || !/^(?:[A-Z]?[a-z]+|I)(?:['’][a-z]+)*$/.test(word)) continue;
    const from = match.index;
    const to = from + word.length;
    const node = block.childAfter(from);
    if (!node.node?.isText || node.offset + node.node.nodeSize < to ||
        node.node.marks.some(mark => mark.type.spec.code || mark.type.name === "link")) continue;
    result.push({ from, to, word });
  }
  return result;
}
