import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  ADMIN_ROLE_CODES,
  BOOTSTRAPPED_ADMIN_EMAIL,
  calculateIsMinor,
  formatIcanId,
  type ApplicationStatus,
  type AuditLog,
  type CardStatus,
  type Certificate,
  type IdCard,
  type Lang,
  type MembershipApplication,
  type MembershipTier,
  type ModuleItem,
  type NotificationItem,
  type PointsEntry,
  type RoleCode,
  type ScopeType,
  type SupportCategory,
  type SupportStatus,
  type SupportTicket,
  type Team,
  type UserProfile,
  type UserRole,
} from '../types/ican.ts';
import { db, handleFirestoreError, OperationType } from './firebase.ts';

// ─── Fast In-Memory + localStorage Cache (Public Catalog) ────────────────────

const CACHE_KEY_TEAMS = 'ican_cache_teams_v2';
const CACHE_KEY_MODULES = 'ican_cache_modules_v2';

let memTeams: Team[] | null = null;
let memModules: ModuleItem[] | null = null;

function readCache<T>(key: string): T[] | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : null;
  } catch {
    return null;
  }
}

function writeCache<T>(key: string, items: T[]) {
  try {
    window.localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // ignore quota errors
  }
}

export function getCachedTeams(): Team[] {
  if (memTeams) return memTeams;
  const cached = readCache<Team>(CACHE_KEY_TEAMS);
  if (cached) {
    memTeams = cached;
    return cached;
  }
  return [];
}

export function getCachedModules(): ModuleItem[] {
  if (memModules) return memModules;
  const cached = readCache<ModuleItem>(CACHE_KEY_MODULES);
  if (cached) {
    memModules = cached;
    return cached;
  }
  return [];
}

function invalidateCatalogCache() {
  memTeams = null;
  memModules = null;
  try {
    window.localStorage.removeItem(CACHE_KEY_TEAMS);
    window.localStorage.removeItem(CACHE_KEY_MODULES);
  } catch {
    // ignore
  }
}

// ─── Auth & Profile ──────────────────────────────────────────────────────────

export async function ensureUserProfile(user: User, preferredLang: Lang): Promise<UserProfile> {
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const nameParts = (user.displayName || '').trim().split(/\s+/).filter(Boolean);
    const firstName = nameParts[0] || user.email?.split('@')[0] || 'Member';
    const lastName = nameParts.slice(1).join(' ') || 'ICAN';
    const profile: UserProfile = {
      uid: user.uid,
      email: (user.email || '').slice(0, 200),
      preferredLang,
      firstName: firstName.slice(0, 80),
      lastName: lastName.slice(0, 80),
      isMinor: false,
      dataConsent: true,
      membershipTier: 'participant',
      pointsTotal: 0,
      avatarUrl: (user.photoURL || '').slice(0, 400),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, profile);
    return profile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
  }
}

export async function fetchUserRole(user: User): Promise<UserRole> {
  if (user.emailVerified && user.email === BOOTSTRAPPED_ADMIN_EMAIL) {
    return {
      uid: user.uid,
      email: user.email,
      displayName: user.displayName || 'Super Admin',
      roleCode: 'super_admin',
      scopeType: 'global',
      scopeValue: 'ALL',
      grantedBy: 'system',
    };
  }
  const ref = doc(db, 'userRoles', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserRole;
    }
  } catch (error) {
    console.error('Role fetch skipped:', error);
  }
  return {
    uid: user.uid,
    email: user.email || '',
    displayName: user.displayName || '',
    roleCode: 'participant',
    scopeType: 'institution',
    scopeValue: 'self',
    grantedBy: 'system',
  };
}

export function isAdminRoleCode(roleCode: RoleCode): boolean {
  return ADMIN_ROLE_CODES.includes(roleCode);
}

export function isSuperAdminRole(roleCode: RoleCode): boolean {
  return roleCode === 'super_admin' || roleCode === 'chair' || roleCode === 'central_admin';
}

