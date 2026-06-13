import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { 
  RequestOtpInputSchema, 
  BusinessRegisterInputSchema, 
  ParentRegisterInputSchema, 
  LoginInputSchema,
  RefreshTokenInputSchema,
  ApiResponse,
  StaffRegisterInputSchema
} from '@enroll/shared';
import { OtpService } from '../services/OtpService';
import { hashPassword, comparePassword } from '../utils/hash';
import { recordAuditLog } from '../utils/audit';

export async function authRoutes(app: FastifyInstance) {
  const otpService = new OtpService(app.redis, app.log);

  // 1. Request OTP
  app.post('/otp/request', async (request: FastifyRequest, reply: FastifyReply) => {
    const parsed = RequestOtpInputSchema.safeParse(request.body);
    if (!parsed.success) {
      const resp: ApiResponse = {
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid email address', details: parsed.error.format() }
      };
      return reply.status(400).send(resp);
    }

    const { email } = parsed.data;
    await otpService.generateOtp(email);

    const resp: ApiResponse<{ message: string }> = {
      success: true,
      data: { message: 'Verification code has been sent to your email.' }
    };
    return reply.status(200).send(resp);
  });

  // 2. Register Business (OWNER + Organization)
  app.post('/register/business', async (request: FastifyRequest, reply: FastifyReply) => {
    const parsed = BusinessRegisterInputSchema.safeParse(request.body);
    if (!parsed.success) {
      const resp: ApiResponse = {
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid registration details', details: parsed.error.format() }
      };
      return reply.status(400).send(resp);
    }

    const { email, password, otpCode, organizationName } = parsed.data;

    // Verify OTP
    const isOtpValid = await otpService.verifyOtp(email, otpCode);
    if (!isOtpValid) {
      const resp: ApiResponse = {
        success: false,
        error: { code: 'INVALID_OTP', message: 'The verification code is invalid or has expired.' }
      };
      return reply.status(400).send(resp);
    }

    // Check email uniqueness
    const userExists = await app.prisma.user.findUnique({
      where: { email: email.toLowerCase() }
    });
    if (userExists) {
      const resp: ApiResponse = {
        success: false,
        error: { code: 'EMAIL_ALREADY_EXISTS', message: 'This email is already registered.' }
      };
      return reply.status(400).send(resp);
    }

    const passHash = hashPassword(password);

    // Create Org, Owner User, Profile, Staff in transaction
    const result = await app.prisma.$transaction(async (tx) => {
      const org = await tx.organization.create({
        data: {
          name: organizationName,
          settings: {}
        }
      });

      const user = await tx.user.create({
        data: {
          email: email.toLowerCase(),
          passwordHash: passHash,
          role: 'OWNER',
          organizationId: org.id,
          profile: {
            create: {
              firstName: '', // Completed on onboarding
              lastName: '',
            }
          },
          staff: {
            create: {
              organizationId: org.id,
              role: 'Owner',
              status: 'ACTIVE'
            }
          }
        },
        include: {
          profile: true
        }
      });

      return { user, org };
    });

    // Generate tokens
    const accessToken = app.jwt.sign(
      { userId: result.user.id, role: result.user.role, organizationId: result.org.id },
      { expiresIn: '15m' }
    );
    const refreshToken = app.jwt.sign(
      { userId: result.user.id, type: 'refresh' },
      { expiresIn: '7d' }
    );

    // Store refresh token in Redis
    await app.redis.set(`refresh_token:${result.user.id}`, refreshToken, 'EX', 7 * 24 * 60 * 60);

    // Record audit log
    await recordAuditLog(app, {
      organizationId: result.org.id,
      userId: result.user.id,
      action: 'REGISTER_BUSINESS',
      entityName: 'organization',
      entityId: result.org.id,
      diff: { name: result.org.name, email: result.user.email }
    });

    const resp: ApiResponse = {
      success: true,
      data: {
        accessToken,
        refreshToken,
        user: {
          id: result.user.id,
          email: result.user.email,
          role: result.user.role,
          organizationId: result.org.id,
          profile: result.user.profile
        }
      }
    };
    return reply.status(201).send(resp);
  });

  // 3. Register Parent (PARENT + Profile)
  app.post('/register/parent', async (request: FastifyRequest, reply: FastifyReply) => {
    const parsed = ParentRegisterInputSchema.safeParse(request.body);
    if (!parsed.success) {
      const resp: ApiResponse = {
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid registration details', details: parsed.error.format() }
      };
      return reply.status(400).send(resp);
    }

    const { email, password, otpCode, firstName, lastName, phone } = parsed.data;

    // Verify OTP
    const isOtpValid = await otpService.verifyOtp(email, otpCode);
    if (!isOtpValid) {
      const resp: ApiResponse = {
        success: false,
        error: { code: 'INVALID_OTP', message: 'The verification code is invalid or has expired.' }
      };
      return reply.status(400).send(resp);
    }

    // Check email uniqueness
    const userExists = await app.prisma.user.findUnique({
      where: { email: email.toLowerCase() }
    });
    if (userExists) {
      const resp: ApiResponse = {
        success: false,
        error: { code: 'EMAIL_ALREADY_EXISTS', message: 'This email is already registered.' }
      };
      return reply.status(400).send(resp);
    }

    const passHash = hashPassword(password);

    // Create Parent User & Profile in transaction
    const user = await app.prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: {
          email: email.toLowerCase(),
          passwordHash: passHash,
          role: 'PARENT',
          phone,
          profile: {
            create: {
              firstName,
              lastName
            }
          }
        },
        include: {
          profile: true
        }
      });
      return createdUser;
    });

    // Generate tokens
    const accessToken = app.jwt.sign(
      { userId: user.id, role: user.role, organizationId: null },
      { expiresIn: '15m' }
    );
    const refreshToken = app.jwt.sign(
      { userId: user.id, type: 'refresh' },
      { expiresIn: '7d' }
    );

    // Store refresh token in Redis
    await app.redis.set(`refresh_token:${user.id}`, refreshToken, 'EX', 7 * 24 * 60 * 60);

    // Record audit log
    await recordAuditLog(app, {
      organizationId: null,
      userId: user.id,
      action: 'REGISTER_PARENT',
      entityName: 'user',
      entityId: user.id,
      diff: { email: user.email }
    });

    const resp: ApiResponse = {
      success: true,
      data: {
        accessToken,
        refreshToken,
        user: {
          id: user.id,
          email: user.email,
          role: user.role,
          organizationId: null,
          profile: user.profile
        }
      }
    };
    return reply.status(201).send(resp);
  });

  // 4. Login
  app.post('/login', async (request: FastifyRequest, reply: FastifyReply) => {
    const parsed = LoginInputSchema.safeParse(request.body);
    if (!parsed.success) {
      const resp: ApiResponse = {
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid credentials input', details: parsed.error.format() }
      };
      return reply.status(400).send(resp);
    }

    const { email, password } = parsed.data;

    const user = await app.prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      include: { profile: true }
    });

    if (!user || !comparePassword(password, user.passwordHash)) {
      const resp: ApiResponse = {
        success: false,
        error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password.' }
      };
      return reply.status(401).send(resp);
    }

    // Generate tokens
    const accessToken = app.jwt.sign(
      { userId: user.id, role: user.role, organizationId: user.organizationId },
      { expiresIn: '15m' }
    );
    const refreshToken = app.jwt.sign(
      { userId: user.id, type: 'refresh' },
      { expiresIn: '7d' }
    );

    // Save refresh token in Redis
    await app.redis.set(`refresh_token:${user.id}`, refreshToken, 'EX', 7 * 24 * 60 * 60);

    // Record audit log
    await recordAuditLog(app, {
      organizationId: user.organizationId,
      userId: user.id,
      action: 'LOGIN',
      entityName: 'user',
      entityId: user.id,
      diff: { email: user.email }
    });

    const resp: ApiResponse = {
      success: true,
      data: {
        accessToken,
        refreshToken,
        user: {
          id: user.id,
          email: user.email,
          role: user.role,
          organizationId: user.organizationId,
          profile: user.profile
        }
      }
    };
    return reply.status(200).send(resp);
  });

  // 5. Token Refresh (Rotation)
  app.post('/token/refresh', async (request: FastifyRequest, reply: FastifyReply) => {
    const parsed = RefreshTokenInputSchema.safeParse(request.body);
    if (!parsed.success) {
      const resp: ApiResponse = {
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Refresh token is required', details: parsed.error.format() }
      };
      return reply.status(400).send(resp);
    }

    const { refreshToken } = parsed.data;

    try {
      // Decode and verify refreshToken
      const decoded = app.jwt.verify<{ userId: string; type: string }>(refreshToken);
      if (decoded.type !== 'refresh') {
        throw new Error('Invalid token type');
      }

      // Check against Redis
      const storedToken = await app.redis.get(`refresh_token:${decoded.userId}`);
      if (!storedToken || storedToken !== refreshToken) {
        // Reuse detected or expired refresh token. Wipe user session for security.
        await app.redis.del(`refresh_token:${decoded.userId}`);
        const resp: ApiResponse = {
          success: false,
          error: { code: 'SESSION_REVOKED', message: 'Your session has expired or security breach detected. Please log in again.' }
        };
        return reply.status(401).send(resp);
      }

      // Get user context
      const user = await app.prisma.user.findUnique({
        where: { id: decoded.userId }
      });

      if (!user) {
        const resp: ApiResponse = {
          success: false,
          error: { code: 'USER_NOT_FOUND', message: 'User no longer exists.' }
        };
        return reply.status(401).send(resp);
      }

      // Generate new token pair
      const newAccessToken = app.jwt.sign(
        { userId: user.id, role: user.role, organizationId: user.organizationId },
        { expiresIn: '15m' }
      );
      const newRefreshToken = app.jwt.sign(
        { userId: user.id, type: 'refresh' },
        { expiresIn: '7d' }
      );

      // Save new refresh token
      await app.redis.set(`refresh_token:${user.id}`, newRefreshToken, 'EX', 7 * 24 * 60 * 60);

      const resp: ApiResponse = {
        success: true,
        data: {
          accessToken: newAccessToken,
          refreshToken: newRefreshToken
        }
      };
      return reply.status(200).send(resp);

    } catch (err) {
      const resp: ApiResponse = {
        success: false,
        error: { code: 'INVALID_REFRESH_TOKEN', message: 'The refresh token is invalid or has expired.' }
      };
      return reply.status(401).send(resp);
    }
  });

  // 6. Logout (Revocation & Blocklist)
  app.post('/logout', async (request: FastifyRequest, reply: FastifyReply) => {
    const authHeader = request.headers.authorization;
    if (!authHeader) {
      const resp: ApiResponse = {
        success: false,
        error: { code: 'MISSING_TOKEN', message: 'Authentication token is missing.' }
      };
      return reply.status(400).send(resp);
    }

    const token = authHeader.replace(/^Bearer\s+/i, '');

    try {
      const decoded = app.jwt.verify<{ userId: string; exp: number }>(token);
      
      // Blacklist access token signature
      const now = Math.floor(Date.now() / 1000);
      const ttl = decoded.exp - now;
      if (ttl > 0) {
        await app.redis.set(`blocklist:${token}`, 'revoked', 'EX', ttl);
      }

      // Remove refresh token
      await app.redis.del(`refresh_token:${decoded.userId}`);

      const resp: ApiResponse = {
        success: true,
        data: { message: 'Logged out successfully.' }
      };
      return reply.status(200).send(resp);
    } catch (err) {
      // If access token is already expired/invalid, we still attempt to clear refresh session if possible
      const resp: ApiResponse = {
        success: false,
        error: { code: 'INVALID_TOKEN', message: 'Token invalid or already expired.' }
      };
      return reply.status(401).send(resp);
    }
  });

  // 7. Complete Staff Registration from Invite Token
  app.post('/register/staff', async (request: FastifyRequest, reply: FastifyReply) => {
    // Extract token from query or headers
    const token = (request.query as { token?: string }).token || (request.headers['x-invite-token'] as string);
    if (!token) {
      const resp: ApiResponse = {
        success: false,
        error: { code: 'MISSING_TOKEN', message: 'Invite token is required.' }
      };
      return reply.status(400).send(resp);
    }

    let decoded: { userId: string; role: string; type: string; orgId: string };
    try {
      decoded = app.jwt.verify(token);
      if (decoded.type !== 'STAFF_INVITE') {
        throw new Error('Invalid token type');
      }
    } catch (err) {
      const resp: ApiResponse = {
        success: false,
        error: { code: 'INVALID_TOKEN', message: 'The invite token is invalid or has expired.' }
      };
      return reply.status(401).send(resp);
    }

    const parsed = StaffRegisterInputSchema.safeParse(request.body);
    if (!parsed.success) {
      const resp: ApiResponse = {
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid registration details', details: parsed.error.format() }
      };
      return reply.status(400).send(resp);
    }

    const { password, firstName, lastName, phone } = parsed.data;

    // Check if user exists and is invited
    const user = await app.prisma.user.findUnique({
      where: { id: decoded.userId },
      include: { staff: true, profile: true }
    });

    if (!user) {
      const resp: ApiResponse = {
        success: false,
        error: { code: 'USER_NOT_FOUND', message: 'User not found.' }
      };
      return reply.status(404).send(resp);
    }

    if (user.passwordHash !== 'INVITED_NO_PASSWORD') {
      const resp: ApiResponse = {
        success: false,
        error: { code: 'ALREADY_REGISTERED', message: 'Staff user is already registered.' }
      };
      return reply.status(400).send(resp);
    }

    const passHash = hashPassword(password);

    // Complete user, profile, staff status inside transaction
    const result = await app.prisma.$transaction(async (tx) => {
      const updatedUser = await tx.user.update({
        where: { id: user.id },
        data: {
          passwordHash: passHash,
          phone: phone || user.phone,
          profile: {
            upsert: {
              create: {
                firstName,
                lastName,
              },
              update: {
                firstName,
                lastName,
              }
            }
          },
          staff: {
            update: {
              status: 'ACTIVE'
            }
          }
        },
        include: {
          profile: true
        }
      });

      return updatedUser;
    });

    // Generate login tokens
    const accessToken = app.jwt.sign(
      { userId: result.id, role: result.role, organizationId: result.organizationId },
      { expiresIn: '15m' }
    );
    const refreshToken = app.jwt.sign(
      { userId: result.id, type: 'refresh' },
      { expiresIn: '7d' }
    );

    // Store refresh token in Redis
    await app.redis.set(`refresh_token:${result.id}`, refreshToken, 'EX', 7 * 24 * 60 * 60);

    // Record audit log
    await recordAuditLog(app, {
      organizationId: result.organizationId,
      userId: result.id,
      action: 'REGISTER_STAFF',
      entityName: 'user',
      entityId: result.id,
      diff: { email: result.email, role: result.role }
    });

    const resp: ApiResponse = {
      success: true,
      data: {
        accessToken,
        refreshToken,
        user: {
          id: result.id,
          email: result.email,
          role: result.role,
          organizationId: result.organizationId,
          profile: result.profile
        }
      }
    };
    return reply.status(200).send(resp);
  });

  // Get public organizations list and their active enrollment periods
  app.get('/public/organizations', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const orgs = await app.prisma.organization.findMany({
        include: {
          enrollmentPeriods: {
            where: {
              status: 'ACTIVE',
            },
            select: {
              id: true,
              name: true,
              startDate: true,
              endDate: true,
              capacity: true,
            }
          }
        },
        orderBy: {
          name: 'asc'
        }
      });

      const resp: ApiResponse = {
        success: true,
        data: orgs.map(org => ({
          id: org.id,
          name: org.name,
          address: org.address,
          phone: org.phone,
          logoUrl: org.logoUrl,
          enrollmentPeriods: org.enrollmentPeriods,
        }))
      };
      return reply.status(200).send(resp);
    } catch (err: any) {
      app.log.error(err, 'Failed to fetch public organizations');
      return reply.status(500).send({
        success: false,
        error: { code: 'INTERNAL_SERVER_ERROR', message: 'Failed to fetch organizations' }
      });
    }
  });
}
