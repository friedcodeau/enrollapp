import { FastifyRequest, FastifyReply } from 'fastify';

/**
 * Fastify preHandler hook to enforce Role-Based Access Control.
 * Must be used AFTER `app.authenticate` so that `request.user` is populated.
 * 
 * @param allowedRoles List of roles that are allowed to access the route.
 * @returns A preHandler function.
 */
export function authorizeRoles(...allowedRoles: string[]) {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const user = request.user;
    
    if (!user) {
      return reply.status(401).send({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'Authentication required.' }
      });
    }

    if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
      return reply.status(403).send({
        success: false,
        error: { 
          code: 'FORBIDDEN', 
          message: `Access denied. Requires one of the following roles: ${allowedRoles.join(', ')}` 
        }
      });
    }
  };
}
