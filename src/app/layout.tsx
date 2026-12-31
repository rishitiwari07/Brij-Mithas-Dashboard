import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { SupabaseProvider } from "./providers";
import RouterTitle from "@/components/RouterTitle";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Dashboard",
  description: "Premium bank dashboard for Brij Mithas",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} h-full antialiased`}>
      <body className="min-h-full">
        <SupabaseProvider>
          <RouterTitle />
          {children}
        </SupabaseProvider>
      </body>
    </html>
  );
}
