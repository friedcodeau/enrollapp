import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { 
  CreateEnrollmentPeriodInputSchema, 
  SubmitEnrollmentInputSchema, 
  UpdateEnrollmentStatusInputSchema,
  ApiResponse 
} from '@enroll/shared';
import QRCode from 'qrcode';
import { S3Service } from '../services/S3Service';
import { recordAuditLog } from '../utils/audit';

export async function enrollmentRoutes(app: FastifyInstance) {
  const s3Service = new S3Service(app.log);

  // Helper auth check
  const authenticatePreHandler = async (request: FastifyRequest, reply: FastifyReply) => {
    await app.authenticate(request, reply);
  };

  // 1. Create Enrollment Period (OWNER/ADMIN)
  app.post('/enrollment-periods', { preHandler: [authenticatePreHandler] }, async (request: FastifyRequest, reply: FastifyReply) => {
    if (request.user.role !== 'OWNER' && request.user.role !== 'ADMIN') {
      const resp: ApiResponse = {
        success: false,
        error: { code: 'FORBIDDEN', message: 'Access restricted to school administrators.' }
      };
      return reply.status(403).send(resp);
    }

    const parsed = CreateEnrollmentPeriodInputSchema.safeParse(request.body);
    if (!parsed.success) {
      const resp: ApiResponse = {
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid enrollment period data.', details: parsed.error.format() }
      };
      return reply.status(400).send(resp);
    }

    const { name, startDate, endDate, capacity, feeStructure } = parsed.data;

    try {
      const period = await app.prisma.enrollmentPeriod.create({
        data: {
          organizationId: request.user.organizationId!,
          name,
          startDate,
          endDate,
          capacity,
          feeStructure: feeStructure as any,
          status: 'DRAFT'
        }
      });

      // Record audit log
      await recordAuditLog(app, {
        organizationId: request.user.organizationId!,
        userId: request.user.userId,
        action: 'CREATE_ENROLLMENT_PERIOD',
        entityName: 'enrollmentPeriod',
        entityId: period.id,
        diff: { name: period.name, capacity: period.capacity }
      });

      const resp: ApiResponse = {
        success: true,
        data: period
      };
      return reply.status(201).send(resp);
    } catch (err: any) {
      app.log.error(err, 'Failed to create enrollment period');
      const resp: ApiResponse = {
        success: false,
        error: { code: 'DATABASE_ERROR', message: 'Failed to create enrollment period.' }
      };
      return reply.status(500).send(resp);
    }
  });

  // 2. List Enrollment Periods (OWNER/ADMIN)
  app.get('/enrollment-periods', { preHandler: [authenticatePreHandler] }, async (request: FastifyRequest, reply: FastifyReply) => {
    if (request.user.role !== 'OWNER' && request.user.role !== 'ADMIN') {
      const resp: ApiResponse = {
        success: false,
        error: { code: 'FORBIDDEN', message: 'Access restricted to school administrators.' }
      };
      return reply.status(403).send(resp);
    }

    try {
      const periods = await app.prisma.enrollmentPeriod.findMany({
        where: { organizationId: request.user.organizationId! },
        orderBy: { createdAt: 'desc' }
      });

      const resp: ApiResponse = {
        success: true,
        data: periods
      };
      return reply.send(resp);
    } catch (err: any) {
      app.log.error(err, 'Failed to list enrollment periods');
      const resp: ApiResponse = {
        success: false,
        error: { code: 'DATABASE_ERROR', message: 'Failed to list enrollment periods.' }
      };
      return reply.status(500).send(resp);
    }
  });

  // 3. Generate signed enrollment link & QR code (OWNER/ADMIN)
  app.get('/enrollment-periods/:id/link', { preHandler: [authenticatePreHandler] }, async (request: FastifyRequest, reply: FastifyReply) => {
    if (request.user.role !== 'OWNER' && request.user.role !== 'ADMIN') {
      const resp: ApiResponse = {
        success: false,
        error: { code: 'FORBIDDEN', message: 'Access restricted to school administrators.' }
      };
      return reply.status(403).send(resp);
    }

    const { id } = request.params as { id: string };

    try {
      const period = await app.prisma.enrollmentPeriod.findFirst({
        where: { id, organizationId: request.user.organizationId! }
      });

      if (!period) {
        const resp: ApiResponse = {
          success: false,
          error: { code: 'NOT_FOUND', message: 'Enrollment period not found.' }
        };
        return reply.status(404).send(resp);
      }

      // Generate a signed 30-day token
      const token = app.jwt.sign(
        { orgId: request.user.organizationId!, periodId: period.id },
        { expiresIn: '30d' }
      );

      const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
      const sharableLink = `${appUrl}/enroll?token=${token}`;

      // Generate QR Code PNG buffer
      const qrBuffer = await QRCode.toBuffer(sharableLink, { type: 'png', margin: 2, width: 300 });

      // Upload QR Code to S3/Spaces
      const qrFileName = `qr_codes/period_${period.id}_${Date.now()}.png`;
      const qrCodeUrl = await s3Service.uploadFile(qrFileName, qrBuffer, 'image/png');

      // Update status to ACTIVE if it was DRAFT
      if (period.status === 'DRAFT') {
        await app.prisma.enrollmentPeriod.update({
          where: { id: period.id },
          data: { status: 'ACTIVE' }
        });
      }

      const resp: ApiResponse = {
        success: true,
        data: {
          sharableLink,
          qrCodeUrl
        }
      };
      return reply.send(resp);
    } catch (err: any) {
      app.log.error(err, 'Failed to generate enrollment period link');
      const resp: ApiResponse = {
        success: false,
        error: { code: 'ERROR', message: 'Failed to generate enrollment link.' }
      };
      return reply.status(500).send(resp);
    }
  });

  // 4. Public details decode (UNAUTHENTICATED)
  app.get('/enrollment-periods/public', async (request: FastifyRequest, reply: FastifyReply) => {
    const { token } = request.query as { token?: string };
    if (!token) {
      const resp: ApiResponse = {
        success: false,
        error: { code: 'MISSING_TOKEN', message: 'Enrollment token is required.' }
      };
      return reply.status(400).send(resp);
    }

    try {
      const decoded = app.jwt.verify<{ orgId: string; periodId: string }>(token);
      
      const org = await app.prisma.organization.findUnique({
        where: { id: decoded.orgId },
        select: { id: true, name: true, logoUrl: true, address: true, phone: true }
      });

      const period = await app.prisma.enrollmentPeriod.findUnique({
        where: { id: decoded.periodId }
      });

      if (!org || !period) {
        const resp: ApiResponse = {
          success: false,
          error: { code: 'NOT_FOUND', message: 'Invalid enrollment details.' }
        };
        return reply.status(404).send(resp);
      }

      // Fetch grades to let the parent select a target grade
      const grades = await app.prisma.grade.findMany({
        where: { organizationId: decoded.orgId },
        select: { id: true, name: true, description: true }
      });

      const resp: ApiResponse = {
        success: true,
        data: {
          organization: org,
          enrollmentPeriod: period,
          grades
        }
      };
      return reply.send(resp);
    } catch (err: any) {
      app.log.error(err, 'Failed to decode public enrollment token');
      const resp: ApiResponse = {
        success: false,
        error: { code: 'INVALID_TOKEN', message: 'The enrollment link is invalid or has expired.' }
      };
      return reply.status(400).send(resp);
    }
  });

  // 4a. Get parent's children (PARENT)
  app.get('/children', { preHandler: [authenticatePreHandler] }, async (request: FastifyRequest, reply: FastifyReply) => {
    if (request.user.role !== 'PARENT') {
      const resp: ApiResponse = {
        success: false,
        error: { code: 'FORBIDDEN', message: 'Access restricted to parents.' }
      };
      return reply.status(403).send(resp);
    }

    try {
      const links = await app.prisma.childParent.findMany({
        where: { parentId: request.user.userId },
        include: {
          child: {
            include: {
              grade: true
            }
          }
        }
      });

      const resp: ApiResponse = {
        success: true,
        data: links.map((l) => l.child)
      };
      return reply.send(resp);
    } catch (err: any) {
      app.log.error(err, 'Failed to fetch children');
      const resp: ApiResponse = {
        success: false,
        error: { code: 'DATABASE_ERROR', message: 'Failed to fetch child profiles.' }
      };
      return reply.status(500).send(resp);
    }
  });

  // 4b. Create Child Profile (PARENT)
  app.post('/children', { preHandler: [authenticatePreHandler] }, async (request: FastifyRequest, reply: FastifyReply) => {
    if (request.user.role !== 'PARENT') {
      const resp: ApiResponse = {
        success: false,
        error: { code: 'FORBIDDEN', message: 'Access restricted to parents.' }
      };
      return reply.status(403).send(resp);
    }

    const { CreateChildInputSchema } = await import('@enroll/shared');
    const parsed = CreateChildInputSchema.safeParse(request.body);
    if (!parsed.success) {
      const resp: ApiResponse = {
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid child details.', details: parsed.error.format() }
      };
      return reply.status(400).send(resp);
    }

    const { firstName, lastName, dateOfBirth, gender, medicalInfo, allergies, gradeId, authorizedPickups, organizationId } = parsed.data;

    try {
      if (!organizationId) {
        const resp: ApiResponse = {
          success: false,
          error: { code: 'VALIDATION_ERROR', message: 'organizationId is required.' }
        };
        return reply.status(400).send(resp);
      }

      const child = await app.prisma.$transaction(async (tx) => {
        const created = await tx.child.create({
          data: {
            organizationId,
            firstName,
            lastName,
            dateOfBirth,
            gender,
            medicalInfo,
            allergies,
            gradeId,
            authorizedPickups: authorizedPickups as any,
            status: 'ACTIVE'
          }
        });

        await tx.childParent.create({
          data: {
            childId: created.id,
            parentId: request.user.userId
          }
        });

        // Link parent user to the organization
        await tx.user.update({
          where: { id: request.user.userId },
          data: { organizationId }
        });

        return created;
      });

      const resp: ApiResponse = {
        success: true,
        data: child
      };
      return reply.status(201).send(resp);
    } catch (err: any) {
      app.log.error(err, 'Failed to create child profile');
      const resp: ApiResponse = {
        success: false,
        error: { code: 'DATABASE_ERROR', message: 'Failed to create child profile.' }
      };
      return reply.status(500).send(resp);
    }
  });

  // 5. Submit Enrollment Request (PARENT)
  app.post('/enrollments', { preHandler: [authenticatePreHandler] }, async (request: FastifyRequest, reply: FastifyReply) => {
    if (request.user.role !== 'PARENT') {
      const resp: ApiResponse = {
        success: false,
        error: { code: 'FORBIDDEN', message: 'Only parents can submit enrollment requests.' }
      };
      return reply.status(403).send(resp);
    }

    const parsed = SubmitEnrollmentInputSchema.safeParse(request.body);
    if (!parsed.success) {
      const resp: ApiResponse = {
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid enrollment submission data.', details: parsed.error.format() }
      };
      return reply.status(400).send(resp);
    }

    const { childId, enrollmentPeriodId } = parsed.data;

    try {
      // Verify parent owns the child
      const childParent = await app.prisma.childParent.findUnique({
        where: {
          childId_parentId: {
            childId,
            parentId: request.user.userId
          }
        }
      });

      if (!childParent) {
        const resp: ApiResponse = {
          success: false,
          error: { code: 'UNAUTHORIZED_ACCESS', message: 'You are not authorized to enroll this child.' }
        };
        return reply.status(403).send(resp);
      }

      const period = await app.prisma.enrollmentPeriod.findUnique({
        where: { id: enrollmentPeriodId }
      });

      if (!period) {
        const resp: ApiResponse = {
          success: false,
          error: { code: 'NOT_FOUND', message: 'Enrollment period not found.' }
        };
        return reply.status(404).send(resp);
      }

      // Check if child is already enrolled in this period
      const existing = await app.prisma.enrollment.findFirst({
        where: { childId, enrollmentPeriodId }
      });

      if (existing) {
        const resp: ApiResponse = {
          success: false,
          error: { code: 'ALREADY_SUBMITTED', message: 'An enrollment request has already been submitted for this child.' }
        };
        return reply.status(400).send(resp);
      }

      // Create enrollment request
      const enrollment = await app.prisma.enrollment.create({
        data: {
          organizationId: period.organizationId,
          childId,
          enrollmentPeriodId,
          status: 'PENDING'
        }
      });

      const resp: ApiResponse = {
        success: true,
        data: enrollment
      };
      return reply.status(201).send(resp);
    } catch (err: any) {
      app.log.error(err, 'Failed to submit enrollment request');
      const resp: ApiResponse = {
        success: false,
        error: { code: 'DATABASE_ERROR', message: 'Failed to submit enrollment request.' }
      };
      return reply.status(500).send(resp);
    }
  });

  // 6. List Enrollment Requests (OWNER/ADMIN)
  app.get('/enrollments', { preHandler: [authenticatePreHandler] }, async (request: FastifyRequest, reply: FastifyReply) => {
    if (request.user.role !== 'OWNER' && request.user.role !== 'ADMIN') {
      const resp: ApiResponse = {
        success: false,
        error: { code: 'FORBIDDEN', message: 'Access restricted to school administrators.' }
      };
      return reply.status(403).send(resp);
    }

    try {
      const enrollments = await app.prisma.enrollment.findMany({
        where: { organizationId: request.user.organizationId! },
        include: {
          child: {
            include: {
              grade: true,
              parents: {
                include: {
                  parent: {
                    select: {
                      id: true,
                      email: true,
                      phone: true,
                      profile: true
                    }
                  }
                }
              }
            }
          },
          enrollmentPeriod: true
        },
        orderBy: { submittedAt: 'desc' }
      });

      const resp: ApiResponse = {
        success: true,
        data: enrollments
      };
      return reply.send(resp);
    } catch (err: any) {
      app.log.error(err, 'Failed to list enrollments');
      const resp: ApiResponse = {
        success: false,
        error: { code: 'DATABASE_ERROR', message: 'Failed to fetch enrollment requests.' }
      };
      return reply.status(500).send(resp);
    }
  });

  // 7. Update Request Status (Approve/Waitlist/Reject) (OWNER/ADMIN)
  app.put('/enrollments/:id/status', { preHandler: [authenticatePreHandler] }, async (request: FastifyRequest, reply: FastifyReply) => {
    if (request.user.role !== 'OWNER' && request.user.role !== 'ADMIN') {
      const resp: ApiResponse = {
        success: false,
        error: { code: 'FORBIDDEN', message: 'Access restricted to school administrators.' }
      };
      return reply.status(403).send(resp);
    }

    const { id } = request.params as { id: string };
    const parsed = UpdateEnrollmentStatusInputSchema.safeParse(request.body);
    if (!parsed.success) {
      const resp: ApiResponse = {
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid enrollment status.', details: parsed.error.format() }
      };
      return reply.status(400).send(resp);
    }

    const { status } = parsed.data;

    try {
      const enrollment = await app.prisma.enrollment.findFirst({
        where: { id, organizationId: request.user.organizationId! },
        include: {
          child: {
            include: {
              parents: {
                include: {
                  parent: true
                }
              }
            }
          },
          enrollmentPeriod: {
            include: {
              organization: true
            }
          }
        }
      });

      if (!enrollment) {
        const resp: ApiResponse = {
          success: false,
          error: { code: 'NOT_FOUND', message: 'Enrollment request not found.' }
        };
        return reply.status(404).send(resp);
      }

      const oldStatus = enrollment.status;

      // Update Enrollment status in DB
      const updatedEnrollment = await app.prisma.enrollment.update({
        where: { id },
        data: {
          status,
          processedAt: new Date()
        }
      });

      // Record audit log
      await recordAuditLog(app, {
        organizationId: request.user.organizationId!,
        userId: request.user.userId,
        action: 'UPDATE_ENROLLMENT_STATUS',
        entityName: 'enrollment',
        entityId: id,
        diff: { before: oldStatus, after: status }
      });

      // A. If promoted to APPROVED: queue BullMQ email notification
      if (status === 'APPROVED') {
        const parentUser = enrollment.child.parents[0]?.parent;
        if (parentUser) {
          await app.queueService.addWaitlistPromotionJob(
            parentUser.email,
            `${enrollment.child.firstName} ${enrollment.child.lastName}`,
            enrollment.enrollmentPeriod.organization.name
          );
        }
      }

      // B. If a spot opens due to a rejection/withdrawal, automatically promote the next waitlisted parent
      if (oldStatus === 'APPROVED' && (status === 'REJECTED' || status === 'WITHDRAWN')) {
        // Find next waitlisted parent in line (ASC by submission)
        const nextWaitlisted = await app.prisma.enrollment.findFirst({
          where: {
            enrollmentPeriodId: enrollment.enrollmentPeriodId,
            status: 'WAITLISTED'
          },
          orderBy: { submittedAt: 'asc' },
          include: {
            child: {
              include: {
                parents: {
                  include: {
                    parent: true
                  }
                }
              }
            },
            enrollmentPeriod: {
              include: {
                organization: true
              }
            }
          }
        });

        if (nextWaitlisted) {
          // Count active approved requests for this period
          const approvedCount = await app.prisma.enrollment.count({
            where: {
              enrollmentPeriodId: enrollment.enrollmentPeriodId,
              status: 'APPROVED'
            }
          });

          // Check if space remains
          if (approvedCount < enrollment.enrollmentPeriod.capacity) {
            // Automatically promote
            await app.prisma.enrollment.update({
              where: { id: nextWaitlisted.id },
              data: {
                status: 'APPROVED',
                processedAt: new Date()
              }
            });

            // Queue BullMQ email notification
            const parentUser = nextWaitlisted.child.parents[0]?.parent;
            if (parentUser) {
              await app.queueService.addWaitlistPromotionJob(
                parentUser.email,
                `${nextWaitlisted.child.firstName} ${nextWaitlisted.child.lastName}`,
                nextWaitlisted.enrollmentPeriod.organization.name
              );
            }
          }
        }
      }

      const resp: ApiResponse = {
        success: true,
        data: updatedEnrollment
      };
      return reply.send(resp);
    } catch (err: any) {
      app.log.error(err, 'Failed to update enrollment status');
      const resp: ApiResponse = {
        success: false,
        error: { code: 'DATABASE_ERROR', message: 'Failed to update enrollment status.' }
      };
      return reply.status(500).send(resp);
    }
  });
}
