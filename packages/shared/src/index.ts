import { z } from 'zod';

// ==========================================
// Shared Enums & Constants
// ==========================================

export const UserRole = {
  OWNER: 'OWNER',
  ADMIN: 'ADMIN',
  TEACHER: 'TEACHER',
  ACCOUNTANT: 'ACCOUNTANT',
  PARENT: 'PARENT',
  GUARDIAN: 'GUARDIAN',
} as const;
export type UserRole = typeof UserRole[keyof typeof UserRole];

export const ChildStatus = {
  ACTIVE: 'ACTIVE',
  INACTIVE: 'INACTIVE',
  WAITLIST: 'WAITLIST',
} as const;
export type ChildStatus = typeof ChildStatus[keyof typeof ChildStatus];

export const EnrollmentPeriodStatus = {
  DRAFT: 'DRAFT',
  ACTIVE: 'ACTIVE',
  CLOSED: 'CLOSED',
} as const;
export type EnrollmentPeriodStatus = typeof EnrollmentPeriodStatus[keyof typeof EnrollmentPeriodStatus];

export const EnrollmentStatus = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  WAITLISTED: 'WAITLISTED',
  REJECTED: 'REJECTED',
  WITHDRAWN: 'WITHDRAWN',
} as const;
export type EnrollmentStatus = typeof EnrollmentStatus[keyof typeof EnrollmentStatus];

export const InvoiceStatus = {
  DRAFT: 'DRAFT',
  SENT: 'SENT',
  PAID: 'PAID',
  OVERDUE: 'OVERDUE',
  VOID: 'VOID',
} as const;
export type InvoiceStatus = typeof InvoiceStatus[keyof typeof InvoiceStatus];

export const PaymentStatus = {
  PENDING: 'PENDING',
  SUCCEEDED: 'SUCCEEDED',
  FAILED: 'FAILED',
  REFUNDED: 'REFUNDED',
} as const;
export type PaymentStatus = typeof PaymentStatus[keyof typeof PaymentStatus];

export const PaymentProvider = {
  STRIPE: 'STRIPE',
  BML: 'BML',
  CASH: 'CASH',
  BANK_TRANSFER: 'BANK_TRANSFER',
} as const;
export type PaymentProvider = typeof PaymentProvider[keyof typeof PaymentProvider];

export const AttendanceStatus = {
  PRESENT: 'PRESENT',
  ABSENT: 'ABSENT',
  TARDY: 'TARDY',
} as const;
export type AttendanceStatus = typeof AttendanceStatus[keyof typeof AttendanceStatus];

export const ActivityType = {
  MEAL: 'MEAL',
  NAP: 'NAP',
  BATHROOM: 'BATHROOM',
  ACTIVITY: 'ACTIVITY',
  PHOTO: 'PHOTO',
  MILESTONE: 'MILESTONE',
} as const;
export type ActivityType = typeof ActivityType[keyof typeof ActivityType];

export const DocumentStatus = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
} as const;
export type DocumentStatus = typeof DocumentStatus[keyof typeof DocumentStatus];

export const IncidentReportStatus = {
  DRAFT: 'DRAFT',
  REVIEW: 'REVIEW',
  SHARED_WITH_PARENTS: 'SHARED_WITH_PARENTS',
} as const;
export type IncidentReportStatus = typeof IncidentReportStatus[keyof typeof IncidentReportStatus];

// ==========================================
// Zod Schemas for Validations
// ==========================================

export const LoginInputSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});
export type LoginInput = z.infer<typeof LoginInputSchema>;

export const CreateOrganizationInputSchema = z.object({
  name: z.string().min(2),
  settings: z.record(z.unknown()).optional(),
});
export type CreateOrganizationInput = z.infer<typeof CreateOrganizationInputSchema>;

export const CreateUserInputSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  phone: z.string().optional(),
  role: z.nativeEnum(UserRole),
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  organizationId: z.string().uuid().optional(),
});
export type CreateUserInput = z.infer<typeof CreateUserInputSchema>;

export const AuthorizedPickupSchema = z.object({
  name: z.string(),
  phone: z.string(),
  relationship: z.string(),
});
export type AuthorizedPickup = z.infer<typeof AuthorizedPickupSchema>;

