import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { CreateGradeInputSchema, CreateGradeInput, ApiResponse } from '@enroll/shared';
import { authorizeRoles } from '../middleware/rbac';

export const gradesRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  // GET /api/v1/grades
  app.get('/', {
    preHandler: [app.authenticate, authorizeRoles('OWNER', 'ADMIN', 'TEACHER')]
  }, async (request, reply) => {
    const orgId = request.user.organizationId;
    if (!orgId) {
      return reply.status(403).send({
        success: false,
        error: { code: 'FORBIDDEN', message: 'User does not belong to an organization.' }
      });
    }

    const grades = await app.prisma.grade.findMany({
      where: { organizationId: orgId },
      include: {
        classes: {
          include: {
            teacher: {
              include: { user: { select: { profile: true, email: true } } }
            },
            _count: { select: { children: true } }
          }
        },
        _count: { select: { children: true } }
      },
      orderBy: { createdAt: 'asc' }
    });

    return reply.send({ success: true, data: grades });
  });

  // POST /api/v1/grades
  app.post('/', {
    preHandler: [app.authenticate, authorizeRoles('OWNER', 'ADMIN')]
  }, async (request, reply) => {
    const orgId = request.user.organizationId;
    if (!orgId) {
      return reply.status(403).send({
        success: false,
        error: { code: 'FORBIDDEN', message: 'User does not belong to an organization.' }
      });
    }

    const parseResult = CreateGradeInputSchema.omit({ organizationId: true }).safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid input', details: parseResult.error.format() }
      });
    }

    const data = parseResult.data;

    const newGrade = await app.prisma.grade.create({
      data: {
        ...data,
        organizationId: orgId
      }
    });

    const response: ApiResponse = { success: true, data: newGrade };
    return reply.status(201).send(response);
  });
};
