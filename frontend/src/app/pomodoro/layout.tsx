import type { Metadata } from "next";

export const metadata: Metadata = { title: "جلسة تركيز" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
