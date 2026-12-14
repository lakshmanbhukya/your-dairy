import nspell from "nspell";

async function load(locale: string) {
  async function read(extension: string) {
    const response = await fetch("/dictionaries/" + locale + "/index." + extension);
    if (!response.ok) throw new Error("Dictionary unavailable");
    return response.text();
  }
  const [aff, dic] = await Promise.all([read("aff"), read("dic")]);
  return nspell(aff, dic);
}

export type Request = { id: number; words: string[] } | { id: number; suggest: string };
export type Reply = { id: number; errors: string[] } | { id: number; suggestions: string[] } | { failed: true };

const dictionaries = Promise.all([load("en"), load("en-gb")]);
const send = (message: Reply) => self.postMessage(message);
const fail = () => send({ failed: true });
dictionaries.catch(fail);

self.onmessage = async ({ data }: MessageEvent<Request>) => {
  try {
    const engines = await dictionaries;
    const { id } = data;
    if ("words" in data) {
      const errors = data.words.filter(word => !engines.some(engine => engine.correct(word.replaceAll("’", "'"))));
      send({ id, errors });
    } else {
      const options = engines.flatMap(engine => engine.suggest(data.suggest.replaceAll("’", "'")));
      send({ id, suggestions: [...new Set(options)].slice(0, 5) });
    }
  } catch {
    fail();
  }
};
