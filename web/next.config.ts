import type { NextConfig } from "next";

// The FastAPI backend (api/), started on its own (see api/README.md).
// Note: rewrites are resolved by `next build`, so set STUDIO_API_URL at build time for production images.
const API = (process.env.STUDIO_API_URL || "http://127.0.0.1:8000").replace(/\/$/, "");

const config: NextConfig = {
  turbopack: { root: import.meta.dirname },
  // Browser → Next → FastAPI, so the app, the REST API and the MCP endpoint share one origin.
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${API}/api/:path*` },
      { source: "/mcp", destination: `${API}/mcp` },
    ];
  },
};

export default config;
