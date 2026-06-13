import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { InviteStaffInputSchema, ApiResponse } from '@enroll/shared';
import { authorizeRoles } from '../middleware/rbac';

export const staffRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  // GET /api/v1/staff
  app.get('/', {
    preHandler: [app.authenticate, authorizeRoles('OWNER', 'ADMIN')]
  }, async (request, reply) => {
    const orgId = request.user.organizationId;
    if (!orgId) {
      return reply.status(403).send({ success: false, error: { code: 'FORBIDDEN', message: 'No org' }});
    }

    const staff = await app.prisma.staff.findMany({
      where: { organizationId: orgId },
      include: {
        user: { include: { profile: true } },
        classesTaught: true
      },
      orderBy: { createdAt: 'desc' }
    });

    return reply.send({ success: true, data: staff });
  });

  // POST /api/v1/staff/invite
  app.post('/invite', {
    preHandler: [app.authenticate, authorizeRoles('OWNER', 'ADMIN')]
  }, async (request, reply) => {
    const orgId = request.user.organizationId;
    if (!orgId) {
      return reply.status(403).send({ success: false, error: { code: 'FORBIDDEN', message: 'No org' }});
    }

    const parseResult = InviteStaffInputSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid input', details: parseResult.error.format() }});
    }

    const { email, role } = parseResult.data;

    // Check if user already exists
    let user = await app.prisma.user.findUnique({ where: { email } });
    if (user) {
      // If they exist but belong to another org, we reject
      if (user.organizationId && user.organizationId !== orgId) {
        return reply.status(400).send({ success: false, error: { code: 'BAD_REQUEST', message: 'User exists in another organization' }});
      }
      // Check if they are already staff
      const existingStaff = await app.prisma.staff.findUnique({ where: { userId: user.id } });
      if (existingStaff) {
        return reply.status(400).send({ success: false, error: { code: 'BAD_REQUEST', message: 'User is already staff here' }});
      }
    } else {
      // Create placeholder user
      user = await app.prisma.user.create({
        data: {
          email,
          role: role as any,
          passwordHash: 'INVITED_NO_PASSWORD',
          organizationId: orgId
        }
      });
    }

    // Create Staff record
    const staff = await app.prisma.staff.create({
      data: {
        organizationId: orgId,
        userId: user.id,
        role: role,
        status: 'INVITED'
      }
    });

    // Generate JWT token for the invite link (7 days expiry)
    const token = app.jwt.sign(
      { userId: user.id, role, type: 'STAFF_INVITE', orgId },
      { expiresIn: '7d' }
    );

    const inviteUrl = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/en/register/staff?token=${token}`;

    // Simulate sending email
    app.log.info(`[EmailService] Sent Staff Invite to ${email}: ${inviteUrl}`);

    return reply.status(201).send({ success: true, data: { staff, inviteUrl } });
  });
};
