import TextAlign from "@tiptap/extension-text-align";
import StarterKit from "@tiptap/starter-kit";

export const textAlignments = ["left", "center", "right", "justify"] as const;

export const diaryExtensions = [
  StarterKit.configure({
    link: {
      openOnClick: false,
      autolink: false,
      protocols: ["http", "https", "mailto"],
    },
  }),
  TextAlign.configure({
    types: ["paragraph", "heading"],
    alignments: [...textAlignments],
    defaultAlignment: "left",
  }),
];
