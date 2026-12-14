import { getSchema } from "@tiptap/core";
import { expect, it } from "vitest";
import nspell from "nspell";
import us from "dictionary-en";
import uk from "dictionary-en-gb";
import { diaryExtensions } from "@/components/diary/editor-extensions";
import { wordsIn, correction } from "@/components/diary/spelling/words";

const schema = getSchema(diaryExtensions);

it("recognizes US and UK spellings and offers suggestions without guessing a replacement", () => {
  const dictionaries = [us, uk].map(({ aff, dic }) => nspell(Buffer.from(aff), Buffer.from(dic)));
  for (const word of ["color", "colour", "center", "centre"]) {
    expect(dictionaries.some(dictionary => dictionary.correct(word))).toBe(true);
  }
  expect(dictionaries.flatMap(dictionary => dictionary.suggest("beutiful"))).toContain("beautiful");
  expect(correction("beutiful")).toBeUndefined();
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
