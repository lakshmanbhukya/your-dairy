import type { Metadata } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import "@fontsource-variable/geist";
import "@fontsource-variable/lora";
import "./globals.css";
import "./workspace.css";

export const metadata: Metadata = {
  title: "Daytrace",
  description: "A private place to write.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <ClerkProvider
          localization={{ signIn: { start: { title: "Sign in to Daytrace" } } }}
          telemetry={false}
          signInUrl="/login"
          signUpUrl="/sign-up"
          signInFallbackRedirectUrl="/entries"
          signUpFallbackRedirectUrl="/entries"
          afterSignOutUrl="/login"
        >
          {children}
        </ClerkProvider>
      </body>
    </html>
  );
}
