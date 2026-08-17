import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // DuckDB is a native module; keep it external to the server bundle.
  serverExternalPackages: ["@duckdb/node-api", "@duckdb/node-bindings", "pg"],
  // Allow the dev server to be reached through local proxies (e.g. IDE
  // browser previews) that serve from a different origin.
  allowedDevOrigins: ["127.0.0.1", "localhost"],
};

export default nextConfig;
