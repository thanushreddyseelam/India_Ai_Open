import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { AppProvider } from "@/components/AppProvider";
import { Navbar } from "@/components/Navbar";
import { MotionRoot } from "@/components/MotionPrimitives";

const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-display",
  display: "swap",
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-sans",
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: "#0B0717",
};

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"),
  title: "Twiggy Genie — Midnight Food Bazaar Over MCP",
  description:
    "Order food from any AI assistant across 6 Indian cities with code-enforced allergen, diet, budget, and prompt-injection protection.",
  openGraph: {
    title: "Twiggy Genie — Order Food From Any AI Assistant",
    description:
      "Midnight Food Bazaar AI ordering with remote MCP, live tracking, Hinglish & voice input, and code-enforced food safety.",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Twiggy Genie — Midnight Food Bazaar Over MCP",
    description:
      "Safe AI food ordering across 6 Indian cities with live tracking, Hinglish, voice, and group orders.",
  },
};

const themeInitScript = `(function(){try{var t=localStorage.getItem('twiggy-theme');if(t!=='light'&&t!=='dark'){t='dark';}document.documentElement.setAttribute('data-theme',t);}catch(e){document.documentElement.setAttribute('data-theme','dark');}})();`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      data-theme="dark"
      suppressHydrationWarning
      className={`${bricolage.variable} ${jakarta.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--ink)] antialiased">
        <div className="bazaar-mesh" aria-hidden="true" />
        <AppProvider>
          <MotionRoot>
            <Navbar />
            <main className="flex-1 flex flex-col pb-24 sm:pb-0">{children}</main>
          </MotionRoot>
        </AppProvider>
      </body>
    </html>
  );
}
