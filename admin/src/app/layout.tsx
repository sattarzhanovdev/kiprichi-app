import type { Metadata } from "next";
import { Inter } from "next/font/google";
import localFont from "next/font/local";

import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin", "cyrillic"], weight: ["400", "500", "600"] });

// Заголовки карточек — тем же Gilroy, что и в мобильном приложении.
const gilroy = localFont({
  variable: "--font-gilroy",
  src: [{ path: "../fonts/Gilroy-Medium.ttf", weight: "500" }, { path: "../fonts/Gilroy-Semibold.ttf", weight: "600" }],
});

export const metadata: Metadata = {
  title: "Кирпичи · Админ",
  description: "Админ-панель платформы недвижимости «Кирпичи»",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" className={`${inter.variable} ${gilroy.variable} h-full antialiased`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
