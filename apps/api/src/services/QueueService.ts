import { Queue, Worker, Job } from 'bullmq';
import { EmailService } from './EmailService';
import { FastifyInstance } from 'fastify';

const QUEUE_NAME = 'enrollment-queue';
const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';

interface WaitlistJobData {
  email: string;
  childName: string;
  orgName: string;
  amount?: string;
  dueDate?: string;
  pdfUrl?: string;
  attendanceId?: string;
  deadline?: string;
}

export class QueueService {
  private queue: Queue;
  private worker: Worker;

  constructor(private app: FastifyInstance) {
    this.app.log.info('[Queue Service] Initializing BullMQ queues...');

    let connectionConfig: any;
    
    try {
      const url = new URL(REDIS_URL);
      connectionConfig = {
        host: url.hostname || 'localhost',
        port: url.port ? parseInt(url.port) : 6379,
        maxRetriesPerRequest: null,
      };
      if (url.username) {
        connectionConfig.username = url.username;
      }
      if (url.password) {
        connectionConfig.password = url.password;
      }
    } catch {
      connectionConfig = {
        host: 'localhost',
        port: 6379,
        maxRetriesPerRequest: null,
      };
    }

    this.queue = new Queue(QUEUE_NAME, {
      connection: connectionConfig,
    });

    const emailService = new EmailService(this.app.log);

    this.worker = new Worker(
      QUEUE_NAME,
      async (job: Job<WaitlistJobData>) => {
        this.app.log.info(`[Queue Service] Processing job ${job.id} of name ${job.name}`);
        const { email, childName, orgName, amount, dueDate, pdfUrl, attendanceId } = job.data;
        
        if (job.name === 'send-promotion-email') {
          await emailService.sendWaitlistPromotion(email, childName, orgName);
        } else if (job.name === 'send-invoice-reminder') {
          await emailService.sendInvoiceReminder(email, childName, orgName, amount!, dueDate!, pdfUrl!);
        } else if (job.name === 'check-late-pickup') {
          if (!attendanceId) return;

          // Fetch attendance record
          const attendance = await this.app.prisma.attendance.findUnique({
            where: { id: attendanceId },
            include: {
              child: {
                include: {
                  parents: {
                    include: {
                      parent: {
                        include: {
                          profile: true
                        }
                      }
                    }
                  }
                }
              },
              organization: true
            }
          });

          if (attendance && (attendance.status === 'PRESENT' || attendance.status === 'TARDY') && !attendance.checkOutTime) {
            this.app.log.warn(`[Queue Service] Child ${attendance.child.firstName} has NOT checked out by deadline. Sending alerts.`);
            
            const settings = attendance.organization.settings as any;
            const deadline = settings?.pickupDeadline || "18:00";

            for (const cp of attendance.child.parents) {
              const parentUser = cp.parent;
              const cName = `${attendance.child.firstName} ${attendance.child.lastName}`;
              
              // 1. Send Late Pickup Email
              await emailService.sendLatePickupAlert(parentUser.email, cName, attendance.organization.name, deadline);

              // 2. Create in-app Notification
              const notification = await this.app.prisma.notification.create({
                data: {
                  organizationId: attendance.organizationId,
                  userId: parentUser.id,
                  title: 'Late Pickup Warning Alert',
                  body: `${attendance.child.firstName} has not been checked out of ${attendance.organization.name} by the configured pickup deadline of ${deadline}. Please contact staff immediately.`,
                  payload: {
                    type: 'LATE_PICKUP',
                    attendanceId: attendance.id,
                    childId: attendance.childId
                  }
                }
              });

              // 3. Emit real-time event to socket
              this.app.socketService.sendToUser(parentUser.id, 'notification', notification);
            }
          }
        }
      },
      {
        connection: connectionConfig,
      }
    );

    this.worker.on('completed', (job) => {
      this.app.log.info(`[Queue Service] Job ${job.id} completed successfully.`);
    });

    this.worker.on('failed', (job, err) => {
      this.app.log.error(err, `[Queue Service] Job ${job?.id} failed`);
    });
  }

  async addWaitlistPromotionJob(email: string, childName: string, orgName: string): Promise<void> {
    this.app.log.info(`[Queue Service] Adding waitlist promotion job for ${childName} (${email}) to queue`);
    await this.queue.add('send-promotion-email', {
      email,
      childName,
      orgName,
    }, {
      attempts: 3,
      backoff: {
        type: 'exponential',
        delay: 5000,
      }
    });
  }

  async addInvoiceReminderJob(
    email: string,
    childName: string,
    orgName: string,
    amount: string,
    dueDate: string,
    pdfUrl: string,
    delayMs: number
  ): Promise<void> {
    this.app.log.info(`[Queue Service] Adding invoice reminder job for ${childName} (${email}) to queue, delay: ${delayMs}ms`);
    await this.queue.add('send-invoice-reminder', {
      email,
      childName,
      orgName,
      amount,
      dueDate,
      pdfUrl,
    }, {
      attempts: 3,
      backoff: {
        type: 'exponential',
        delay: 5000,
      },
      delay: delayMs
    });
  }

  async addLatePickupJob(attendanceId: string, delayMs: number): Promise<void> {
    this.app.log.info(`[Queue Service] Adding late pickup check job for attendance ID ${attendanceId} to queue, delay: ${delayMs}ms`);
    await this.queue.add('check-late-pickup', {
      attendanceId,
    }, {
      attempts: 3,
      backoff: {
        type: 'exponential',
        delay: 5000,
      },
      delay: delayMs
    });
  }

  async close(): Promise<void> {
    await this.queue.close();
    await this.worker.close();
  }
}
