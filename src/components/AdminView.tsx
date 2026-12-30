import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Award,
  BookOpen,
  Building2,
  ClipboardCheck,
  Download,
  ExternalLink,
  History,
  KeyRound,
  Layers,
  LayoutDashboard,
  LifeBuoy,
  Pencil,
  Search,
  Shield,
  Trash2,
  TrendingUp,
  Users,
} from 'lucide-react';
import { ORDERED_ROLES, ROLE_DEFINITIONS, SCOPE_LABELS } from '../data/roleDefinitions.ts';
import { COPY, MODULE_LABELS, ROLE_LABELS, STATUS_LABELS, TIER_LABELS } from '../i18n/translations.ts';
import { downloadCsv } from '../lib/csvExport.ts';
import {
  changeCurrentUserPassword,
  FIREBASE_CONSOLE_AUTH_URL,
  linkEmailPasswordToCurrentUser,
  requestCurrentUserEmailChange,
  signInWithEmailPassword,
  signInWithGoogle,
} from '../lib/firebase.ts';
import {
  approveApplicationWithIcanId,
  assignRoleAdmin,
  awardPointsAdmin,
  deleteModuleItemAdmin,
  deleteTeamAdmin,
  fetchAdminDashboardData,
  isAdminRoleCode,
  isSuperAdminRole,
  issueCertificateAdmin,
  respondSupportTicketAdmin,
  reviewApplicationStatus,
  reviewEnrollmentAdmin,
  reviewVolunteerLogAdmin,
  saveModuleItemAdmin,
  saveTeamAdmin,
  updateCertificateStatusAdmin,
  updateGdprRequestAdmin,
  updateIdCardStatus,
  updateIdCardTiersAdmin,
} from '../lib/icanService.ts';
import {
  CERTIFICATE_TYPES,
  type ApplicationStatus,
  type AuditLog,
  type CardStatus,
  type Certificate,
  type EnrollmentStatus,
  type GdprRequest,
  type GdprRequestStatus,
  type IdCard,
  type Lang,
  type MembershipApplication,
  type MembershipTier,
  type ModuleEnrollment,
  type ModuleItem,
  type ModuleType,
  type PageView,
  type RoleCode,
  type ScopeType,
  type SupportStatus,
  type SupportTicket,
  type Team,
  type UserProfile,
  type UserRole,
  type VolunteerLog,
} from '../types/ican.ts';

interface AdminViewProps {
  lang: Lang;
  user: User | null;
  role: UserRole | null;
  onNavigate: (view: PageView, verifyCode?: string) => void;
}

type AdminTab =
  | 'overview'
  | 'applications'
  | 'members'
  | 'certificates'
  | 'modules'
  | 'programs'
  | 'teams'
  | 'points'
  | 'support'
  | 'roles'
  | 'audit'
  | 'settings';

const ALL_TIERS: MembershipTier[] = [
  'official_member',
  'volunteer',
  'youth_leader',
  'expert',
  'coordinator',
  'partner',
  'participant',
];

const MODULE_OPTIONS: ModuleType[] = [
  'academy',
  'projects',
  'volunteer',
  'opportunities',
  'research',
  'events',
  'media',
  'help',
];

function formatAuthError(err: unknown, lang: Lang): { msg: string; needsProvider?: boolean } {
  const code = (err as { code?: string })?.code || '';
  if (code === 'auth/operation-not-allowed') {
    return {
      needsProvider: true,
      msg:
        lang === 'uz'
          ? 'Firebase Console’da "Email/Password" kirish usuli hali yoqilmagan. Quyidagi havola orqali yoqing yoki Google orqali kiring.'
          : lang === 'ru'
            ? 'Метод входа «Email/Password» ещё не включён в Firebase Console. Включите его по ссылке ниже или войдите через Google.'
            : 'Email/Password sign-in is not yet enabled in Firebase Console. Enable it via the link below or continue with Google.',
    };
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return {
      msg:
        lang === 'uz'
          ? 'Email yoki parol noto‘g‘ri.'
          : lang === 'ru'
            ? 'Неверный email или пароль.'
            : 'Invalid email or password.',
    };
  }
  if (code === 'auth/weak-password') {
    return {
      msg:
        lang === 'uz'
          ? 'Parol kamida 6 ta belgidan iborat bo‘lishi kerak.'
          : lang === 'ru'
            ? 'Пароль должен содержать минимум 6 символов.'
            : 'Password must be at least 6 characters.',
    };
  }
  if (code === 'auth/provider-already-linked') {
    return {
      msg:
        lang === 'uz'
          ? 'Email/Parol allaqachon ulangan. Parolni o‘zgartirish shaklidan foydalaning.'
          : 'Email/Password is already linked. Use the change password form below.',
    };
  }
  if (code === 'auth/requires-recent-login') {
    return {
      msg:
        lang === 'uz'
          ? 'Xavfsizlik uchun tizimdan chiqib, qayta kiring va amalni takrorlang.'
          : 'Please sign out and sign in again before changing credentials.',
    };
  }
  const message = err instanceof Error ? err.message : String(err);
  return { msg: message || 'Xatolik yuz berdi.' };
}

