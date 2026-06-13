import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { CreateClassInputSchema, AssignTeacherToClassInputSchema, AssignChildToClassInputSchema, ApiResponse } from '@enroll/shared';
import { authorizeRoles } from '../middleware/rbac';

export const classesRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  // GET /api/v1/classes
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

    const whereClause: any = { organizationId: orgId };

    // If TEACHER, only fetch their assigned classes
    if (request.user.role === 'TEACHER') {
      const staffRecord = await app.prisma.staff.findUnique({
        where: { userId: request.user.userId }
      });
      if (!staffRecord) {
        return reply.send({ success: true, data: [] });
      }
      whereClause.teacherId = staffRecord.id;
    }

    const classes = await app.prisma.class.findMany({
      where: whereClause,
      include: {
        teacher: {
          include: { user: { select: { profile: true, email: true } } }
        },
        children: {
          include: { parents: { include: { parent: { include: { profile: true } } } } }
        },
        grade: true
      },
      orderBy: { createdAt: 'asc' }
    });

    return reply.send({ success: true, data: classes });
  });

  // POST /api/v1/classes
  app.post('/', {
    preHandler: [app.authenticate, authorizeRoles('OWNER', 'ADMIN')]
  }, async (request, reply) => {
    const orgId = request.user.organizationId;
    if (!orgId) {
      return reply.status(403).send({ success: false, error: { code: 'FORBIDDEN', message: 'No org' }});
    }

    const parseResult = CreateClassInputSchema.omit({ organizationId: true }).safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid input', details: parseResult.error.format() }});
    }

    const data = parseResult.data;
    const newClass = await app.prisma.class.create({
      data: { ...data, organizationId: orgId }
    });

    return reply.status(201).send({ success: true, data: newClass });
  });

  // PUT /api/v1/classes/:id/teacher
  app.put('/:id/teacher', {
    preHandler: [app.authenticate, authorizeRoles('OWNER', 'ADMIN')]
  }, async (request, reply) => {
    const orgId = request.user.organizationId;
    const { id } = request.params as { id: string };

    const parseResult = AssignTeacherToClassInputSchema.safeParse(request.body);
    if (!parseResult.success) {
      return reply.status(400).send({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid input' }});
    }

    const teacherId = parseResult.data.teacherId;

    const updatedClass = await app.prisma.class.update({
      where: { id, organizationId: orgId! },
      data: { teacherId }
    });

    // Chat Hook: Auto-create Class ChatGroup and add teacher
    try {
      const classObj = await app.prisma.class.findUnique({
        where: { id, organizationId: orgId! },
        include: { grade: true }
      });

      if (classObj && teacherId) {
        // Find teacher User ID
        const staff = await app.prisma.staff.findUnique({
          where: { id: teacherId }
        });

        if (staff) {
          let classGroup = await app.prisma.chatGroup.findFirst({
            where: { classId: id, organizationId: orgId! }
          });

          if (!classGroup) {
            classGroup = await app.prisma.chatGroup.create({
              data: {
                organizationId: orgId!,
                classId: id,
                name: `Class: ${classObj.name}`,
                description: `Group chat for class ${classObj.name}`,
                isPrivate: false
              }
            });
          }

          await app.prisma.chatGroupMember.upsert({
            where: { chatGroupId_userId: { chatGroupId: classGroup.id, userId: staff.userId } },
            create: { organizationId: orgId!, chatGroupId: classGroup.id, userId: staff.userId },
            update: {}
          });

          // Join teacher sockets to group room dynamically
          await app.socketService.joinUserToGroup(staff.userId, classGroup.id);
        }
      }
    } catch (err) {
      app.log.error(err, '[Classes Route] Failed to auto-join teacher to class chat group');
    }

    return reply.send({ success: true, data: updatedClass });
  });

  // PUT /api/v1/classes/:id/assign-child
  app.put('/:id/assign-child', {
    preHandler: [app.authenticate, authorizeRoles('OWNER', 'ADMIN')]
  }, async (request, reply) => {
    const orgId = request.user.organizationId;
    const { id } = request.params as { id: string };
    const { childId } = request.body as { childId: string };

    if (!childId) {
      return reply.status(400).send({ success: false, error: { code: 'VALIDATION_ERROR', message: 'childId required' }});
    }

    // Verify child enrollment is APPROVED
    const child = await app.prisma.child.findUnique({
      where: { id: childId, organizationId: orgId! },
      include: { enrollments: { where: { status: 'APPROVED' } } }
    });

    if (!child) {
      return reply.status(404).send({ success: false, error: { code: 'NOT_FOUND', message: 'Child not found' }});
    }
    if (child.enrollments.length === 0) {
      return reply.status(400).send({ success: false, error: { code: 'BAD_REQUEST', message: 'Child enrollment is not APPROVED' }});
    }

    const updatedChild = await app.prisma.child.update({
      where: { id: childId },
      data: { classId: id }
    });

    // Chat Hook: Auto-create class & grade chat groups, and add all parents of this child
    try {
      const classObj = await app.prisma.class.findUnique({
        where: { id, organizationId: orgId! },
        include: { grade: true }
      });

      if (classObj) {
        // Find parents
        const childParents = await app.prisma.childParent.findMany({
          where: { childId }
        });

        if (childParents.length > 0) {
          // 1. Ensure Class Chat Group
          let classGroup = await app.prisma.chatGroup.findFirst({
            where: { classId: id, organizationId: orgId! }
          });
          if (!classGroup) {
            classGroup = await app.prisma.chatGroup.create({
              data: {
                organizationId: orgId!,
                classId: id,
                name: `Class: ${classObj.name}`,
                description: `Group chat for class ${classObj.name}`,
                isPrivate: false
              }
            });
          }

          // 2. Ensure Grade Chat Group
          let gradeGroup = await app.prisma.chatGroup.findFirst({
            where: { gradeId: classObj.gradeId, organizationId: orgId! }
          });
          if (!gradeGroup) {
            gradeGroup = await app.prisma.chatGroup.create({
              data: {
                organizationId: orgId!,
                gradeId: classObj.gradeId,
                name: `Grade: ${classObj.grade.name}`,
                description: `Group chat for grade ${classObj.grade.name}`,
                isPrivate: false
              }
            });
          }

          // 3. Add parents to both groups
          for (const cp of childParents) {
            // Class member
            await app.prisma.chatGroupMember.upsert({
              where: { chatGroupId_userId: { chatGroupId: classGroup.id, userId: cp.parentId } },
              create: { organizationId: orgId!, chatGroupId: classGroup.id, userId: cp.parentId },
              update: {}
            });
            await app.socketService.joinUserToGroup(cp.parentId, classGroup.id);

            // Grade member
            await app.prisma.chatGroupMember.upsert({
              where: { chatGroupId_userId: { chatGroupId: gradeGroup.id, userId: cp.parentId } },
              create: { organizationId: orgId!, chatGroupId: gradeGroup.id, userId: cp.parentId },
              update: {}
            });
            await app.socketService.joinUserToGroup(cp.parentId, gradeGroup.id);
          }
        }
      }
    } catch (err) {
      app.log.error(err, '[Classes Route] Failed to auto-join parent(s) to class/grade chat groups');
    }

    return reply.send({ success: true, data: updatedChild });
  });
};
