import { FastifyInstance } from 'fastify';

interface AuditLogParams {
  organizationId: string | null;
  userId: string | null;
  action: string;
  entityName: string;
  entityId: string;
  diff?: any;
  ipAddress?: string;
}

/**
 * Persists an action to the AuditLog database table.
 */
export async function recordAuditLog(
  app: FastifyInstance,
  params: AuditLogParams
): Promise<void> {
  try {
    await app.prisma.auditLog.create({
      data: {
        organizationId: params.organizationId,
        userId: params.userId,
        action: params.action,
        entityName: params.entityName,
        entityId: params.entityId,
        diff: params.diff || {},
        ipAddress: params.ipAddress || null,
      },
    });
  } catch (err: any) {
    app.log.error(err, `[Audit Log] Failed to write log for action "${params.action}"`);
  }
}
