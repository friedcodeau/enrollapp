import fastify, { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import redis from '@fastify/redis';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import fp from 'fastify-plugin';
import { prisma, PrismaClient } from '@enroll/database';
import { ApiResponse } from '@enroll/shared';
import { authRoutes } from './routes/auth';
import { profileRoutes } from './routes/profiles';
import { enrollmentRoutes } from './routes/enrollment';
import { gradesRoutes } from './routes/grades';
import { classesRoutes } from './routes/classes';
import { staffRoutes } from './routes/staff';
import { invoicesRoutes } from './routes/invoices';
import { chatRoutes } from './routes/chat';
import { operationsRoutes } from './routes/operations';
import { QueueService } from './services/QueueService';
import { SocketService } from './services/SocketService';
import fastifyMultipart from '@fastify/multipart';

// Extend FastifyInstance type to include prisma, queueService, & socketService
declare module 'fastify' {
  interface FastifyInstance {
    prisma: PrismaClient;
    queueService: QueueService;
    socketService: SocketService;
    authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: { 
      userId?: string; 
      role?: string; 
      organizationId?: string | null; 
      type?: string; 
      orgId?: string;
      periodId?: string;
    };
    user: { 
      userId: string; 
      role: string; 
      organizationId: string | null; 
      type?: string; 
    };
  }
}

// Prisma Fastify Plugin
const prismaPlugin = fp(async (server: FastifyInstance) => {
  server.decorate('prisma', prisma);
  server.addHook('onClose', async (instance) => {
    await instance.prisma.$disconnect();
  });
});

export function buildApp(): FastifyInstance {
  const app = fastify({
    logger: {
      level: process.env.LOG_LEVEL || 'info',
      transport:
        process.env.NODE_ENV === 'development'
          ? {
              target: 'pino-pretty',
              options: {
                translateTime: 'HH:MM:ss Z',
                ignore: 'pid,hostname',
              },
            }
          : undefined,
    },
  });

  // 1. Register CORS
  app.register(cors, {
    origin: process.env.CORS_ORIGIN || '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  });

  // 2. Register JWT
  app.register(jwt, {
    secret: process.env.JWT_SECRET || 'super-secret-key-change-me-in-production',
  });

  // 3. Register Redis
  const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
  app.register(redis, {
    url: redisUrl,
  });

  // 4. Register Rate Limit
  app.register(rateLimit, {
    max: parseInt(process.env.RATE_LIMIT_MAX || '100'),
    timeWindow: process.env.RATE_LIMIT_WINDOW || '1 minute',
  });

  // 5. Register Prisma plugin
  app.register(prismaPlugin);

  // Register Multipart for file uploads
  app.register(fastifyMultipart, {
    limits: {
      fileSize: 50 * 1024 * 1024, // 50MB
    }
  });

  // Initialize SocketService after plugins are ready
  app.register(fp(async (server) => {
    const socketService = new SocketService(server);
    server.decorate('socketService', socketService);
    server.addHook('onClose', async (instance) => {
      await instance.socketService.close();
    });
  }));

  // Initialize QueueService and decorate app
  const queueService = new QueueService(app);
  app.decorate('queueService', queueService);
  app.addHook('onClose', async (instance) => {
    await instance.queueService.close();
  });

  // 6. Define authenticate decorator
  app.decorate('authenticate', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      await request.jwtVerify();
      
      const authHeader = request.headers.authorization;
      if (authHeader) {
        const token = authHeader.replace(/^Bearer\s+/i, '');
        const isBlocked = await app.redis.get(`blocklist:${token}`);
        if (isBlocked) {
          return reply.status(401).send({
            success: false,
            error: { code: 'UNAUTHORIZED', message: 'Token has been revoked. Please log in again.' }
          });
        }
      }
    } catch (err) {
      return reply.status(401).send({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'Authentication required.' }
      });
    }
  });

  // 7. Serve public directory statically
  const path = require('path');
  app.register(fastifyStatic, {
    root: path.resolve(__dirname, '../public'),
    prefix: '/public/',
  });

  // 8. Register Routes
  app.register(authRoutes, { prefix: '/api/v1/auth' });
  app.register(profileRoutes, { prefix: '/api/v1' });
  app.register(enrollmentRoutes, { prefix: '/api/v1' });
  app.register(gradesRoutes, { prefix: '/api/v1/grades' });
  app.register(classesRoutes, { prefix: '/api/v1/classes' });
  app.register(staffRoutes, { prefix: '/api/v1/staff' });
  app.register(invoicesRoutes, { prefix: '/api/v1/invoices' });
  app.register(chatRoutes, { prefix: '/api/v1/chat' });
  app.register(operationsRoutes, { prefix: '/api/v1/operations' });

  // 6. Global Error Handler
  app.setErrorHandler((error, request, reply) => {
    app.log.error(error);

    const statusCode = error.statusCode || 500;
    
    // Check for rate-limiting
    if (statusCode === 429) {
      const envelope: ApiResponse = {
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many requests, please try again later.',
        },
      };
      return reply.status(429).send(envelope);
    }

    // Check for JWT auth errors
    if (error.code === 'FAST_JWT_UNAUTHORIZED' || statusCode === 401) {
      const envelope: ApiResponse = {
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: error.message || 'Authentication required.',
        },
      };
      return reply.status(401).send(envelope);
    }

    // Check for validation errors (Fastify schema validations or Zod)
    if (error.validation) {
      const envelope: ApiResponse = {
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Request validation failed.',
          details: error.validation,
        },
      };
      return reply.status(400).send(envelope);
    }

    // General server error
    const isDev = process.env.NODE_ENV === 'development';
    const envelope: ApiResponse = {
      success: false,
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: isDev ? error.message : 'An unexpected error occurred.',
        details: isDev ? error.stack : undefined,
      },
    };
    return reply.status(statusCode).send(envelope);
  });

  // 7. Health Check Endpoint
  app.get('/api/v1/health', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      // Test Prisma Connection
      await app.prisma.$executeRaw`SELECT 1`;
      
      // Test Redis Connection
      if (app.redis) {
        await app.redis.ping();
      }

      const response: ApiResponse<{
        status: string;
        timestamp: string;
        services: { database: string; redis: string };
      }> = {
        success: true,
        data: {
          status: 'ok',
          timestamp: new Date().toISOString(),
          services: {
            database: 'connected',
            redis: app.redis ? 'connected' : 'disabled',
          },
        },
      };

      return reply.status(200).send(response);
    } catch (err: any) {
      app.log.error('Healthcheck failed', err);
      const response: ApiResponse = {
        success: false,
        error: {
          code: 'SERVICE_UNAVAILABLE',
          message: 'One or more downstream services are unavailable.',
          details: process.env.NODE_ENV === 'development' ? err.message : undefined,
        },
      };
      return reply.status(503).send(response);
    }
  });

  return app;
}
