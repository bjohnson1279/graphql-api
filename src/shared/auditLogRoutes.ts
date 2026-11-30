import { Router, Request, Response } from 'express';
import { PrismaClient } from './database';

const prisma = new PrismaClient();
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const getAuditLogs = async (req: Request, res: Response) => {
  try {
    const tenantId = (req as any).user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized' });

    const rawLimit = Number.parseInt(String(req.query.limit ?? '50'), 10);
    const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 200) : 50;

    const conditions = ['tenant_id = $1::uuid'];
    const params: unknown[] = [tenantId];

    if (req.query.entityType) {
      params.push(String(req.query.entityType));
      conditions.push(`LOWER(entity_type) = LOWER($${params.length})`);
    }
    if (req.query.entityId) {
      if (!UUID_RE.test(String(req.query.entityId))) {
        return res.status(400).json({ error: 'Invalid entityId format' });
      }
      params.push(String(req.query.entityId));
      conditions.push(`entity_id = $${params.length}::uuid`);
    }

    params.push(limit);
    const sql = `
      SELECT id, tenant_id, actor_id, actor_role, action, entity_type, entity_id, new_values, ip_address, user_agent, created_at
      FROM audit_logs
      WHERE ${conditions.join(' AND ')}
      ORDER BY created_at DESC
      LIMIT $${params.length}
    `;
    const rows = (await prisma.$queryRawUnsafe(sql, ...params)) as any[];
    const normalized = rows.map((row) => ({
      id: row.id,
      tenantId: row.tenant_id ?? row.tenantId,
      actorId: row.actor_id ?? row.actorId ?? null,
      actorRole: row.actor_role ?? row.actorRole ?? null,
      action: row.action,
      entityType: row.entity_type ?? row.entityType,
      entityId: row.entity_id ?? row.entityId,
      newValues: row.new_values ?? row.newValues ?? {},
      ipAddress: row.ip_address ?? row.ipAddress ?? null,
      userAgent: row.user_agent ?? row.userAgent ?? null,
      createdAt: row.created_at ?? row.createdAt,
    }));
    return res.json(normalized);
  } catch (error) {
    console.error('Failed to fetch audit logs:', error);
    return res.status(500).json({ error: 'Failed to fetch audit logs' });
  }
};

const router = Router();
router.get('/', getAuditLogs);
export default router;
