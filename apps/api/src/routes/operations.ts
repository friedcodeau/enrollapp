import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { authorizeRoles } from '../middleware/rbac';
import { EmailService } from '../services/EmailService';
import { S3Service } from '../services/S3Service';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import fs from 'fs';
import path from 'path';
import { recordAuditLog } from '../utils/audit';
import { PdfService } from '../services/PdfService';

export const operationsRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  const emailService = new EmailService(app.log);

  // Helper to resolve orgId resiliently
  async function getOrgId(userId: string, jwtOrgId: string | null): Promise<string | null> {
    if (jwtOrgId) return jwtOrgId;
    const dbUser = await app.prisma.user.findUnique({
      where: { id: userId },
      select: { organizationId: true }
    });
    return dbUser?.organizationId || null;
  }

  // Helper to check if teacher is assigned to a class
  async function isTeacherAssignedToClass(userId: string, classId: string): Promise<boolean> {
    const staff = await app.prisma.staff.findUnique({
      where: { userId }
    });
    if (!staff) return false;
    const classObj = await app.prisma.class.findFirst({
      where: { id: classId, teacherId: staff.id }
    });
    return !!classObj;
  }

  // Helper to check if parent is linked to a child
  async function isParentLinkedToChild(parentId: string, childId: string): Promise<boolean> {
    const link = await app.prisma.childParent.findUnique({
      where: { childId_parentId: { childId, parentId } }
    });
    return !!link;
  }

  // 1. PUT /api/v1/operations/settings
  // Update organization settings
  app.put('/settings', {
    preHandler: [app.authenticate, authorizeRoles('OWNER', 'ADMIN')]
  }, async (request, reply) => {
    const currentUserId = request.user.userId;
    const orgId = await getOrgId(currentUserId, request.user.organizationId);

    if (!orgId) {
      return reply.status(400).send({ success: false, error: { code: 'BAD_REQUEST', message: 'No org context' } });
    }

    const { settings } = request.body as { settings: any };

    try {
      const updated = await app.prisma.organization.update({
        where: { id: orgId },
        data: { settings: settings || {} }
      });

      return reply.send({ success: true, data: updated });
    } catch (err: any) {
      app.log.error(err, 'Failed to update organization settings');
      return reply.status(500).send({ success: false, error: { code: 'SERVER_ERROR', message: 'Failed to update settings.' } });
    }
  });

  // 2. GET /api/v1/operations/attendance
  // Retrieve daily attendance sheet, date-scoped
  app.get('/attendance', {
    preHandler: [app.authenticate, authorizeRoles('OWNER', 'ADMIN', 'TEACHER')]
  }, async (request, reply) => {
    const currentUserId = request.user.userId;
    const orgId = await getOrgId(currentUserId, request.user.organizationId);
    const { date, classId } = request.query as { date: string; classId?: string };

    if (!orgId) {
      return reply.status(400).send({ success: false, error: { code: 'BAD_REQUEST', message: 'No org context' } });
    }
    if (!date) {
      return reply.status(400).send({ success: false, error: { code: 'VALIDATION_ERROR', message: 'date query parameter is required.' } });
    }

    try {
      const queryDate = new Date(date);
      queryDate.setUTCHours(0, 0, 0, 0);

      let childrenWhereClause: any = { organizationId: orgId, status: 'ACTIVE' };

      // Scoping logic for TEACHER
      if (request.user.role === 'TEACHER') {
        const staff = await app.prisma.staff.findUnique({
          where: { userId: currentUserId }
        });
        if (!staff) {
          return reply.send({ success: true, data: [] });
        }

        if (classId) {
          const isAssigned = await isTeacherAssignedToClass(currentUserId, classId);
          if (!isAssigned) {
            return reply.status(403).send({ success: false, error: { code: 'FORBIDDEN', message: 'Access denied to this class.' } });
          }
          childrenWhereClause.classId = classId;
        } else {
          // Fetch all classes assigned to teacher
          const teacherClasses = await app.prisma.class.findMany({
            where: { teacherId: staff.id },
            select: { id: true }
          });
          const classIds = teacherClasses.map(c => c.id);
          childrenWhereClause.classId = { in: classIds };
        }
      } else {
        // OWNER / ADMIN
        if (classId) {
          childrenWhereClause.classId = classId;
        }
      }

      // Fetch children
      const children = await app.prisma.child.findMany({
        where: childrenWhereClause,
        include: {
          class: true,
          grade: true
        },
        orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }]
      });

      // Fetch attendance records for this date
      const attendanceRecords = await app.prisma.attendance.findMany({
        where: {
          organizationId: orgId,
          date: queryDate
        }
      });

      // Combine children with attendance records
      const data = children.map(child => {
        const attendance = attendanceRecords.find(a => a.childId === child.id) || null;
        return {
          child: {
            id: child.id,
            firstName: child.firstName,
            lastName: child.lastName,
            class: child.class ? { id: child.class.id, name: child.class.name } : null,
            grade: child.grade ? { id: child.grade.id, name: child.grade.name } : null
          },
          attendance
        };
      });

      return reply.send({ success: true, data });
    } catch (err: any) {
      app.log.error(err, 'Failed to retrieve attendance sheet');
      return reply.status(500).send({ success: false, error: { code: 'DATABASE_ERROR', message: 'Failed to retrieve attendance records.' } });
    }
  });

  // 3. POST /api/v1/operations/attendance
  // Mark or update daily check-in / check-out
  app.post('/attendance', {
    preHandler: [app.authenticate, authorizeRoles('OWNER', 'ADMIN', 'TEACHER')]
  }, async (request, reply) => {
    const currentUserId = request.user.userId;
    const orgId = await getOrgId(currentUserId, request.user.organizationId);

    if (!orgId) {
      return reply.status(400).send({ success: false, error: { code: 'BAD_REQUEST', message: 'No org context' } });
    }

    const { childId, date, status, checkInTime, checkOutTime, notes } = request.body as {
      childId: string;
      date: string;
      status: 'PRESENT' | 'ABSENT' | 'TARDY';
      checkInTime?: string;
      checkOutTime?: string;
      notes?: string;
    };

    if (!childId || !date || !status) {
      return reply.status(400).send({ success: false, error: { code: 'VALIDATION_ERROR', message: 'childId, date, and status are required.' } });
    }

    try {
      const child = await app.prisma.child.findUnique({
        where: { id: childId, organizationId: orgId }
      });
      if (!child) {
        return reply.status(404).send({ success: false, error: { code: 'NOT_FOUND', message: 'Child profile not found.' } });
      }

      // Teacher scoping verification
      if (request.user.role === 'TEACHER') {
        if (!child.classId) {
          return reply.status(403).send({ success: false, error: { code: 'FORBIDDEN', message: 'Child is not assigned to any class.' } });
        }
        const isAssigned = await isTeacherAssignedToClass(currentUserId, child.classId);
        if (!isAssigned) {
          return reply.status(403).send({ success: false, error: { code: 'FORBIDDEN', message: 'Access denied to this child\'s class.' } });
        }
      }

      const queryDate = new Date(date);
      queryDate.setUTCHours(0, 0, 0, 0);

      const computedCheckIn = checkInTime 
        ? new Date(checkInTime) 
        : (status === 'PRESENT' || status === 'TARDY' ? new Date() : null);

      const computedCheckOut = checkOutTime ? new Date(checkOutTime) : null;

      const attendance = await app.prisma.attendance.upsert({
        where: { childId_date: { childId, date: queryDate } },
        create: {
          organizationId: orgId,
          childId,
          date: queryDate,
          status,
          checkInTime: computedCheckIn,
          checkOutTime: computedCheckOut,
          notes,
          recordedById: currentUserId
        },
        update: {
          status,
          checkInTime: computedCheckIn || undefined,
          checkOutTime: computedCheckOut,
          notes,
          recordedById: currentUserId
        }
      });

      // Late Pickup Scheduler Trigger
      if ((status === 'PRESENT' || status === 'TARDY') && !computedCheckOut) {
        const organization = await app.prisma.organization.findUnique({
          where: { id: orgId },
          select: { settings: true }
        });
        const settings = (organization?.settings || {}) as any;
        const pickupDeadlineStr = settings.pickupDeadline || "18:00";

        // Parse pickup deadline (HH:MM:SS or HH:MM)
        const parts = pickupDeadlineStr.split(':').map(Number);
        const hours = parts[0] || 18;
        const minutes = parts[1] || 0;
        const seconds = parts[2] || 0;

        const deadlineDate = new Date(queryDate);
        deadlineDate.setUTCHours(hours, minutes, seconds, 0);

        const delayMs = deadlineDate.getTime() - Date.now();
        if (delayMs > 0) {
          await app.queueService.addLatePickupJob(attendance.id, delayMs);
        }
      }

      return reply.send({ success: true, data: attendance });
    } catch (err: any) {
      app.log.error(err, 'Failed to update attendance record');
      return reply.status(500).send({ success: false, error: { code: 'DATABASE_ERROR', message: 'Failed to record attendance.' } });
    }
  });

  // 4. GET /api/v1/operations/activity
  // Fetch activity feed updates
  app.get('/activity', {
    preHandler: [app.authenticate]
  }, async (request, reply) => {
    const currentUserId = request.user.userId;
    const orgId = await getOrgId(currentUserId, request.user.organizationId);

    if (!orgId) {
      return reply.status(400).send({ success: false, error: { code: 'BAD_REQUEST', message: 'No org context' } });
    }

    try {
      let whereClause: any = { organizationId: orgId };

      if (request.user.role === 'PARENT') {
        // Parent only sees updates linked to their children
        const parentChildren = await app.prisma.childParent.findMany({
          where: { parentId: currentUserId },
          select: { childId: true }
        });
        const childIds = parentChildren.map(c => c.childId);
        whereClause.childId = { in: childIds };
      } else if (request.user.role === 'TEACHER') {
        // Teacher only sees updates linked to their assigned classes
        const staff = await app.prisma.staff.findUnique({
          where: { userId: currentUserId }
        });
        if (!staff) {
          return reply.send({ success: true, data: [] });
        }
        const teacherClasses = await app.prisma.class.findMany({
          where: { teacherId: staff.id },
          select: { id: true }
        });
        const classIds = teacherClasses.map(c => c.id);
        whereClause.child = { classId: { in: classIds } };
      }

      const activities = await app.prisma.activityFeed.findMany({
        where: whereClause,
        include: {
          child: {
            select: {
              id: true,
              firstName: true,
              lastName: true
            }
          }
        },
        orderBy: { createdAt: 'desc' }
      });

      return reply.send({ success: true, data: activities });
    } catch (err: any) {
      app.log.error(err, 'Failed to fetch activity feed');
      return reply.status(500).send({ success: false, error: { code: 'DATABASE_ERROR', message: 'Failed to fetch activity feed.' } });
    }
  });

  // 5. POST /api/v1/operations/activity
  // Create child or class activity logs
  app.post('/activity', {
    preHandler: [app.authenticate, authorizeRoles('OWNER', 'ADMIN', 'TEACHER')]
  }, async (request, reply) => {
    const currentUserId = request.user.userId;
    const orgId = await getOrgId(currentUserId, request.user.organizationId);

    if (!orgId) {
      return reply.status(400).send({ success: false, error: { code: 'BAD_REQUEST', message: 'No org context' } });
    }

    const { childId, classId, type, title, description, photoUrl } = request.body as {
      childId?: string;
      classId?: string;
      type: 'MEAL' | 'NAP' | 'BATHROOM' | 'ACTIVITY' | 'PHOTO' | 'MILESTONE';
      title: string;
      description?: string;
      photoUrl?: string;
    };

    if (!title || !type) {
      return reply.status(400).send({ success: false, error: { code: 'VALIDATION_ERROR', message: 'title and type are required.' } });
    }
    if (!childId && !classId) {
      return reply.status(400).send({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Either childId or classId must be provided.' } });
    }

    try {
      const payload = photoUrl ? { photoUrl } : {};

      if (childId) {
        const child = await app.prisma.child.findUnique({
          where: { id: childId, organizationId: orgId }
        });
        if (!child) {
          return reply.status(404).send({ success: false, error: { code: 'NOT_FOUND', message: 'Child profile not found.' } });
        }

        // Scope verification for TEACHER
        if (request.user.role === 'TEACHER') {
          if (!child.classId) {
            return reply.status(403).send({ success: false, error: { code: 'FORBIDDEN', message: 'Child is not assigned to a class.' } });
          }
          const isAssigned = await isTeacherAssignedToClass(currentUserId, child.classId);
          if (!isAssigned) {
            return reply.status(403).send({ success: false, error: { code: 'FORBIDDEN', message: 'Access denied to this child\'s class.' } });
          }
        }

        const activity = await app.prisma.activityFeed.create({
          data: {
            organizationId: orgId,
            childId,
            type,
            title,
            description,
            payload,
            loggedById: currentUserId
          }
        });

        return reply.status(201).send({ success: true, data: activity });
      } else if (classId) {
        // Class wide activity
        if (request.user.role === 'TEACHER') {
          const isAssigned = await isTeacherAssignedToClass(currentUserId, classId);
          if (!isAssigned) {
            return reply.status(403).send({ success: false, error: { code: 'FORBIDDEN', message: 'Access denied to this class.' } });
          }
        }

        const children = await app.prisma.child.findMany({
          where: { classId, organizationId: orgId, status: 'ACTIVE' }
        });

        const createdRecords = [];
        for (const child of children) {
          const activity = await app.prisma.activityFeed.create({
            data: {
              organizationId: orgId,
              childId: child.id,
              type,
              title,
              description,
              payload,
              loggedById: currentUserId
            }
          });
          createdRecords.push(activity);
        }

        return reply.status(201).send({ success: true, data: { count: createdRecords.length } });
      }
    } catch (err: any) {
      app.log.error(err, 'Failed to log activity feed');
      return reply.status(500).send({ success: false, error: { code: 'DATABASE_ERROR', message: 'Failed to record activity.' } });
    }
  });

  // 6. GET /api/v1/operations/incidents
  // Retrieve incident reports
  app.get('/incidents', {
    preHandler: [app.authenticate]
  }, async (request, reply) => {
    const currentUserId = request.user.userId;
    const orgId = await getOrgId(currentUserId, request.user.organizationId);

    if (!orgId) {
      return reply.status(400).send({ success: false, error: { code: 'BAD_REQUEST', message: 'No org context' } });
    }

    try {
      let whereClause: any = { organizationId: orgId };

      if (request.user.role === 'PARENT') {
        const parentChildren = await app.prisma.childParent.findMany({
          where: { parentId: currentUserId },
          select: { childId: true }
        });
        const childIds = parentChildren.map(c => c.childId);
        whereClause.childId = { in: childIds };
        whereClause.status = 'SHARED_WITH_PARENTS'; // parents cannot view draft reports
      } else if (request.user.role === 'TEACHER') {
        const staff = await app.prisma.staff.findUnique({
          where: { userId: currentUserId }
        });
        if (!staff) {
          return reply.send({ success: true, data: [] });
        }
        const teacherClasses = await app.prisma.class.findMany({
          where: { teacherId: staff.id },
          select: { id: true }
        });
        const classIds = teacherClasses.map(c => c.id);
        whereClause.child = { classId: { in: classIds } };
      }

      const incidents = await app.prisma.incidentReport.findMany({
        where: whereClause,
        include: {
          child: {
            select: { id: true, firstName: true, lastName: true }
          }
        },
        orderBy: { date: 'desc' }
      });

      return reply.send({ success: true, data: incidents });
    } catch (err: any) {
      app.log.error(err, 'Failed to fetch incident reports');
      return reply.status(500).send({ success: false, error: { code: 'DATABASE_ERROR', message: 'Failed to retrieve incident reports.' } });
    }
  });

  // 7. POST /api/v1/operations/incidents
  // Create an incident report & notify parents
  app.post('/incidents', {
    preHandler: [app.authenticate, authorizeRoles('OWNER', 'ADMIN', 'TEACHER')]
  }, async (request, reply) => {
    const currentUserId = request.user.userId;
    const orgId = await getOrgId(currentUserId, request.user.organizationId);

    if (!orgId) {
      return reply.status(400).send({ success: false, error: { code: 'BAD_REQUEST', message: 'No org context' } });
    }

    const { childId, date, title, description, severity, actionTaken, staffWitnesses } = request.body as {
      childId: string;
      date: string;
      title: string;
      description: string;
      severity?: string;
      actionTaken?: string;
      staffWitnesses?: string[];
    };

    if (!childId || !date || !title || !description) {
      return reply.status(400).send({ success: false, error: { code: 'VALIDATION_ERROR', message: 'childId, date, title, and description are required.' } });
    }

    try {
      const child = await app.prisma.child.findUnique({
        where: { id: childId, organizationId: orgId },
        include: {
          parents: {
            include: {
              parent: true
            }
          }
        }
      });
      if (!child) {
        return reply.status(404).send({ success: false, error: { code: 'NOT_FOUND', message: 'Child profile not found.' } });
      }

      // Teacher scoping verification
      if (request.user.role === 'TEACHER') {
        if (!child.classId) {
          return reply.status(403).send({ success: false, error: { code: 'FORBIDDEN', message: 'Child is not assigned to a class.' } });
        }
        const isAssigned = await isTeacherAssignedToClass(currentUserId, child.classId);
        if (!isAssigned) {
          return reply.status(403).send({ success: false, error: { code: 'FORBIDDEN', message: 'Access denied to this child\'s class.' } });
        }
      }

      const organization = await app.prisma.organization.findUnique({
        where: { id: orgId },
        select: { name: true }
      });

      const report = await app.prisma.incidentReport.create({
        data: {
          organizationId: orgId,
          childId,
          date: new Date(date),
          title,
          description,
          severity: severity || 'LOW',
          actionTaken,
          staffWitnesses: staffWitnesses || [],
          status: 'SHARED_WITH_PARENTS', // Shared immediately
          reportedById: currentUserId
        }
      });

      // Dispatch Notifications to parents
      for (const cp of child.parents) {
        const parentUser = cp.parent;
        const cName = `${child.firstName} ${child.lastName}`;

        // 1. Create in-app Notification
        const notification = await app.prisma.notification.create({
          data: {
            organizationId: orgId,
            userId: parentUser.id,
            title: `New Incident Report: ${child.firstName}`,
            body: `An incident report titled "${title}" has been filed for ${child.firstName}. Please review and acknowledge it.`,
            payload: {
              type: 'INCIDENT_REPORT',
              reportId: report.id,
              childId: child.id
            }
          }
        });

        // 2. Push real-time event to socket
        app.socketService.sendToUser(parentUser.id, 'notification', notification);

        // 3. Dispatch Email Alert
        await emailService.sendIncidentNotification(
          parentUser.email,
          cName,
          organization?.name || 'daycare',
          title,
          severity || 'LOW'
        );
      }

      return reply.status(201).send({ success: true, data: report });
    } catch (err: any) {
      app.log.error(err, 'Failed to create incident report');
      return reply.status(500).send({ success: false, error: { code: 'DATABASE_ERROR', message: 'Failed to submit incident report.' } });
    }
  });

  // 8. POST /api/v1/operations/incidents/:id/acknowledge
  // Acknowledge incident report (Parent only)
  app.post('/incidents/:id/acknowledge', {
    preHandler: [app.authenticate, authorizeRoles('PARENT')]
  }, async (request, reply) => {
    const currentUserId = request.user.userId;
    const { id } = request.params as { id: string };

    try {
      const report = await app.prisma.incidentReport.findUnique({
        where: { id },
        include: { child: true }
      });

      if (!report) {
        return reply.status(404).send({ success: false, error: { code: 'NOT_FOUND', message: 'Incident report not found.' } });
      }

      const isLinked = await isParentLinkedToChild(currentUserId, report.childId);
      if (!isLinked) {
        return reply.status(403).send({ success: false, error: { code: 'FORBIDDEN', message: 'Access denied. Child is not registered under your profile.' } });
      }

      const updated = await app.prisma.incidentReport.update({
        where: { id },
        data: { acknowledgedAt: new Date() }
      });

      return reply.send({ success: true, data: updated });
    } catch (err: any) {
      app.log.error(err, 'Failed to acknowledge incident report');
      return reply.status(500).send({ success: false, error: { code: 'DATABASE_ERROR', message: 'Failed to record incident acknowledgment.' } });
    }
  });

  const s3Service = new S3Service(app.log);

  // ==========================================
  // DOCUMENT REQUESTS & UPLOADS
  // ==========================================

  // POST /api/v1/operations/documents/requests (OWNER/ADMIN only)
  app.post('/documents/requests', {
    preHandler: [app.authenticate, authorizeRoles('OWNER', 'ADMIN')]
  }, async (request, reply) => {
    const currentUserId = request.user.userId;
    const orgId = await getOrgId(currentUserId, request.user.organizationId);

    if (!orgId) {
      return reply.status(400).send({ success: false, error: { code: 'BAD_REQUEST', message: 'No org context' } });
    }

    const { name, description, dueDate, childId, classId } = request.body as {
      name: string;
      description?: string;
      dueDate?: string;
      childId?: string;
      classId?: string;
    };

    if (!name) {
      return reply.status(400).send({ success: false, error: { code: 'VALIDATION_ERROR', message: 'name is required.' } });
    }
    if (!childId && !classId) {
      return reply.status(400).send({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Either childId or classId must be provided.' } });
    }

    try {
      const parsedDueDate = dueDate ? new Date(dueDate) : null;
      const requestRecord = await app.prisma.documentRequest.create({
        data: {
          organizationId: orgId,
          name,
          description,
          dueDate: parsedDueDate,
          childId: childId || null,
          classId: classId || null
        }
      });

      // Resolve targeted children
      let targetedChildren: any[] = [];
      if (childId) {
        const child = await app.prisma.child.findUnique({
          where: { id: childId, organizationId: orgId },
          include: { parents: { include: { parent: true } } }
        });
        if (child) targetedChildren.push(child);
      } else if (classId) {
        targetedChildren = await app.prisma.child.findMany({
          where: { classId, organizationId: orgId, status: 'ACTIVE' },
          include: { parents: { include: { parent: true } } }
        });
      }

      const organization = await app.prisma.organization.findUnique({
        where: { id: orgId },
        select: { name: true }
      });

      // Send notifications and emails
      for (const child of targetedChildren) {
        const childName = `${child.firstName} ${child.lastName}`;
        for (const cp of child.parents) {
          const parentUser = cp.parent;

          // 1. Create in-app Notification
          const notification = await app.prisma.notification.create({
            data: {
              organizationId: orgId,
              userId: parentUser.id,
              title: `Document Request: ${name}`,
              body: `A document "${name}" has been requested for ${child.firstName}.`,
              payload: {
                type: 'DOCUMENT_REQUEST',
                requestId: requestRecord.id,
                childId: child.id
              }
            }
          });

          // 2. Real-time broadcast
          app.socketService.sendToUser(parentUser.id, 'notification', notification);

          // 3. Email Alert
          await emailService.sendDocumentRequest(
            parentUser.email,
            childName,
            organization?.name || 'daycare',
            name
          );
        }
      }

      return reply.status(201).send({ success: true, data: requestRecord });
    } catch (err: any) {
      app.log.error(err, 'Failed to create document request');
      return reply.status(500).send({ success: false, error: { code: 'DATABASE_ERROR', message: 'Failed to submit document request.' } });
    }
  });

  // GET /api/v1/operations/documents/requests
  app.get('/documents/requests', {
    preHandler: [app.authenticate]
  }, async (request, reply) => {
    const currentUserId = request.user.userId;
    const orgId = await getOrgId(currentUserId, request.user.organizationId);

    if (!orgId) {
      return reply.status(400).send({ success: false, error: { code: 'BAD_REQUEST', message: 'No org context' } });
    }

    try {
      if (request.user.role === 'PARENT') {
        const parentLinks = await app.prisma.childParent.findMany({
          where: { parentId: currentUserId },
          select: { childId: true }
        });
        const childIds = parentLinks.map(l => l.childId);

        const children = await app.prisma.child.findMany({
          where: { id: { in: childIds } },
          select: { id: true, classId: true }
        });
        const classIds = children.map(c => c.classId).filter(Boolean) as string[];

        const requests = await app.prisma.documentRequest.findMany({
          where: {
            organizationId: orgId,
            OR: [
              { childId: { in: childIds } },
              { classId: { in: classIds } }
            ]
          },
          include: {
            submissions: {
              where: { childId: { in: childIds } }
            }
          },
          orderBy: { createdAt: 'desc' }
        });

        return reply.send({ success: true, data: requests });
      } else {
        const requests = await app.prisma.documentRequest.findMany({
          where: { organizationId: orgId },
          include: {
            child: { select: { firstName: true, lastName: true } },
            class: { select: { name: true } }
          },
          orderBy: { createdAt: 'desc' }
        });
        return reply.send({ success: true, data: requests });
      }
    } catch (err: any) {
      app.log.error(err, 'Failed to fetch document requests');
      return reply.status(500).send({ success: false, error: { code: 'DATABASE_ERROR', message: 'Failed to retrieve document requests.' } });
    }
  });

  // GET /api/v1/operations/documents/presigned-url
  app.get('/documents/presigned-url', {
    preHandler: [app.authenticate]
  }, async (request, reply) => {
    const { filename, contentType } = request.query as { filename: string; contentType: string };
    if (!filename || !contentType) {
      return reply.status(400).send({ success: false, error: { code: 'VALIDATION_ERROR', message: 'filename and contentType required.' } });
    }

    const endpoint = process.env.SPACES_ENDPOINT;
    const bucket = process.env.SPACES_BUCKET || 'enrollapp';
    const key = process.env.SPACES_KEY;
    const secret = process.env.SPACES_SECRET;

    if (!endpoint || !key || !secret || !s3Service['client']) {
      app.log.warn('[Documents Upload] Mock presigned URL triggered. Returning local upload route.');
      const apiPort = process.env.PORT || 4000;
      const apiHost = process.env.NEXT_PUBLIC_API_URL 
        ? new URL(process.env.NEXT_PUBLIC_API_URL).hostname 
        : 'localhost';

      return reply.send({
        success: true,
        data: {
          isMock: true,
          uploadUrl: `http://${apiHost}:${apiPort}/api/v1/operations/documents/upload`,
          fileUrl: `http://${apiHost}:${apiPort}/public/uploads/placeholder`
        }
      });
    }

    try {
      const uniqueKey = `uploads/documents/${Date.now()}-${filename}`;
      const command = new PutObjectCommand({
        Bucket: bucket,
        Key: uniqueKey,
        ContentType: contentType,
        ACL: 'public-read'
      });

      const uploadUrl = await getSignedUrl(s3Service['client'], command, { expiresIn: 3600 });
      const endpointClean = endpoint.replace(/\/$/, '');
      const fileUrl = `${endpointClean}/${bucket}/${uniqueKey}`;

      return reply.send({
        success: true,
        data: {
          isMock: false,
          uploadUrl,
          fileUrl
        }
      });
    } catch (error: any) {
      app.log.error(`[Documents Upload] Presign error: ${error}`);
      return reply.status(500).send({ success: false, error: { code: 'SERVER_ERROR', message: 'Failed to sign upload request.' } });
    }
  });

  // POST /api/v1/operations/documents/upload
  app.post('/documents/upload', {
    preHandler: [app.authenticate]
  }, async (request, reply) => {
    try {
      const data = await request.file();
      if (!data) {
        return reply.status(400).send({ success: false, error: { code: 'BAD_REQUEST', message: 'No file found.' } });
      }

      const buffer = await data.toBuffer();
      const filename = data.filename;
      const fileBasename = `${Date.now()}-${filename}`;

      const publicDir = path.resolve(__dirname, '../../public');
      const uploadDir = path.join(publicDir, 'uploads');
      
      if (!fs.existsSync(publicDir)) fs.mkdirSync(publicDir, { recursive: true });
      if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

      const filePath = path.join(uploadDir, fileBasename);
      fs.writeFileSync(filePath, buffer);

      const apiPort = process.env.PORT || 4000;
      const apiHost = process.env.NEXT_PUBLIC_API_URL 
        ? new URL(process.env.NEXT_PUBLIC_API_URL).hostname 
        : 'localhost';

      const fileUrl = `http://${apiHost}:${apiPort}/public/uploads/${fileBasename}`;

      return reply.send({
        success: true,
        data: { fileUrl }
      });
    } catch (err: any) {
      app.log.error(err, 'Mock document upload failed');
      return reply.status(500).send({ success: false, error: { code: 'SERVER_ERROR', message: 'Upload failed.' } });
    }
  });

  // POST /api/v1/operations/documents (PARENT only)
  app.post('/documents', {
    preHandler: [app.authenticate, authorizeRoles('PARENT')]
  }, async (request, reply) => {
    const currentUserId = request.user.userId;
    const orgId = await getOrgId(currentUserId, request.user.organizationId);

    if (!orgId) {
      return reply.status(400).send({ success: false, error: { code: 'BAD_REQUEST', message: 'No org context' } });
    }

    const { documentRequestId, childId, name, url, fileType, size } = request.body as {
      documentRequestId?: string;
      childId: string;
      name: string;
      url: string;
      fileType: string;
      size: number;
    };

    if (!childId || !name || !url || !fileType || !size) {
      return reply.status(400).send({ success: false, error: { code: 'VALIDATION_ERROR', message: 'childId, name, url, fileType, and size are required.' } });
    }

    try {
      const isLinked = await isParentLinkedToChild(currentUserId, childId);
      if (!isLinked) {
        return reply.status(403).send({ success: false, error: { code: 'FORBIDDEN', message: 'Access denied. Child is not registered under your profile.' } });
      }

      const doc = await app.prisma.document.create({
        data: {
          organizationId: orgId,
          childId,
          userId: currentUserId,
          name,
          url,
          fileType,
          size,
          status: 'PENDING',
          documentRequestId: documentRequestId || null
        }
      });

      return reply.status(201).send({ success: true, data: doc });
    } catch (err: any) {
      app.log.error(err, 'Failed to save document');
      return reply.status(500).send({ success: false, error: { code: 'DATABASE_ERROR', message: 'Failed to record document upload.' } });
    }
  });

  // GET /api/v1/operations/documents
  app.get('/documents', {
    preHandler: [app.authenticate]
  }, async (request, reply) => {
    const currentUserId = request.user.userId;
    const orgId = await getOrgId(currentUserId, request.user.organizationId);

    if (!orgId) {
      return reply.status(400).send({ success: false, error: { code: 'BAD_REQUEST', message: 'No org context' } });
    }

    try {
      if (request.user.role === 'PARENT') {
        const parentLinks = await app.prisma.childParent.findMany({
          where: { parentId: currentUserId },
          select: { childId: true }
        });
        const childIds = parentLinks.map(l => l.childId);

        const docs = await app.prisma.document.findMany({
          where: { organizationId: orgId, childId: { in: childIds } },
          include: { child: { select: { firstName: true, lastName: true } } },
          orderBy: { createdAt: 'desc' }
        });

        return reply.send({ success: true, data: docs });
      } else {
        const docs = await app.prisma.document.findMany({
          where: { organizationId: orgId },
          include: {
            child: { select: { firstName: true, lastName: true } },
            user: { select: { email: true, profile: { select: { firstName: true, lastName: true } } } }
          },
          orderBy: { createdAt: 'desc' }
        });
        return reply.send({ success: true, data: docs });
      }
    } catch (err: any) {
      app.log.error(err, 'Failed to fetch documents');
      return reply.status(500).send({ success: false, error: { code: 'DATABASE_ERROR', message: 'Failed to retrieve documents.' } });
    }
  });

  // PUT /api/v1/operations/documents/:id/status (OWNER/ADMIN only)
  app.put('/documents/:id/status', {
    preHandler: [app.authenticate, authorizeRoles('OWNER', 'ADMIN')]
  }, async (request, reply) => {
    const currentUserId = request.user.userId;
    const orgId = await getOrgId(currentUserId, request.user.organizationId);
    const { id } = request.params as { id: string };
    const { status, rejectionReason } = request.body as { status: 'APPROVED' | 'REJECTED'; rejectionReason?: string };

    if (!orgId) {
      return reply.status(400).send({ success: false, error: { code: 'BAD_REQUEST', message: 'No org context' } });
    }
    if (!status || (status !== 'APPROVED' && status !== 'REJECTED')) {
      return reply.status(400).send({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Valid status (APPROVED/REJECTED) is required.' } });
    }

    try {
      const doc = await app.prisma.document.findUnique({
        where: { id },
        include: { child: { include: { parents: { include: { parent: true } } } } }
      });

      if (!doc || doc.organizationId !== orgId) {
        return reply.status(404).send({ success: false, error: { code: 'NOT_FOUND', message: 'Document not found.' } });
      }

      const updated = await app.prisma.document.update({
        where: { id },
        data: {
          status,
          rejectionReason: status === 'REJECTED' ? rejectionReason : null,
          verifiedAt: new Date(),
          verifiedById: currentUserId
        }
      });

      if (doc.child) {
        const childName = `${doc.child.firstName} ${doc.child.lastName}`;
        const organization = await app.prisma.organization.findUnique({
          where: { id: orgId },
          select: { name: true }
        });

        for (const cp of doc.child.parents) {
          const parentUser = cp.parent;

          // 1. Create in-app Notification
          const notification = await app.prisma.notification.create({
            data: {
              organizationId: orgId,
              userId: parentUser.id,
              title: `Document status: ${status}`,
              body: `Document "${doc.name}" has been ${status.toLowerCase()}${status === 'REJECTED' && rejectionReason ? `. Reason: ${rejectionReason}` : ''}.`,
              payload: {
                type: 'DOCUMENT_STATUS_UPDATE',
                documentId: doc.id,
                status
              }
            }
          });

          // 2. Real-time broadcast
          app.socketService.sendToUser(parentUser.id, 'notification', notification);

          // 3. Email notification
          await emailService.sendDocumentStatusUpdate(
            parentUser.email,
            childName,
            organization?.name || 'daycare',
            doc.name,
            status,
            rejectionReason
          );
        }
      }

      return reply.send({ success: true, data: updated });
    } catch (err: any) {
      app.log.error(err, 'Failed to update document status');
      return reply.status(500).send({ success: false, error: { code: 'DATABASE_ERROR', message: 'Failed to record document status update.' } });
    }
  });

  // ==========================================
  // CALENDAR & RSVPs
  // ==========================================

  // POST /api/v1/operations/calendar (OWNER/ADMIN only)
  app.post('/calendar', {
    preHandler: [app.authenticate, authorizeRoles('OWNER', 'ADMIN')]
  }, async (request, reply) => {
    const currentUserId = request.user.userId;
    const orgId = await getOrgId(currentUserId, request.user.organizationId);

    if (!orgId) {
      return reply.status(400).send({ success: false, error: { code: 'BAD_REQUEST', message: 'No org context' } });
    }

    const { title, description, dateTime, type } = request.body as {
      title: string;
      description?: string;
      dateTime: string;
      type: 'HOLIDAY' | 'TRIP' | 'MEETING' | 'OTHER';
    };

    if (!title || !dateTime || !type) {
      return reply.status(400).send({ success: false, error: { code: 'VALIDATION_ERROR', message: 'title, dateTime, and type are required.' } });
    }

    try {
      const event = await app.prisma.calendarEvent.create({
        data: {
          organizationId: orgId,
          title,
          description,
          dateTime: new Date(dateTime),
          type
        }
      });

      const parents = await app.prisma.user.findMany({
        where: { organizationId: orgId, role: 'PARENT' }
      });

      const organization = await app.prisma.organization.findUnique({
        where: { id: orgId },
        select: { name: true }
      });

      for (const p of parents) {
        // 1. Create in-app Notification
        const notification = await app.prisma.notification.create({
          data: {
            organizationId: orgId,
            userId: p.id,
            title: `New School Event: ${title}`,
            body: `An event "${title}" (${type}) has been scheduled for ${new Date(dateTime).toLocaleDateString()}.`,
            payload: {
              type: 'CALENDAR_EVENT',
              eventId: event.id
            }
          }
        });

        // 2. Real-time broadcast
        app.socketService.sendToUser(p.id, 'notification', notification);

        // 3. Email notification
        await emailService.sendCalendarEventInvite(
          p.email,
          organization?.name || 'daycare',
          title,
          dateTime,
          type
        );
      }

      return reply.status(201).send({ success: true, data: event });
    } catch (err: any) {
      app.log.error(err, 'Failed to create calendar event');
      return reply.status(500).send({ success: false, error: { code: 'DATABASE_ERROR', message: 'Failed to create calendar event.' } });
    }
  });

  // GET /api/v1/operations/calendar
  app.get('/calendar', {
    preHandler: [app.authenticate]
  }, async (request, reply) => {
    const currentUserId = request.user.userId;
    const orgId = await getOrgId(currentUserId, request.user.organizationId);

    if (!orgId) {
      return reply.status(400).send({ success: false, error: { code: 'BAD_REQUEST', message: 'No org context' } });
    }

    try {
      const events = await app.prisma.calendarEvent.findMany({
        where: { organizationId: orgId },
        orderBy: { dateTime: 'asc' },
        include: {
          rsvps: {
            select: {
              id: true,
              response: true,
              notes: true,
              childId: true,
              parentUserId: true
            }
          }
        }
      });

      const formattedEvents = events.map(event => {
        const yesCount = event.rsvps.filter(r => r.response === 'YES').length;
        const noCount = event.rsvps.filter(r => r.response === 'NO').length;
        const myRsvps = event.rsvps.filter(r => r.parentUserId === currentUserId);

        return {
          id: event.id,
          title: event.title,
          description: event.description,
          dateTime: event.dateTime,
          type: event.type,
          createdAt: event.createdAt,
          updatedAt: event.updatedAt,
          yesCount,
          noCount,
          myRsvps: myRsvps.map(r => ({ childId: r.childId, response: r.response, notes: r.notes }))
        };
      });

      return reply.send({ success: true, data: formattedEvents });
    } catch (err: any) {
      app.log.error(err, 'Failed to fetch calendar events');
      return reply.status(500).send({ success: false, error: { code: 'DATABASE_ERROR', message: 'Failed to retrieve calendar events.' } });
    }
  });

  // GET /api/v1/operations/calendar/:id
  app.get('/calendar/:id', {
    preHandler: [app.authenticate, authorizeRoles('OWNER', 'ADMIN')]
  }, async (request, reply) => {
    const currentUserId = request.user.userId;
    const orgId = await getOrgId(currentUserId, request.user.organizationId);
    const { id } = request.params as { id: string };

    if (!orgId) {
      return reply.status(400).send({ success: false, error: { code: 'BAD_REQUEST', message: 'No org context' } });
    }

    try {
      const event = await app.prisma.calendarEvent.findUnique({
        where: { id },
        include: {
          rsvps: {
            include: {
              child: { select: { firstName: true, lastName: true } },
              parentUser: { select: { email: true, profile: { select: { firstName: true, lastName: true } } } }
            }
          }
        }
      });

      if (!event || event.organizationId !== orgId) {
        return reply.status(404).send({ success: false, error: { code: 'NOT_FOUND', message: 'Event not found.' } });
      }

      const yesCount = event.rsvps.filter(r => r.response === 'YES').length;
      const noCount = event.rsvps.filter(r => r.response === 'NO').length;

      return reply.send({
        success: true,
        data: {
          ...event,
          yesCount,
          noCount
        }
      });
    } catch (err: any) {
      app.log.error(err, 'Failed to fetch calendar event detail');
      return reply.status(500).send({ success: false, error: { code: 'DATABASE_ERROR', message: 'Failed to retrieve event detail.' } });
    }
  });

  // POST /api/v1/operations/calendar/:id/rsvp (PARENT only)
  app.post('/calendar/:id/rsvp', {
    preHandler: [app.authenticate, authorizeRoles('PARENT')]
  }, async (request, reply) => {
    const currentUserId = request.user.userId;
    const orgId = await getOrgId(currentUserId, request.user.organizationId);
    const { id } = request.params as { id: string };
    const { childId, response, notes } = request.body as { childId: string; response: 'YES' | 'NO'; notes?: string };

    if (!orgId) {
      return reply.status(400).send({ success: false, error: { code: 'BAD_REQUEST', message: 'No org context' } });
    }
    if (!childId || !response || (response !== 'YES' && response !== 'NO')) {
      return reply.status(400).send({ success: false, error: { code: 'VALIDATION_ERROR', message: 'childId and valid response (YES/NO) are required.' } });
    }

    try {
      const isLinked = await isParentLinkedToChild(currentUserId, childId);
      if (!isLinked) {
        return reply.status(403).send({ success: false, error: { code: 'FORBIDDEN', message: 'Access denied. Child is not registered under your profile.' } });
      }

      const rsvp = await app.prisma.calendarEventRSVP.upsert({
        where: {
          calendarEventId_parentUserId_childId: {
            calendarEventId: id,
            parentUserId: currentUserId,
            childId
          }
        },
        create: {
          organizationId: orgId,
          calendarEventId: id,
          parentUserId: currentUserId,
          childId,
          response,
          notes: notes || null
        },
        update: {
          response,
          notes: notes || null
        }
      });

      return reply.send({ success: true, data: rsvp });
    } catch (err: any) {
      app.log.error(err, 'Failed to record RSVP');
      return reply.status(500).send({ success: false, error: { code: 'DATABASE_ERROR', message: 'Failed to record RSVP response.' } });
    }
  });

  // ==========================================
  // ABSENCE REPORTING
  // ==========================================

  // POST /api/v1/operations/absences (PARENT only)
  app.post('/absences', {
    preHandler: [app.authenticate, authorizeRoles('PARENT')]
  }, async (request, reply) => {
    const currentUserId = request.user.userId;
    const orgId = await getOrgId(currentUserId, request.user.organizationId);

    if (!orgId) {
      return reply.status(400).send({ success: false, error: { code: 'BAD_REQUEST', message: 'No org context' } });
    }

    const { childId, startDate, endDate, reason } = request.body as {
      childId: string;
      startDate: string;
      endDate: string;
      reason: string;
    };

    if (!childId || !startDate || !endDate || !reason) {
      return reply.status(400).send({ success: false, error: { code: 'VALIDATION_ERROR', message: 'childId, startDate, endDate, and reason are required.' } });
    }

    try {
      const isLinked = await isParentLinkedToChild(currentUserId, childId);
      if (!isLinked) {
        return reply.status(403).send({ success: false, error: { code: 'FORBIDDEN', message: 'Access denied. Child is not registered under your profile.' } });
      }

      const absence = await app.prisma.absence.create({
        data: {
          organizationId: orgId,
          childId,
          parentUserId: currentUserId,
          startDate: new Date(startDate),
          endDate: new Date(endDate),
          reason
        },
        include: { child: true }
      });

      const child = absence.child;
      if (child.classId) {
        const classObj = await app.prisma.class.findUnique({
          where: { id: child.classId },
          include: { teacher: true }
        });

        if (classObj && classObj.teacher) {
          const teacherUserId = classObj.teacher.userId;

          // 1. Create in-app Notification
          const notification = await app.prisma.notification.create({
            data: {
              organizationId: orgId,
              userId: teacherUserId,
              title: `Child Absence reported: ${child.firstName}`,
              body: `${child.firstName} ${child.lastName} will be absent from ${new Date(startDate).toLocaleDateString()} to ${new Date(endDate).toLocaleDateString()}. Reason: ${reason}`,
              payload: {
                type: 'CHILD_ABSENCE',
                absenceId: absence.id,
                childId: child.id
              }
            }
          });

          // 2. Real-time broadcast to teacher
          app.socketService.sendToUser(teacherUserId, 'notification', notification);
        }
      }

      return reply.status(201).send({ success: true, data: absence });
    } catch (err: any) {
      app.log.error(err, 'Failed to log child absence');
      return reply.status(500).send({ success: false, error: { code: 'DATABASE_ERROR', message: 'Failed to record absence notification.' } });
    }
  });

  // GET /api/v1/operations/absences
  app.get('/absences', {
    preHandler: [app.authenticate]
  }, async (request, reply) => {
    const currentUserId = request.user.userId;
    const orgId = await getOrgId(currentUserId, request.user.organizationId);

    if (!orgId) {
      return reply.status(400).send({ success: false, error: { code: 'BAD_REQUEST', message: 'No org context' } });
    }

    try {
      if (request.user.role === 'PARENT') {
        const absences = await app.prisma.absence.findMany({
          where: { organizationId: orgId, parentUserId: currentUserId },
          include: { child: { select: { firstName: true, lastName: true } } },
          orderBy: { startDate: 'desc' }
        });
        return reply.send({ success: true, data: absences });
      } else if (request.user.role === 'TEACHER') {
        const staff = await app.prisma.staff.findUnique({
          where: { userId: currentUserId }
        });
        if (!staff) {
          return reply.send({ success: true, data: [] });
        }

        const classes = await app.prisma.class.findMany({
          where: { teacherId: staff.id },
          select: { id: true }
        });
        const classIds = classes.map(c => c.id);

        const absences = await app.prisma.absence.findMany({
          where: {
            organizationId: orgId,
            child: { classId: { in: classIds } }
          },
          include: {
            child: { select: { firstName: true, lastName: true } },
            parentUser: { select: { email: true, profile: { select: { firstName: true, lastName: true } } } }
          },
          orderBy: { startDate: 'desc' }
        });

        return reply.send({ success: true, data: absences });
      } else {
        const absences = await app.prisma.absence.findMany({
          where: { organizationId: orgId },
          include: {
            child: { select: { firstName: true, lastName: true } },
            parentUser: { select: { email: true, profile: { select: { firstName: true, lastName: true } } } }
          },
          orderBy: { startDate: 'desc' }
        });
        return reply.send({ success: true, data: absences });
      }
    } catch (err: any) {
      app.log.error(err, 'Failed to fetch absences');
      return reply.status(500).send({ success: false, error: { code: 'DATABASE_ERROR', message: 'Failed to retrieve absences.' } });
    }
  });

  const pdfService = new PdfService();

  // ==========================================
  // MULTI-BRANCH OPERATIONS (OWNER ONLY)
  // ==========================================

  // POST /api/v1/operations/branches
  app.post('/branches', {
    preHandler: [app.authenticate, authorizeRoles('OWNER')]
  }, async (request, reply) => {
    const currentUserId = request.user.userId;
    const orgId = await getOrgId(currentUserId, request.user.organizationId);

    if (!orgId) {
      return reply.status(400).send({ success: false, error: { code: 'BAD_REQUEST', message: 'No org context' } });
    }

    const { name, address, phone, settings } = request.body as {
      name: string;
      address?: string;
      phone?: string;
      settings?: any;
    };

    if (!name) {
      return reply.status(400).send({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Branch name is required.' } });
    }

    try {
      const branch = await app.prisma.organization.create({
        data: {
          name,
          address,
          phone,
          settings: settings || {},
          parentId: orgId
        }
      });

      // Record audit log
      await recordAuditLog(app, {
        organizationId: orgId,
        userId: currentUserId,
        action: 'CREATE_BRANCH',
        entityName: 'organization',
        entityId: branch.id,
        diff: { name, parentId: orgId }
      });

      return reply.status(201).send({ success: true, data: branch });
    } catch (err: any) {
      app.log.error(err, 'Failed to create branch');
      return reply.status(500).send({ success: false, error: { code: 'DATABASE_ERROR', message: 'Failed to create branch.' } });
    }
  });

  // GET /api/v1/operations/branches
  app.get('/branches', {
    preHandler: [app.authenticate, authorizeRoles('OWNER')]
  }, async (request, reply) => {
    const currentUserId = request.user.userId;
    const orgId = await getOrgId(currentUserId, request.user.organizationId);

    if (!orgId) {
      return reply.status(400).send({ success: false, error: { code: 'BAD_REQUEST', message: 'No org context' } });
    }

    try {
      const branches = await app.prisma.organization.findMany({
        where: { parentId: orgId },
        orderBy: { name: 'asc' }
      });

      return reply.send({ success: true, data: branches });
    } catch (err: any) {
      app.log.error(err, 'Failed to list branches');
      return reply.status(500).send({ success: false, error: { code: 'DATABASE_ERROR', message: 'Failed to retrieve branches.' } });
    }
  });

  // ==========================================
  // BUSINESS ANALYTICS & DASHBOARD METRICS
  // ==========================================

  // GET /api/v1/operations/analytics
  app.get('/analytics', {
    preHandler: [app.authenticate, authorizeRoles('OWNER', 'ADMIN', 'TEACHER', 'ACCOUNTANT')]
  }, async (request, reply) => {
    const currentUserId = request.user.userId;
    const orgId = await getOrgId(currentUserId, request.user.organizationId);

    if (!orgId) {
      return reply.status(400).send({ success: false, error: { code: 'BAD_REQUEST', message: 'No org context' } });
    }

    const { branchId } = request.query as { branchId?: string };

    try {
      let orgIds = [orgId];

      if (request.user.role === 'OWNER') {
        const branches = await app.prisma.organization.findMany({
          where: { parentId: orgId },
          select: { id: true }
        });
        const branchIds = branches.map(b => b.id);

        if (branchId) {
          // Verify access
          if (branchId !== orgId && !branchIds.includes(branchId)) {
            return reply.status(403).send({ success: false, error: { code: 'FORBIDDEN', message: 'Access denied to this branch.' } });
          }
          orgIds = [branchId];
        } else {
          // Consolidated mode: main org + all branches
          orgIds = [orgId, ...branchIds];
        }
      }

      // 1. Enrollment rate (enrolled vs capacity per enrollment period)
      const periods = await app.prisma.enrollmentPeriod.findMany({
        where: { organizationId: { in: orgIds } },
        include: {
          enrollments: {
            where: { status: 'APPROVED' }
          }
        }
      });

      const enrollmentRates = periods.map(p => ({
        id: p.id,
        name: p.name,
        capacity: p.capacity,
        enrolled: p.enrollments.length,
        rate: p.capacity > 0 ? (p.enrollments.length / p.capacity) * 100 : 0
      }));

      // 2. Attendance trends (daily present/absent/late rates over rolling 30 days)
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - 30);
      startDate.setUTCHours(0, 0, 0, 0);

      const attendanceLogs = await app.prisma.attendance.findMany({
        where: {
          organizationId: { in: orgIds },
          date: { gte: startDate }
        }
      });

      // Group by Date string
      const attendanceByDate: Record<string, { present: number; absent: number; late: number; total: number }> = {};
      
      attendanceLogs.forEach(att => {
        const dateStr = att.date.toISOString().split('T')[0];
        if (!attendanceByDate[dateStr]) {
          attendanceByDate[dateStr] = { present: 0, absent: 0, late: 0, total: 0 };
        }
        attendanceByDate[dateStr].total++;
        if (att.status === 'PRESENT') attendanceByDate[dateStr].present++;
        else if (att.status === 'ABSENT') attendanceByDate[dateStr].absent++;
        else if (att.status === 'TARDY') attendanceByDate[dateStr].late++;
      });

      const attendanceTrends = Object.entries(attendanceByDate)
        .map(([date, stats]) => ({
          date,
          present: stats.present,
          absent: stats.absent,
          late: stats.late,
          total: stats.total,
          presentRate: stats.total > 0 ? (stats.present / stats.total) * 100 : 0,
          absentRate: stats.total > 0 ? (stats.absent / stats.total) * 100 : 0,
          lateRate: stats.total > 0 ? (stats.late / stats.total) * 100 : 0
        }))
        .sort((a, b) => a.date.localeCompare(b.date));

      // 3. Revenue summary (total invoiced vs collected vs outstanding per period)
      // Map invoices to periods using enrollment children
      const revenueSummary = [];
      for (const p of periods) {
        const childrenIds = p.enrollments.map(e => e.childId);
        
        const invoices = await app.prisma.invoice.findMany({
          where: {
            childId: { in: childrenIds },
            organizationId: p.organizationId
          }
        });

        const totalInvoiced = invoices.reduce((sum, inv) => sum + inv.total, 0);
        const totalCollected = invoices.reduce((sum, inv) => sum + inv.paidAmount, 0);
        const totalOutstanding = totalInvoiced - totalCollected;

        revenueSummary.push({
          periodId: p.id,
          periodName: p.name,
          invoiced: totalInvoiced / 100, // dollars
          collected: totalCollected / 100,
          outstanding: totalOutstanding / 100
        });
      }

      // 4. Capacity utilization (children enrolled per class vs class capacity)
      const classes = await app.prisma.class.findMany({
        where: { organizationId: { in: orgIds } },
        include: {
          children: {
            where: { status: 'ACTIVE' }
          }
        }
      });

      const capacityUtilization = classes.map(c => ({
        id: c.id,
        name: c.name,
        capacity: c.capacity,
        enrolled: c.children.length,
        utilizationRate: c.capacity > 0 ? (c.children.length / c.capacity) * 100 : 0
      }));

      return reply.send({
        success: true,
        data: {
          enrollmentRates,
          attendanceTrends,
          revenueSummary,
          capacityUtilization
        }
      });

    } catch (err: any) {
      app.log.error(err, 'Failed to retrieve analytics metrics');
      return reply.status(500).send({ success: false, error: { code: 'DATABASE_ERROR', message: 'Failed to retrieve analytics dashboard data.' } });
    }
  });

  // ==========================================
  // AUDIT LOG VIEWER (ADMIN & OWNER ONLY)
  // ==========================================

  // GET /api/v1/operations/audit-logs
  app.get('/audit-logs', {
    preHandler: [app.authenticate, authorizeRoles('OWNER', 'ADMIN')]
  }, async (request, reply) => {
    const currentUserId = request.user.userId;
    const orgId = await getOrgId(currentUserId, request.user.organizationId);

    if (!orgId) {
      return reply.status(400).send({ success: false, error: { code: 'BAD_REQUEST', message: 'No org context' } });
    }

    const { page = '1', limit = '10' } = request.query as { page?: string; limit?: string };
    const p = Math.max(1, parseInt(page));
    const l = Math.max(1, Math.min(100, parseInt(limit)));
    const skip = (p - 1) * l;

    try {
      let orgIds = [orgId];

      if (request.user.role === 'OWNER') {
        const branches = await app.prisma.organization.findMany({
          where: { parentId: orgId },
          select: { id: true }
        });
        orgIds = [orgId, ...branches.map(b => b.id)];
      }

      const totalCount = await app.prisma.auditLog.count({
        where: { organizationId: { in: orgIds } }
      });

      const logs = await app.prisma.auditLog.findMany({
        where: { organizationId: { in: orgIds } },
        include: {
          user: {
            select: {
              email: true,
              profile: {
                select: {
                  firstName: true,
                  lastName: true
                }
              }
            }
          }
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: l
      });

      return reply.send({
        success: true,
        data: {
          logs,
          pagination: {
            total: totalCount,
            page: p,
            limit: l,
            totalPages: Math.ceil(totalCount / l)
          }
        }
      });
    } catch (err: any) {
      app.log.error(err, 'Failed to fetch audit logs');
      return reply.status(500).send({ success: false, error: { code: 'DATABASE_ERROR', message: 'Failed to retrieve audit records.' } });
    }
  });

  // ==========================================
  // DATA EXPORTS
  // ==========================================

  // GET /api/v1/operations/exports/attendance (CSV)
  app.get('/exports/attendance', {
    preHandler: [app.authenticate, authorizeRoles('OWNER', 'ADMIN', 'TEACHER')]
  }, async (request, reply) => {
    const currentUserId = request.user.userId;
    const orgId = await getOrgId(currentUserId, request.user.organizationId);
    const { classId, startDate, endDate } = request.query as { classId: string; startDate: string; endDate: string };

    if (!orgId) {
      return reply.status(400).send({ success: false, error: { code: 'BAD_REQUEST', message: 'No org context' } });
    }
    if (!classId || !startDate || !endDate) {
      return reply.status(400).send({ success: false, error: { code: 'VALIDATION_ERROR', message: 'classId, startDate, and endDate parameters are required.' } });
    }

    try {
      // Find Class and confirm it is within org
      const classObj = await app.prisma.class.findFirst({
        where: { id: classId, organizationId: orgId }
      });
      if (!classObj) {
        return reply.status(404).send({ success: false, error: { code: 'NOT_FOUND', message: 'Class not found.' } });
      }

      // Fetch attendance records
      const attendance = await app.prisma.attendance.findMany({
        where: {
          organizationId: orgId,
          child: { classId },
          date: {
            gte: new Date(startDate),
            lte: new Date(endDate)
          }
        },
        include: {
          child: true
        },
        orderBy: { date: 'asc' }
      });

      // Construct CSV content
      const headers = ['Date', 'Child Name', 'Class Name', 'Status', 'Check In Time', 'Check Out Time', 'Notes'];
      const rows = attendance.map(att => {
        const dateStr = att.date.toISOString().split('T')[0];
        const childName = `${att.child.firstName} ${att.child.lastName}`;
        const checkIn = att.checkInTime ? att.checkInTime.toISOString() : '';
        const checkOut = att.checkOutTime ? att.checkOutTime.toISOString() : '';
        const notes = att.notes ? att.notes.replace(/"/g, '""') : '';

        return [
          dateStr,
          `"${childName}"`,
          `"${classObj.name}"`,
          att.status,
          checkIn,
          checkOut,
          `"${notes}"`
        ].join(',');
      });

      const csvContent = [headers.join(','), ...rows].join('\n');

      reply
        .header('Content-Type', 'text/csv')
        .header('Content-Disposition', `attachment; filename="attendance-export-${classObj.name.replace(/\s+/g, '_')}.csv"`)
        .send(csvContent);

    } catch (err: any) {
      app.log.error(err, 'Failed to export attendance CSV');
      return reply.status(500).send({ success: false, error: { code: 'SERVER_ERROR', message: 'Failed to generate attendance CSV.' } });
    }
  });

  // GET /api/v1/operations/exports/financial (PDF)
  app.get('/exports/financial', {
    preHandler: [app.authenticate, authorizeRoles('OWNER', 'ADMIN', 'ACCOUNTANT')]
  }, async (request, reply) => {
    const currentUserId = request.user.userId;
    const orgId = await getOrgId(currentUserId, request.user.organizationId);
    const { periodId } = request.query as { periodId: string };

    if (!orgId) {
      return reply.status(400).send({ success: false, error: { code: 'BAD_REQUEST', message: 'No org context' } });
    }
    if (!periodId) {
      return reply.status(400).send({ success: false, error: { code: 'VALIDATION_ERROR', message: 'periodId parameter is required.' } });
    }

    try {
      const period = await app.prisma.enrollmentPeriod.findFirst({
        where: { id: periodId, organizationId: orgId },
        include: { organization: true }
      });
      if (!period) {
        return reply.status(404).send({ success: false, error: { code: 'NOT_FOUND', message: 'Enrollment campaign period not found.' } });
      }

      // Find children enrolled
      const enrollments = await app.prisma.enrollment.findMany({
        where: { enrollmentPeriodId: periodId, status: 'APPROVED' }
      });
      const childIds = enrollments.map(e => e.childId);

      // Fetch invoices
      const invoices = await app.prisma.invoice.findMany({
        where: {
          childId: { in: childIds },
          organizationId: orgId
        },
        include: {
          child: true,
          parent: {
            include: { profile: true }
          }
        },
        orderBy: { issueDate: 'desc' }
      });

      // Generate PDF
      const pdfBuffer = await pdfService.generateFinancialSummaryPdf(invoices, [], period.organization, period.name);

      reply
        .header('Content-Type', 'application/pdf')
        .header('Content-Disposition', `attachment; filename="financial-summary-${period.name.replace(/\s+/g, '_')}.pdf"`)
        .send(pdfBuffer);

    } catch (err: any) {
      app.log.error(err, 'Failed to export financial PDF');
      return reply.status(500).send({ success: false, error: { code: 'SERVER_ERROR', message: 'Failed to generate financial summary report PDF.' } });
    }
  });
};
