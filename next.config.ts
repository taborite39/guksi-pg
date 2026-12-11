import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // 내 컴퓨터용 데이터베이스(PGlite)와 엑셀 라이브러리는 번들하지 않고 그대로 사용
  serverExternalPackages: ["@electric-sql/pglite", "exceljs"],
  // 개발 중 같은 와이파이의 휴대폰(192.168.x.x)으로도 화면을 확인할 수 있게 허용
  allowedDevOrigins: ["127.0.0.1", "192.168.*.*"],
  // 개발 중 화면 구석에 뜨는 'N' 표시가 뒤로가기 버튼을 가려서 끔
  devIndicators: false,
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
