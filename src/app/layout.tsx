import type { Metadata } from "next";
import { IBM_Plex_Mono, Public_Sans } from "next/font/google";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import "./globals.css";

const publicSans = Public_Sans({
  variable: "--font-public-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: {
    default: "Santa Juana · Evaporación",
    template: "%s · Santa Juana · Evaporación",
  },
  description:
    "Estimación diaria de la evaporación del embalse Santa Juana (cuenca del río Huasco).",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es-CL"
      className={`${publicSans.variable} ${plexMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col text-body-md">
        <SiteHeader />
        <main className="w-full flex-1">
          <div className="mx-auto max-w-[1440px] px-4 py-6 md:px-10">{children}</div>
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
