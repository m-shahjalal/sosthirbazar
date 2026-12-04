import type { NextConfig } from "next";

/** The listing used to live at /c and /c/<path>; the category is now a filter of /products (the last path segment is its slug). */
const nextConfig: NextConfig = {
  async redirects() {
    return [
      { source: "/c", destination: "/products", permanent: true },
      { source: "/c/:slug", destination: "/products?category=:slug", permanent: true },
      { source: "/c/:parent/:slug", destination: "/products?category=:slug", permanent: true },
      { source: "/c/:grand/:parent/:slug", destination: "/products?category=:slug", permanent: true },
      { source: "/collections/:slug", destination: "/products?collection=:slug", permanent: true },
    ];
  },
};

export default nextConfig;
