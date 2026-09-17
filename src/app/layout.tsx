import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Platen - Shelf Tags & POS Materials",
  description: "Create and print professional shelf tags and POS materials for retail",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased min-h-screen bg-gray-50">
        {children}
      </body>
    </html>
  );
}
