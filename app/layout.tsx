import type { Metadata, Viewport } from "next";
import "./globals.css";
import { RegisterSW } from "@/components/AppSetup";

export const metadata: Metadata = {
  title: "ملاحظة | Molahaza",
  description:
    "مساعد الملاحظة اليومية والمتابعة السلوكية — بخصوصية تامة | Privacy-First Daily Capture & Behavioral Observation Assistant",
  // تطبيق على الشاشة الرئيسية للهاتف (يُفتح بلا شريط المتصفح)
  manifest: "/manifest.webmanifest",
  applicationName: "Molahaza",
  appleWebApp: { capable: true, title: "Molahaza", statusBarStyle: "default" },
  icons: { apple: "/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#55796a",
};

// الإنجليزية هي الافتراضية، والعربية تُفعَّل بزر التبديل (?lang=ar) مع اتجاه RTL
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" dir="ltr">
      <body>
        <RegisterSW />
        <div className="mx-auto min-h-screen max-w-2xl px-4 py-5 sm:py-8">{children}</div>
      </body>
    </html>
  );
}
