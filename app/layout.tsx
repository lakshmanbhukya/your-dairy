import type { Metadata } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import "@fontsource-variable/geist";
import "@fontsource-variable/lora";
import "./globals.css";
import "./workspace.css";

const site = {
  title: "Daytrace",
  description: "A private place to write.",
};

const shareImage = {
  url: "/daytrace-preview.jpg",
  width: 1200,
  height: 630,
  type: "image/jpeg",
  alt: "Daytrace. A private place to write. The diary shows a cream sidebar, a rust-colored New entry button, and ruled writing paper.",
};

export const metadata: Metadata = {
  ...site,
  metadataBase: new URL("https://your-dairy.vercel.app"),
  robots: { index: false, follow: false },
  openGraph: {
    ...site,
    type: "website",
    siteName: site.title,
    url: "/",
    images: [shareImage],
  },
  twitter: {
    ...site,
    card: "summary_large_image",
    images: [shareImage],
  },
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
