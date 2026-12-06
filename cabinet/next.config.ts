import type { NextConfig } from "next";

// Веб-кабинет риелтора и агентства: клиентское приложение за JWT пользователя, данные из DRF /api/v1/.
const nextConfig: NextConfig = {
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || "",
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
