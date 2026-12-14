export const ignoredWords = new Set<string>();
export const settings = {
  spellcheck: "English spellcheck",
  autocorrect: "Auto-correct common typos",
};
export type Preference = keyof typeof settings;

export function enabled(key: Preference) {
  try {
    return localStorage.getItem("daytrace." + key) !== "false";
  } catch {
    return true;
  }
}
