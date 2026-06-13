import { FastifyBaseLogger } from 'fastify';

export class OtpService {
  constructor(
    private redis: any, // redis client instance from Fastify
    private log: FastifyBaseLogger
  ) {}

  async generateOtp(email: string): Promise<string> {
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    const key = `otp:email:${email.toLowerCase()}`;
    
    // Store in Redis with 10-minute TTL (600 seconds)
    await this.redis.set(key, code, 'EX', 600);
    
    this.log.info(`[OTP Service] Generated OTP for ${email}: ${code}`);
    
    // Try delivering via Resend (stub/mock fallback)
    await this.sendEmailOtp(email, code);

    return code;
  }

  async verifyOtp(email: string, code: string): Promise<boolean> {
    const key = `otp:email:${email.toLowerCase()}`;
    const storedCode = await this.redis.get(key);
    
    if (!storedCode) {
      return false;
    }

    if (storedCode === code) {
      // Invalidate immediately
      await this.redis.del(key);
      return true;
    }

    return false;
  }

  private async sendEmailOtp(email: string, code: string): Promise<void> {
    const resendApiKey = process.env.RESEND_API_KEY;
    if (!resendApiKey) {
      this.log.warn(`[OTP Service] RESEND_API_KEY is not defined. Email OTP simulated. Check container console or logs! Code: ${code}`);
      return;
    }
    
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: process.env.EMAIL_FROM || 'EnrollApp <onboarding@resend.dev>',
          to: email,
          subject: 'Your EnrollApp Verification Code',
          html: `
            <div style="font-family: sans-serif; padding: 20px; background-color: #f9f9f9; border-radius: 8px; max-width: 500px; margin: 0 auto; border: 1px solid #e5e7eb;">
              <h2 style="color: #4f46e5; margin-bottom: 10px;">EnrollApp Verification</h2>
              <p style="color: #374151; font-size: 16px;">Please use the following 6-digit code to verify your email address:</p>
              <div style="font-size: 36px; font-weight: bold; letter-spacing: 6px; color: #1e1b4b; padding: 20px 0; text-align: center; background: #eeebff; border-radius: 6px; margin: 20px 0;">${code}</div>
              <p style="color: #6b7280; font-size: 14px; line-height: 1.5;">This code is valid for 10 minutes. If you did not request this verification, you can safely ignore this email.</p>
            </div>
          `,
        }),
      });

      if (!response.ok) {
        const errText = await response.text();
        this.log.error(`[OTP Service] Failed to send email via Resend: ${errText}`);
      } else {
        this.log.info(`[OTP Service] OTP email dispatched to ${email} successfully.`);
      }
    } catch (error) {
      this.log.error(`[OTP Service] Exception during email delivery: ${error}`);
    }
  }
}
