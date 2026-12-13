import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ملاحظة | Molahaza",
  description:
    "مساعد الملاحظة اليومية والمتابعة السلوكية — بخصوصية تامة | Privacy-First Daily Capture & Behavioral Observation Assistant",
};

// الإنجليزية هي الافتراضية، والعربية تُفعَّل بزر التبديل (?lang=ar) مع اتجاه RTL
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" dir="ltr">
      <body>
        <div className="mx-auto min-h-screen max-w-2xl px-4 py-8">{children}</div>
      </body>
    </html>
  );
}
