// 服务端启动时确保后台 512-bit 授权密钥已生成，方便直接从 data/admin-key.txt 读取
// 构建阶段不生成密钥，避免把构建机密钥带进产物/仓库

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NEXT_PHASE !== "phase-production-build") {
    const { adminKey } = await import("@/lib/server/auth");
    adminKey();
  }
}