export async function updateOwnProfile(
  uid: string,
  updates: Partial<
    Pick<
      UserProfile,
      | 'preferredLang'
      | 'firstName'
      | 'lastName'
      | 'middleName'
      | 'birthDate'
      | 'phone'
      | 'countryCode'
      | 'region'
      | 'district'
      | 'institution'
      | 'educationStage'
      | 'specialty'
      | 'interests'
      | 'languages'
      | 'joinGoal'
      | 'guardianConsent'
      | 'guardianName'
    >
  >,
) {
  const ref = doc(db, 'users', uid);
  const payload: Record<string, unknown> = {
    ...updates,
    updatedAt: serverTimestamp(),
  };
  if (typeof updates.birthDate === 'string') {
    payload.isMinor = calculateIsMinor(updates.birthDate);
  }
  try {
    await updateDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export interface SubmitApplicationInput {
  user: User;
  firstName: string;
  lastName: string;
  middleName?: string;
  phone: string;
  birthDate: string;
  guardianConsent: boolean;
  guardianName?: string;
  countryCode: string;
  region: string;
  district: string;
  institution: string;
  educationStage: string;
  specialty?: string;
  interests: string[];
  languages: string[];
  joinGoal: string;
  requestedTier: MembershipTier;
  preferredLang: Lang;
}

export async function submitMembershipApplication(input: SubmitApplicationInput): Promise<string> {
  const appRef = doc(collection(db, 'applications'));
  const isMinor = calculateIsMinor(input.birthDate);
  const fullName = [input.lastName, input.firstName, input.middleName]
    .map((s) => (s || '').trim())
    .filter(Boolean)
    .join(' ')
    .slice(0, 160);

  const appDoc = {
    applicantUid: input.user.uid,
    fullName,
    email: (input.user.email || '').slice(0, 200),
    phone: input.phone.trim().slice(0, 32),
    birthDate: input.birthDate.trim().slice(0, 16),
    isMinor,
    guardianConsent: isMinor ? Boolean(input.guardianConsent) : true,
    guardianName: isMinor ? (input.guardianName || '').trim().slice(0, 120) : '',
    countryCode: input.countryCode.trim().toUpperCase().slice(0, 4),
    region: input.region.trim().slice(0, 100),
    district: input.district.trim().slice(0, 100),
    institution: input.institution.trim().slice(0, 160),
    educationStage: input.educationStage.trim().slice(0, 80),
    specialty: (input.specialty || '').trim().slice(0, 120),
    interests: input.interests.slice(0, 15),
    languages: input.languages.slice(0, 10),
    joinGoal: input.joinGoal.trim().slice(0, 1000),
    requestedTier: input.requestedTier,
    status: 'pending' as ApplicationStatus,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(appRef, appDoc);
    await ensureUserProfile(input.user, input.preferredLang);
    await updateOwnProfile(input.user.uid, {
      firstName: input.firstName.trim().slice(0, 80),
      lastName: input.lastName.trim().slice(0, 80),
      middleName: (input.middleName || '').trim().slice(0, 80),
      birthDate: input.birthDate.trim().slice(0, 16),
      phone: input.phone.trim().slice(0, 32),
      countryCode: input.countryCode.trim().toUpperCase().slice(0, 4),
      region: input.region.trim().slice(0, 100),
      district: input.district.trim().slice(0, 100),
      institution: input.institution.trim().slice(0, 160),
      educationStage: input.educationStage.trim().slice(0, 80),
      specialty: (input.specialty || '').trim().slice(0, 120),
      interests: input.interests.slice(0, 15),
      languages: input.languages.slice(0, 10),
      joinGoal: input.joinGoal.trim().slice(0, 1000),
      guardianConsent: isMinor ? Boolean(input.guardianConsent) : true,
      guardianName: isMinor ? (input.guardianName || '').trim().slice(0, 120) : '',
      preferredLang: input.preferredLang,
    });
    return appRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'applications');
  }
}

export async function fetchMyApplications(uid: string): Promise<MembershipApplication[]> {
  try {
    const q = query(
      collection(db, 'applications'),
      where('applicantUid', '==', uid),
      limit(20),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<MembershipApplication, 'id'>) }))
      .sort((a, b) => {
        const ta = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
        const tb = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
        return tb - ta;
      });
  } catch (error) {
    console.error('Error loading own applications:', error);
    return [];
  }
}

