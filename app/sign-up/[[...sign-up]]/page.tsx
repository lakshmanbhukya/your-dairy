import { SignUp } from "@clerk/nextjs";
import type { Metadata } from "next";
import { AuthScreen, authAppearance } from "@/components/auth-screen";

export const metadata: Metadata = { title: "Create an account · Daytrace" };

export default function SignUpPage() {

  return (
    <AuthScreen>
      <SignUp path="/sign-up" routing="path" appearance={authAppearance} />
    </AuthScreen>
  );
}
