import type { NextConfig } from "next";

// In GitHub Codespaces the app is reached through a forwarded URL such as
// https://<codespace>-3000.app.github.dev — allow it for forms and dev tools.
const codespaceHost =
  process.env.CODESPACE_NAME && process.env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN
    ? `${process.env.CODESPACE_NAME}-${process.env.PORT ?? "3000"}.${process.env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN}`
    : null;

const nextConfig: NextConfig = {
  serverExternalPackages: ["better-sqlite3"],
  poweredByHeader: false,
  // Lets two dev servers run side by side (e.g. NEXT_DIST_DIR=.next-alt).
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Self-contained server build for Docker / any Node host.
  output: "standalone",
  ...(codespaceHost
    ? {
        allowedDevOrigins: [codespaceHost],
        experimental: { serverActions: { allowedOrigins: [codespaceHost] } },
      }
    : {}),
};

export default nextConfig;