export async function fetchMyIdCard(uid: string): Promise<IdCard | null> {
  try {
    const q = query(collection(db, 'idCards'), where('ownerUid', '==', uid), limit(1));
    const snap = await getDocs(q);
    if (snap.empty) return null;
    return snap.docs[0].data() as IdCard;
  } catch (error) {
    console.error('Error loading ID card:', error);
    return null;
  }
}

export async function fetchMyCertificates(uid: string): Promise<Certificate[]> {
  try {
    const q = query(collection(db, 'certificates'), where('ownerUid', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Certificate);
  } catch (error) {
    console.error('Error loading certificates:', error);
    return [];
  }
}

export async function fetchMyPoints(uid: string): Promise<PointsEntry[]> {
  try {
    const q = query(collection(db, 'pointsLedger'), where('userUid', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PointsEntry, 'id'>) }));
  } catch (error) {
    console.error('Error loading points:', error);
    return [];
  }
}

export async function fetchMyNotifications(uid: string): Promise<NotificationItem[]> {
  try {
    const q = query(collection(db, 'notifications'), where('userUid', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationItem, 'id'>) }))
      .sort((a, b) => {
        const ta = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
        const tb = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
        return tb - ta;
      });
  } catch (error) {
    console.error('Error loading notifications:', error);
    return [];
  }
}

