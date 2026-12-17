import type { Metadata } from "next";
import { Vazirmatn } from "next/font/google";
import "./globals.css";

const vazirmatn = Vazirmatn({
  subsets: ["arabic", "latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
  variable: "--font-vazirmatn",
  display: "swap",
});

export const metadata: Metadata = {
  title: "تُرُبِ ویلا | جست‌وجو، تطبیق و قیمت واقعی اقامتگاه در ایران",
  description:
    "موتور هوشمند جست‌وجو و مقایسه واقعی ویلا و اقامتگاه از جاباما، جاجیگا و شب — با محاسبه قیمت تمام‌شده، کشف تله‌های پنهان و رتبه‌بندی شفاف.",
};

const themeInitScript = `
(function() {
  try {
    var saved = localStorage.getItem('vt-theme');
    var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    if (saved === 'dark' || (!saved && prefersDark)) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fa" dir="rtl" className={vazirmatn.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="font-sans bg-[#f4f6f9] text-torob-ink dark:bg-[#0b0f17] dark:text-slate-100 antialiased transition-colors duration-200 selection:bg-torob-red/15 selection:text-torob-red">
        {children}
      </body>
    </html>
  );
}
