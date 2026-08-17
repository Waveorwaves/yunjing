import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // DuckDB is a native module; keep it external to the server bundle.
  serverExternalPackages: ["@duckdb/node-api", "@duckdb/node-bindings", "pg"],
};

export default nextConfig;
