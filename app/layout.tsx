import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "2FA By VMTSHOP",
  description: "Get code for two factor authentication easiest - by VMTSHOP",
  openGraph: {
    title: "2FA By VMTSHOP",
    description: "Get code for two factor authentication easiest - by VMTSHOP",
    type: "website",
  },
  twitter: {
    card: "summary",
    title: "2FA By VMTSHOP",
    description: "Get code for two factor authentication easiest - by VMTSHOP",
  },
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="vi" suppressHydrationWarning>
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
