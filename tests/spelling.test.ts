import { getSchema } from "@tiptap/core";
import { expect, it } from "vitest";
import nspell from "nspell";
import us from "dictionary-en";
import uk from "dictionary-en-gb";
import { diaryExtensions } from "@/components/diary/editor-extensions";
import { wordsIn, correction, commonTypos } from "@/components/diary/spelling/words";
import { checkedWords, rankedChoices } from "@/components/diary/spelling/context";

const schema = getSchema(diaryExtensions);

it("keeps valid US and UK words out of autocorrection and checks all replacements", () => {
  const dictionaries = [us, uk].map(({ aff, dic }) => nspell(Buffer.from(aff), Buffer.from(dic)));
  for (const word of ["color", "colour", "center", "centre"]) {
    expect(dictionaries.some(dictionary => dictionary.correct(word))).toBe(true);
  }
  expect(dictionaries.flatMap(dictionary => dictionary.suggest("beutiful"))).toContain("beautiful");
  for (const [typo, replacement] of commonTypos) {
    expect(dictionaries.some(d => d.correct(typo)), typo).toBe(false);
    expect(dictionaries.some(d => d.correct(replacement)), replacement).toBe(true);
    expect(correction(typo)).toBe(replacement);
    expect(correction(replacement)).toBeUndefined();
  }
});

function hints(text: string) {
  return checkedWords(schema.nodes.paragraph.create(null, schema.text(text)))
    .filter(token => token.hints).map(token => [token.word, token.hints?.[0]]);
}

it("ranks suggestions separately for each sentence without automatically changing ambiguous words", () => {
  expect(hints("Yesterday I haved tea. I haved seen it. She haved finished.")).toEqual([
    ["haved", "had"], ["haved", "have"], ["haved", "has"],
  ]);
  expect(hints("Dear Dairy, I wrote in my dairy about a diary farm.")).toEqual([
    ["Dairy", "Diary"], ["dairy", "diary"], ["diary", "dairy"],
  ]);
  expect(hints("I might loose my keys. Your going to be to late to help.")).toEqual([
    ["loose", "lose"], ["Your", "You're"], ["to", "too"],
  ]);
  expect(hints("I should of known. Their going to ask weather to leave.")).toEqual([
    ["of", "have"], ["Their", "They're"], ["weather", "whether"],
  ]);
  expect(hints("Better then usual and than I left.")).toEqual([["then", "than"], ["than", "then"]]);
  expect(hints("I felt better then. A loose shirt. Your diary entry. A dairy farm. Their car.")).toEqual([]);
  for (const word of ["haved", "dairy", "diary", "their", "your", "loose", "then", "of"]) {
    expect(correction(word)).toBeUndefined();
  }
});

it("prioritizes local hints over dictionary guesses, removes duplicates and limits menu size", () => {
  const token = { word: "haved", from: 0, to: 5, hints: ["had", "have"] };
  expect(rankedChoices(token, ["haves", "had", "hayed", "caved", "halved"])).toEqual([
    "had", "have", "haves", "hayed", "caved",
  ]);
  expect(rankedChoices({ word: "Mesage", from: 0, to: 6 }, ["Menage", "Message"])).toEqual(["Message", "Menage"]);
});

it("corrects curated typos and preserves initial capitals", () => {
  expect(correction("teh")).toBe("the");
  expect(correction("Teh")).toBe("The");
  expect(correction("recieve")).toBe("receive");
  expect(correction("definately")).toBe("definitely");
  for (const word of ["TEH", "tEh", "the", "tehran", "colour", "Dev", "తెలుగు"]) {
    expect(correction(word)).toBeUndefined();
  }
});

it("keeps editor offsets while skipping protected text and identifiers", () => {
  const block = schema.nodes.paragraph.create(null, [
    schema.text("🙂 hello, ", [schema.marks.bold.create()]),
    schema.text("teh", [schema.marks.code.create()]),
    schema.text(" link", [schema.marks.link.create({ href: "https://example.org" })]),
    schema.nodes.hardBreak.create(),
    schema.text("NASA foo2 test_name myApp café नमस्ते https://example.org/teh user@teh.net don't"),
  ]);
  const tokens = wordsIn(block);
  expect(tokens.map(token => token.word)).toEqual(["hello", "don't"]);
  for (const { from, to, word } of tokens) expect(block.textBetween(from, to)).toBe(word);
  expect(wordsIn(schema.nodes.codeBlock.create(null, schema.text("teh")))).toEqual([]);
});
