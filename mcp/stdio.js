#!/usr/bin/env node
// Stdio entry point for MCP clients that cannot use the HTTP endpoint.
// It forwards every tool call to a running Studio server.
//
//   STUDIO_URL=https://studio.example.com node mcp/stdio.js
//
// STUDIO_URL       Studio server (API) base URL. Default http://localhost:3001
// STUDIO_PUBLIC_URL  Base URL used in preview/edit links. Default = STUDIO_URL

import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createMcpServer } from "./tools.js";

const apiUrl = (process.env.STUDIO_URL || "http://localhost:3001").replace(/\/$/, "");
const publicUrl = (process.env.STUDIO_PUBLIC_URL || apiUrl).replace(/\/$/, "");

const server = createMcpServer({ apiUrl, publicUrl });
await server.connect(new StdioServerTransport());