export const CreateChildInputSchema = z.object({
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  dateOfBirth: z.string().transform((val) => new Date(val)),
  gender: z.string().min(1),
  medicalInfo: z.string().optional(),
  allergies: z.string().optional(),
  gradeId: z.string().uuid().optional(),
  status: z.nativeEnum(ChildStatus).default(ChildStatus.ACTIVE),
  enrollmentDate: z.string().transform((val) => new Date(val)).optional(),
  authorizedPickups: z.array(AuthorizedPickupSchema).default([]),
  classId: z.string().uuid().optional(),
  organizationId: z.string().uuid().optional(),
});
export type CreateChildInput = z.infer<typeof CreateChildInputSchema>;

export const CreateGradeInputSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  organizationId: z.string().uuid(),
});
export type CreateGradeInput = z.infer<typeof CreateGradeInputSchema>;

export const CreateClassInputSchema = z.object({
  name: z.string().min(1),
  room: z.string().optional(),
  capacity: z.number().int().positive(),
  gradeId: z.string().uuid(),
  teacherId: z.string().uuid().optional(),
  organizationId: z.string().uuid(),
});
export type CreateClassInput = z.infer<typeof CreateClassInputSchema>;

export const InvoiceLineItemSchema = z.object({
  description: z.string().min(1),
  quantity: z.number().positive(),
  unitAmount: z.number().int().positive(), // in cents
});
export type InvoiceLineItem = z.infer<typeof InvoiceLineItemSchema>;

export const CreateInvoiceInputSchema = z.object({
  childId: z.string().uuid(),
  parentId: z.string().uuid(),
  issueDate: z.string().transform((val) => new Date(val)),
  dueDate: z.string().transform((val) => new Date(val)),
  lineItems: z.array(InvoiceLineItemSchema).min(1),
  organizationId: z.string().uuid(),
});
export type CreateInvoiceInput = z.infer<typeof CreateInvoiceInputSchema>;

export const CreatePaymentInputSchema = z.object({
  invoiceId: z.string().uuid(),
  amount: z.number().int().positive(), // in cents
  provider: z.nativeEnum(PaymentProvider),
  transactionReference: z.string().optional(),
  metadata: z.record(z.unknown()).optional(),
  organizationId: z.string().uuid(),
});
export type CreatePaymentInput = z.infer<typeof CreatePaymentInputSchema>;

export const CreateMessageInputSchema = z.object({
  chatGroupId: z.string().uuid(),
  content: z.string().min(1),
});
export type CreateMessageInput = z.infer<typeof CreateMessageInputSchema>;

export const CreateAttendanceInputSchema = z.object({
  childId: z.string().uuid(),
  date: z.string().transform((val) => new Date(val)),
  status: z.nativeEnum(AttendanceStatus),
  checkInTime: z.string().transform((val) => new Date(val)).optional(),
  checkOutTime: z.string().transform((val) => new Date(val)).optional(),
  notes: z.string().optional(),
  organizationId: z.string().uuid(),
});
export type CreateAttendanceInput = z.infer<typeof CreateAttendanceInputSchema>;

export const CreateActivityFeedInputSchema = z.object({
  childId: z.string().uuid(),
  type: z.nativeEnum(ActivityType),
  title: z.string().min(1),
  description: z.string().optional(),
  payload: z.record(z.unknown()).optional(),
  organizationId: z.string().uuid(),
});
export type CreateActivityFeedInput = z.infer<typeof CreateActivityFeedInputSchema>;

export const CreateDocumentInputSchema = z.object({
  childId: z.string().uuid().optional(),
  name: z.string().min(1),
  url: z.string().url(),
  fileType: z.string(),
  size: z.number().int().positive(),
  organizationId: z.string().uuid(),
});
export type CreateDocumentInput = z.infer<typeof CreateDocumentInputSchema>;

export const CreateIncidentReportInputSchema = z.object({
  childId: z.string().uuid(),
  date: z.string().transform((val) => new Date(val)),
  title: z.string().min(1),
  description: z.string().min(1),
  actionTaken: z.string().optional(),
  staffWitnesses: z.array(z.string()).default([]),
  organizationId: z.string().uuid(),
});
export type CreateIncidentReportInput = z.infer<typeof CreateIncidentReportInputSchema>;

