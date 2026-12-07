import type { Metadata } from "next";
import "@fontsource-variable/geist";
import "@fontsource-variable/lora";
import "./globals.css";
import "./workspace.css";

export const metadata: Metadata = {
  title: "My Diary",
  description: "A private place to write.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
