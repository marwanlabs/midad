import type { Metadata } from "next";
import { WelcomeLanding } from "@/components/welcome-landing";

export const metadata: Metadata = {
  title: "Midad (مداد) — Self-Hosted EPUB Reader & Vocabulary Builder by Marawan Labs",
  description:
    "Open-source, offline-first EPUB Reader with native Arabic/English RTL typography, realistic 3D page curl, named-device Whispersync, and StarDict dictionaries. Built by Marawan Labs (marawanlabs.com).",
  openGraph: {
    title: "Midad (مداد) — Self-Hosted EPUB Reader by Marawan Labs",
    description:
      "Read your books anywhere, offline or synced across named devices. Native Arabic RTL, 3D page curl, and instant dictionaries. Open-source by marawanlabs.com.",
    type: "website",
    siteName: "Midad by Marawan Labs",
  },
  authors: [{ name: "Marawan Labs", url: "https://marawanlabs.com" }],
  creator: "Marawan Labs",
  publisher: "Marawan Labs",
};

const JSON_LD = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Midad",
  alternateName: "مداد",
  applicationCategory: "UtilitiesApplication",
  operatingSystem: "Web, iOS, Android, Windows, macOS, Linux",
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "USD",
  },
  description:
    "Open-source, self-hosted, offline-first EPUB Reader & Vocabulary Builder with Arabic/English RTL support and named-device Whispersync.",
  creator: {
    "@type": "Organization",
    name: "Marawan Labs",
    url: "https://marawanlabs.com",
  },
};

export default function WelcomePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
      />
      <WelcomeLanding />
    </>
  );
}
