import type { WallpaperOptions } from "./wallpaper";

export type Json = string | number | boolean | null | Json[] | { [key: string]: Json | undefined };

type Entry = {
  id: string;
  user_id: string;
  title: string;
  content: Json;
  content_text: string;
  entry_date: string;
  revision: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

type Preferences = {
  user_id: string;
  background_path: string | null;
  background_overlay: number;
  background_position: "center" | "top" | "bottom";
  background_fit: "cover" | "contain";
  background_source: string;
  paper_texture: WallpaperOptions["texture"];
  updated_at: string;
};

export type Database = {
  public: {
    Tables: {
      entries: {
        Row: Entry & { preview: string };
        Insert: Pick<Entry, "entry_date" | "user_id"> & Partial<Omit<Entry, "entry_date" | "user_id">>;
        Update: Partial<Entry>;
        Relationships: [];
      };
      user_preferences: {
        Row: Preferences;
        Insert: Pick<Preferences, "user_id"> & Partial<Omit<Preferences, "user_id">>;
        Update: Partial<Preferences>;
        Relationships: [];
      };
    };
    Views: Record<never, never>;
    Functions: Record<never, never>;
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
};

export type Tables<Name extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][Name]["Row"];
