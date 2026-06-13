import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { RecordPaymentInputSchema, ApiResponse } from '@enroll/shared';
import { authorizeRoles } from '../middleware/rbac';
import { PdfService } from '../services/PdfService';
import { S3Service } from '../services/S3Service';
import { recordAuditLog } from '../utils/audit';

export const invoicesRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  const pdfService = new PdfService();
  const s3Service = new S3Service(app.log);

  // Helper camelCase converter for fee names
  function formatFeeName(str: string) {
    return str
      .replace(/([A-Z])/g, ' $1')
      .replace(/^./, (s) => s.toUpperCase());
  }

  // Helper currency formatter for email
  const formatCurrency = (cents: number) => `$${(cents / 100).toFixed(2)}`;

  // 1. GET /api/v1/invoices
  app.get('/', {
    preHandler: [app.authenticate]
  }, async (request, reply) => {
    const { role, userId, organizationId } = request.user;

    try {
      if (role === 'PARENT') {
        const invoices = await app.prisma.invoice.findMany({
          where: { parentId: userId },
          include: {
            child: true,
            organization: true,
            payments: true
          },
          orderBy: { createdAt: 'desc' }
        });
        return reply.send({ success: true, data: invoices });
      } else if (['OWNER', 'ADMIN', 'ACCOUNTANT'].includes(role)) {
        if (!organizationId) {
          return reply.status(400).send({ success: false, error: { code: 'BAD_REQUEST', message: 'No org context' } });
        }
        const invoices = await app.prisma.invoice.findMany({
          where: { organizationId },
          include: {
            child: true,
            parent: {
              select: {
                email: true,
                profile: true
              }
            },
            payments: true
          },
          orderBy: { createdAt: 'desc' }
        });
        return reply.send({ success: true, data: invoices });
      } else {
        return reply.status(403).send({ success: false, error: { code: 'FORBIDDEN', message: 'Unauthorized role' } });
      }
    } catch (err: any) {
      app.log.error(err, 'Failed to fetch invoices');
      return reply.status(500).send({ success: false, error: { code: 'DATABASE_ERROR', message: 'Failed to fetch invoices.' } });
    }
  });

  // 2. POST /api/v1/invoices/enrollment-periods/:id/generate
  app.post('/enrollment-periods/:id/generate', {
    preHandler: [app.authenticate, authorizeRoles('OWNER', 'ADMIN', 'ACCOUNTANT')]
  }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const orgId = request.user.organizationId!;
    const body = (request.body || {}) as { dueDate?: string };

    const due = body.dueDate 
      ? new Date(body.dueDate) 
      : new Date(Date.now() + 14 * 24 * 60 * 60 * 1000); // Default 14 days

    try {
      // Find Enrollment Period
      const period = await app.prisma.enrollmentPeriod.findFirst({
        where: { id, organizationId: orgId }
      });
      if (!period) {
        return reply.status(404).send({ success: false, error: { code: 'NOT_FOUND', message: 'Enrollment period not found.' } });
      }

      // Find Approved Enrollments
      const enrollments = await app.prisma.enrollment.findMany({
        where: { enrollmentPeriodId: id, status: 'APPROVED' },
        include: {
          child: {
            include: {
              parents: {
                include: {
                  parent: {
                    include: { profile: true }
                  }
                }
              }
            }
          },
          organization: true
        }
      });

      if (enrollments.length === 0) {
        return reply.send({ success: true, data: { generatedCount: 0, message: 'No approved enrollments in this period.' } });
      }

      // Parse fee structure
      const feeStructure = (period.feeStructure || {}) as Record<string, number>;
      const feeItems = Object.entries(feeStructure).map(([key, val]) => {
        const amountCents = val < 5000 ? val * 100 : val; // Convert to cents if in dollars
        return {
          description: formatFeeName(key),
          unitAmount: amountCents,
          amount: amountCents
        };
      });

      if (feeItems.length === 0) {
        return reply.status(400).send({ success: false, error: { code: 'BAD_REQUEST', message: 'Enrollment period has no configured fees.' } });
      }

      const subtotal = feeItems.reduce((acc, item) => acc + item.amount, 0);
      const tax = 0;
      const total = subtotal + tax;

      let generatedCount = 0;

      for (const enroll of enrollments) {
        const child = enroll.child;
        const parentRelation = child.parents[0];
        if (!parentRelation) {
          app.log.warn(`Skipping child ${child.id}: No parent associated.`);
          continue;
        }

        const parent = parentRelation.parent;

        // Check duplicate invoice
        const existingInvoice = await app.prisma.invoice.findFirst({
          where: {
            organizationId: orgId,
            childId: child.id,
            parentId: parent.id,
            total // matching the same total/period context
          }
        });
        if (existingInvoice) {
          continue;
        }

        // 1. Create Invoice & Line Items in Transaction
        const invoice = await app.prisma.$transaction(async (tx) => {
          const createdInvoice = await tx.invoice.create({
            data: {
              organizationId: orgId,
              childId: child.id,
              parentId: parent.id,
              status: 'SENT',
              issueDate: new Date(),
              dueDate: due,
              subtotal,
              tax,
              total,
              paidAmount: 0
            }
          });

          await tx.invoiceLineItem.createMany({
            data: feeItems.map((item) => ({
              ...item,
              organizationId: orgId,
              invoiceId: createdInvoice.id,
              quantity: 1
            }))
          });

          return createdInvoice;
        });

        // 2. Generate PDF using PdfService
        const pdfBuffer = await pdfService.generateInvoicePdf(invoice, enroll.organization, child, parent, feeItems);
        
        // 3. Upload PDF using S3Service
        const filename = `invoice-${invoice.id.substring(0, 8)}.pdf`;
        const pdfUrl = await s3Service.uploadFile(filename, pdfBuffer, 'application/pdf');

        // 4. Update Invoice with pdfUrl
        await app.prisma.invoice.update({
          where: { id: invoice.id },
          data: { pdfUrl }
        });

        // 5. Calculate delay and queue reminder
        const delayMs = Math.max(0, due.getTime() - 3 * 24 * 60 * 60 * 1000 - Date.now());
        await app.queueService.addInvoiceReminderJob(
          parent.email,
          `${child.firstName} ${child.lastName}`,
          enroll.organization.name,
          formatCurrency(total),
          due.toLocaleDateString(),
          pdfUrl,
          delayMs
        );

        generatedCount++;
      }

      // Record audit log
      if (generatedCount > 0) {
        await recordAuditLog(app, {
          organizationId: orgId,
          userId: request.user.userId,
          action: 'GENERATE_INVOICES_BATCH',
          entityName: 'enrollmentPeriod',
          entityId: id,
          diff: { count: generatedCount }
        });
      }

      return reply.status(201).send({
        success: true,
        data: {
          generatedCount,
          message: `Successfully generated ${generatedCount} invoices for this period.`
        }
      });

    } catch (err: any) {
      app.log.error(err, 'Failed to generate invoices');
      return reply.status(500).send({ success: false, error: { code: 'SERVER_ERROR', message: err.message } });
    }
  });

  // 3. POST /api/v1/invoices/:id/pay
  app.post('/:id/pay', {
    preHandler: [app.authenticate, authorizeRoles('OWNER', 'ADMIN', 'ACCOUNTANT')]
  }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const orgId = request.user.organizationId!;

    const parsed = RecordPaymentInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid payment data', details: parsed.error.format() } });
    }

    const { provider, transactionReference, amount } = parsed.data;

    try {
      const invoice = await app.prisma.invoice.findFirst({
        where: { id, organizationId: orgId }
      });

      if (!invoice) {
        return reply.status(404).send({ success: false, error: { code: 'NOT_FOUND', message: 'Invoice not found.' } });
      }

      // Strategy Pattern branching
      if (provider === 'BML') {
        return reply.send({
          success: true,
          data: {
            status: 'PENDING',
            message: 'BML gateway integration stub. Payment processing deferred.'
          }
        });
      }

      // Manual payment Strategy:
      const updatedInvoice = await app.prisma.$transaction(async (tx) => {
        const newPaidAmount = invoice.paidAmount + amount;
        const newStatus = newPaidAmount >= invoice.total ? 'PAID' : 'SENT';

        const inv = await tx.invoice.update({
          where: { id },
          data: {
            paidAmount: newPaidAmount,
            status: newStatus as any
          }
        });

        const payment = await tx.payment.create({
          data: {
            organizationId: orgId,
            invoiceId: id,
            amount,
            provider: 'CASH', // default manual cash/bank transfer record
            status: 'SUCCEEDED',
            transactionReference
          }
        });

        return { inv, payment };
      });

      // Record audit log
      await recordAuditLog(app, {
        organizationId: orgId,
        userId: request.user.userId,
        action: 'RECORD_PAYMENT',
        entityName: 'invoice',
        entityId: id,
        diff: { amount, status: updatedInvoice.inv.status, paidAmount: updatedInvoice.inv.paidAmount }
      });

      return reply.send({
        success: true,
        data: {
          invoice: updatedInvoice.inv,
          payment: updatedInvoice.payment,
          message: 'Payment recorded successfully.'
        }
      });

    } catch (err: any) {
      app.log.error(err, 'Failed to record payment');
      return reply.status(500).send({ success: false, error: { code: 'DATABASE_ERROR', message: 'Failed to record payment.' } });
    }
  });
};
