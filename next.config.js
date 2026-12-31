// Plain CommonJS config (no TypeScript) so the build does not need the SWC
// native compiler just to load it — hosts with old glibc (< 2.29) cannot run
// @next/swc native bindings and this lets the WASM fallback handle the rest.
//
// GitHub Codespaces (and other tunnels) serve the app from a forwarded host
// while the dev server reports its own host as localhost. Next.js compares the
// Origin header against x-forwarded-host and rejects mismatches with
// "Invalid Server Actions request." unless the public host is listed here.
// The host visible in the browser's address bar is the one to list.
const remoteDevHosts = [
  "*.app.github.dev",
  "**.app.github.dev",
  "*.githubpreview.dev",
  "**.githubpreview.dev",
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Lets the dev server serve its own assets and endpoints to the forwarded host.
  allowedDevOrigins: remoteDevHosts,
  // Sharp ships native binaries; keep it external to the server bundle so the
  // production build resolves the platform binary correctly.
  serverExternalPackages: ["sharp"],
  experimental: {
    // Shared hosts often cap threads/pids far below the box's CPU count; cap
    // Next's build workers so "Collecting page data" cannot exhaust them
    // (panics with "OS can't spawn worker thread" / EAGAIN otherwise).
    cpus: 2,
    serverActions: {
      // Lets Server Actions be invoked from the forwarded host.
      allowedOrigins: remoteDevHosts,
      // Media (GIF) may be up to 8MB and multipart framing is added on top,
      // so the server action body limit must cover the largest allowed upload.
      // 16mb also covers the 15MB server-side image input cap.
      bodySizeLimit: "16mb",
    },
  },
};

module.exports = nextConfig;
