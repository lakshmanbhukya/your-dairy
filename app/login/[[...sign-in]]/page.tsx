import { SignIn } from "@clerk/nextjs";
import type { Metadata } from "next";
import { AuthScreen, authAppearance } from "@/components/auth-screen";

export const metadata: Metadata = { title: "Sign in · My Diary" };

export default function LoginPage() {

  return (
    <AuthScreen>
      <SignIn path="/login" routing="path" appearance={authAppearance} />
    </AuthScreen>
  );
}
