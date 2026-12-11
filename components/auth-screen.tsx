import type { ComponentProps, ReactNode } from "react";
import type { SignIn } from "@clerk/nextjs";
import Image from "next/image";
import styles from "./auth-screen.module.css";

export const authAppearance = {
  variables: {
    colorPrimary: "var(--primary)",
    colorPrimaryForeground: "var(--primary-foreground)",
    colorBackground: "var(--surface)",
    colorForeground: "var(--foreground)",
    colorMutedForeground: "var(--muted-foreground)",
    colorInput: "var(--background)",
    colorInputForeground: "var(--foreground)",
    colorRing: "var(--ring)",
    colorDanger: "var(--destructive)",
    fontFamily: "var(--font-geist), system-ui, sans-serif",
    borderRadius: "var(--radius)",
  },
  elements: {
    rootBox: styles.widget,
    cardBox: styles.card,
    headerTitle: styles.title,
  },
} satisfies NonNullable<ComponentProps<typeof SignIn>["appearance"]>;

export function AuthScreen({ children }: { children: ReactNode }) {
  return (
    <main className={styles.page}>
      <div className={styles.content}>
        <div className={styles.brand}>
          <Image src="/icon.svg" width={36} height={36} alt="" unoptimized />
          Daytrace
        </div>
        {children}
      </div>
    </main>
  );
}
