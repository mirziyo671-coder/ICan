export type Lang = 'uz' | 'en' | 'ru';

export type PageView =
  | 'home'
  | 'roles'
  | 'apply'
  | 'verify'
  | 'cabinet'
  | 'admin'
  | 'modules';

export type MembershipTier =
  | 'participant'
  | 'official_member'
  | 'volunteer'
  | 'youth_leader'
  | 'expert'
  | 'coordinator'
  | 'partner';

export type RoleCode =
  | 'super_admin'
  | 'chair'
  | 'vice_chair'
  | 'vice_chair_internal'
  | 'vice_chair_external'
  | 'central_admin'
  | 'direction_coordinator'
  | 'region_coordinator'
  | 'district_coordinator'
  | 'institution_coordinator'
  | 'moderator'
  | 'official_member'
  | 'volunteer'
  | 'youth_leader'
  | 'expert'
  | 'partner'
  | 'participant';

export type ScopeType = 'global' | 'direction' | 'region' | 'district' | 'institution';

export type ApplicationStatus = 'pending' | 'approved' | 'rejected' | 'revision';

export type CardStatus = 'active' | 'suspended' | 'revoked';

export type ModuleType =
  | 'academy'
  | 'projects'
  | 'volunteer'
  | 'opportunities'
  | 'research'
  | 'events'
  | 'media'
  | 'help';

