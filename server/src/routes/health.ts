import { Router } from "express";
import { prisma } from "../lib/prisma";

const router = Router();

router.get("/", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    const invoiceSetting = await prisma.invoiceSetting.findUnique({ where: { id: 1 } });
    const bucketRows = await prisma.$queryRaw<Array<{ count: bigint }>>`
      SELECT count(*)::bigint AS count
      FROM storage.buckets
      WHERE id IN ('entron-public', 'entron-private')
    `;
    const migrationRows = await prisma.$queryRaw<Array<{ count: bigint }>>`
      SELECT count(*)::bigint AS count
      FROM "_prisma_migrations"
      WHERE rolled_back_at IS NULL
    `;
    const storageConnected = Number(bucketRows[0]?.count ?? 0) === 2;
    if (!invoiceSetting || !storageConnected) {
      res.status(503).json({
        success: false,
        status: "error",
        db: "connected",
        invoices: invoiceSetting ? "connected" : "missing",
        storage: storageConnected ? "connected" : "missing",
      });
      return;
    }
    res.json({
      success: true,
      status: "ok",
      db: "connected",
      invoices: "connected",
      storage: "connected",
      migrations: Number(migrationRows[0]?.count ?? 0),
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    });
  } catch {
    res.status(503).json({ success: false, status: "error", db: "disconnected" });
  }
});

export default router;