export async function markNotificationRead(notifId: string) {
  try {
    await updateDoc(doc(db, 'notifications', notifId), { isRead: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notifId}`);
  }
}

export async function verifyIdCardPublic(icanId: string): Promise<IdCard | null> {
  const clean = icanId.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (!clean) return null;
  try {
    const snap = await getDoc(doc(db, 'idCards', clean));
    return snap.exists() ? (snap.data() as IdCard) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `idCards/${clean}`);
  }
}

export async function verifyCertificatePublic(certCode: string): Promise<Certificate | null> {
  const clean = certCode.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (!clean) return null;
  try {
    const snap = await getDoc(doc(db, 'certificates', clean));
    return snap.exists() ? (snap.data() as Certificate) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `certificates/${clean}`);
  }
}

export async function fetchPublicTeams(): Promise<Team[]> {
  try {
    const snap = await getDocs(query(collection(db, 'teams'), limit(50)));
    const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Team, 'id'>) }));
    memTeams = items;
    writeCache(CACHE_KEY_TEAMS, items);
    return items;
  } catch (error) {
    console.error('Error loading teams:', error);
    return getCachedTeams();
  }
}

export async function fetchPublicModules(): Promise<ModuleItem[]> {
  try {
    const snap = await getDocs(query(collection(db, 'modules'), limit(60)));
    const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ModuleItem, 'id'>) }));
    memModules = items;
    writeCache(CACHE_KEY_MODULES, items);
    return items;
  } catch (error) {
    console.error('Error loading modules:', error);
    return getCachedModules();
  }
}

// ─── Admin Operations (Transactions, Full CRUD & Audit Trail) ────────────────

export async function fetchAdminDashboardData() {
  try {
    const [
      appsSnap,
      cardsSnap,
      certsSnap,
      usersSnap,
      rolesSnap,
      auditsSnap,
      teamsSnap,
      modulesSnap,
      ticketsSnap,
    ] = await Promise.all([
      getDocs(query(collection(db, 'applications'), limit(100))),
      getDocs(query(collection(db, 'idCards'), limit(100))),
      getDocs(query(collection(db, 'certificates'), limit(100))),
      getDocs(query(collection(db, 'users'), limit(100))),
      getDocs(query(collection(db, 'userRoles'), limit(100))),
      getDocs(query(collection(db, 'auditLogs'), limit(100))),
      getDocs(query(collection(db, 'teams'), limit(50))),
      getDocs(query(collection(db, 'modules'), limit(60))),
      getDocs(query(collection(db, 'supportTickets'), limit(100))),
    ]);

    const auditLogs = auditsSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLog, 'id'>) }))
      .sort((a, b) => {
        const ta = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
        const tb = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
        return tb - ta;
      });

    const supportTickets = ticketsSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicket, 'id'>) }))
      .sort((a, b) => {
        const ta = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
        const tb = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
        return tb - ta;
      });

    return {
      applications: appsSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<MembershipApplication, 'id'>),
      })),
      idCards: cardsSnap.docs.map((d) => d.data() as IdCard),
      certificates: certsSnap.docs.map((d) => d.data() as Certificate),
      users: usersSnap.docs.map((d) => d.data() as UserProfile),
      roles: rolesSnap.docs.map((d) => d.data() as UserRole),
      auditLogs,
      teams: teamsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Team, 'id'>) })),
      modules: modulesSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ModuleItem, 'id'>) })),
      supportTickets,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admin_dashboard');
  }
}

export async function approveApplicationWithIcanId(params: {
  actor: User;
  application: MembershipApplication;
  approvedTier: MembershipTier;
  reviewNote: string;
}): Promise<string> {
  const { actor, application, approvedTier, reviewNote } = params;
  const countryCode = (application.countryCode || 'UZ').toUpperCase().slice(0, 4);
  const counterRef = doc(db, 'counters', countryCode);
  const appRef = doc(db, 'applications', application.id);
  const userRef = doc(db, 'users', application.applicantUid);
  const notifRef = doc(collection(db, 'notifications'));
  const auditRef = doc(collection(db, 'auditLogs'));

  try {
    const generatedId = await runTransaction(db, async (tx) => {
      const counterSnap = await tx.get(counterRef);
      const currentSeq = counterSnap.exists() ? Number(counterSnap.data().lastNumber || 0) : 0;
      const nextSeq = currentSeq + 1;
      const icanId = formatIcanId(countryCode, nextSeq);
      const cardRef = doc(db, 'idCards', icanId);

      tx.set(counterRef, {
        countryCode,
        lastNumber: nextSeq,
        updatedAt: serverTimestamp(),
      });

      const today = new Date();
      const expiry = new Date(today);
      expiry.setFullYear(today.getFullYear() + 2);
      const issuedAt = today.toISOString().slice(0, 10);
      const expiresAt = expiry.toISOString().slice(0, 10);
      const qrToken = `${icanId}-${Math.random().toString(36).slice(2, 10).toUpperCase()}`;

      tx.set(cardRef, {
        icanId,
        ownerUid: application.applicantUid,
        displayName: application.fullName.slice(0, 120),
        statusTier: approvedTier,
        countryCode,
        region: application.region.slice(0, 100),
        cardStatus: 'active',
        isMinor: Boolean(application.isMinor),
        issuedAt,
        expiresAt,
        qrToken,
      });

      tx.update(appRef, {
        status: 'approved',
        approvedTier,
        assignedIcanId: icanId,
        reviewerUid: actor.uid,
        reviewNote: reviewNote.trim().slice(0, 500),
        updatedAt: serverTimestamp(),
      });

      tx.update(userRef, {
        membershipTier: approvedTier,
        icanId,
        updatedAt: serverTimestamp(),
      });

      tx.set(notifRef, {
        userUid: application.applicantUid,
        titleUz: 'A’zolik arizangiz tasdiqlandi',
        titleEn: 'Membership application approved',
        titleRu: 'Заявка на членство одобрена',
        bodyUz: `Tabriklaymiz! Sizga ${icanId} yagona raqamli guvohnomasi berildi.`,
        bodyEn: `Congratulations! Your official ID ${icanId} has been issued.`,
        bodyRu: `Поздравляем! Вам присвоен единый номер ${icanId}.`,
        type: 'approval',
        isRead: false,
        createdAt: serverTimestamp(),
      });

      tx.set(auditRef, {
        actorUid: actor.uid,
        actorEmail: actor.email || '',
        action: 'application.approve',
        entityType: 'application',
        entityId: application.id,
        summary: `${application.fullName} → ${icanId} (${approvedTier})`,
        reason: reviewNote.trim().slice(0, 320),
        createdAt: serverTimestamp(),
      });

      return icanId;
    });

    return generatedId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `applications/${application.id}`);
  }
}

export async function reviewApplicationStatus(params: {
  actor: User;
  application: MembershipApplication;
  status: 'rejected' | 'revision';
  reviewNote: string;
}) {
  const { actor, application, status, reviewNote } = params;
  const batch = writeBatch(db);
  batch.update(doc(db, 'applications', application.id), {
    status,
    reviewerUid: actor.uid,
    reviewNote: reviewNote.trim().slice(0, 500),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(collection(db, 'notifications')), {
    userUid: application.applicantUid,
    titleUz: status === 'rejected' ? 'Ariza rad etildi' : 'Arizaga tuzatish kiritish kerak',
    titleEn: status === 'rejected' ? 'Application declined' : 'Application revision requested',
    titleRu: status === 'rejected' ? 'Заявка отклонена' : 'Требуется доработка заявки',
    bodyUz: reviewNote.trim().slice(0, 380) || 'Qo‘shimcha ma’lumot uchun kabinetni tekshiring.',
    bodyEn: reviewNote.trim().slice(0, 380) || 'Please check your personal cabinet for details.',
    bodyRu: reviewNote.trim().slice(0, 380) || 'Проверьте подробности в личном кабинете.',
    type: 'system',
    isRead: false,
    createdAt: serverTimestamp(),
  });
  batch.set(doc(collection(db, 'auditLogs')), {
    actorUid: actor.uid,
    actorEmail: actor.email || '',
    action: `application.${status}`,
    entityType: 'application',
    entityId: application.id,
    summary: `${application.fullName} → ${status}`,
    reason: reviewNote.trim().slice(0, 320),
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `applications/${application.id}`);
  }
}

export async function updateIdCardStatus(params: {
  actor: User;
  icanId: string;
  cardStatus: CardStatus;
  reason: string;
}) {
  const batch = writeBatch(db);
  batch.update(doc(db, 'idCards', params.icanId), { cardStatus: params.cardStatus });
  batch.set(doc(collection(db, 'auditLogs')), {
    actorUid: params.actor.uid,
    actorEmail: params.actor.email || '',
    action: 'idcard.status_change',
    entityType: 'idCard',
    entityId: params.icanId,
    summary: `${params.icanId} → ${params.cardStatus}`,
    reason: params.reason.trim().slice(0, 320),
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `idCards/${params.icanId}`);
  }
}

export async function issueCertificateAdmin(params: {
  actor: User;
  ownerUid: string;
  icanId?: string;
  recipientName: string;
  category: string;
  titleUz: string;
  titleEn: string;
  titleRu: string;
}): Promise<string> {
  const rand = Math.floor(1000 + Math.random() * 8999);
  const year = new Date().getFullYear();
  const certCode = `ICAN-CERT-${year}-${rand}`;
  const issuedAt = new Date().toISOString().slice(0, 10);

  const batch = writeBatch(db);
  batch.set(doc(db, 'certificates', certCode), {
    certCode,
    ownerUid: params.ownerUid,
    icanId: params.icanId || '',
    recipientName: params.recipientName.trim().slice(0, 120),
    category: params.category.trim().slice(0, 64),
    titleUz: params.titleUz.trim().slice(0, 180),
    titleEn: params.titleEn.trim().slice(0, 180),
    titleRu: params.titleRu.trim().slice(0, 180),
    issuerName: 'ICAN GLOBAL Secretariat',
    issuedAt,
    status: 'active',
  });
  batch.set(doc(collection(db, 'notifications')), {
    userUid: params.ownerUid,
    titleUz: 'Yangi sertifikat berildi',
    titleEn: 'New certificate issued',
    titleRu: 'Выдан новый сертификат',
    bodyUz: `${params.titleUz} (${certCode})`,
    bodyEn: `${params.titleEn} (${certCode})`,
    bodyRu: `${params.titleRu} (${certCode})`,
    type: 'certificate',
    isRead: false,
    createdAt: serverTimestamp(),
  });
  batch.set(doc(collection(db, 'auditLogs')), {
    actorUid: params.actor.uid,
    actorEmail: params.actor.email || '',
    action: 'certificate.issue',
    entityType: 'certificate',
    entityId: certCode,
    summary: `${params.recipientName} ← ${certCode}`,
    reason: params.category,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return certCode;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `certificates/${certCode}`);
  }
}

export async function updateCertificateStatusAdmin(params: {
  actor: User;
  certCode: string;
  status: 'active' | 'revoked';
}) {
  const batch = writeBatch(db);
  batch.update(doc(db, 'certificates', params.certCode), { status: params.status });
  batch.set(doc(collection(db, 'auditLogs')), {
    actorUid: params.actor.uid,
    actorEmail: params.actor.email || '',
    action: 'certificate.status_change',
    entityType: 'certificate',
    entityId: params.certCode,
    summary: `${params.certCode} → ${params.status}`,
    reason: 'Admin update',
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `certificates/${params.certCode}`);
  }
}

export async function awardPointsAdmin(params: {
  actor: User;
  targetUid: string;
  memberName: string;
  icanId?: string;
  delta: number;
  category: string;
  reason: string;
}) {
  const batch = writeBatch(db);
  batch.set(doc(collection(db, 'pointsLedger')), {
    userUid: params.targetUid,
    memberName: params.memberName.slice(0, 120),
    icanId: params.icanId || '',
    delta: params.delta,
    category: params.category.slice(0, 64),
    reason: params.reason.trim().slice(0, 240),
    createdBy: params.actor.uid,
    createdAt: serverTimestamp(),
  });
  batch.update(doc(db, 'users', params.targetUid), {
    pointsTotal: increment(params.delta),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(collection(db, 'notifications')), {
    userUid: params.targetUid,
    titleUz: `Faoliyat ballari: ${params.delta > 0 ? '+' : ''}${params.delta}`,
    titleEn: `Activity points: ${params.delta > 0 ? '+' : ''}${params.delta}`,
    titleRu: `Баллы активности: ${params.delta > 0 ? '+' : ''}${params.delta}`,
    bodyUz: params.reason.trim().slice(0, 360),
    bodyEn: params.reason.trim().slice(0, 360),
    bodyRu: params.reason.trim().slice(0, 360),
    type: 'points',
    isRead: false,
    createdAt: serverTimestamp(),
  });
  batch.set(doc(collection(db, 'auditLogs')), {
    actorUid: params.actor.uid,
    actorEmail: params.actor.email || '',
    action: 'points.award',
    entityType: 'user',
    entityId: params.targetUid,
    summary: `${params.memberName}: ${params.delta > 0 ? '+' : ''}${params.delta} ball`,
    reason: params.reason.trim().slice(0, 320),
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'pointsLedger');
  }
}

export async function assignRoleAdmin(params: {
  actor: User;
  targetUid: string;
  email: string;
  displayName: string;
  roleCode: RoleCode;
  scopeType: ScopeType;
  scopeValue: string;
}) {
  const batch = writeBatch(db);
  batch.set(doc(db, 'userRoles', params.targetUid), {
    uid: params.targetUid,
    email: params.email.slice(0, 200),
    displayName: params.displayName.slice(0, 120),
    roleCode: params.roleCode,
    scopeType: params.scopeType,
    scopeValue: params.scopeValue.trim().slice(0, 120) || 'ALL',
    grantedBy: params.actor.uid,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(collection(db, 'auditLogs')), {
    actorUid: params.actor.uid,
    actorEmail: params.actor.email || '',
    action: 'role.assign',
    entityType: 'userRole',
    entityId: params.targetUid,
    summary: `${params.displayName || params.email} → ${params.roleCode} (${params.scopeType}:${params.scopeValue})`,
    reason: 'RBAC governance update',
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `userRoles/${params.targetUid}`);
  }
}

export async function saveModuleItemAdmin(actor: User, item: ModuleItem) {
  const id = item.id || `mod-${Date.now()}`;
  const cleanId = id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  const payload = {
    moduleType: item.moduleType,
    titleUz: item.titleUz.trim().slice(0, 180),
    titleEn: item.titleEn.trim().slice(0, 180),
    titleRu: item.titleRu.trim().slice(0, 180),
    summaryUz: item.summaryUz.trim().slice(0, 500),
    summaryEn: item.summaryEn.trim().slice(0, 500),
    summaryRu: item.summaryRu.trim().slice(0, 500),
    category: item.category.trim().slice(0, 80),
    dateLabel: item.dateLabel.trim().slice(0, 64),
    region: (item.region || '').trim().slice(0, 100),
    organization: (item.organization || '').trim().slice(0, 120),
    country: (item.country || '').trim().slice(0, 80),
    requirements: (item.requirements || '').trim().slice(0, 400),
    funding: (item.funding || '').trim().slice(0, 120),
    sourceUrl: (item.sourceUrl || '').trim().slice(0, 300),
    status: item.status,
  };
  const batch = writeBatch(db);
  batch.set(doc(db, 'modules', cleanId), payload);
  batch.set(doc(collection(db, 'auditLogs')), {
    actorUid: actor.uid,
    actorEmail: actor.email || '',
    action: 'module.save',
    entityType: 'module',
    entityId: cleanId,
    summary: `[${payload.moduleType}] ${payload.titleUz}`,
    reason: 'Ecosystem module update',
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
    invalidateCatalogCache();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `modules/${cleanId}`);
  }
}

export async function deleteModuleItemAdmin(actor: User, id: string, title: string) {
  try {
    await deleteDoc(doc(db, 'modules', id));
    await setDoc(doc(collection(db, 'auditLogs')), {
      actorUid: actor.uid,
      actorEmail: actor.email || '',
      action: 'module.delete',
      entityType: 'module',
      entityId: id,
      summary: title.slice(0, 300),
      reason: 'Deleted from Admin Panel',
      createdAt: serverTimestamp(),
    });
    invalidateCatalogCache();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `modules/${id}`);
  }
}

export async function saveTeamAdmin(actor: User, team: Team) {
  const id = team.id || `team-${Date.now()}`;
  const cleanId = id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  const payload = {
    nameUz: team.nameUz.trim().slice(0, 140),
    nameEn: team.nameEn.trim().slice(0, 140),
    nameRu: team.nameRu.trim().slice(0, 140),
    level: team.level,
    region: team.region.trim().slice(0, 100),
    district: (team.district || '').trim().slice(0, 100),
    coordinatorName: team.coordinatorName.trim().slice(0, 120),
    membersCount: Number(team.membersCount) || 0,
    status: team.status,
  };
  const batch = writeBatch(db);
  batch.set(doc(db, 'teams', cleanId), payload);
  batch.set(doc(collection(db, 'auditLogs')), {
    actorUid: actor.uid,
    actorEmail: actor.email || '',
    action: 'team.save',
    entityType: 'team',
    entityId: cleanId,
    summary: `${payload.nameUz} (${payload.region})`,
    reason: 'Team registry update',
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
    invalidateCatalogCache();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `teams/${cleanId}`);
  }
}

export async function deleteTeamAdmin(actor: User, id: string, name: string) {
  try {
    await deleteDoc(doc(db, 'teams', id));
    await setDoc(doc(collection(db, 'auditLogs')), {
      actorUid: actor.uid,
      actorEmail: actor.email || '',
      action: 'team.delete',
      entityType: 'team',
      entityId: id,
      summary: name.slice(0, 300),
      reason: 'Deleted from Admin Panel',
      createdAt: serverTimestamp(),
    });
    invalidateCatalogCache();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `teams/${id}`);
  }
}

export async function submitSupportTicket(params: {
  user: User;
  senderName: string;
  category: SupportCategory;
  subject: string;
  message: string;
}): Promise<string> {
  const ref = doc(collection(db, 'supportTickets'));
  try {
    await setDoc(ref, {
      userUid: params.user.uid,
      senderName: (params.senderName || params.user.displayName || 'Member').trim().slice(0, 120),
      senderEmail: (params.user.email || '').slice(0, 200),
      category: params.category,
      subject: params.subject.trim().slice(0, 160),
      message: params.message.trim().slice(0, 1200),
      status: 'open' as SupportStatus,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'supportTickets');
  }
}

export async function fetchMySupportTickets(uid: string): Promise<SupportTicket[]> {
  try {
    const q = query(collection(db, 'supportTickets'), where('userUid', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicket, 'id'>) }))
      .sort((a, b) => {
        const ta = (a.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
        const tb = (b.createdAt as { seconds?: number } | undefined)?.seconds ?? 0;
        return tb - ta;
      });
  } catch (error) {
    console.error('Error loading support tickets:', error);
    return [];
  }
}

export async function respondSupportTicketAdmin(params: {
  actor: User;
  ticket: SupportTicket;
  status: SupportStatus;
  adminReply: string;
}) {
  const batch = writeBatch(db);
  batch.update(doc(db, 'supportTickets', params.ticket.id), {
    status: params.status,
    adminReply: params.adminReply.trim().slice(0, 1000),
    repliedBy: params.actor.uid,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(collection(db, 'notifications')), {
    userUid: params.ticket.userUid,
    titleUz: `Murojaatingizga javob: ${params.ticket.subject.slice(0, 80)}`,
    titleEn: `Reply to your request: ${params.ticket.subject.slice(0, 80)}`,
    titleRu: `Ответ на обращение: ${params.ticket.subject.slice(0, 80)}`,
    bodyUz: params.adminReply.trim().slice(0, 380) || 'Murojaat holati yangilandi.',
    bodyEn: params.adminReply.trim().slice(0, 380) || 'Ticket status updated.',
    bodyRu: params.adminReply.trim().slice(0, 380) || 'Статус обращения обновлён.',
    type: 'system',
    isRead: false,
    createdAt: serverTimestamp(),
  });
  batch.set(doc(collection(db, 'auditLogs')), {
    actorUid: params.actor.uid,
    actorEmail: params.actor.email || '',
    action: 'support.reply',
    entityType: 'supportTicket',
    entityId: params.ticket.id,
    summary: `${params.ticket.subject.slice(0, 80)} → ${params.status}`,
    reason: 'Admin support response',
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `supportTickets/${params.ticket.id}`);
  }
}

export async function updateIdCardTiersAdmin(params: {
  actor: User;
  icanId: string;
  extraTiers: MembershipTier[];
}) {
  const batch = writeBatch(db);
  batch.update(doc(db, 'idCards', params.icanId), {
    extraTiers: params.extraTiers.slice(0, 10),
  });
  batch.set(doc(collection(db, 'auditLogs')), {
    actorUid: params.actor.uid,
    actorEmail: params.actor.email || '',
    action: 'idcard.tiers_update',
    entityType: 'idCard',
    entityId: params.icanId,
    summary: `${params.icanId} extra tiers: ${params.extraTiers.join(', ') || 'none'}`,
    reason: 'Multi-status update',
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `idCards/${params.icanId}`);
  }
}
