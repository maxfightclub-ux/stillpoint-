import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "StillPoint",
  description:
    "A guided deep-work ritual. Define the work. Prepare the mind. Protect attention. Close the loop.",
  icons: {
    // An enso for the tab — drawn inline so the app never reaches for the network.
    icon:
      "data:image/svg+xml," +
      encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#0f1a14"/><path d="M16 5.5 A10.5 10.5 0 1 1 7.2 10.2" fill="none" stroke="#8fc2a3" stroke-width="2.4" stroke-linecap="round"/></svg>',
      ),
  },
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
