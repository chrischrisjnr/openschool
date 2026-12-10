import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Providers } from "@/components/Providers";
import { browserClockScript } from "@/lib/demo-clock";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Open Schools", template: "%s · Open Schools" },
  description:
    "An open-source school software suite to make your school shine: Assemble for school–family communication, Quad for community chat, Fete for fundraising, Gather for class placement and Progress for learning and wellbeing.",
  applicationName: "Open Schools",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0d1117" },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en-AU"
      data-color-mode="auto"
      data-light-theme="light"
      data-dark-theme="dark"
      suppressHydrationWarning
    >
      {process.env.DEMO_DATE ? (
        <head>
          {/* Demo clock only: keep the browser's "now" in step with the demo server. */}
          <script dangerouslySetInnerHTML={{ __html: browserClockScript(Date.now()) }} />
        </head>
      ) : null}
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
