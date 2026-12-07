import StarterKit from "@tiptap/starter-kit";

export const diaryExtensions = [
  StarterKit.configure({
    link: {
      openOnClick: false,
      autolink: false,
      protocols: ["http", "https", "mailto"],
    },
  }),
];
