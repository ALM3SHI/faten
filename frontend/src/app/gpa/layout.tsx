import type { Metadata } from "next";

export const metadata: Metadata = { title: "محاكي المعدل" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