export interface UserProfile {
  uid: string;
  email: string;
  preferredLang: Lang;
  firstName: string;
  lastName: string;
  middleName?: string;
  birthDate?: string;
  isMinor: boolean;
  phone?: string;
  countryCode?: string;
  region?: string;
  district?: string;
  institution?: string;
  educationStage?: string;
  specialty?: string;
  interests?: string[];
  languages?: string[];
  joinGoal?: string;
  dataConsent: boolean;
  guardianConsent?: boolean;
  guardianName?: string;
  guardianPhone?: string;
  guardianRelation?: string;
  telegramId?: string;
  telegramUsername?: string;
  avatarUrl?: string;
  membershipTier: MembershipTier;
  membershipTiers?: MembershipTier[];
  icanId?: string;
  pointsTotal: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserRole {
  uid: string;
  email?: string;
  displayName?: string;
  roleCode: RoleCode;
  scopeType: ScopeType;
  scopeValue: string;
  grantedBy: string;
  updatedAt?: unknown;
}

export interface MembershipApplication {
  id: string;
  applicantUid: string;
  fullName: string;
  email: string;
  phone: string;
  birthDate: string;
  isMinor: boolean;
  guardianConsent?: boolean;
  guardianName?: string;
  guardianPhone?: string;
  guardianRelation?: string;
  countryCode: string;
  region: string;
  district: string;
  institution: string;
  educationStage?: string;
  specialty?: string;
  interests?: string[];
  languages?: string[];
  joinGoal?: string;
  requestedTier: MembershipTier;
  status: ApplicationStatus;
  approvedTier?: MembershipTier;
  assignedIcanId?: string;
  reviewerUid?: string;
  reviewNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface IdCard {
  icanId: string;
  ownerUid: string;
  displayName: string;
  statusTier: MembershipTier;
  extraTiers?: MembershipTier[];
  countryCode: string;
  region: string;
  cardStatus: CardStatus;
  isMinor: boolean;
  issuedAt: string;
  expiresAt: string;
  qrToken: string;
}

export interface Certificate {
  certCode: string;
  ownerUid: string;
  icanId?: string;
  recipientName: string;
  category: string;
  titleUz: string;
  titleEn: string;
  titleRu: string;
  issuerName: string;
  issuedAt: string;
  status: 'active' | 'revoked';
}

export interface PointsEntry {
  id: string;
  userUid: string;
  memberName?: string;
  icanId?: string;
  delta: number;
  reason: string;
  category: string;
  createdBy: string;
  createdAt?: unknown;
}

export interface NotificationItem {
  id: string;
  userUid: string;
  titleUz: string;
  titleEn: string;
  titleRu: string;
  bodyUz: string;
  bodyEn: string;
  bodyRu: string;
  type: 'approval' | 'id_card' | 'certificate' | 'points' | 'system';
  isRead: boolean;
  createdAt?: unknown;
}

export interface AuditLog {
  id: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  reason?: string;
  createdAt?: unknown;
}

export interface Team {
  id: string;
  nameUz: string;
  nameEn: string;
  nameRu: string;
  level: 'region' | 'district' | 'university' | 'school';
  region: string;
  district?: string;
  coordinatorName: string;
  membersCount: number;
  status: 'active' | 'forming';
}

export interface AcademyLesson {
  title: string;
  summary: string;
  durationMin: number;
}

export interface AcademyQuizQuestion {
  question: string;
  options: string[];
  answerIndex: number;
}

export interface ModuleItem {
  id: string;
  moduleType: ModuleType;
  titleUz: string;
  titleEn: string;
  titleRu: string;
  summaryUz: string;
  summaryEn: string;
  summaryRu: string;
  bodyUz?: string;
  bodyEn?: string;
  bodyRu?: string;
  lessonsJson?: string;
  quizJson?: string;
  pointsReward?: number;
  capacity?: number;
  category: string;
  dateLabel: string;
  region?: string;
  organization?: string;
  country?: string;
  requirements?: string;
  funding?: string;
  sourceUrl?: string;
  status: 'open' | 'active' | 'completed';
}

export type EnrollmentStatus =
  | 'enrolled'
  | 'completed'
  | 'applied'
  | 'accepted'
  | 'rejected'
  | 'registered'
  | 'attended'
  | 'cancelled'
  | 'saved';

export interface ModuleEnrollment {
  id: string;
  moduleId: string;
  moduleType: ModuleType;
  moduleTitle: string;
  userUid: string;
  memberName: string;
  memberEmail: string;
  icanId?: string;
  status: EnrollmentStatus;
  motivation?: string;
  completedLessons?: number[];
  quizScore?: number;
  certCode?: string;
  reviewNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type VolunteerLogStatus = 'pending' | 'approved' | 'rejected';

export interface VolunteerLog {
  id: string;
  userUid: string;
  memberName: string;
  icanId?: string;
  moduleId?: string;
  taskTitle: string;
  hours: number;
  activityDate: string;
  report: string;
  status: VolunteerLogStatus;
  awardedPoints?: number;
  reviewedBy?: string;
  reviewNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TelegramLinkCode {
  code: string;
  userUid: string;
  email: string;
  displayName: string;
  icanId?: string;
  expiresAtMs: number;
  used: boolean;
  createdAt?: unknown;
}

export type GdprRequestStatus = 'pending' | 'completed' | 'cancelled';

export interface GdprRequest {
  id: string;
  userUid: string;
  userEmail: string;
  requestType: 'deletion' | 'export';
  reason?: string;
  status: GdprRequestStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type SupportCategory = 'membership' | 'technical' | 'program' | 'suggestion' | 'complaint';
export type SupportStatus = 'open' | 'in_progress' | 'resolved';

export interface SupportTicket {
  id: string;
  userUid: string;
  senderName: string;
  senderEmail: string;
  category: SupportCategory;
  subject: string;
  message: string;
  status: SupportStatus;
  adminReply?: string;
  repliedBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const CERTIFICATE_TYPES = [
  'A’zolik sertifikati',
  'Volontyorlik sertifikati',
  'Kursni tamomlash sertifikati',
  'Tadbir ishtiroki sertifikati',
  'Faollik sertifikati',
  'Koordinatorlik sertifikati',
  'Minnatdorchilik sertifikati',
  'Xalqaro dastur ishtiroki sertifikati',
] as const;

export const BOOTSTRAPPED_ADMIN_EMAIL = 'mirziyo671@gmail.com';

export const ADMIN_ROLE_CODES: RoleCode[] = [
  'super_admin',
  'chair',
  'vice_chair',
  'vice_chair_internal',
  'vice_chair_external',
  'central_admin',
  'direction_coordinator',
  'region_coordinator',
  'district_coordinator',
  'institution_coordinator',
  'moderator',
];

export const UZ_REGIONS: Record<string, string[]> = {
  'Toshkent shahri': ['Chilonzor', 'Yunusobod', 'Mirzo Ulug‘bek', 'Yakkasaroy', 'Shayxontohur', 'Sergeli'],
  'Toshkent viloyati': ['Nurafshon', 'Chirchiq', 'Olmaliq', 'Angren', 'Bo‘stonliq', 'Zangiota'],
  'Samarqand viloyati': ['Samarqand shahri', 'Urgut', 'Kattaqo‘rg‘on', 'Bulung‘ur', 'Pastdarg‘om'],
  'Buxoro viloyati': ['Buxoro shahri', 'G‘ijduvon', 'Kogon', 'Qorako‘l', 'Vobkent'],
  'Farg‘ona viloyati': ['Farg‘ona shahri', 'Qo‘qon', 'Marg‘ilon', 'Quva', 'Rishton'],
  'Andijon viloyati': ['Andijon shahri', 'Asaka', 'Shahrixon', 'Xo‘jaobod', 'Marhamat'],
  'Namangan viloyati': ['Namangan shahri', 'Chust', 'Pop', 'Kosonsoy', 'To‘raqo‘rg‘on'],
  'Qashqadaryo viloyati': ['Qarshi shahri', 'Shahrisabz', 'Kitob', 'G‘uzor', 'Koson'],
  'Surxondaryo viloyati': ['Termiz shahri', 'Denov', 'Sherobod', 'Boysun', 'Jarqo‘rg‘on'],
  'Xorazm viloyati': ['Urganch shahri', 'Xiva', 'Xonqa', 'Hazorasp', 'Gurlan'],
  'Navoiy viloyati': ['Navoiy shahri', 'Zarafshon', 'Karmana', 'Nurota', 'Qiziltepa'],
  'Jizzax viloyati': ['Jizzax shahri', 'Zomin', 'G‘allaorol', 'Forish', 'Do‘stlik'],
  'Sirdaryo viloyati': ['Guliston shahri', 'Yangiyer', 'Shirin', 'Boyovut', 'Sardoba'],
  'Qoraqalpog‘iston Respublikasi': ['Nukus shahri', 'Mo‘ynoq', 'To‘rtko‘l', 'Beruniy', 'Xo‘jayli'],
};

export const COUNTRIES = [
  { code: 'UZ', label: 'O‘zbekiston' },
  { code: 'KZ', label: 'Qozog‘iston' },
  { code: 'KG', label: 'Qirg‘iziston' },
  { code: 'TJ', label: 'Tojikiston' },
  { code: 'TR', label: 'Turkiya' },
  { code: 'DE', label: 'Germaniya' },
  { code: 'GB', label: 'Buyuk Britaniya' },
  { code: 'US', label: 'AQSh' },
];

export const INTEREST_OPTIONS = [
  'ecology',
  'climate',
  'youth_policy',
  'education',
  'research',
  'volunteering',
  'innovation',
  'media',
  'health',
  'culture',
] as const;

export const LANGUAGE_OPTIONS = ['O‘zbek', 'English', 'Русский', 'Qoraqalpoq', 'Türkçe', 'Deutsch'] as const;

export const EDUCATION_STAGES = [
  'school',
  'lyceum_college',
  'bachelor',
  'master',
  'phd_researcher',
  'employed_specialist',
] as const;

export function calculateIsMinor(birthDateStr: string): boolean {
  if (!birthDateStr) return false;
  const dob = new Date(birthDateStr);
  if (Number.isNaN(dob.getTime())) return false;
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const m = today.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) {
    age--;
  }
  return age < 18;
}

export function formatIcanId(countryCode: string, seq: number): string {
  const clean = (countryCode || 'UZ').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3) || 'UZ';
  return `ICAN-${clean}-${String(seq).padStart(6, '0')}`;
}
