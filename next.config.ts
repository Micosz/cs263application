import type { NextConfig } from "next";

// ไม่เปิด cacheComponents: ทุกหน้าเป็นข้อมูลเฉพาะผู้ใช้และต้องสดทุกครั้งที่เปิด/รีเฟรช
const nextConfig: NextConfig = {
  poweredByHeader: false,
  // สไลด์นำเสนอ (ไฟล์ HTML เดี่ยวใน public/slides) เปิดได้ที่ /slides โดยไม่ต้องเข้าสู่ระบบ
  async rewrites() {
    return [{ source: "/slides", destination: "/slides/index.html" }];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