// ==========================================
// Phase 2: Auth & Onboarding Schemas
// ==========================================

export const RequestOtpInputSchema = z.object({
  email: z.string().email(),
});
export type RequestOtpInput = z.infer<typeof RequestOtpInputSchema>;

export const BusinessRegisterInputSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  otpCode: z.string().length(6),
  organizationName: z.string().min(2),
});
export type BusinessRegisterInput = z.infer<typeof BusinessRegisterInputSchema>;

export const ParentRegisterInputSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  otpCode: z.string().length(6),
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  phone: z.string().optional(),
});
export type ParentRegisterInput = z.infer<typeof ParentRegisterInputSchema>;

export const CompleteBusinessProfileInputSchema = z.object({
  name: z.string().min(2),
  address: z.string().min(5),
  phone: z.string().min(5),
  logoUrl: z.string().optional(),
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  ownerPhone: z.string().min(5),
});
export type CompleteBusinessProfileInput = z.infer<typeof CompleteBusinessProfileInputSchema>;

export const EmergencyContactSchema = z.object({
  name: z.string().min(1),
  phone: z.string().min(5),
  relationship: z.string().min(1),
});
export type EmergencyContact = z.infer<typeof EmergencyContactSchema>;

export const CompleteParentProfileInputSchema = z.object({
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  phone: z.string().min(5),
  avatarUrl: z.string().optional(),
  spouseFirstName: z.string().optional(),
  spouseLastName: z.string().optional(),
  spousePhone: z.string().optional(),
  spouseEmail: z.string().optional(),
  emergencyContacts: z.array(EmergencyContactSchema).min(1),
});
export type CompleteParentProfileInput = z.infer<typeof CompleteParentProfileInputSchema>;

export const RefreshTokenInputSchema = z.object({
  refreshToken: z.string(),
});
export type RefreshTokenInput = z.infer<typeof RefreshTokenInputSchema>;

export const CreateEnrollmentPeriodInputSchema = z.object({
  name: z.string().min(1),
  startDate: z.string().transform((val) => new Date(val)),
  endDate: z.string().transform((val) => new Date(val)),
  capacity: z.number().int().nonnegative(),
  feeStructure: z.unknown().default({}),
});
export type CreateEnrollmentPeriodInput = z.infer<typeof CreateEnrollmentPeriodInputSchema>;

export const SubmitEnrollmentInputSchema = z.object({
  childId: z.string().uuid(),
  enrollmentPeriodId: z.string().uuid(),
});
export type SubmitEnrollmentInput = z.infer<typeof SubmitEnrollmentInputSchema>;

export const UpdateEnrollmentStatusInputSchema = z.object({
  status: z.nativeEnum(EnrollmentStatus),
});
export type UpdateEnrollmentStatusInput = z.infer<typeof UpdateEnrollmentStatusInputSchema>;

// ==========================================
// Phase 4: Classes & Staff Schemas
// ==========================================

export const InviteStaffInputSchema = z.object({
  email: z.string().email(),
  role: z.nativeEnum(UserRole),
});
export type InviteStaffInput = z.infer<typeof InviteStaffInputSchema>;

export const AssignTeacherToClassInputSchema = z.object({
  teacherId: z.string().uuid().nullable(),
});
export type AssignTeacherToClassInput = z.infer<typeof AssignTeacherToClassInputSchema>;

export const AssignChildToClassInputSchema = z.object({
  classId: z.string().uuid().nullable(),
});
export type AssignChildToClassInput = z.infer<typeof AssignChildToClassInputSchema>;

export const StaffRegisterInputSchema = z.object({
  password: z.string().min(6),
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  phone: z.string().optional(),
});
export type StaffRegisterInput = z.infer<typeof StaffRegisterInputSchema>;

export const RecordPaymentInputSchema = z.object({
  provider: z.enum(['MANUAL', 'BML']),
  transactionReference: z.string().optional(),
  amount: z.number().int().positive(), // in cents
});
export type RecordPaymentInput = z.infer<typeof RecordPaymentInputSchema>;

// API Response Envelope type
export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
  meta?: {
    cursor?: string;
    hasNextPage: boolean;
    totalCount?: number;
  };
}
