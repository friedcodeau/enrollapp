import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { authorizeRoles } from '../middleware/rbac';
import { S3Service } from '../services/S3Service';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { pipeline } from 'stream/promises';
import fs from 'fs';
import path from 'path';

export const chatRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  const s3Service = new S3Service(app.log);

  // 1. GET /api/v1/chat/groups
  // List all conversations the authenticated user belongs to
  app.get('/groups', {
    preHandler: [app.authenticate]
  }, async (request, reply) => {
    const currentUserId = request.user.userId;
    let orgId = request.user.organizationId;

    if (!orgId) {
      const dbUser = await app.prisma.user.findUnique({
        where: { id: currentUserId },
        select: { organizationId: true }
      });
      orgId = dbUser?.organizationId || null;
    }

    if (!orgId) {
      return reply.status(400).send({ success: false, error: { code: 'BAD_REQUEST', message: 'No org context' } });
    }

    try {
      // Find all groups the user belongs to
      const memberships = await app.prisma.chatGroupMember.findMany({
        where: { userId: currentUserId, organizationId: orgId },
        include: {
          chatGroup: {
            include: {
              members: {
                include: {
                  user: {
                    select: {
                      id: true,
                      email: true,
                      role: true,
                      profile: true
                    }
                  }
                }
              }
            }
          }
        }
      });

      const data = [];

      for (const membership of memberships) {
        const group = membership.chatGroup;

        // 1. Find last message
        const lastMessage = await app.prisma.message.findFirst({
          where: { chatGroupId: group.id },
          include: {
            sender: {
              select: {
                id: true,
                email: true,
                profile: true
              }
            }
          },
          orderBy: { createdAt: 'desc' }
        });

        // 2. Count unread messages (newer than membership.lastReadAt and not sent by current user)
        const unreadCount = await app.prisma.message.count({
          where: {
            chatGroupId: group.id,
            createdAt: { gt: membership.lastReadAt },
            senderId: { not: currentUserId }
          }
        });

        // 3. Resolve direct chat title/avatar
        let name = group.name;
        let avatarUrl: string | null = null;
        let otherUser: any = null;

        if (group.isPrivate) {
          const otherMember = group.members.find(m => m.userId !== currentUserId);
          if (otherMember) {
            otherUser = otherMember.user;
            const p = otherUser.profile;
            name = p?.firstName || p?.lastName 
              ? `${p.firstName || ''} ${p.lastName || ''}`.trim()
              : otherUser.email;
            avatarUrl = p?.avatarUrl || null;
          }
        }

        data.push({
          id: group.id,
          name,
          description: group.description,
          isPrivate: group.isPrivate,
          classId: group.classId,
          gradeId: group.gradeId,
          avatarUrl,
          unreadCount,
          lastMessage: lastMessage ? {
            id: lastMessage.id,
            content: lastMessage.content,
            type: lastMessage.type,
            createdAt: lastMessage.createdAt,
            sender: {
              id: lastMessage.sender.id,
              name: lastMessage.sender.profile 
                ? `${lastMessage.sender.profile.firstName || ''} ${lastMessage.sender.profile.lastName || ''}`.trim()
                : lastMessage.sender.email
            }
          } : null,
          otherUser: otherUser ? {
            id: otherUser.id,
            email: otherUser.email,
            role: otherUser.role
          } : null
        });
      }

      // Sort by last message date desc, fallback to group creation date
      data.sort((a, b) => {
        const timeA = a.lastMessage ? new Date(a.lastMessage.createdAt).getTime() : 0;
        const timeB = b.lastMessage ? new Date(b.lastMessage.createdAt).getTime() : 0;
        return timeB - timeA;
      });

      return reply.send({ success: true, data });
    } catch (err: any) {
      app.log.error(err, 'Failed to fetch chat groups');
      return reply.status(500).send({ success: false, error: { code: 'DATABASE_ERROR', message: 'Failed to fetch conversations.' } });
    }
  });

  // 2. GET /api/v1/chat/groups/:id/messages
  // Fetch messages in a specific group chat
  app.get('/groups/:id/messages', {
    preHandler: [app.authenticate]
  }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const currentUserId = request.user.userId;

    try {
      // Verify membership
      const membership = await app.prisma.chatGroupMember.findUnique({
        where: { chatGroupId_userId: { chatGroupId: id, userId: currentUserId } }
      });
      if (!membership) {
        return reply.status(403).send({ success: false, error: { code: 'FORBIDDEN', message: 'Access denied to this chat group.' } });
      }

      const messages = await app.prisma.message.findMany({
        where: { chatGroupId: id },
        include: {
          sender: {
            select: {
              id: true,
              email: true,
              role: true,
              profile: {
                select: {
                  firstName: true,
                  lastName: true,
                  avatarUrl: true
                }
              }
            }
          }
        },
        orderBy: { createdAt: 'asc' }
      });

      // Map response format
      const formatted = messages.map(msg => ({
        id: msg.id,
        content: msg.content,
        type: msg.type,
        fileUrl: msg.fileUrl,
        fileMetadata: msg.fileMetadata,
        isSystem: msg.isSystem,
        createdAt: msg.createdAt,
        sender: {
          id: msg.sender.id,
          email: msg.sender.email,
          role: msg.sender.role,
          name: msg.sender.profile 
            ? `${msg.sender.profile.firstName || ''} ${msg.sender.profile.lastName || ''}`.trim()
            : msg.sender.email,
          avatarUrl: msg.sender.profile?.avatarUrl || null
        }
      }));

      return reply.send({ success: true, data: formatted });
    } catch (err: any) {
      app.log.error(err, 'Failed to fetch chat messages');
      return reply.status(500).send({ success: false, error: { code: 'DATABASE_ERROR', message: 'Failed to fetch messages.' } });
    }
  });

  // 3. POST /api/v1/chat/groups/:id/messages
  // Post a new message to a conversation thread
  app.post('/groups/:id/messages', {
    preHandler: [app.authenticate]
  }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const currentUserId = request.user.userId;
    let orgId = request.user.organizationId;

    if (!orgId) {
      const dbUser = await app.prisma.user.findUnique({
        where: { id: currentUserId },
        select: { organizationId: true }
      });
      orgId = dbUser?.organizationId || null;
    }

    const body = (request.body || {}) as { content: string; type?: string; fileUrl?: string; fileMetadata?: any };

    if (!body.content && !body.fileUrl) {
      return reply.status(400).send({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Message content or attachment is required.' } });
    }

    try {
      // Verify membership
      const membership = await app.prisma.chatGroupMember.findUnique({
        where: { chatGroupId_userId: { chatGroupId: id, userId: currentUserId } }
      });
      if (!membership) {
        return reply.status(403).send({ success: false, error: { code: 'FORBIDDEN', message: 'Access denied.' } });
      }

      // Create message
      const msg = await app.prisma.message.create({
        data: {
          organizationId: orgId!,
          chatGroupId: id,
          senderId: currentUserId,
          content: body.content || '',
          type: body.type || 'TEXT',
          fileUrl: body.fileUrl || null,
          fileMetadata: body.fileMetadata ? (body.fileMetadata as any) : null
        },
        include: {
          sender: {
            select: {
              id: true,
              email: true,
              role: true,
              profile: {
                select: {
                  firstName: true,
                  lastName: true,
                  avatarUrl: true
                }
              }
            }
          }
        }
      });

      const formatted = {
        id: msg.id,
        chatGroupId: msg.chatGroupId,
        content: msg.content,
        type: msg.type,
        fileUrl: msg.fileUrl,
        fileMetadata: msg.fileMetadata,
        isSystem: msg.isSystem,
        createdAt: msg.createdAt,
        sender: {
          id: msg.sender.id,
          email: msg.sender.email,
          role: msg.sender.role,
          name: msg.sender.profile 
            ? `${msg.sender.profile.firstName || ''} ${msg.sender.profile.lastName || ''}`.trim()
            : msg.sender.email,
          avatarUrl: msg.sender.profile?.avatarUrl || null
        }
      };

      // 1. Broadcast inline message to online group subscribers
      app.socketService.broadcastMessage(id, formatted);

      // 2. Alert offline/other members in the background
      const groupMembers = await app.prisma.chatGroupMember.findMany({
        where: { chatGroupId: id, userId: { not: currentUserId } }
      });

      for (const member of groupMembers) {
        // Compute unread count for this user
        const unreadCount = await app.prisma.message.count({
          where: {
            chatGroupId: id,
            createdAt: { gt: member.lastReadAt },
            senderId: { not: member.userId }
          }
        });
        
        // Push live unread update to their direct room
        app.socketService.sendToUser(member.userId, 'unread-update', {
          chatGroupId: id,
          unreadCount
        });
      }

      return reply.status(201).send({ success: true, data: formatted });
    } catch (err: any) {
      app.log.error(err, 'Failed to post chat message');
      return reply.status(500).send({ success: false, error: { code: 'DATABASE_ERROR', message: 'Failed to post message.' } });
    }
  });

  // 4. POST /api/v1/chat/groups/direct
  // Create or retrieve direct messaging thread between current user and target parent/staff
  app.post('/groups/direct', {
    preHandler: [app.authenticate]
  }, async (request, reply) => {
    const currentUserId = request.user.userId;
    let orgId = request.user.organizationId;

    if (!orgId) {
      const dbUser = await app.prisma.user.findUnique({
        where: { id: currentUserId },
        select: { organizationId: true }
      });
      orgId = dbUser?.organizationId || null;
    }

    const { targetUserId } = request.body as { targetUserId: string };

    if (!targetUserId) {
      return reply.status(400).send({ success: false, error: { code: 'VALIDATION_ERROR', message: 'targetUserId is required.' } });
    }

    try {
      // Find direct conversation between these two
      const existing = await app.prisma.chatGroup.findFirst({
        where: {
          organizationId: orgId!,
          isPrivate: true,
          members: { some: { userId: currentUserId } }
        },
        include: {
          members: true
        }
      });

      // Filter groups containing both users
      const match = existing && existing.members.some(m => m.userId === targetUserId);
      if (match) {
        return reply.send({ success: true, data: { id: existing.id } });
      }

      // Find target user details to build label
      const targetUser = await app.prisma.user.findUnique({
        where: { id: targetUserId },
        include: { profile: true }
      });
      if (!targetUser) {
        return reply.status(404).send({ success: false, error: { code: 'NOT_FOUND', message: 'Target user not found.' } });
      }

      // Create DM chat group
      const newGroup = await app.prisma.$transaction(async (tx) => {
        const group = await tx.chatGroup.create({
          data: {
            organizationId: orgId!,
            name: 'Direct Message',
            isPrivate: true
          }
        });

        await tx.chatGroupMember.createMany({
          data: [
            { organizationId: orgId!, chatGroupId: group.id, userId: currentUserId },
            { organizationId: orgId!, chatGroupId: group.id, userId: targetUserId }
          ]
        });

        return group;
      });

      // Join dynamic sockets to DM room
      await app.socketService.joinUserToGroup(currentUserId, newGroup.id);
      await app.socketService.joinUserToGroup(targetUserId, newGroup.id);

      // Trigger chat listing refreshes on both screens
      app.socketService.sendToUser(targetUserId, 'group-created', { id: newGroup.id });

      return reply.status(201).send({ success: true, data: { id: newGroup.id } });
    } catch (err: any) {
      app.log.error(err, 'Failed to create direct chat');
      return reply.status(500).send({ success: false, error: { code: 'DATABASE_ERROR', message: 'Failed to start conversation.' } });
    }
  });

  // 5. POST /api/v1/chat/groups/:id/read
  // Mark all messages in a group read by current user
  app.post('/groups/:id/read', {
    preHandler: [app.authenticate]
  }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const currentUserId = request.user.userId;

    try {
      const updated = await app.prisma.chatGroupMember.update({
        where: { chatGroupId_userId: { chatGroupId: id, userId: currentUserId } },
        data: { lastReadAt: new Date() }
      });

      // Broadcast unread cleared badge to user sockets
      app.socketService.sendToUser(currentUserId, 'unread-update', {
        chatGroupId: id,
        unreadCount: 0
      });

      return reply.send({ success: true, data: { lastReadAt: updated.lastReadAt } });
    } catch (err: any) {
      app.log.error(err, 'Failed to mark chat as read');
      return reply.status(500).send({ success: false, error: { code: 'DATABASE_ERROR', message: 'Failed to update read timestamp.' } });
    }
  });

  // 6. GET /api/v1/chat/presigned-url
  // Generate presigned upload URL or point to mock REST fallback
  app.get('/presigned-url', {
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

    // Fallback Mock mode if S3 keys missing
    if (!endpoint || !key || !secret || !s3Service['client']) {
      app.log.warn('[Chat Upload] Mock presigned URL triggered. Returning local upload route.');
      const apiPort = process.env.PORT || 4000;
      const apiHost = process.env.NEXT_PUBLIC_API_URL 
        ? new URL(process.env.NEXT_PUBLIC_API_URL).hostname 
        : 'localhost';

      return reply.send({
        success: true,
        data: {
          isMock: true,
          uploadUrl: `http://${apiHost}:${apiPort}/api/v1/chat/upload`,
          fileUrl: `http://${apiHost}:${apiPort}/public/uploads/placeholder` // client swaps this on upload
        }
      });
    }

    try {
      const uniqueKey = `uploads/chat/${Date.now()}-${filename}`;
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
      app.log.error(`[Chat Upload] Presign error: ${error}`);
      return reply.status(500).send({ success: false, error: { code: 'SERVER_ERROR', message: 'Failed to sign upload request.' } });
    }
  });

  // 7. POST /api/v1/chat/upload
  // REST file upload fallback in mock mode
  app.post('/upload', {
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
        data: {
          fileUrl,
          filename
        }
      });
    } catch (error: any) {
      app.log.error(`[Chat Upload Fallback] Upload error: ${error}`);
      return reply.status(500).send({ success: false, error: { code: 'SERVER_ERROR', message: 'Failed to process file upload.' } });
    }
  });
};
