import type { Metadata } from "next";

export const metadata: Metadata = { title: "خطة المذاكرة" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