export function AdminView({ lang, user, role, onNavigate }: AdminViewProps) {
  const t = COPY[lang];
  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState('');
  const [searchText, setSearchText] = useState('');
  const [memberSearch, setMemberSearch] = useState('');
  const [auditSearch, setAuditSearch] = useState('');
  const [appFilter, setAppFilter] = useState<'all' | ApplicationStatus>('pending');

  // Login form state (Email + Password)
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [loginNeedsProvider, setLoginNeedsProvider] = useState(false);

  // Admin Settings (Email + Password change/link)
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [settingsMsg, setSettingsMsg] = useState('');
  const [settingsError, setSettingsError] = useState('');
  const [settingsNeedsProvider, setSettingsNeedsProvider] = useState(false);

  const [applications, setApplications] = useState<MembershipApplication[]>([]);
  const [idCards, setIdCards] = useState<IdCard[]>([]);
  const [certificates, setCertificates] = useState<Certificate[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [roles, setRoles] = useState<UserRole[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [modules, setModules] = useState<ModuleItem[]>([]);
  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>([]);
  const [moduleEnrollments, setModuleEnrollments] = useState<ModuleEnrollment[]>([]);
  const [volunteerLogs, setVolunteerLogs] = useState<VolunteerLog[]>([]);
  const [gdprRequests, setGdprRequests] = useState<GdprRequest[]>([]);

  const [selectedApp, setSelectedApp] = useState<MembershipApplication | null>(null);
  const [selectedCard, setSelectedCard] = useState<IdCard | null>(null);
  const [selectedTicket, setSelectedTicket] = useState<SupportTicket | null>(null);
  const [selectedEnrollment, setSelectedEnrollment] = useState<ModuleEnrollment | null>(null);
  const [enrStatus, setEnrStatus] = useState<EnrollmentStatus>('completed');
  const [enrNote, setEnrNote] = useState('');
  const [enrIssueCert, setEnrIssueCert] = useState(true);
  const [enrPoints, setEnrPoints] = useState(20);
  const [volPointsMap, setVolPointsMap] = useState<Record<string, number>>({});
  const [replyText, setReplyText] = useState('');
  const [replyStatus, setReplyStatus] = useState<SupportStatus>('in_progress');
  const [approveTier, setApproveTier] = useState<MembershipTier>('official_member');
  const [reviewNote, setReviewNote] = useState('');
  const [actionBusy, setActionBusy] = useState(false);

  // Certificate form
  const [certTargetUid, setCertTargetUid] = useState('');
  const [certCategory, setCertCategory] = useState<string>(CERTIFICATE_TYPES[0]);
  const [certTitleUz, setCertTitleUz] = useState('');
  const [certTitleEn, setCertTitleEn] = useState('');
  const [certTitleRu, setCertTitleRu] = useState('');

  // Points form
  const [pointsTargetUid, setPointsTargetUid] = useState('');
  const [pointsDelta, setPointsDelta] = useState(10);
  const [pointsCategory, setPointsCategory] = useState('Volontyorlik');
  const [pointsReason, setPointsReason] = useState('');

  // Role form & master-detail selection
  const [selectedRoleCode, setSelectedRoleCode] = useState<RoleCode>('region_coordinator');
  const [roleTargetUid, setRoleTargetUid] = useState('');
  const [roleCode, setRoleCode] = useState<RoleCode>('region_coordinator');
  const [scopeType, setScopeType] = useState<ScopeType>('region');
  const [scopeValue, setScopeValue] = useState('Toshkent shahri');

  // Module CRUD form
  const [modForm, setModForm] = useState<ModuleItem>({
    id: '',
    moduleType: 'academy',
    titleUz: '',
    titleEn: '',
    titleRu: '',
    summaryUz: '',
    summaryEn: '',
    summaryRu: '',
    bodyUz: '',
    lessonsJson: '',
    quizJson: '',
    pointsReward: 0,
    capacity: 0,
    category: 'Dastur',
    dateLabel: '2026',
    region: 'Online',
    organization: '',
    country: '',
    requirements: '',
    funding: '',
    sourceUrl: '',
    status: 'open',
  });

  // Team CRUD form
  const [teamForm, setTeamForm] = useState<Team>({
    id: '',
    nameUz: '',
    nameEn: '',
    nameRu: '',
    level: 'region',
    region: 'Toshkent shahri',
    district: '',
    coordinatorName: '',
    membersCount: 1,
    status: 'active',
  });

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  }

  async function refresh() {
    setLoading(true);
    try {
      const data = await fetchAdminDashboardData();
      setApplications(data.applications);
      setIdCards(data.idCards);
      setCertificates(data.certificates);
      setUsers(data.users);
      setRoles(data.roles);
      setAuditLogs(data.auditLogs);
      setTeams(data.teams);
      setModules(data.modules);
      setSupportTickets(data.supportTickets || []);
      setModuleEnrollments(data.moduleEnrollments || []);
      setVolunteerLogs(data.volunteerLogs || []);
      setGdprRequests(data.gdprRequests || []);
      if (data.users.length && !certTargetUid) setCertTargetUid(data.users[0].uid);
      if (data.users.length && !pointsTargetUid) setPointsTargetUid(data.users[0].uid);
      if (data.users.length && !roleTargetUid) setRoleTargetUid(data.users[0].uid);
    } finally {
      setLoading(false);
    }
  }

  const authorized = Boolean(user && role && isAdminRoleCode(role.roleCode));
  const superAuthorized = Boolean(role && isSuperAdminRole(role.roleCode));

  useEffect(() => {
    if (authorized) {
      void refresh();
    } else {
      setLoading(false);
    }
  }, [authorized]);

  async function handleAdminEmailLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError('');
    setLoginNeedsProvider(false);
    setLoginBusy(true);
    try {
      await signInWithEmailPassword(loginEmail, loginPassword);
      setLoginPassword('');
    } catch (err) {
      const formatted = formatAuthError(err, lang);
      setLoginError(formatted.msg);
      setLoginNeedsProvider(Boolean(formatted.needsProvider));
    } finally {
      setLoginBusy(false);
    }
  }

  if (!authorized) {
    return (
      <div className="max-w-[460px] mx-auto px-6 py-16">
        <div className="bg-surface border border-line rounded-xl p-8 space-y-6">
          <div className="space-y-2 text-center">
            <Shield className="w-8 h-8 text-navy mx-auto" />
            <h1 className="text-2xl font-semibold text-navy">{t.admin.title}</h1>
            <p className="text-xs text-ink-secondary leading-relaxed">
              {user && !authorized
                ? t.admin.deniedDesc
                : lang === 'uz'
                  ? 'Administrator email va parolingiz bilan kiring yoki Google hisobingizdan foydalaning.'
                  : lang === 'ru'
                    ? 'Войдите с email и паролем администратора или используйте Google.'
                    : 'Sign in with your admin email and password, or continue with Google.'}
            </p>
          </div>

          <form onSubmit={handleAdminEmailLogin} className="space-y-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-ink-secondary">Email</span>
              <input
                type="email"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="admin@icanglobal.org"
                className="w-full px-3.5 py-2.5 text-sm bg-canvas border border-line-strong rounded-lg focus:outline-none focus:border-navy"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-ink-secondary">
                {lang === 'uz' ? 'Parol' : lang === 'ru' ? 'Пароль' : 'Password'}
              </span>
              <input
                type="password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 text-sm bg-canvas border border-line-strong rounded-lg focus:outline-none focus:border-navy"
              />
            </label>

            {loginError && (
              <div className="p-3 rounded-lg bg-danger-soft border border-danger/25 text-xs text-danger space-y-2">
                <p>{loginError}</p>
                {loginNeedsProvider && (
                  <a
                    href={FIREBASE_CONSOLE_AUTH_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-medium underline"
                  >
                    <span>Firebase Authentication → Sign-in method</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={loginBusy}
              className="w-full py-2.5 text-sm font-medium text-white bg-navy rounded-lg hover:bg-navy-hover disabled:opacity-50 transition-colors"
            >
              {loginBusy
                ? '...'
                : lang === 'uz'
                  ? 'Email va parol bilan kirish'
                  : lang === 'ru'
                    ? 'Войти по email и паролю'
                    : 'Sign in with email'}
            </button>
          </form>

          <div className="relative py-1">
            <div className="border-t border-line" />
            <span className="absolute left-1/2 -translate-x-1/2 -top-2 bg-surface px-2 text-[11px] text-ink-muted">
              {lang === 'uz' ? 'yoki' : 'or'}
            </span>
          </div>

          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="w-full py-2.5 text-sm font-medium text-navy bg-canvas border border-line-strong rounded-lg hover:bg-surface-muted transition-colors"
          >
            {lang === 'uz'
              ? 'Google orqali kirish (Admin)'
              : lang === 'ru'
                ? 'Войти через Google (Админ)'
                : 'Continue with Google (Admin)'}
          </button>
        </div>
      </div>
    );
  }

  const hasPasswordLinked = Boolean(
    user?.providerData.some((p) => p.providerId === 'password'),
  );

  const scopedApplications = applications.filter((a) => {
    if (role?.scopeType === 'region' && role.scopeValue && role.scopeValue !== 'ALL') {
      if (a.region !== role.scopeValue) return false;
    }
    if (appFilter !== 'all' && a.status !== appFilter) return false;
    if (searchText.trim()) {
      const q = searchText.toLowerCase();
      return (
        a.fullName.toLowerCase().includes(q) ||
        a.region.toLowerCase().includes(q) ||
        a.institution.toLowerCase().includes(q) ||
        (a.assignedIcanId || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const filteredCards = idCards.filter((c) => {
    if (!memberSearch.trim()) return true;
    const q = memberSearch.toLowerCase();
    return (
      c.icanId.toLowerCase().includes(q) ||
      c.displayName.toLowerCase().includes(q) ||
      c.region.toLowerCase().includes(q)
    );
  });

  const filteredAudit = auditLogs.filter((l) => {
    if (!auditSearch.trim()) return true;
    const q = auditSearch.toLowerCase();
    return (
      l.action.toLowerCase().includes(q) ||
      l.summary.toLowerCase().includes(q) ||
      l.actorEmail.toLowerCase().includes(q)
    );
  });

  const pendingCount = applications.filter((a) => a.status === 'pending').length;
  const openTicketsCount = supportTickets.filter((tk) => tk.status === 'open').length;
  const pendingVolCount = volunteerLogs.filter((v) => v.status === 'pending').length;
  const pendingGdprCount = gdprRequests.filter((g) => g.status === 'pending').length;
  const totalAwardedPoints = users.reduce((sum, u) => sum + (u.pointsTotal || 0), 0);

  // Regional stats bar data
  const regionCounts = teams.reduce<Record<string, number>>((acc, item) => {
    acc[item.region] = (acc[item.region] || 0) + item.membersCount;
    return acc;
  }, {});
  const regionEntries = Object.entries(regionCounts).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const maxRegionVal = Math.max(1, ...regionEntries.map(([, v]) => v));

  const navItems: { id: AdminTab; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'overview', label: t.admin.tabs.overview, icon: LayoutDashboard },
    {
      id: 'applications',
      label: pendingCount ? `${t.admin.tabs.applications} (${pendingCount})` : t.admin.tabs.applications,
      icon: ClipboardCheck,
    },
    { id: 'members', label: t.admin.tabs.members, icon: Users },
    { id: 'certificates', label: t.admin.tabs.certificates, icon: Award },
    { id: 'modules', label: t.admin.tabs.modules, icon: BookOpen },
    {
      id: 'programs',
      label:
        pendingVolCount + pendingGdprCount
          ? `${lang === 'uz' ? 'Dastur & Volontyor' : 'Programs'} (${pendingVolCount + pendingGdprCount})`
          : lang === 'uz'
            ? 'Dastur & Volontyor'
            : 'Programs',
      icon: Layers,
    },
    { id: 'teams', label: t.admin.tabs.teams, icon: Building2 },
    { id: 'points', label: t.admin.tabs.points, icon: TrendingUp },
    {
      id: 'support',
      label: openTicketsCount ? `${t.admin.tabs.support} (${openTicketsCount})` : t.admin.tabs.support,
      icon: LifeBuoy,
    },
    { id: 'roles', label: t.admin.tabs.roles, icon: Shield },
    { id: 'audit', label: t.admin.tabs.audit, icon: History },
    { id: 'settings', label: t.admin.tabs.settings, icon: KeyRound },
  ];

  async function handleApprove() {
    if (!user || !selectedApp) return;
    setActionBusy(true);
    try {
      const newId = await approveApplicationWithIcanId({
        actor: user,
        application: selectedApp,
        approvedTier: approveTier,
        reviewNote: reviewNote || 'Tasdiqlandi',
      });
      setSelectedApp(null);
      setReviewNote('');
      showToast(`${selectedApp.fullName} → ${newId}`);
      await refresh();
    } finally {
      setActionBusy(false);
    }
  }

  async function handleStatusDecision(status: 'rejected' | 'revision') {
    if (!user || !selectedApp) return;
    setActionBusy(true);
    try {
      await reviewApplicationStatus({
        actor: user,
        application: selectedApp,
        status,
        reviewNote: reviewNote || status,
      });
      setSelectedApp(null);
      setReviewNote('');
      showToast(STATUS_LABELS[lang][status]);
      await refresh();
    } finally {
      setActionBusy(false);
    }
  }

  async function handleCardStatusChange(card: IdCard, nextStatus: CardStatus) {
    if (!user) return;
    await updateIdCardStatus({
      actor: user,
      icanId: card.icanId,
      cardStatus: nextStatus,
      reason: `Changed to ${nextStatus} from Admin Panel`,
    });
    showToast(`${card.icanId} → ${nextStatus}`);
    await refresh();
  }

  async function handleToggleExtraTier(card: IdCard, tier: MembershipTier) {
    if (!user) return;
    const current = card.extraTiers || [];
    const next = current.includes(tier)
      ? current.filter((tItem) => tItem !== tier)
      : [...current, tier];
    setSelectedCard({ ...card, extraTiers: next });
    await updateIdCardTiersAdmin({
      actor: user,
      icanId: card.icanId,
      extraTiers: next,
    });
    showToast(`${card.icanId} maqomlari yangilandi`);
    await refresh();
  }

  async function handleReplyTicket() {
    if (!user || !selectedTicket) return;
    setActionBusy(true);
    try {
      await respondSupportTicketAdmin({
        actor: user,
        ticket: selectedTicket,
        status: replyStatus,
        adminReply: replyText,
      });
      setSelectedTicket(null);
      setReplyText('');
      showToast('Murojaatga javob yuborildi');
      await refresh();
    } finally {
      setActionBusy(false);
    }
  }

  async function handleIssueCert() {
    if (!user || !certTargetUid || !certTitleUz.trim()) return;
    const member = users.find((u) => u.uid === certTargetUid);
    if (!member) return;
    setActionBusy(true);
    try {
      const titleUz = certTitleUz.trim();
      const code = await issueCertificateAdmin({
        actor: user,
        ownerUid: member.uid,
        icanId: member.icanId,
        recipientName: `${member.lastName} ${member.firstName}`.trim(),
        category: certCategory,
        titleUz,
        titleEn: certTitleEn.trim() || titleUz,
        titleRu: certTitleRu.trim() || titleUz,
      });
      setCertTitleUz('');
      setCertTitleEn('');
      setCertTitleRu('');
      showToast(code);
      await refresh();
    } finally {
      setActionBusy(false);
    }
  }

  async function handleAwardPoints() {
    if (!user || !pointsTargetUid || !pointsReason.trim()) return;
    const member = users.find((u) => u.uid === pointsTargetUid);
    if (!member) return;
    setActionBusy(true);
    try {
      await awardPointsAdmin({
        actor: user,
        targetUid: member.uid,
        memberName: `${member.lastName} ${member.firstName}`.trim(),
        icanId: member.icanId,
        delta: Number(pointsDelta),
        category: pointsCategory,
        reason: pointsReason,
      });
      setPointsReason('');
      showToast(`${pointsDelta > 0 ? '+' : ''}${pointsDelta} ball`);
      await refresh();
    } finally {
      setActionBusy(false);
    }
  }

  async function handleAssignRole() {
    if (!user || !roleTargetUid || !superAuthorized) return;
    const member = users.find((u) => u.uid === roleTargetUid);
    if (!member) return;
    setActionBusy(true);
    try {
      await assignRoleAdmin({
        actor: user,
        targetUid: member.uid,
        email: member.email,
        displayName: `${member.firstName} ${member.lastName}`.trim(),
        roleCode,
        scopeType,
        scopeValue,
      });
      showToast(`${member.email} → ${roleCode}`);
      await refresh();
    } finally {
      setActionBusy(false);
    }
  }

  async function handleSaveModule() {
    if (!user || !modForm.titleUz.trim()) return;
    setActionBusy(true);
    try {
      await saveModuleItemAdmin(user, {
        ...modForm,
        titleEn: modForm.titleEn.trim() || modForm.titleUz.trim(),
        titleRu: modForm.titleRu.trim() || modForm.titleUz.trim(),
        summaryEn: modForm.summaryEn.trim() || modForm.summaryUz.trim(),
        summaryRu: modForm.summaryRu.trim() || modForm.summaryUz.trim(),
      });
      setModForm({
        id: '',
        moduleType: 'academy',
        titleUz: '',
        titleEn: '',
        titleRu: '',
        summaryUz: '',
        summaryEn: '',
        summaryRu: '',
        bodyUz: '',
        lessonsJson: '',
        quizJson: '',
        pointsReward: 0,
        capacity: 0,
        category: 'Dastur',
        dateLabel: '2026',
        region: 'Online',
        organization: '',
        country: '',
        requirements: '',
        funding: '',
        sourceUrl: '',
        status: 'open',
      });
      showToast('Modul saqlandi');
      await refresh();
    } finally {
      setActionBusy(false);
    }
  }

  async function handleReviewEnrollment() {
    if (!user || !selectedEnrollment) return;
    setActionBusy(true);
    try {
      const code = await reviewEnrollmentAdmin({
        actor: user,
        enrollment: selectedEnrollment,
        status: enrStatus,
        reviewNote: enrNote,
        issueCert: enrIssueCert,
        pointsReward: Number(enrPoints) || 0,
      });
      setSelectedEnrollment(null);
      setEnrNote('');
      showToast(code ? `Tasdiqlandi + ${code}` : `Holat yangilandi → ${enrStatus}`);
      await refresh();
    } finally {
      setActionBusy(false);
    }
  }

  async function handleReviewVolunteer(log: VolunteerLog, status: 'approved' | 'rejected') {
    if (!user) return;
    const pts = volPointsMap[log.id] ?? Math.round(log.hours * 5);
    setActionBusy(true);
    try {
      await reviewVolunteerLogAdmin({
        actor: user,
        log,
        status,
        awardedPoints: pts,
        reviewNote: status === 'approved' ? `${log.hours} soat tasdiqlandi` : 'Rad etildi',
      });
      showToast(status === 'approved' ? `+${pts} ball berildi` : 'Rad etildi');
      await refresh();
    } finally {
      setActionBusy(false);
    }
  }

  async function handleSaveTeam() {
    if (!user || !teamForm.nameUz.trim() || !teamForm.coordinatorName.trim()) return;
    setActionBusy(true);
    try {
      await saveTeamAdmin(user, {
        ...teamForm,
        nameEn: teamForm.nameEn.trim() || teamForm.nameUz.trim(),
        nameRu: teamForm.nameRu.trim() || teamForm.nameUz.trim(),
      });
      setTeamForm({
        id: '',
        nameUz: '',
        nameEn: '',
        nameRu: '',
        level: 'region',
        region: 'Toshkent shahri',
        district: '',
        coordinatorName: '',
        membersCount: 1,
        status: 'active',
      });
      showToast('Jamoa saqlandi');
      await refresh();
    } finally {
      setActionBusy(false);
    }
  }

  async function handleCredentialUpdate(mode: 'link' | 'password' | 'email') {
    setSettingsMsg('');
    setSettingsError('');
    setSettingsNeedsProvider(false);

    if (mode !== 'email' && (newPassword.length < 6 || newPassword !== confirmPassword)) {
      setSettingsError(
        lang === 'uz'
          ? 'Yangi parol kamida 6 belgidan iborat bo‘lishi va tasdiqlash bilan mos tushishi kerak.'
          : 'New password must be at least 6 characters and match confirmation.',
      );
      return;
    }

    setActionBusy(true);
    try {
      if (mode === 'link') {
        await linkEmailPasswordToCurrentUser(user?.email || '', newPassword);
        setSettingsMsg(
          lang === 'uz'
            ? 'Admin Email va Parol muvaffaqiyatli biriktirildi! Endi Admin panelga parol bilan ham kirishingiz mumkin.'
            : 'Email and password linked successfully.',
        );
      } else if (mode === 'password') {
        await changeCurrentUserPassword(currentPassword, newPassword);
        setSettingsMsg(
          lang === 'uz' ? 'Parol muvaffaqiyatli yangilandi.' : 'Password updated successfully.',
        );
      } else if (mode === 'email' && newEmail.trim()) {
        await requestCurrentUserEmailChange(currentPassword, newEmail);
        setSettingsMsg(
          lang === 'uz'
            ? `${newEmail} manziliga tasdiqlash xati yuborildi. Havolani bosgach email yangilanadi.`
            : `Verification email sent to ${newEmail}.`,
        );
        setNewEmail('');
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      const formatted = formatAuthError(err, lang);
      setSettingsError(formatted.msg);
      setSettingsNeedsProvider(Boolean(formatted.needsProvider));
    } finally {
      setActionBusy(false);
    }
  }

  return (
    <div className="max-w-[1360px] mx-auto px-6 py-8">
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 bg-navy text-white text-xs font-medium px-4 py-3 rounded-lg shadow-lg border border-gold/40">
          {toast}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-8 items-start">
        <aside className="bg-surface border border-line rounded-xl p-4 space-y-5 lg:sticky lg:top-20">
          <div className="pb-3 border-b border-line">
            <p className="text-sm font-semibold text-navy">{t.admin.title}</p>
            <p className="text-xs text-ink-muted mt-0.5 truncate">
              {role ? ROLE_LABELS[lang][role.roleCode] : ''} · {role?.scopeValue}
            </p>
          </div>
          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors text-left ${
                    tab === item.id
                      ? 'bg-navy text-white'
                      : 'text-ink-secondary hover:bg-surface-muted hover:text-ink'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        <div className="space-y-6 min-w-0">
          {tab === 'overview' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-semibold text-navy">{t.admin.tabs.overview}</h1>
                <p className="text-sm text-ink-muted mt-1">{t.admin.subtitle}</p>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: lang === 'uz' ? 'Foydalanuvchilar' : 'Users', value: users.length },
                  { label: lang === 'uz' ? 'Kutilayotgan arizalar' : 'Pending', value: pendingCount },
                  { label: lang === 'uz' ? 'ID-kartalar' : 'ID Cards', value: idCards.length },
                  { label: lang === 'uz' ? 'Sertifikatlar' : 'Certificates', value: certificates.length },
                  { label: lang === 'uz' ? 'Jami ballar' : 'Total points', value: totalAwardedPoints },
                  { label: lang === 'uz' ? 'Dastur arizalari' : 'Enrollments', value: moduleEnrollments.length },
                  { label: lang === 'uz' ? 'Kutilayotgan volontyor' : 'Pending volunteer', value: pendingVolCount },
                  { label: lang === 'uz' ? 'Ochiq murojaatlar' : 'Open tickets', value: openTicketsCount },
                ].map((stat) => (
                  <div key={stat.label} className="bg-surface border border-line rounded-xl p-5">
                    <p className="text-xs text-ink-muted">{stat.label}</p>
                    <p className="font-mono text-2xl font-semibold text-navy tabular-nums mt-1">
                      {loading ? '—' : stat.value}
                    </p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-surface border border-line rounded-xl p-6 space-y-4">
                  <h2 className="text-base font-semibold text-ink">
                    {lang === 'uz' ? 'Hududlar kesimida a’zolar' : 'Members by region'}
                  </h2>
                  {regionEntries.length === 0 ? (
                    <p className="text-sm text-ink-muted">
                      {lang === 'uz'
                        ? 'Hozircha hududiy jamoalar qo‘shilmagan.'
                        : lang === 'ru'
                          ? 'Региональные команды пока не добавлены.'
                          : 'No regional chapters added yet.'}
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {regionEntries.map(([reg, count]) => (
                        <div key={reg} className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="text-ink-secondary">{reg}</span>
                            <span className="font-mono tabular-nums font-semibold text-navy">
                              {count}
                            </span>
                          </div>
                          <div className="h-2 bg-surface-muted rounded-full overflow-hidden">
                            <div
                              className="h-full bg-forest rounded-full"
                              style={{ width: `${Math.max(8, (count / maxRegionVal) * 100)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="bg-surface border border-line rounded-xl p-6 space-y-3">
                  <h2 className="text-base font-semibold text-ink">
                    {lang === 'uz' ? 'So‘nggi audit yozuvlari' : 'Recent audit activity'}
                  </h2>
                  {auditLogs.length === 0 ? (
                    <p className="text-sm text-ink-muted">Hozircha amallar qayd etilmagan.</p>
                  ) : (
                    <div className="divide-y divide-line text-sm">
                      {auditLogs.slice(0, 6).map((log) => (
                        <div key={log.id} className="py-2.5 flex flex-wrap justify-between gap-2">
                          <span className="text-ink truncate">{log.summary}</span>
                          <span className="font-mono text-xs text-ink-muted">{log.action}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'applications' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-1 p-1 bg-surface-muted rounded-lg border border-line">
                  {(['pending', 'approved', 'revision', 'rejected', 'all'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setAppFilter(st)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        appFilter === st ? 'bg-surface text-navy shadow-xs' : 'text-ink-muted hover:text-ink'
                      }`}
                    >
                      {st === 'all' ? (lang === 'uz' ? 'Barchasi' : 'All') : STATUS_LABELS[lang][st]}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  <div className="relative flex-1 sm:w-64">
                    <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={searchText}
                      onChange={(e) => setSearchText(e.target.value)}
                      placeholder="Qidiruv..."
                      className="w-full pl-9 pr-3 py-1.5 text-sm bg-surface border border-line-strong rounded-lg"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={scopedApplications.length === 0}
                    onClick={() =>
                      downloadCsv(
                        'ican-applications.csv',
                        ['F.I.Sh.', 'Email', 'Telefon', 'Viloyat', 'Tuman', 'Muassasa', 'Mutaxassislik', 'Maqom', 'Holat', 'ICAN ID'],
                        scopedApplications.map((a) => [
                          a.fullName,
                          a.email,
                          a.phone,
                          a.region,
                          a.district,
                          a.institution,
                          a.specialty || '',
                          a.requestedTier,
                          a.status,
                          a.assignedIcanId || '',
                        ]),
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-navy bg-surface border border-line-strong rounded-lg hover:bg-surface-muted disabled:opacity-40 whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>CSV eksport</span>
                  </button>
                </div>
              </div>

              <div
                className={`grid grid-cols-1 gap-5 items-start ${
                  selectedApp ? 'lg:grid-cols-[1.15fr_1fr]' : ''
                }`}
              >
                <div className="bg-surface border border-line rounded-xl overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead>
                      <tr className="border-b border-line bg-surface-muted/60 text-xs text-ink-muted">
                        <th className="py-3 px-4 font-medium">Arizachi</th>
                        <th className="py-3 px-4 font-medium">Hudud</th>
                        <th className="py-3 px-4 font-medium">Maqom</th>
                        <th className="py-3 px-4 font-medium">Holat</th>
                        <th className="py-3 px-4 font-medium text-right">Amal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {scopedApplications.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-8 text-center text-ink-muted text-sm">
                            Ariza topilmadi.
                          </td>
                        </tr>
                      ) : (
                        scopedApplications.map((app) => (
                          <tr
                            key={app.id}
                            onClick={() => {
                              setSelectedApp(app);
                              setApproveTier(app.requestedTier);
                              setReviewNote(app.reviewNote || '');
                            }}
                            className={`cursor-pointer transition-colors ${
                              selectedApp?.id === app.id
                                ? 'bg-forest-soft/60'
                                : 'hover:bg-surface-muted/40'
                            }`}
                          >
                            <td className="py-3 px-4">
                              <p className="font-medium text-ink">{app.fullName}</p>
                              <p className="text-xs text-ink-muted">
                                {app.institution}
                                {app.isMinor ? ' · Voyaga yetmagan' : ''}
                              </p>
                            </td>
                            <td className="py-3 px-4 text-ink-secondary">
                              {app.region}
                              <span className="block text-xs text-ink-muted">{app.district}</span>
                            </td>
                            <td className="py-3 px-4 text-ink-secondary">
                              {TIER_LABELS[lang][app.requestedTier]}
                            </td>
                            <td className="py-3 px-4 text-xs font-medium">
                              {STATUS_LABELS[lang][app.status]}
                              {app.assignedIcanId && (
                                <span className="block font-mono text-navy tabular-nums">
                                  {app.assignedIcanId}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedApp(app);
                                  setApproveTier(app.requestedTier);
                                  setReviewNote(app.reviewNote || '');
                                }}
                                className="text-xs font-medium text-forest hover:underline"
                              >
                                Ko‘rish
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {selectedApp && (
                  <div className="bg-surface border border-navy/30 rounded-xl p-6 space-y-5 lg:sticky lg:top-20">
                    <div className="flex items-start justify-between gap-4 border-b border-line pb-4">
                      <div>
                        <h3 className="text-lg font-semibold text-navy">{selectedApp.fullName}</h3>
                        <p className="text-xs text-ink-muted mt-0.5">
                          {selectedApp.email} · {selectedApp.phone} · {selectedApp.birthDate}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedApp(null)}
                        className="text-xs text-ink-muted hover:text-ink"
                      >
                        Yopish
                      </button>
                    </div>

                    <dl className="grid grid-cols-1 gap-3 text-sm">
                      <div>
                        <dt className="text-xs text-ink-muted">Hudud va muassasa</dt>
                        <dd className="text-ink mt-0.5">
                          {selectedApp.region}, {selectedApp.district} · {selectedApp.institution}
                        </dd>
                      </div>
                      {selectedApp.specialty && (
                        <div>
                          <dt className="text-xs text-ink-muted">Mutaxassislik / yo‘nalish</dt>
                          <dd className="text-ink mt-0.5">{selectedApp.specialty}</dd>
                        </div>
                      )}
                      {selectedApp.isMinor && (
                        <div>
                          <dt className="text-xs text-amber">Ota-ona / vasiy roziligi</dt>
                          <dd className="text-ink mt-0.5 space-y-0.5">
                            <p>
                              {selectedApp.guardianName || '—'} ({selectedApp.guardianConsent ? 'Tasdiqlangan' : 'Yo‘q'})
                            </p>
                            {(selectedApp.guardianRelation || selectedApp.guardianPhone) && (
                              <p className="text-xs text-ink-secondary font-mono">
                                {selectedApp.guardianRelation || 'Vasiy'} · {selectedApp.guardianPhone || '—'}
                              </p>
                            )}
                          </dd>
                        </div>
                      )}
                      <div>
                        <dt className="text-xs text-ink-muted">Maqsad</dt>
                        <dd className="text-ink-secondary mt-0.5">{selectedApp.joinGoal || '—'}</dd>
                      </div>
                    </dl>

                    {selectedApp.status !== 'approved' && (
                      <div className="space-y-4 pt-3 border-t border-line">
                        <label className="space-y-1.5 block">
                          <span className="text-xs font-medium text-ink-secondary">Tasdiqlanadigan maqom</span>
                          <select
                            value={approveTier}
                            onChange={(e) => setApproveTier(e.target.value as MembershipTier)}
                            className="w-full px-3 py-2 text-sm bg-canvas border border-line-strong rounded-lg"
                          >
                            {ALL_TIERS.map((tier) => (
                              <option key={tier} value={tier}>
                                {TIER_LABELS[lang][tier]}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="space-y-1.5 block">
                          <span className="text-xs font-medium text-ink-secondary">{t.admin.reviewNote}</span>
                          <input
                            value={reviewNote}
                            onChange={(e) => setReviewNote(e.target.value)}
                            className="w-full px-3 py-2 text-sm bg-canvas border border-line-strong rounded-lg"
                          />
                        </label>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() => void handleApprove()}
                            className="px-4 py-2 text-xs font-medium text-white bg-forest rounded-lg hover:bg-forest-hover disabled:opacity-50"
                          >
                            {t.admin.approve} + ICAN ID
                          </button>
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() => void handleStatusDecision('revision')}
                            className="px-3.5 py-2 text-xs font-medium text-amber border border-amber/30 bg-amber-soft rounded-lg"
                          >
                            {t.admin.revision}
                          </button>
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() => void handleStatusDecision('rejected')}
                            className="px-3.5 py-2 text-xs font-medium text-danger border border-danger/30 bg-danger-soft rounded-lg"
                          >
                            {t.admin.reject}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'members' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                    placeholder="ID, ism yoki hudud..."
                    className="w-full pl-9 pr-3 py-2 text-sm bg-surface border border-line-strong rounded-lg"
                  />
                </div>
                <button
                  type="button"
                  disabled={filteredCards.length === 0}
                  onClick={() =>
                    downloadCsv(
                      'ican-members-idcards.csv',
                      ['ICAN ID', 'F.I.Sh.', 'Hudud', 'Asosiy maqom', 'Qo‘shimcha maqomlar', 'Holat', 'Berilgan', 'Muddat'],
                      filteredCards.map((c) => [
                        c.icanId,
                        c.displayName,
                        c.region,
                        c.statusTier,
                        (c.extraTiers || []).join('; '),
                        c.cardStatus,
                        c.issuedAt,
                        c.expiresAt,
                      ]),
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-navy bg-surface border border-line-strong rounded-lg hover:bg-surface-muted disabled:opacity-40 whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>CSV eksport</span>
                </button>
              </div>

              <div
                className={`grid grid-cols-1 gap-5 items-start ${
                  selectedCard ? 'lg:grid-cols-[1.2fr_1fr]' : ''
                }`}
              >
                <div className="bg-surface border border-line rounded-xl overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead>
                      <tr className="border-b border-line bg-surface-muted/60 text-xs text-ink-muted">
                        <th className="py-3 px-4 font-medium">ICAN ID</th>
                        <th className="py-3 px-4 font-medium">F.I.Sh.</th>
                        <th className="py-3 px-4 font-medium">Hudud</th>
                        <th className="py-3 px-4 font-medium">Maqom</th>
                        <th className="py-3 px-4 font-medium">Holat</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {filteredCards.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-8 text-center text-ink-muted">
                            ID-karta topilmadi.
                          </td>
                        </tr>
                      ) : (
                        filteredCards.map((card) => (
                          <tr
                            key={card.icanId}
                            onClick={() => setSelectedCard(card)}
                            className={`cursor-pointer transition-colors ${
                              selectedCard?.icanId === card.icanId
                                ? 'bg-forest-soft/60'
                                : 'hover:bg-surface-muted/40'
                            }`}
                          >
                            <td className="py-3 px-4 font-mono text-xs font-semibold text-navy tabular-nums">
                              {card.icanId}
                            </td>
                            <td className="py-3 px-4 font-medium text-ink">{card.displayName}</td>
                            <td className="py-3 px-4 text-ink-secondary">{card.region}</td>
                            <td className="py-3 px-4 text-ink-secondary">
                              {TIER_LABELS[lang][card.statusTier] || card.statusTier}
                            </td>
                            <td className="py-3 px-4 text-xs font-medium capitalize">
                              {card.cardStatus}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {selectedCard && (
                  <div className="bg-surface border border-navy/30 rounded-xl p-6 space-y-4 lg:sticky lg:top-20">
                    <div className="flex items-start justify-between gap-3 border-b border-line pb-3">
                      <div>
                        <p className="font-mono text-xs text-forest font-semibold tabular-nums">
                          {selectedCard.icanId}
                        </p>
                        <h3 className="text-lg font-semibold text-navy mt-0.5">
                          {selectedCard.displayName}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedCard(null)}
                        className="text-xs text-ink-muted hover:text-ink"
                      >
                        Yopish
                      </button>
                    </div>
                    <dl className="grid grid-cols-2 gap-3 text-sm">
                      <div>
                        <dt className="text-xs text-ink-muted">Maqom</dt>
                        <dd className="font-medium text-ink mt-0.5">
                          {TIER_LABELS[lang][selectedCard.statusTier] || selectedCard.statusTier}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-ink-muted">Hudud</dt>
                        <dd className="text-ink mt-0.5">{selectedCard.region}</dd>
                      </div>
                      <div>
                        <dt className="text-xs text-ink-muted">Berilgan sana</dt>
                        <dd className="font-mono text-xs tabular-nums mt-0.5">
                          {selectedCard.issuedAt}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-ink-muted">Muddat</dt>
                        <dd className="font-mono text-xs tabular-nums mt-0.5">
                          {selectedCard.expiresAt}
                        </dd>
                      </div>
                    </dl>
                    <div className="pt-3 border-t border-line space-y-3">
                      <label className="block space-y-1">
                        <span className="text-xs text-ink-muted">Karta holati</span>
                        <select
                          value={selectedCard.cardStatus}
                          onChange={async (e) => {
                            const nextStatus = e.target.value as CardStatus;
                            await handleCardStatusChange(selectedCard, nextStatus);
                            setSelectedCard({ ...selectedCard, cardStatus: nextStatus });
                          }}
                          className="w-full text-sm px-3 py-2 border border-line-strong rounded-lg bg-canvas"
                        >
                          <option value="active">active</option>
                          <option value="suspended">suspended</option>
                          <option value="revoked">revoked</option>
                        </select>
                      </label>
                      <div className="space-y-2 pt-2 border-t border-line">
                        <span className="text-xs text-ink-muted block">Qo‘shimcha maqomlar (bir nechta tanlash mumkin)</span>
                        <div className="flex flex-wrap gap-1.5">
                          {ALL_TIERS.filter((tier) => tier !== selectedCard.statusTier).map((tier) => {
                            const active = (selectedCard.extraTiers || []).includes(tier);
                            return (
                              <button
                                key={tier}
                                type="button"
                                onClick={() => void handleToggleExtraTier(selectedCard, tier)}
                                className={`px-2.5 py-1 text-[11px] font-medium rounded border transition-colors ${
                                  active
                                    ? 'bg-forest text-white border-forest'
                                    : 'bg-canvas text-ink-secondary border-line hover:border-forest'
                                }`}
                              >
                                {TIER_LABELS[lang][tier]}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigate('verify', selectedCard.icanId)}
                        className="w-full py-2 text-xs font-medium text-navy border border-line-strong rounded-lg hover:bg-surface-muted"
                      >
                        Ochiq tekshirish sahifasida ko‘rish
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'certificates' && (
            <div className="space-y-6">
              <div className="bg-surface border border-line rounded-xl p-6 space-y-4">
                <h2 className="text-base font-semibold text-navy">{t.admin.issueCert}</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="space-y-1 block">
                    <span className="text-xs text-ink-muted">A’zo</span>
                    <select
                      value={certTargetUid}
                      onChange={(e) => setCertTargetUid(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-canvas border border-line-strong rounded-lg"
                    >
                      {users.map((u) => (
                        <option key={u.uid} value={u.uid}>
                          {u.lastName} {u.firstName} ({u.icanId || u.email})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1 block">
                    <span className="text-xs text-ink-muted">Sertifikat turi</span>
                    <select
                      value={certCategory}
                      onChange={(e) => setCertCategory(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-canvas border border-line-strong rounded-lg"
                    >
                      {CERTIFICATE_TYPES.map((ct) => (
                        <option key={ct} value={ct}>
                          {ct}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1 block">
                    <span className="text-xs text-ink-muted">Sarlavha (UZ) *</span>
                    <input
                      value={certTitleUz}
                      onChange={(e) => setCertTitleUz(e.target.value)}
                      placeholder="Sertifikat nomi (O‘zbekcha)"
                      className="w-full px-3 py-2 text-sm bg-canvas border border-line-strong rounded-lg"
                    />
                  </label>
                  <label className="space-y-1 block">
                    <span className="text-xs text-ink-muted">Title (EN)</span>
                    <input
                      value={certTitleEn}
                      onChange={(e) => setCertTitleEn(e.target.value)}
                      placeholder="Certificate title (English)"
                      className="w-full px-3 py-2 text-sm bg-canvas border border-line-strong rounded-lg"
                    />
                  </label>
                  <label className="space-y-1 block sm:col-span-2">
                    <span className="text-xs text-ink-muted">Название (RU)</span>
                    <input
                      value={certTitleRu}
                      onChange={(e) => setCertTitleRu(e.target.value)}
                      placeholder="Название сертификата (Русский)"
                      className="w-full px-3 py-2 text-sm bg-canvas border border-line-strong rounded-lg"
                    />
                  </label>
                </div>
                <button
                  type="button"
                  disabled={actionBusy || !certTargetUid || !certTitleUz.trim()}
                  onClick={() => void handleIssueCert()}
                  className="px-5 py-2 text-sm font-medium text-white bg-forest rounded-lg hover:bg-forest-hover disabled:opacity-50"
                >
                  {t.admin.issueCert}
                </button>
              </div>

              <div className="bg-surface border border-line rounded-xl overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead>
                    <tr className="border-b border-line bg-surface-muted/60 text-xs text-ink-muted">
                      <th className="py-3 px-4 font-medium">Kod</th>
                      <th className="py-3 px-4 font-medium">Qabul qiluvchi</th>
                      <th className="py-3 px-4 font-medium">Sertifikat</th>
                      <th className="py-3 px-4 font-medium">Holat</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {certificates.map((cert) => (
                      <tr key={cert.certCode}>
                        <td className="py-3 px-4 font-mono text-xs text-navy tabular-nums">
                          <button
                            type="button"
                            onClick={() => onNavigate('verify', cert.certCode)}
                            className="hover:underline"
                          >
                            {cert.certCode}
                          </button>
                        </td>
                        <td className="py-3 px-4 font-medium text-ink">{cert.recipientName}</td>
                        <td className="py-3 px-4 text-ink-secondary">{cert.titleUz}</td>
                        <td className="py-3 px-4">
                          <select
                            value={cert.status}
                            onChange={async (e) => {
                              if (!user) return;
                              await updateCertificateStatusAdmin({
                                actor: user,
                                certCode: cert.certCode,
                                status: e.target.value as 'active' | 'revoked',
                              });
                              showToast(`${cert.certCode} → ${e.target.value}`);
                              await refresh();
                            }}
                            className="text-xs px-2 py-1 border border-line-strong rounded bg-canvas"
                          >
                            <option value="active">active</option>
                            <option value="revoked">revoked</option>
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'modules' && (
            <div className="space-y-6">
              <div className="bg-surface border border-line rounded-xl p-6 space-y-4">
                <h2 className="text-base font-semibold text-navy">
                  {modForm.id ? 'Modulni tahrirlash' : 'Yangi modul / dastur qo‘shish'}
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <select
                    value={modForm.moduleType}
                    onChange={(e) => setModForm({ ...modForm, moduleType: e.target.value as ModuleType })}
                    className="px-3 py-2 text-sm bg-canvas border border-line-strong rounded-lg"
                  >
                    {MODULE_OPTIONS.map((mt) => (
                      <option key={mt} value={mt}>
                        {MODULE_LABELS[lang][mt]}
                      </option>
                    ))}
                  </select>
                  <input
                    value={modForm.category}
                    onChange={(e) => setModForm({ ...modForm, category: e.target.value })}
                    placeholder="Toifa (Kurs / Grant)"
                    className="px-3 py-2 text-sm bg-canvas border border-line-strong rounded-lg"
                  />
                  <select
                    value={modForm.status}
                    onChange={(e) => setModForm({ ...modForm, status: e.target.value as ModuleItem['status'] })}
                    className="px-3 py-2 text-sm bg-canvas border border-line-strong rounded-lg"
                  >
                    <option value="open">open</option>
                    <option value="active">active</option>
                    <option value="completed">completed</option>
                  </select>
                  <input
                    value={modForm.titleUz}
                    onChange={(e) => setModForm({ ...modForm, titleUz: e.target.value })}
                    placeholder="Sarlavha (UZ) *"
                    className="px-3 py-2 text-sm bg-canvas border border-line-strong rounded-lg sm:col-span-2"
                  />
                  <input
                    value={modForm.dateLabel}
                    onChange={(e) => setModForm({ ...modForm, dateLabel: e.target.value })}
                    placeholder="Muddat / Sana"
                    className="px-3 py-2 text-sm bg-canvas border border-line-strong rounded-lg"
                  />
                  <textarea
                    rows={2}
                    value={modForm.summaryUz}
                    onChange={(e) => setModForm({ ...modForm, summaryUz: e.target.value })}
                    placeholder="Qisqa tavsif (UZ)"
                    className="px-3 py-2 text-sm bg-canvas border border-line-strong rounded-lg sm:col-span-2"
                  />
                  <input
                    value={modForm.region || ''}
                    onChange={(e) => setModForm({ ...modForm, region: e.target.value })}
                    placeholder="Hudud / Online"
                    className="px-3 py-2 text-sm bg-canvas border border-line-strong rounded-lg"
                  />
                  <input
                    type="number"
                    min={0}
                    value={modForm.pointsReward || 0}
                    onChange={(e) => setModForm({ ...modForm, pointsReward: Number(e.target.value) || 0 })}
                    placeholder="Ball mukofoti"
                    className="px-3 py-2 text-sm font-mono bg-canvas border border-line-strong rounded-lg"
                  />
                  <input
                    type="number"
                    min={0}
                    value={modForm.capacity || 0}
                    onChange={(e) => setModForm({ ...modForm, capacity: Number(e.target.value) || 0 })}
                    placeholder="O‘rinlar soni (0 = cheklanmagan)"
                    className="px-3 py-2 text-sm font-mono bg-canvas border border-line-strong rounded-lg"
                  />
                  <textarea
                    rows={3}
                    value={modForm.bodyUz || ''}
                    onChange={(e) => setModForm({ ...modForm, bodyUz: e.target.value })}
                    placeholder="To‘liq matn / dastur tafsilotlari (UZ, ixtiyoriy)"
                    className="px-3 py-2 text-sm bg-canvas border border-line-strong rounded-lg sm:col-span-3"
                  />
                  {modForm.moduleType === 'academy' && (
                    <>
                      <textarea
                        rows={2}
                        value={modForm.lessonsJson || ''}
                        onChange={(e) => setModForm({ ...modForm, lessonsJson: e.target.value })}
                        placeholder='Darslar JSON: [{"title":"1-dars","summary":"Kirish","durationMin":15}]'
                        className="px-3 py-2 text-xs font-mono bg-canvas border border-line-strong rounded-lg sm:col-span-3"
                      />
                      <textarea
                        rows={2}
                        value={modForm.quizJson || ''}
                        onChange={(e) => setModForm({ ...modForm, quizJson: e.target.value })}
                        placeholder='Test JSON: [{"question":"Savol?","options":["A","B","C"],"answerIndex":0}]'
                        className="px-3 py-2 text-xs font-mono bg-canvas border border-line-strong rounded-lg sm:col-span-3"
                      />
                    </>
                  )}
                  {modForm.moduleType === 'opportunities' && (
                    <>
                      <input
                        value={modForm.organization || ''}
                        onChange={(e) => setModForm({ ...modForm, organization: e.target.value })}
                        placeholder="Tashkilot nomi"
                        className="px-3 py-2 text-sm bg-canvas border border-line-strong rounded-lg"
                      />
                      <input
                        value={modForm.country || ''}
                        onChange={(e) => setModForm({ ...modForm, country: e.target.value })}
                        placeholder="Davlat"
                        className="px-3 py-2 text-sm bg-canvas border border-line-strong rounded-lg"
                      />
                      <input
                        value={modForm.funding || ''}
                        onChange={(e) => setModForm({ ...modForm, funding: e.target.value })}
                        placeholder="Moliyalashtirish (To‘liq / Qisman)"
                        className="px-3 py-2 text-sm bg-canvas border border-line-strong rounded-lg"
                      />
                      <input
                        value={modForm.requirements || ''}
                        onChange={(e) => setModForm({ ...modForm, requirements: e.target.value })}
                        placeholder="Talablar (qisqacha)"
                        className="px-3 py-2 text-sm bg-canvas border border-line-strong rounded-lg sm:col-span-2"
                      />
                      <input
                        type="url"
                        value={modForm.sourceUrl || ''}
                        onChange={(e) => setModForm({ ...modForm, sourceUrl: e.target.value })}
                        placeholder="Rasmiy manba havolasi (https://...)"
                        className="px-3 py-2 text-sm bg-canvas border border-line-strong rounded-lg"
                      />
                    </>
                  )}
                </div>
                <div className="flex gap-3">
                  <button
                    type="button"
                    disabled={actionBusy || !modForm.titleUz.trim()}
                    onClick={() => void handleSaveModule()}
                    className="px-5 py-2 text-sm font-medium text-white bg-forest rounded-lg hover:bg-forest-hover disabled:opacity-50"
                  >
                    Saqlash
                  </button>
                  {modForm.id && (
                    <button
                      type="button"
                      onClick={() =>
                        setModForm({
                          id: '',
                          moduleType: 'academy',
                          titleUz: '',
                          titleEn: '',
                          titleRu: '',
                          summaryUz: '',
                          summaryEn: '',
                          summaryRu: '',
                          category: 'Dastur',
                          dateLabel: '2026',
                          region: 'Online',
                          organization: '',
                          country: '',
                          requirements: '',
                          funding: '',
                          sourceUrl: '',
                          status: 'open',
                        })
                      }
                      className="px-4 py-2 text-sm border border-line-strong rounded-lg"
                    >
                      Bekor qilish
                    </button>
                  )}
                </div>
              </div>

              <div className="bg-surface border border-line rounded-xl overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead>
                    <tr className="border-b border-line bg-surface-muted/60 text-xs text-ink-muted">
                      <th className="py-3 px-4 font-medium">Modul</th>
                      <th className="py-3 px-4 font-medium">Sarlavha</th>
                      <th className="py-3 px-4 font-medium">Sana</th>
                      <th className="py-3 px-4 font-medium text-right">Amal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {modules.map((m) => (
                      <tr key={m.id}>
                        <td className="py-2.5 px-4 text-xs font-medium text-forest">
                          {MODULE_LABELS[lang][m.moduleType]}
                        </td>
                        <td className="py-2.5 px-4 font-medium text-ink">{m.titleUz}</td>
                        <td className="py-2.5 px-4 text-xs text-ink-muted">{m.dateLabel}</td>
                        <td className="py-2.5 px-4 text-right space-x-2">
                          <button
                            type="button"
                            onClick={() => setModForm(m)}
                            className="p-1.5 text-navy hover:bg-surface-muted rounded"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          {superAuthorized && user && (
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteModuleItemAdmin(user, m.id, m.titleUz);
                                showToast('O‘chirildi');
                                await refresh();
                              }}
                              className="p-1.5 text-danger hover:bg-danger-soft rounded"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'programs' && (
            <div className="space-y-8">
              <div>
                <h1 className="text-2xl font-semibold text-navy">
                  {lang === 'uz'
                    ? 'Dasturlar, volontyorlik va maxfiylik so‘rovlari'
                    : 'Programs, Volunteer Logs & Privacy Requests'}
                </h1>
                <p className="text-sm text-ink-secondary mt-1">
                  {lang === 'uz'
                    ? 'Akademiya/loyiha arizalarini tasdiqlang, bir bosishda sertifikat va ball bering.'
                    : 'Review enrollments, issue certificates in one click, and approve volunteer hours.'}
                </p>
              </div>

              {/* Enrollments */}
              <div
                className={`grid grid-cols-1 gap-5 items-start ${
                  selectedEnrollment ? 'lg:grid-cols-[1.2fr_1fr]' : ''
                }`}
              >
                <div className="bg-surface border border-line rounded-xl overflow-x-auto">
                  <div className="px-4 py-3 border-b border-line bg-surface-muted/60 text-xs font-semibold text-navy">
                    Dastur va Akademiya arizalari ({moduleEnrollments.length})
                  </div>
                  <table className="w-full text-sm text-left">
                    <thead>
                      <tr className="border-b border-line text-xs text-ink-muted">
                        <th className="py-2.5 px-4 font-medium">A’zo</th>
                        <th className="py-2.5 px-4 font-medium">Dastur</th>
                        <th className="py-2.5 px-4 font-medium">Test</th>
                        <th className="py-2.5 px-4 font-medium">Holat</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {moduleEnrollments.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-8 text-center text-ink-muted text-sm">
                            Hozircha arizalar yo‘q.
                          </td>
                        </tr>
                      ) : (
                        moduleEnrollments.map((enr) => (
                          <tr
                            key={enr.id}
                            onClick={() => {
                              setSelectedEnrollment(enr);
                              setEnrStatus(enr.status);
                              setEnrNote(enr.reviewNote || '');
                              setEnrIssueCert(enr.moduleType === 'academy' && !enr.certCode);
                              setEnrPoints(enr.moduleType === 'academy' ? 25 : 15);
                            }}
                            className={`cursor-pointer ${
                              selectedEnrollment?.id === enr.id
                                ? 'bg-forest-soft/60'
                                : 'hover:bg-surface-muted/40'
                            }`}
                          >
                            <td className="py-2.5 px-4">
                              <p className="font-medium text-ink">{enr.memberName}</p>
                              <p className="text-xs text-ink-muted font-mono">{enr.icanId || enr.memberEmail}</p>
                            </td>
                            <td className="py-2.5 px-4">
                              <p className="text-ink">{enr.moduleTitle}</p>
                              <p className="text-xs text-forest">{MODULE_LABELS[lang][enr.moduleType]}</p>
                            </td>
                            <td className="py-2.5 px-4 font-mono text-xs text-navy">
                              {typeof enr.quizScore === 'number' ? `${enr.quizScore}%` : '—'}
                            </td>
                            <td className="py-2.5 px-4 text-xs font-semibold capitalize text-navy">
                              {enr.status}
                              {enr.certCode && (
                                <span className="block font-mono text-forest">{enr.certCode}</span>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {selectedEnrollment && (
                  <div className="bg-surface border border-navy/30 rounded-xl p-6 space-y-4 lg:sticky lg:top-20">
                    <div className="flex items-start justify-between border-b border-line pb-3">
                      <div>
                        <p className="text-xs text-forest">{MODULE_LABELS[lang][selectedEnrollment.moduleType]}</p>
                        <h3 className="text-base font-semibold text-navy">{selectedEnrollment.moduleTitle}</h3>
                        <p className="text-xs text-ink-muted mt-0.5">{selectedEnrollment.memberName}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedEnrollment(null)}
                        className="text-xs text-ink-muted hover:text-ink"
                      >
                        Yopish
                      </button>
                    </div>
                    {selectedEnrollment.motivation && (
                      <p className="text-xs text-ink-secondary bg-canvas border border-line rounded-lg p-3 whitespace-pre-line">
                        {selectedEnrollment.motivation}
                      </p>
                    )}
                    <label className="block space-y-1">
                      <span className="text-xs text-ink-muted">Holat</span>
                      <select
                        value={enrStatus}
                        onChange={(e) => setEnrStatus(e.target.value as EnrollmentStatus)}
                        className="w-full px-3 py-2 text-sm bg-canvas border border-line-strong rounded-lg"
                      >
                        <option value="enrolled">enrolled</option>
                        <option value="completed">completed</option>
                        <option value="applied">applied</option>
                        <option value="accepted">accepted</option>
                        <option value="attended">attended</option>
                        <option value="rejected">rejected</option>
                      </select>
                    </label>
                    <label className="flex items-center gap-2 text-xs text-ink">
                      <input
                        type="checkbox"
                        checked={enrIssueCert}
                        onChange={(e) => setEnrIssueCert(e.target.checked)}
                      />
                      <span>Tasdiqlash bilan birga sertifikat berish (ICAN-CERT)</span>
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs text-ink-muted">Qo‘shiladigan ball (0 = qo‘shilmaydi)</span>
                      <input
                        type="number"
                        min={0}
                        max={500}
                        value={enrPoints}
                        onChange={(e) => setEnrPoints(Number(e.target.value) || 0)}
                        className="w-full px-3 py-2 text-sm font-mono bg-canvas border border-line-strong rounded-lg"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs text-ink-muted">Izoh</span>
                      <input
                        value={enrNote}
                        onChange={(e) => setEnrNote(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-canvas border border-line-strong rounded-lg"
                      />
                    </label>
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => void handleReviewEnrollment()}
                      className="w-full py-2 text-sm font-medium text-white bg-forest rounded-lg hover:bg-forest-hover disabled:opacity-50"
                    >
                      Saqlash va yuborish
                    </button>
                  </div>
                )}
              </div>

              {/* Volunteer Logs */}
              <div className="bg-surface border border-line rounded-xl overflow-x-auto">
                <div className="px-4 py-3 border-b border-line bg-surface-muted/60 text-xs font-semibold text-navy">
                  Volontyorlik soat hisobotlari ({volunteerLogs.length})
                </div>
                <table className="w-full text-sm text-left">
                  <thead>
                    <tr className="border-b border-line text-xs text-ink-muted">
                      <th className="py-2.5 px-4 font-medium">Volontyor</th>
                      <th className="py-2.5 px-4 font-medium">Vazifa va hisobot</th>
                      <th className="py-2.5 px-4 font-medium">Soat</th>
                      <th className="py-2.5 px-4 font-medium">Ball</th>
                      <th className="py-2.5 px-4 font-medium text-right">Holat / Amal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {volunteerLogs.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-ink-muted text-sm">
                          Hozircha volontyorlik hisobotlari yo‘q.
                        </td>
                      </tr>
                    ) : (
                      volunteerLogs.map((vl) => (
                        <tr key={vl.id}>
                          <td className="py-3 px-4">
                            <p className="font-medium text-ink">{vl.memberName}</p>
                            <p className="text-xs font-mono text-ink-muted">{vl.activityDate}</p>
                          </td>
                          <td className="py-3 px-4 max-w-md">
                            <p className="font-medium text-ink">{vl.taskTitle}</p>
                            <p className="text-xs text-ink-secondary line-clamp-2">{vl.report}</p>
                          </td>
                          <td className="py-3 px-4 font-mono text-navy">{vl.hours} h</td>
                          <td className="py-3 px-4">
                            {vl.status === 'pending' ? (
                              <input
                                type="number"
                                min={0}
                                max={500}
                                value={volPointsMap[vl.id] ?? Math.round(vl.hours * 5)}
                                onChange={(e) =>
                                  setVolPointsMap((prev) => ({
                                    ...prev,
                                    [vl.id]: Number(e.target.value) || 0,
                                  }))
                                }
                                className="w-16 px-2 py-1 text-xs font-mono bg-canvas border border-line-strong rounded"
                              />
                            ) : (
                              <span className="font-mono text-xs text-forest">
                                +{vl.awardedPoints || 0}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                            {vl.status === 'pending' ? (
                              <>
                                <button
                                  type="button"
                                  disabled={actionBusy}
                                  onClick={() => void handleReviewVolunteer(vl, 'approved')}
                                  className="px-2.5 py-1 text-xs font-medium text-white bg-forest rounded hover:bg-forest-hover"
                                >
                                  Tasdiqlash
                                </button>
                                <button
                                  type="button"
                                  disabled={actionBusy}
                                  onClick={() => void handleReviewVolunteer(vl, 'rejected')}
                                  className="px-2.5 py-1 text-xs font-medium text-danger bg-danger-soft border border-danger/25 rounded"
                                >
                                  Rad
                                </button>
                              </>
                            ) : (
                              <span className="text-xs font-semibold capitalize text-navy">
                                {vl.status}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* GDPR Requests */}
              <div className="bg-surface border border-line rounded-xl overflow-x-auto">
                <div className="px-4 py-3 border-b border-line bg-surface-muted/60 text-xs font-semibold text-navy">
                  GDPR / Maxfiylik so‘rovlari ({gdprRequests.length})
                </div>
                <table className="w-full text-sm text-left">
                  <thead>
                    <tr className="border-b border-line text-xs text-ink-muted">
                      <th className="py-2.5 px-4 font-medium">Foydalanuvchi</th>
                      <th className="py-2.5 px-4 font-medium">Tur</th>
                      <th className="py-2.5 px-4 font-medium">Sabab</th>
                      <th className="py-2.5 px-4 font-medium text-right">Holat</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {gdprRequests.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-6 text-center text-ink-muted text-sm">
                          So‘rovlar yo‘q.
                        </td>
                      </tr>
                    ) : (
                      gdprRequests.map((req) => (
                        <tr key={req.id}>
                          <td className="py-2.5 px-4 font-mono text-xs text-ink">{req.userEmail}</td>
                          <td className="py-2.5 px-4 text-xs capitalize">{req.requestType}</td>
                          <td className="py-2.5 px-4 text-xs text-ink-secondary">{req.reason || '—'}</td>
                          <td className="py-2.5 px-4 text-right">
                            <select
                              value={req.status}
                              onChange={async (e) => {
                                if (!user) return;
                                await updateGdprRequestAdmin({
                                  actor: user,
                                  request: req,
                                  status: e.target.value as GdprRequestStatus,
                                });
                                showToast(`${req.userEmail} → ${e.target.value}`);
                                await refresh();
                              }}
                              className="text-xs px-2 py-1 border border-line-strong rounded bg-canvas"
                            >
                              <option value="pending">pending</option>
                              <option value="processing">processing</option>
                              <option value="completed">completed</option>
                              <option value="rejected">rejected</option>
                            </select>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'teams' && (
            <div className="space-y-6">
              <div className="bg-surface border border-line rounded-xl p-6 space-y-4">
                <h2 className="text-base font-semibold text-navy">
                  {teamForm.id ? 'Jamoani tahrirlash' : 'Yangi hududiy / ta’lim jamoasi'}
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <input
                    value={teamForm.nameUz}
                    onChange={(e) => setTeamForm({ ...teamForm, nameUz: e.target.value })}
                    placeholder="Jamoa nomi (UZ) *"
                    className="px-3 py-2 text-sm bg-canvas border border-line-strong rounded-lg sm:col-span-2"
                  />
                  <select
                    value={teamForm.level}
                    onChange={(e) => setTeamForm({ ...teamForm, level: e.target.value as Team['level'] })}
                    className="px-3 py-2 text-sm bg-canvas border border-line-strong rounded-lg"
                  >
                    <option value="region">region</option>
                    <option value="district">district</option>
                    <option value="university">university</option>
                    <option value="school">school</option>
                  </select>
                  <input
                    value={teamForm.region}
                    onChange={(e) => setTeamForm({ ...teamForm, region: e.target.value })}
                    placeholder="Viloyat"
                    className="px-3 py-2 text-sm bg-canvas border border-line-strong rounded-lg"
                  />
                  <input
                    value={teamForm.coordinatorName}
                    onChange={(e) => setTeamForm({ ...teamForm, coordinatorName: e.target.value })}
                    placeholder="Koordinator F.I.Sh. *"
                    className="px-3 py-2 text-sm bg-canvas border border-line-strong rounded-lg"
                  />
                  <input
                    type="number"
                    value={teamForm.membersCount}
                    onChange={(e) => setTeamForm({ ...teamForm, membersCount: Number(e.target.value) })}
                    placeholder="A’zolar soni"
                    className="px-3 py-2 text-sm font-mono tabular-nums bg-canvas border border-line-strong rounded-lg"
                  />
                </div>
                <button
                  type="button"
                  disabled={actionBusy || !teamForm.nameUz.trim() || !teamForm.coordinatorName.trim()}
                  onClick={() => void handleSaveTeam()}
                  className="px-5 py-2 text-sm font-medium text-white bg-forest rounded-lg hover:bg-forest-hover disabled:opacity-50"
                >
                  Saqlash
                </button>
              </div>

              <div className="bg-surface border border-line rounded-xl overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead>
                    <tr className="border-b border-line bg-surface-muted/60 text-xs text-ink-muted">
                      <th className="py-3 px-4 font-medium">Jamoa</th>
                      <th className="py-3 px-4 font-medium">Hudud</th>
                      <th className="py-3 px-4 font-medium">Koordinator</th>
                      <th className="py-3 px-4 font-medium text-right">A’zolar</th>
                      <th className="py-3 px-4 font-medium text-right">Amal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {teams.map((tm) => (
                      <tr key={tm.id}>
                        <td className="py-2.5 px-4 font-medium text-ink">{tm.nameUz}</td>
                        <td className="py-2.5 px-4 text-ink-secondary">{tm.region}</td>
                        <td className="py-2.5 px-4 text-ink-secondary">{tm.coordinatorName}</td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-navy">
                          {tm.membersCount}
                        </td>
                        <td className="py-2.5 px-4 text-right space-x-2">
                          <button
                            type="button"
                            onClick={() => setTeamForm(tm)}
                            className="p-1.5 text-navy hover:bg-surface-muted rounded"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          {superAuthorized && user && (
                            <button
                              type="button"
                              onClick={async () => {
                                await deleteTeamAdmin(user, tm.id, tm.nameUz);
                                showToast('O‘chirildi');
                                await refresh();
                              }}
                              className="p-1.5 text-danger hover:bg-danger-soft rounded"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'points' && (
            <div className="bg-surface border border-line rounded-xl p-6 space-y-4 max-w-2xl">
              <h2 className="text-base font-semibold text-navy">{t.admin.addPoints}</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="space-y-1 block sm:col-span-2">
                  <span className="text-xs text-ink-muted">A’zo</span>
                  <select
                    value={pointsTargetUid}
                    onChange={(e) => setPointsTargetUid(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-canvas border border-line-strong rounded-lg"
                  >
                    {users.map((u) => (
                      <option key={u.uid} value={u.uid}>
                        {u.lastName} {u.firstName} — {u.pointsTotal} ball
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 block">
                  <span className="text-xs text-ink-muted">Ball miqdori</span>
                  <input
                    type="number"
                    value={pointsDelta}
                    onChange={(e) => setPointsDelta(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-canvas border border-line-strong rounded-lg"
                  />
                </label>
                <label className="space-y-1 block">
                  <span className="text-xs text-ink-muted">Toifa</span>
                  <input
                    value={pointsCategory}
                    onChange={(e) => setPointsCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-canvas border border-line-strong rounded-lg"
                  />
                </label>
                <label className="space-y-1 block sm:col-span-2">
                  <span className="text-xs text-ink-muted">Sabab</span>
                  <input
                    value={pointsReason}
                    onChange={(e) => setPointsReason(e.target.value)}
                    placeholder="Masalan: Toshkent ko‘chat ekish tadbirida faol ishtirok"
                    className="w-full px-3 py-2 text-sm bg-canvas border border-line-strong rounded-lg"
                  />
                </label>
              </div>
              <button
                type="button"
                disabled={actionBusy || !pointsReason.trim()}
                onClick={() => void handleAwardPoints()}
                className="px-5 py-2 text-sm font-medium text-white bg-forest rounded-lg hover:bg-forest-hover disabled:opacity-50"
              >
                {t.admin.addPoints}
              </button>
            </div>
          )}

          {tab === 'support' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-xl font-semibold text-navy">{t.admin.tabs.support}</h2>
                <span className="text-xs font-mono text-ink-muted tabular-nums">
                  {openTicketsCount} ochiq · {supportTickets.length} jami
                </span>
              </div>

              <div
                className={`grid grid-cols-1 gap-5 items-start ${
                  selectedTicket ? 'lg:grid-cols-[1.15fr_1fr]' : ''
                }`}
              >
                <div className="bg-surface border border-line rounded-xl overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead>
                      <tr className="border-b border-line bg-surface-muted/60 text-xs text-ink-muted">
                        <th className="py-3 px-4 font-medium">Yuboruvchi</th>
                        <th className="py-3 px-4 font-medium">Mavzu</th>
                        <th className="py-3 px-4 font-medium">Yo‘nalish</th>
                        <th className="py-3 px-4 font-medium">Holat</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {supportTickets.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-8 text-center text-ink-muted">
                            Hozircha murojaatlar yo‘q.
                          </td>
                        </tr>
                      ) : (
                        supportTickets.map((tk) => (
                          <tr
                            key={tk.id}
                            onClick={() => {
                              setSelectedTicket(tk);
                              setReplyText(tk.adminReply || '');
                              setReplyStatus(tk.status);
                            }}
                            className={`cursor-pointer transition-colors ${
                              selectedTicket?.id === tk.id
                                ? 'bg-forest-soft/60'
                                : 'hover:bg-surface-muted/40'
                            }`}
                          >
                            <td className="py-3 px-4">
                              <p className="font-medium text-ink">{tk.senderName}</p>
                              <p className="text-xs text-ink-muted">{tk.senderEmail}</p>
                            </td>
                            <td className="py-3 px-4 text-ink">{tk.subject}</td>
                            <td className="py-3 px-4 text-xs text-ink-secondary capitalize">{tk.category}</td>
                            <td
                              className={`py-3 px-4 text-xs font-semibold ${
                                tk.status === 'resolved'
                                  ? 'text-forest'
                                  : tk.status === 'in_progress'
                                    ? 'text-amber'
                                    : 'text-navy'
                              }`}
                            >
                              {tk.status}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {selectedTicket && (
                  <div className="bg-surface border border-navy/30 rounded-xl p-6 space-y-4 lg:sticky lg:top-20">
                    <div className="flex items-start justify-between gap-3 border-b border-line pb-3">
                      <div>
                        <p className="text-xs text-ink-muted capitalize">
                          {selectedTicket.category} · {selectedTicket.senderName} ({selectedTicket.senderEmail})
                        </p>
                        <h3 className="text-lg font-semibold text-navy mt-0.5">
                          {selectedTicket.subject}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedTicket(null)}
                        className="text-xs text-ink-muted hover:text-ink"
                      >
                        Yopish
                      </button>
                    </div>

                    <p className="text-sm text-ink-secondary whitespace-pre-line bg-canvas border border-line rounded-lg p-3.5">
                      {selectedTicket.message}
                    </p>

                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-ink-secondary">Holat</span>
                      <select
                        value={replyStatus}
                        onChange={(e) => setReplyStatus(e.target.value as SupportStatus)}
                        className="w-full px-3 py-2 text-sm bg-canvas border border-line-strong rounded-lg"
                      >
                        <option value="open">open</option>
                        <option value="in_progress">in_progress</option>
                        <option value="resolved">resolved</option>
                      </select>
                    </label>

                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-ink-secondary">Javob matni</span>
                      <textarea
                        rows={4}
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        maxLength={1000}
                        className="w-full px-3 py-2 text-sm bg-canvas border border-line-strong rounded-lg"
                      />
                    </label>

                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => void handleReplyTicket()}
                      className="w-full py-2 text-sm font-medium text-white bg-forest rounded-lg hover:bg-forest-hover disabled:opacity-50"
                    >
                      Javobni saqlash va yuborish
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'roles' && (() => {
            const activeMeta = ROLE_DEFINITIONS[selectedRoleCode];
            const assignedMembers = roles.filter((r) => r.roleCode === selectedRoleCode);
            return (
              <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-6 items-start">
                {/* Left list: all RBAC roles */}
                <div className="bg-surface border border-line rounded-xl overflow-hidden">
                  <div className="px-4 py-3 border-b border-line bg-surface-muted/60">
                    <h2 className="text-sm font-semibold text-navy">
                      {lang === 'uz'
                        ? `Barcha rollar (${ORDERED_ROLES.length} ta)`
                        : lang === 'ru'
                          ? `Все роли (${ORDERED_ROLES.length})`
                          : `All roles (${ORDERED_ROLES.length})`}
                    </h2>
                    <p className="text-xs text-ink-muted mt-0.5">
                      {lang === 'uz'
                        ? 'Ma’lumotlarni yonida ko‘rish uchun tanlang'
                        : lang === 'ru'
                          ? 'Выберите роль для просмотра прав рядом'
                          : 'Select a role to view details beside it'}
                    </p>
                  </div>
                  <div className="divide-y divide-line max-h-[640px] overflow-y-auto">
                    {ORDERED_ROLES.map((rc) => {
                      const count = roles.filter((r) => r.roleCode === rc).length;
                      const isActive = selectedRoleCode === rc;
                      return (
                        <button
                          key={rc}
                          type="button"
                          onClick={() => {
                            setSelectedRoleCode(rc);
                            setRoleCode(rc);
                            setScopeType(ROLE_DEFINITIONS[rc].scope);
                          }}
                          className={`w-full px-4 py-3 text-left flex items-center justify-between gap-3 transition-colors ${
                            isActive
                              ? 'bg-navy text-white'
                              : 'hover:bg-surface-muted/60 text-ink'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-medium truncate">
                              {ROLE_LABELS[lang][rc]}
                            </p>
                            <p
                              className={`text-[11px] mt-0.5 truncate ${
                                isActive ? 'text-white/75' : 'text-ink-muted'
                              }`}
                            >
                              {SCOPE_LABELS[lang][ROLE_DEFINITIONS[rc].scope]}
                            </p>
                          </div>
                          <span
                            className={`text-xs font-mono tabular-nums shrink-0 ${
                              isActive ? 'text-gold font-semibold' : 'text-ink-muted'
                            }`}
                          >
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Right detail panel (always beside the list on desktop) */}
                <div className="space-y-5 lg:sticky lg:top-20">
                  <div className="bg-surface border border-line rounded-xl p-6 space-y-5">
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
                      <div className="space-y-1">
                        <p className="text-xs font-medium text-forest">
                          {SCOPE_LABELS[lang][activeMeta.scope]}
                        </p>
                        <h3 className="text-xl font-semibold text-navy">
                          {ROLE_LABELS[lang][selectedRoleCode]}
                        </h3>
                      </div>
                      <span className="text-xs font-mono tabular-nums text-ink-muted">
                        {assignedMembers.length}{' '}
                        {lang === 'uz' ? 'foydalanuvchi' : lang === 'ru' ? 'пользователей' : 'users'}
                      </span>
                    </div>

                    <p className="text-sm text-ink-secondary leading-relaxed">
                      {lang === 'uz'
                        ? activeMeta.descUz
                        : lang === 'ru'
                          ? activeMeta.descRu
                          : activeMeta.descEn}
                    </p>

                    <div className="space-y-2.5 pt-2 border-t border-line">
                      <p className="text-xs font-medium text-ink-muted">
                        {lang === 'uz'
                          ? 'Vakolat va ruxsatlar'
                          : lang === 'ru'
                            ? 'Права и полномочия'
                            : 'Permissions'}
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {activeMeta.perms.map((perm) => (
                          <div
                            key={perm.labelUz}
                            className={`px-3 py-2 rounded-lg border text-xs flex items-center justify-between gap-2 ${
                              perm.allowed
                                ? 'bg-forest-soft/60 border-forest/20 text-forest'
                                : 'bg-surface-muted/60 border-line text-ink-muted'
                            }`}
                          >
                            <span>
                              {lang === 'uz'
                                ? perm.labelUz
                                : lang === 'ru'
                                  ? perm.labelRu
                                  : perm.labelEn}
                            </span>
                            <span className="font-mono font-semibold">
                              {perm.allowed ? '✓' : '—'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2.5 pt-3 border-t border-line">
                      <p className="text-xs font-medium text-ink-muted">
                        {lang === 'uz'
                          ? 'Shu roldagi foydalanuvchilar'
                          : lang === 'ru'
                            ? 'Пользователи с этой ролью'
                            : 'Assigned members'}
                      </p>
                      {assignedMembers.length === 0 ? (
                        <p className="text-xs text-ink-muted py-2">
                          {lang === 'uz'
                            ? 'Hozircha bu rolga foydalanuvchi biriktirilmagan.'
                            : 'No members assigned to this role yet.'}
                        </p>
                      ) : (
                        <div className="divide-y divide-line">
                          {assignedMembers.map((m) => (
                            <div
                              key={m.uid}
                              className="py-2.5 flex items-center justify-between gap-3 text-sm"
                            >
                              <div>
                                <p className="font-medium text-ink">{m.displayName || m.email}</p>
                                <p className="text-xs text-ink-muted">{m.email}</p>
                              </div>
                              <span className="font-mono text-xs text-navy">
                                {m.scopeType}:{m.scopeValue}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {superAuthorized && (
                    <div className="bg-surface border border-line rounded-xl p-6 space-y-4">
                      <h3 className="text-base font-semibold text-navy">
                        {t.admin.assignRole}: {ROLE_LABELS[lang][selectedRoleCode]}
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label className="space-y-1 block sm:col-span-2">
                          <span className="text-xs text-ink-muted">Foydalanuvchi</span>
                          <select
                            value={roleTargetUid}
                            onChange={(e) => setRoleTargetUid(e.target.value)}
                            className="w-full px-3 py-2 text-sm bg-canvas border border-line-strong rounded-lg"
                          >
                            {users.map((u) => (
                              <option key={u.uid} value={u.uid}>
                                {u.lastName} {u.firstName} ({u.email})
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="space-y-1 block">
                          <span className="text-xs text-ink-muted">Vakolat turi</span>
                          <select
                            value={scopeType}
                            onChange={(e) => setScopeType(e.target.value as ScopeType)}
                            className="w-full px-3 py-2 text-sm bg-canvas border border-line-strong rounded-lg"
                          >
                            <option value="global">global</option>
                            <option value="direction">direction</option>
                            <option value="region">region</option>
                            <option value="district">district</option>
                            <option value="institution">institution</option>
                          </select>
                        </label>
                        <label className="space-y-1 block">
                          <span className="text-xs text-ink-muted">Hudud / Yo‘nalish</span>
                          <input
                            value={scopeValue}
                            onChange={(e) => setScopeValue(e.target.value)}
                            placeholder="ALL / Toshkent shahri"
                            className="w-full px-3 py-2 text-sm bg-canvas border border-line-strong rounded-lg"
                          />
                        </label>
                      </div>
                      <button
                        type="button"
                        disabled={actionBusy || !roleTargetUid}
                        onClick={() => void handleAssignRole()}
                        className="px-5 py-2 text-sm font-medium text-white bg-forest rounded-lg hover:bg-forest-hover disabled:opacity-50"
                      >
                        {t.admin.assignRole}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })()}

          {tab === 'audit' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={auditSearch}
                    onChange={(e) => setAuditSearch(e.target.value)}
                    placeholder="Amal yoki email qidirish..."
                    className="w-full pl-9 pr-3 py-2 text-sm bg-surface border border-line-strong rounded-lg"
                  />
                </div>
                <button
                  type="button"
                  disabled={filteredAudit.length === 0}
                  onClick={() =>
                    downloadCsv(
                      'ican-audit-log.csv',
                      ['Amal', 'Admin', 'Obyekt', 'ID', 'Tavsif', 'Sabab'],
                      filteredAudit.map((l) => [
                        l.action,
                        l.actorEmail,
                        l.entityType,
                        l.entityId,
                        l.summary,
                        l.reason || '',
                      ]),
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-navy bg-surface border border-line-strong rounded-lg hover:bg-surface-muted disabled:opacity-40 whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>CSV eksport</span>
                </button>
              </div>

              <div className="bg-surface border border-line rounded-xl overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead>
                    <tr className="border-b border-line bg-surface-muted/60 text-xs text-ink-muted">
                      <th className="py-3 px-4 font-medium">Amal</th>
                      <th className="py-3 px-4 font-medium">Admin</th>
                      <th className="py-3 px-4 font-medium">Tavsif</th>
                      <th className="py-3 px-4 font-medium">Sabab</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {filteredAudit.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="py-8 text-center text-ink-muted">
                          Audit jurnali bo‘sh.
                        </td>
                      </tr>
                    ) : (
                      filteredAudit.map((log) => (
                        <tr key={log.id}>
                          <td className="py-2.5 px-4 font-mono text-xs text-navy whitespace-nowrap">
                            {log.action}
                          </td>
                          <td className="py-2.5 px-4 text-xs text-ink-muted">{log.actorEmail}</td>
                          <td className="py-2.5 px-4 text-ink">{log.summary}</td>
                          <td className="py-2.5 px-4 text-xs text-ink-secondary">{log.reason || '—'}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'settings' && (
            <div className="max-w-2xl space-y-6">
              <div className="bg-surface border border-line rounded-xl p-6 space-y-4">
                <div className="space-y-1">
                  <h2 className="text-lg font-semibold text-navy">
                    {lang === 'uz'
                      ? 'Admin kirish ma’lumotlari (Email va Parol)'
                      : lang === 'ru'
                        ? 'Учётные данные администратора (Email и пароль)'
                        : 'Admin login credentials (Email & Password)'}
                  </h2>
                  <p className="text-xs text-ink-muted">
                    {lang === 'uz'
                      ? `Joriy admin email: ${user?.email || '—'} · Holat: ${hasPasswordLinked ? 'Parol ulangan' : 'Faqat Google ulangan'}`
                      : `Current email: ${user?.email || '—'} · Status: ${hasPasswordLinked ? 'Password linked' : 'Google only'}`}
                  </p>
                </div>

                {settingsMsg && (
                  <div className="p-3 rounded-lg bg-forest-soft border border-forest/25 text-xs text-forest">
                    {settingsMsg}
                  </div>
                )}

                {settingsError && (
                  <div className="p-3 rounded-lg bg-danger-soft border border-danger/25 text-xs text-danger space-y-2">
                    <p>{settingsError}</p>
                    {settingsNeedsProvider && (
                      <a
                        href={FIREBASE_CONSOLE_AUTH_URL}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-medium underline"
                      >
                        <span>Firebase Console’da Email/Password ni yoqish</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-line">
                  {hasPasswordLinked && (
                    <label className="space-y-1 block sm:col-span-2">
                      <span className="text-xs font-medium text-ink-secondary">Joriy parol</span>
                      <input
                        type="password"
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        className="w-full px-3.5 py-2 text-sm bg-canvas border border-line-strong rounded-lg"
                      />
                    </label>
                  )}
                  <label className="space-y-1 block">
                    <span className="text-xs font-medium text-ink-secondary">
                      {hasPasswordLinked ? 'Yangi parol' : 'Parol o‘rnatish'}
                    </span>
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Kamida 6 ta belgi"
                      className="w-full px-3.5 py-2 text-sm bg-canvas border border-line-strong rounded-lg"
                    />
                  </label>
                  <label className="space-y-1 block">
                    <span className="text-xs font-medium text-ink-secondary">Parolni tasdiqlash</span>
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Qayta kiriting"
                      className="w-full px-3.5 py-2 text-sm bg-canvas border border-line-strong rounded-lg"
                    />
                  </label>
                </div>

                <button
                  type="button"
                  disabled={actionBusy || !newPassword}
                  onClick={() => void handleCredentialUpdate(hasPasswordLinked ? 'password' : 'link')}
                  className="px-5 py-2 text-sm font-medium text-white bg-navy rounded-lg hover:bg-navy-hover disabled:opacity-50"
                >
                  {hasPasswordLinked ? 'Parolni yangilash' : 'Email + Parol biriktirish'}
                </button>
              </div>

              <div className="bg-surface border border-line rounded-xl p-6 space-y-4">
                <h3 className="text-base font-semibold text-navy">Admin Email manzilini o‘zgartirish</h3>
                <label className="space-y-1 block">
                  <span className="text-xs font-medium text-ink-secondary">Yangi Email</span>
                  <input
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="new-admin@icanglobal.org"
                    className="w-full px-3.5 py-2 text-sm bg-canvas border border-line-strong rounded-lg"
                  />
                </label>
                <button
                  type="button"
                  disabled={actionBusy || !newEmail.trim()}
                  onClick={() => void handleCredentialUpdate('email')}
                  className="px-5 py-2 text-sm font-medium text-white bg-forest rounded-lg hover:bg-forest-hover disabled:opacity-50"
                >
                  Tasdiqlash xatini yuborish
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
