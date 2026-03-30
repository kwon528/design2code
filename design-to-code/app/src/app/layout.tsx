import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Design to Code",
  description: "Design-to-Code 파이프라인 관리 앱",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" className="h-full antialiased">
      <body className="h-full bg-gray-50 font-sans overflow-hidden">
        {children}
      </body>
    </html>
  );
}
