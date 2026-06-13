import { FastifyBaseLogger } from 'fastify';

export class EmailService {
  constructor(private log: FastifyBaseLogger) {}

  async sendWaitlistPromotion(email: string, childName: string, orgName: string): Promise<void> {
    const resendApiKey = process.env.RESEND_API_KEY;
    if (!resendApiKey) {
      this.log.warn(`[Email Service] RESEND_API_KEY is not defined. Waitlist promotion email simulated. Code: APPROVED. Parent: ${email}, Child: ${childName}, Org: ${orgName}`);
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
          subject: 'Enrollment Status Update - Spot Opened!',
          html: `
            <div style="font-family: sans-serif; padding: 20px; background-color: #f9f9f9; border-radius: 8px; max-width: 500px; margin: 0 auto; border: 1px solid #e5e7eb;">
              <h2 style="color: #4f46e5; margin-bottom: 10px;">EnrollApp Status Update</h2>
              <p style="color: #374151; font-size: 16px;">Good news!</p>
              <p style="color: #374151; font-size: 14px; line-height: 1.5;">
                A spot has opened up at <strong>${orgName}</strong>, and <strong>${childName}</strong>'s enrollment request has been promoted from the waitlist to <strong>APPROVED</strong>.
              </p>
              <p style="color: #374151; font-size: 14px; line-height: 1.5;">
                Please log in to your dashboard to complete the registration details.
              </p>
              <div style="text-align: center; margin: 25px 0;">
                <a href="${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/login" style="background-color: #4f46e5; color: white; padding: 12px 24px; text-decoration: none; font-weight: bold; border-radius: 6px; display: inline-block;">Go to Dashboard</a>
              </div>
              <p style="color: #6b7280; font-size: 12px;">This is an automated notification from EnrollApp.</p>
            </div>
          `,
        }),
      });

      if (!response.ok) {
        const errText = await response.text();
        this.log.error(`[Email Service] Failed to send waitlist promotion email via Resend: ${errText}`);
      } else {
        this.log.info(`[Email Service] Waitlist promotion email dispatched to ${email} successfully.`);
      }
    } catch (error) {
      this.log.error(`[Email Service] Exception during waitlist promotion email delivery: ${error}`);
    }
  }

  async sendInvoiceReminder(
    email: string,
    childName: string,
    orgName: string,
    amount: string,
    dueDate: string,
    pdfUrl: string
  ): Promise<void> {
    const resendApiKey = process.env.RESEND_API_KEY;
    if (!resendApiKey) {
      this.log.warn(`[Email Service] RESEND_API_KEY is not defined. Invoice reminder email simulated. Parent: ${email}, Child: ${childName}, Org: ${orgName}, Amount: ${amount}, DueDate: ${dueDate}, PDF: ${pdfUrl}`);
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
          from: process.env.EMAIL_FROM || 'EnrollApp <billing@resend.dev>',
          to: email,
          subject: `Invoice Payment Reminder - Due ${dueDate}`,
          html: `
            <div style="font-family: sans-serif; padding: 20px; background-color: #f9f9f9; border-radius: 8px; max-width: 500px; margin: 0 auto; border: 1px solid #e5e7eb;">
              <h2 style="color: #4f46e5; margin-bottom: 10px;">Payment Reminder</h2>
              <p style="color: #374151; font-size: 16px;">Dear Parent,</p>
              <p style="color: #374151; font-size: 14px; line-height: 1.5;">
                This is a friendly reminder that an invoice from <strong>${orgName}</strong> for <strong>${childName}</strong> is due on <strong>${dueDate}</strong>.
              </p>
              <div style="background-color: #ffffff; padding: 15px; border-radius: 6px; border: 1px solid #e5e7eb; margin: 20px 0; text-align: center;">
                <p style="margin: 0; color: #6b7280; font-size: 12px; font-weight: bold; text-transform: uppercase;">Amount Due</p>
                <p style="margin: 5px 0 0 0; color: #4f46e5; font-size: 24px; font-weight: bold;">${amount}</p>
              </div>
              <div style="display: flex; gap: 10px; justify-content: center; margin: 25px 0;">
                <a href="${pdfUrl}" style="background-color: #f3f4f6; color: #374151; border: 1px solid #d1d5db; padding: 12px 20px; text-decoration: none; font-weight: bold; border-radius: 6px; display: inline-block;">Download PDF</a>
                <a href="${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/login" style="background-color: #4f46e5; color: white; padding: 12px 20px; text-decoration: none; font-weight: bold; border-radius: 6px; display: inline-block;">Pay Invoice</a>
              </div>
              <p style="color: #6b7280; font-size: 12px;">This is an automated billing notification from EnrollApp.</p>
            </div>
          `,
        }),
      });

      if (!response.ok) {
        const errText = await response.text();
        this.log.error(`[Email Service] Failed to send invoice reminder email via Resend: ${errText}`);
      } else {
        this.log.info(`[Email Service] Invoice reminder email dispatched to ${email} successfully.`);
      }
    } catch (error) {
      this.log.error(`[Email Service] Exception during invoice reminder email delivery: ${error}`);
    }
  }

  async sendLatePickupAlert(
    email: string,
    childName: string,
    orgName: string,
    deadline: string
  ): Promise<void> {
    const resendApiKey = process.env.RESEND_API_KEY;
    if (!resendApiKey) {
      this.log.warn(`[Email Service] RESEND_API_KEY is not defined. Late pickup email simulated. Parent: ${email}, Child: ${childName}, Org: ${orgName}, Deadline: ${deadline}`);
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
          from: process.env.EMAIL_FROM || 'EnrollApp <alerts@resend.dev>',
          to: email,
          subject: `Urgent: Late Pickup Alert for ${childName}`,
          html: `
            <div style="font-family: sans-serif; padding: 20px; background-color: #fffbeb; border-radius: 8px; max-width: 500px; margin: 0 auto; border: 1px solid #fef3c7;">
              <h2 style="color: #b45309; margin-bottom: 10px;">Late Pickup Notification</h2>
              <p style="color: #374151; font-size: 16px;">Dear Parent,</p>
              <p style="color: #374151; font-size: 14px; line-height: 1.5;">
                This is an urgent notification that <strong>${childName}</strong> has not been checked out of <strong>${orgName}</strong> as of the configured pickup deadline of <strong>${deadline}</strong>.
              </p>
              <p style="color: #374151; font-size: 14px; line-height: 1.5; font-weight: bold;">
                Please contact the school administration or head to the daycare immediately to pick up your child.
              </p>
              <p style="color: #6b7280; font-size: 12px; margin-top: 20px;">This is an automated security alert from EnrollApp.</p>
            </div>
          `,
        }),
      });

      if (!response.ok) {
        const errText = await response.text();
        this.log.error(`[Email Service] Failed to send late pickup email via Resend: ${errText}`);
      } else {
        this.log.info(`[Email Service] Late pickup email dispatched to ${email} successfully.`);
      }
    } catch (error) {
      this.log.error(`[Email Service] Exception during late pickup email delivery: ${error}`);
    }
  }

  async sendIncidentNotification(
    email: string,
    childName: string,
    orgName: string,
    title: string,
    severity: string
  ): Promise<void> {
    const resendApiKey = process.env.RESEND_API_KEY;
    if (!resendApiKey) {
      this.log.warn(`[Email Service] RESEND_API_KEY is not defined. Incident email simulated. Parent: ${email}, Child: ${childName}, Org: ${orgName}, Title: ${title}, Severity: ${severity}`);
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
          from: process.env.EMAIL_FROM || 'EnrollApp <care@resend.dev>',
          to: email,
          subject: `Incident Report Created: ${childName}`,
          html: `
            <div style="font-family: sans-serif; padding: 20px; background-color: #fef2f2; border-radius: 8px; max-width: 500px; margin: 0 auto; border: 1px solid #fee2e2;">
              <h2 style="color: #991b1b; margin-bottom: 10px;">Incident Report Notification</h2>
              <p style="color: #374151; font-size: 16px;">Dear Parent,</p>
              <p style="color: #374151; font-size: 14px; line-height: 1.5;">
                An incident report has been registered for <strong>${childName}</strong> at <strong>${orgName}</strong>.
              </p>
              <div style="background-color: #ffffff; padding: 15px; border-radius: 6px; border: 1px solid #fee2e2; margin: 20px 0;">
                <p style="margin: 0 0 5px 0; color: #374151; font-size: 14px;"><strong>Title:</strong> ${title}</p>
                <p style="margin: 0; color: #991b1b; font-size: 12px; font-weight: bold; text-transform: uppercase;">Severity: ${severity}</p>
              </div>
              <p style="color: #374151; font-size: 14px; line-height: 1.5;">
                Please log in to your dashboard to review and acknowledge the detailed incident report.
              </p>
              <div style="text-align: center; margin: 25px 0;">
                <a href="${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/login" style="background-color: #991b1b; color: white; padding: 12px 24px; text-decoration: none; font-weight: bold; border-radius: 6px; display: inline-block;">Review Report</a>
              </div>
              <p style="color: #6b7280; font-size: 12px;">This is an automated safety notification from EnrollApp.</p>
            </div>
          `,
        }),
      });

      if (!response.ok) {
        const errText = await response.text();
        this.log.error(`[Email Service] Failed to send incident email via Resend: ${errText}`);
      } else {
        this.log.info(`[Email Service] Incident email dispatched to ${email} successfully.`);
      }
    } catch (error) {
      this.log.error(`[Email Service] Exception during incident email delivery: ${error}`);
    }
  }

  async sendDocumentRequest(
    email: string,
    childName: string,
    orgName: string,
    documentName: string
  ): Promise<void> {
    const resendApiKey = process.env.RESEND_API_KEY;
    if (!resendApiKey) {
      this.log.warn(`[Email Service] RESEND_API_KEY is not defined. Document request email simulated. Parent: ${email}, Child: ${childName}, Org: ${orgName}, Document: ${documentName}`);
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
          from: process.env.EMAIL_FROM || 'EnrollApp <documents@resend.dev>',
          to: email,
          subject: `Action Required: Document Request for ${childName}`,
          html: `
            <div style="font-family: sans-serif; padding: 20px; background-color: #f9f9f9; border-radius: 8px; max-width: 500px; margin: 0 auto; border: 1px solid #e5e7eb;">
              <h2 style="color: #4f46e5; margin-bottom: 10px;">Document Request</h2>
              <p style="color: #374151; font-size: 16px;">Dear Parent,</p>
              <p style="color: #374151; font-size: 14px; line-height: 1.5;">
                <strong>${orgName}</strong> has requested a document for <strong>${childName}</strong>:
              </p>
              <div style="background-color: #ffffff; padding: 15px; border-radius: 6px; border: 1px solid #e5e7eb; margin: 20px 0; text-align: center;">
                <p style="margin: 0; color: #4f46e5; font-size: 18px; font-weight: bold;">${documentName}</p>
              </div>
              <p style="color: #374151; font-size: 14px; line-height: 1.5;">
                Please log in to your portal, navigate to Documents, and upload the requested file.
              </p>
              <div style="text-align: center; margin: 25px 0;">
                <a href="${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/login" style="background-color: #4f46e5; color: white; padding: 12px 24px; text-decoration: none; font-weight: bold; border-radius: 6px; display: inline-block;">Go to Documents</a>
              </div>
              <p style="color: #6b7280; font-size: 12px;">This is an automated notification from EnrollApp.</p>
            </div>
          `,
        }),
      });

      if (!response.ok) {
        const errText = await response.text();
        this.log.error(`[Email Service] Failed to send document request email via Resend: ${errText}`);
      } else {
        this.log.info(`[Email Service] Document request email dispatched to ${email} successfully.`);
      }
    } catch (error) {
      this.log.error(`[Email Service] Exception during document request email delivery: ${error}`);
    }
  }

  async sendDocumentStatusUpdate(
    email: string,
    childName: string,
    orgName: string,
    documentName: string,
    status: string,
    rejectionReason?: string
  ): Promise<void> {
    const resendApiKey = process.env.RESEND_API_KEY;
    if (!resendApiKey) {
      this.log.warn(`[Email Service] RESEND_API_KEY is not defined. Document status email simulated. Parent: ${email}, Child: ${childName}, Org: ${orgName}, Document: ${documentName}, Status: ${status}, Reason: ${rejectionReason}`);
      return;
    }

    const isApproved = status === 'APPROVED';
    const statusText = isApproved ? 'Approved' : 'Rejected';
    const bgColor = isApproved ? '#f0fdf4' : '#fef2f2';
    const borderColor = isApproved ? '#dcfce7' : '#fee2e2';
    const textColor = isApproved ? '#16a34a' : '#dc2626';

    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: process.env.EMAIL_FROM || 'EnrollApp <documents@resend.dev>',
          to: email,
          subject: `Document Status Update: ${documentName} (${statusText})`,
          html: `
            <div style="font-family: sans-serif; padding: 20px; background-color: #f9f9f9; border-radius: 8px; max-width: 500px; margin: 0 auto; border: 1px solid #e5e7eb;">
              <h2 style="color: #4f46e5; margin-bottom: 10px;">Document Review Result</h2>
              <p style="color: #374151; font-size: 16px;">Dear Parent,</p>
              <p style="color: #374151; font-size: 14px; line-height: 1.5;">
                The document <strong>${documentName}</strong> submitted for <strong>${childName}</strong> at <strong>${orgName}</strong> has been reviewed.
              </p>
              <div style="background-color: ${bgColor}; padding: 15px; border-radius: 6px; border: 1px solid ${borderColor}; margin: 20px 0; text-align: center;">
                <p style="margin: 0; color: ${textColor}; font-size: 18px; font-weight: bold; text-transform: uppercase;">Status: ${statusText}</p>
                ${!isApproved && rejectionReason ? `<p style="margin: 10px 0 0 0; color: #374151; font-size: 14px; text-align: left;"><strong>Reason:</strong> ${rejectionReason}</p>` : ''}
              </div>
              ${!isApproved ? `<p style="color: #374151; font-size: 14px; line-height: 1.5;">Please log in to your dashboard to re-upload the correct document.</p>` : ''}
              <div style="text-align: center; margin: 25px 0;">
                <a href="${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/login" style="background-color: #4f46e5; color: white; padding: 12px 24px; text-decoration: none; font-weight: bold; border-radius: 6px; display: inline-block;">Go to Documents</a>
              </div>
              <p style="color: #6b7280; font-size: 12px;">This is an automated notification from EnrollApp.</p>
            </div>
          `,
        }),
      });

      if (!response.ok) {
        const errText = await response.text();
        this.log.error(`[Email Service] Failed to send document status email via Resend: ${errText}`);
      } else {
        this.log.info(`[Email Service] Document status email dispatched to ${email} successfully.`);
      }
    } catch (error) {
      this.log.error(`[Email Service] Exception during document status email delivery: ${error}`);
    }
  }

  async sendCalendarEventInvite(
    email: string,
    orgName: string,
    title: string,
    dateTime: string,
    type: string
  ): Promise<void> {
    const resendApiKey = process.env.RESEND_API_KEY;
    if (!resendApiKey) {
      this.log.warn(`[Email Service] RESEND_API_KEY is not defined. Calendar event email simulated. Parent: ${email}, Org: ${orgName}, Event: ${title}, DateTime: ${dateTime}, Type: ${type}`);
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
          from: process.env.EMAIL_FROM || 'EnrollApp <calendar@resend.dev>',
          to: email,
          subject: `New School Event: ${title}`,
          html: `
            <div style="font-family: sans-serif; padding: 20px; background-color: #f9f9f9; border-radius: 8px; max-width: 500px; margin: 0 auto; border: 1px solid #e5e7eb;">
              <h2 style="color: #4f46e5; margin-bottom: 10px;">New Calendar Event</h2>
              <p style="color: #374151; font-size: 16px;">Dear Parent,</p>
              <p style="color: #374151; font-size: 14px; line-height: 1.5;">
                A new event has been added to the calendar at <strong>${orgName}</strong>:
              </p>
              <div style="background-color: #ffffff; padding: 15px; border-radius: 6px; border: 1px solid #e5e7eb; margin: 20px 0;">
                <p style="margin: 0 0 5px 0; color: #374151; font-size: 14px;"><strong>Title:</strong> ${title}</p>
                <p style="margin: 0 0 5px 0; color: #374151; font-size: 14px;"><strong>Date/Time:</strong> ${new Date(dateTime).toLocaleString()}</p>
                <p style="margin: 0; color: #6b7280; font-size: 12px; font-weight: bold; text-transform: uppercase;">Type: ${type}</p>
              </div>
              <p style="color: #374151; font-size: 14px; line-height: 1.5;">
                Please log in to your dashboard to review full details and submit your RSVP/consent if required.
              </p>
              <div style="text-align: center; margin: 25px 0;">
                <a href="${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/login" style="background-color: #4f46e5; color: white; padding: 12px 24px; text-decoration: none; font-weight: bold; border-radius: 6px; display: inline-block;">Go to Calendar</a>
              </div>
              <p style="color: #6b7280; font-size: 12px;">This is an automated notification from EnrollApp.</p>
            </div>
          `,
        }),
      });

      if (!response.ok) {
        const errText = await response.text();
        this.log.error(`[Email Service] Failed to send calendar invite email via Resend: ${errText}`);
      } else {
        this.log.info(`[Email Service] Calendar invite email dispatched to ${email} successfully.`);
      }
    } catch (error) {
      this.log.error(`[Email Service] Exception during calendar invite email delivery: ${error}`);
    }
  }
}
