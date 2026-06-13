import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { 
  CompleteBusinessProfileInputSchema, 
  CompleteParentProfileInputSchema,
  ApiResponse 
} from '@enroll/shared';
import { S3Service } from '../services/S3Service';

export async function profileRoutes(app: FastifyInstance) {
  const s3Service = new S3Service(app.log);

  // Helper type for auth check
  const authenticatePreHandler = async (request: FastifyRequest, reply: FastifyReply) => {
    await app.authenticate(request, reply);
  };

  // 1. Get current authenticated profile
  app.get('/profiles/me', { preHandler: [authenticatePreHandler] }, async (request: FastifyRequest, reply: FastifyReply) => {
    const user = await app.prisma.user.findUnique({
      where: { id: request.user.userId },
      include: {
        profile: true,
        organization: true,
      }
    });

    if (!user) {
      const resp: ApiResponse = {
        success: false,
        error: { code: 'USER_NOT_FOUND', message: 'User profile not found.' }
      };
      return reply.status(404).send(resp);
    }

    const resp: ApiResponse = {
      success: true,
      data: {
        id: user.id,
        email: user.email,
        role: user.role,
        phone: user.phone,
        organizationId: user.organizationId,
        profile: user.profile,
        organization: user.organization
      }
    };
    return reply.send(resp);
  });

  // 2. Complete/Update Business Profile
  app.put('/profiles/business', { preHandler: [authenticatePreHandler] }, async (request: FastifyRequest, reply: FastifyReply) => {
    if (request.user.role !== 'OWNER') {
      const resp: ApiResponse = {
        success: false,
        error: { code: 'FORBIDDEN', message: 'Access restricted to business owners.' }
      };
      return reply.status(403).send(resp);
    }

    const parsed = CompleteBusinessProfileInputSchema.safeParse(request.body);
    if (!parsed.success) {
      const resp: ApiResponse = {
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid business profile data', details: parsed.error.format() }
      };
      return reply.status(400).send(resp);
    }

    const { name, address, phone, logoUrl, firstName, lastName, ownerPhone } = parsed.data;

    try {
      const result = await app.prisma.$transaction(async (tx) => {
        // Update Organization
        await tx.organization.update({
          where: { id: request.user.organizationId! },
          data: { name, address, phone, logoUrl }
        });

        // Update User Profile & Contact Phone
        const user = await tx.user.update({
          where: { id: request.user.userId },
          data: {
            phone: ownerPhone,
            profile: {
              update: { firstName, lastName }
            }
          },
          include: {
            profile: true,
            organization: true
          }
        });

        return user;
      });

      const resp: ApiResponse = {
        success: true,
        data: {
          id: result.id,
          email: result.email,
          role: result.role,
          phone: result.phone,
          organizationId: result.organizationId,
          profile: result.profile,
          organization: result.organization
        }
      };
      return reply.send(resp);

    } catch (err: any) {
      app.log.error(err, 'Failed to complete business profile');
      const resp: ApiResponse = {
        success: false,
        error: { code: 'DATABASE_ERROR', message: 'Failed to update business profile.' }
      };
      return reply.status(500).send(resp);
    }
  });

  // 3. Complete/Update Parent Profile
  app.put('/profiles/parent', { preHandler: [authenticatePreHandler] }, async (request: FastifyRequest, reply: FastifyReply) => {
    if (request.user.role !== 'PARENT') {
      const resp: ApiResponse = {
        success: false,
        error: { code: 'FORBIDDEN', message: 'Access restricted to parents.' }
      };
      return reply.status(403).send(resp);
    }

    const parsed = CompleteParentProfileInputSchema.safeParse(request.body);
    if (!parsed.success) {
      const resp: ApiResponse = {
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid parent profile data', details: parsed.error.format() }
      };
      return reply.status(400).send(resp);
    }

    const { 
      firstName, 
      lastName, 
      phone, 
      avatarUrl, 
      spouseFirstName, 
      spouseLastName, 
      spousePhone, 
      spouseEmail, 
      emergencyContacts 
    } = parsed.data;

    try {
      const result = await app.prisma.user.update({
        where: { id: request.user.userId },
        data: {
          phone,
          profile: {
            update: {
              firstName,
              lastName,
              avatarUrl,
              spouseFirstName,
              spouseLastName,
              spousePhone,
              spouseEmail,
              emergencyContacts: emergencyContacts as any
            }
          }
        },
        include: {
          profile: true
        }
      });

      const resp: ApiResponse = {
        success: true,
        data: {
          id: result.id,
          email: result.email,
          role: result.role,
          phone: result.phone,
          organizationId: result.organizationId,
          profile: result.profile
        }
      };
      return reply.send(resp);

    } catch (err: any) {
      app.log.error(err, 'Failed to complete parent profile');
      const resp: ApiResponse = {
        success: false,
        error: { code: 'DATABASE_ERROR', message: 'Failed to update parent profile.' }
      };
      return reply.status(500).send(resp);
    }
  });

  // 4. File Upload (Base64 wrapper for logo / avatars)
  app.post('/profiles/upload', { preHandler: [authenticatePreHandler] }, async (request: FastifyRequest, reply: FastifyReply) => {
    const body = request.body as { filename?: string; contentType?: string; base64Data?: string };
    
    if (!body || !body.base64Data || !body.filename || !body.contentType) {
      const resp: ApiResponse = {
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'filename, contentType, and base64Data are required.' }
      };
      return reply.status(400).send(resp);
    }

    try {
      const buffer = Buffer.from(body.base64Data, 'base64');
      const url = await s3Service.uploadFile(body.filename, buffer, body.contentType);

      const resp: ApiResponse<{ url: string }> = {
        success: true,
        data: { url }
      };
      return reply.send(resp);
    } catch (err: any) {
      app.log.error('File upload failed', err);
      const resp: ApiResponse = {
        success: false,
        error: { code: 'UPLOAD_FAILED', message: 'Failed to upload profile file.' }
      };
      return reply.status(500).send(resp);
    }
  });
}
