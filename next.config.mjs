/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // 关闭开发环境右下角 / 左下角浮标，避免影响移动端 / 平板尺寸预览与适配检查
  devIndicators: false,
  // 允许校验构建输出到独立目录，避免清理主 .next 缓存
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
};

export default nextConfig;
