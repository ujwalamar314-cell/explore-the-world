import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import ProfileNavButton from "@/components/ProfileNavButton";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Explore the World | Local Tourism, Homestays, Guides & Culture",
  description:
    "Discover authentic local tourism, homestays, local guides, and cultural businesses across the globe with seamless booking.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={plusJakarta.className}>
      <body>
        <ProfileNavButton />
        {children}
      </body>
    </html>
  );
}
