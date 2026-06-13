import { Server } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { FastifyInstance } from 'fastify';

export class SocketService {
  private io: Server;

  constructor(private app: FastifyInstance) {
    this.app.log.info('[Socket Service] Initializing Socket.io server...');

    const pubClient = this.app.redis;
    // Create the subscriber client duplicate
    const subClient = pubClient.duplicate();

    this.io = new Server(this.app.server, {
      cors: {
        origin: process.env.CORS_ORIGIN || '*',
        methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
        credentials: true,
      },
      transports: ['websocket', 'polling'],
    });

    // Attach Redis adapter for horizontal scaling
    this.io.adapter(createAdapter(pubClient, subClient));

    // Handle authentication middleware
    this.io.use((socket, next) => {
      const authHeader = 
        socket.handshake.auth?.token || 
        socket.handshake.headers?.authorization;

      if (!authHeader) {
        this.app.log.warn('[Socket Service] Connection rejected: Missing token.');
        return next(new Error('Authentication required: Token missing'));
      }

      try {
        const token = authHeader.replace(/^Bearer\s+/i, '');
        const decoded = this.app.jwt.verify(token) as any;
        
        if (!decoded || !decoded.userId) {
          return next(new Error('Authentication required: Invalid payload'));
        }

        socket.data.user = {
          userId: decoded.userId,
          role: decoded.role || 'PARENT',
          organizationId: decoded.organizationId || null,
        };

        next();
      } catch (err) {
        this.app.log.warn(`[Socket Service] Connection rejected: Invalid token. Error: ${err}`);
        return next(new Error('Authentication required: Invalid or expired token'));
      }
    });

    // Connection Lifecycle
    this.io.on('connection', async (socket) => {
      const { userId, organizationId } = socket.data.user;
      this.app.log.info(`[Socket Service] User connected: ${userId} (Role: ${socket.data.user.role})`);

      // 1. Join personal room for direct 1-to-1 notifications/events
      socket.join(`user:${userId}`);

      // 2. Fetch and join all active group channels
      try {
        const memberships = await this.app.prisma.chatGroupMember.findMany({
          where: { userId },
          select: { chatGroupId: true },
        });

        for (const membership of memberships) {
          socket.join(`group:${membership.chatGroupId}`);
        }
        this.app.log.debug(`[Socket Service] User ${userId} joined ${memberships.length} room(s).`);
      } catch (err) {
        this.app.log.error(err, `[Socket Service] Failed to register rooms for user ${userId}`);
      }

      socket.on('disconnect', () => {
        this.app.log.info(`[Socket Service] User disconnected: ${userId}`);
      });
    });
  }

  /**
   * Broadcast message payload inline to all online group members
   */
  broadcastMessage(chatGroupId: string, message: any) {
    this.app.log.debug(`[Socket Service] Broadcasting message to group:${chatGroupId}`);
    this.io.to(`group:${chatGroupId}`).emit('message', message);
  }

  /**
   * Send direct event to a specific user (e.g., unread counters, in-app triggers)
   */
  sendToUser(userId: string, event: string, payload: any) {
    this.app.log.debug(`[Socket Service] Sending direct event "${event}" to user:${userId}`);
    this.io.to(`user:${userId}`).emit(event, payload);
  }

  /**
   * Add active client connections for a user to a group room dynamically
   */
  async joinUserToGroup(userId: string, chatGroupId: string) {
    try {
      const sockets = await this.io.in(`user:${userId}`).fetchSockets();
      this.app.log.debug(`[Socket Service] Join user:${userId} to group:${chatGroupId} across ${sockets.length} active socket(s).`);
      for (const socket of sockets) {
        socket.join(`group:${chatGroupId}`);
      }
    } catch (err) {
      this.app.log.error(err, `[Socket Service] Failed to join user:${userId} to group:${chatGroupId}`);
    }
  }

  /**
   * Terminate socket references cleanly on server shutdown
   */
  async close() {
    this.app.log.info('[Socket Service] Closing Socket.io server connections...');
    this.io.close();
  }
}
