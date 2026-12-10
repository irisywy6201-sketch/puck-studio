import path from "node:path";
import type { NextConfig } from "next";

// The FastAPI backend (api/). In development `npm run dev` at the repo root starts it on :8000.
const API = (process.env.STUDIO_API_URL || "http://127.0.0.1:8000").replace(/\/$/, "");

const config: NextConfig = {
  // The workspace root holds node_modules (npm workspaces).
  turbopack: { root: path.join(import.meta.dirname, "..") },
  // Browser → Next → FastAPI, so the app, the REST API and the MCP endpoint share one origin.
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${API}/api/:path*` },
      { source: "/mcp", destination: `${API}/mcp` },
    ];
  },
};

export default config;
