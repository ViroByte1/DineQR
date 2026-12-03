import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "DineQR — Restaurant QR Ordering Platform",
  description:
    "Multi-restaurant QR code dining, real-time kitchen display, owner dashboard, and super admin portal.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 font-sans text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
