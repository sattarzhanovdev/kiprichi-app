import type { NextConfig } from "next";

// Админка — клиентское приложение за авторизацией (JWT сотрудника), данные идут из DRF /admin-api/.
const nextConfig: NextConfig = {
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
