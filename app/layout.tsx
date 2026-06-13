import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "StillPoint",
  description:
    "A guided deep-work ritual. Define the work. Prepare the mind. Protect attention. Close the loop.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
