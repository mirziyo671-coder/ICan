import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Award,
  Bell,
  CreditCard,
  LayoutDashboard,
  LifeBuoy,
  Printer,
  Settings,
  Shield,
  TrendingUp,
} from 'lucide-react';
import { COPY, ROLE_LABELS, STATUS_LABELS, TIER_LABELS } from '../i18n/translations.ts';
import {
  fetchMyApplications,
  fetchMyCertificates,
  fetchMyIdCard,
  fetchMyNotifications,
  fetchMyPoints,
  fetchMySupportTickets,
  isAdminRoleCode,
  markNotificationRead,
  submitSupportTicket,
  updateOwnProfile,
} from '../lib/icanService.ts';
import type {
  Certificate,
  IdCard,
  Lang,
  MembershipApplication,
  MembershipTier,
  NotificationItem,
  PageView,
  PointsEntry,
  SupportCategory,
  SupportTicket,
  UserProfile,
  UserRole,
} from '../types/ican.ts';
import { DigitalIdCard } from './DigitalIdCard.tsx';
import { RolesExplorer } from './RolesExplorer.tsx';

interface CabinetViewProps {
  lang: Lang;
  onLangChange: (lang: Lang) => void;
  user: User | null;
  profile: UserProfile | null;
  role: UserRole | null;
  onProfileRefresh: () => Promise<void>;
  onSignIn: () => Promise<void>;
  onNavigate: (view: PageView, verifyCode?: string) => void;
  onApplyTier?: (tier: MembershipTier) => void;
}

type CabTab =
  | 'overview'
  | 'idcard'
  | 'certificates'
  | 'points'
  | 'roles'
  | 'notifications'
  | 'support'
  | 'profile';

export function CabinetView({
  lang,
  onLangChange,
  user,
  profile,
  role,
  onProfileRefresh,
  onSignIn,
  onNavigate,
  onApplyTier,
}: CabinetViewProps) {
  const t = COPY[lang];
  const [tab, setTab] = useState<CabTab>('overview');
  const [loading, setLoading] = useState(true);
  const [applications, setApplications] = useState<MembershipApplication[]>([]);
  const [idCard, setIdCard] = useState<IdCard | null>(null);
  const [certs, setCerts] = useState<Certificate[]>([]);
  const [points, setPoints] = useState<PointsEntry[]>([]);
  const [notifs, setNotifs] = useState<NotificationItem[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [institution, setInstitution] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [joinGoal, setJoinGoal] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const [ticketCategory, setTicketCategory] = useState<SupportCategory>('membership');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');
  const [sendingTicket, setSendingTicket] = useState(false);
  const [ticketNotice, setTicketNotice] = useState('');

  async function loadCabinet(uid: string) {
    setLoading(true);
    try {
      const [appsData, cardData, certsData, pointsData, notifsData, ticketsData] =
        await Promise.all([
          fetchMyApplications(uid),
          fetchMyIdCard(uid),
          fetchMyCertificates(uid),
          fetchMyPoints(uid),
          fetchMyNotifications(uid),
          fetchMySupportTickets(uid),
        ]);
      setApplications(appsData);
      setIdCard(cardData);
      setCerts(certsData);
      setPoints(pointsData);
      setNotifs(notifsData);
      setTickets(ticketsData);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (user) {
      void loadCabinet(user.uid);
    }
  }, [user]);

  useEffect(() => {
    if (profile) {
      setFirstName(profile.firstName || '');
      setLastName(profile.lastName || '');
      setPhone(profile.phone || '');
      setInstitution(profile.institution || '');
      setSpecialty(profile.specialty || '');
      setJoinGoal(profile.joinGoal || '');
    }
  }, [profile]);

  if (!user) {
    return (
      <div className="max-w-[540px] mx-auto px-6 py-20">
        <div className="bg-surface border border-line rounded-xl p-8 text-center space-y-5">
          <h1 className="text-2xl font-semibold text-navy">{t.cabinet.title}</h1>
          <p className="text-sm text-ink-secondary">{t.apply.signInRequiredDesc}</p>
          <button
            type="button"
            onClick={() => void onSignIn()}
            className="px-6 py-2.5 text-sm font-medium text-white bg-forest rounded-lg hover:bg-forest-hover transition-colors"
          >
            {t.nav.signIn} (Google)
          </button>
        </div>
      </div>
    );
  }

  async function handleSaveProfile() {
    if (!user) return;
    setSaving(true);
    setSavedNotice(false);
    try {
      await updateOwnProfile(user.uid, {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone: phone.trim(),
        institution: institution.trim(),
        specialty: specialty.trim(),
        joinGoal: joinGoal.trim(),
        preferredLang: lang,
      });
      await onProfileRefresh();
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmitTicket(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !ticketSubject.trim() || !ticketMessage.trim()) return;
    setSendingTicket(true);
    setTicketNotice('');
    try {
      await submitSupportTicket({
        user,
        senderName: displayTitle,
        category: ticketCategory,
        subject: ticketSubject,
        message: ticketMessage,
      });
      setTicketSubject('');
      setTicketMessage('');
      setTicketNotice(
        lang === 'uz'
          ? 'Murojaatingiz qabul qilindi.'
          : lang === 'ru'
            ? 'Ваше обращение отправлено.'
            : 'Your support request has been submitted.',
      );
      const refreshed = await fetchMySupportTickets(user.uid);
      setTickets(refreshed);
      setTimeout(() => setTicketNotice(''), 4000);
    } finally {
      setSendingTicket(false);
    }
  }

  const unreadCount = notifs.filter((n) => !n.isRead).length;

  const navItems: { id: CabTab; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'overview', label: t.cabinet.tabs.overview, icon: LayoutDashboard },
    { id: 'idcard', label: t.cabinet.tabs.idcard, icon: CreditCard },
    { id: 'certificates', label: t.cabinet.tabs.certificates, icon: Award },
    { id: 'points', label: t.cabinet.tabs.points, icon: TrendingUp },
    { id: 'roles', label: t.cabinet.tabs.roles, icon: Shield },
    {
      id: 'notifications',
      label: unreadCount ? `${t.cabinet.tabs.notifications} (${unreadCount})` : t.cabinet.tabs.notifications,
      icon: Bell,
    },
    {
      id: 'support',
      label: lang === 'uz' ? 'Murojaatlar' : lang === 'ru' ? 'Поддержка' : 'Support',
      icon: LifeBuoy,
    },
    { id: 'profile', label: t.cabinet.tabs.profile, icon: Settings },
  ];

  const photoSrc = profile?.avatarUrl || user.photoURL || '';
  const displayTitle = profile
    ? `${profile.firstName} ${profile.lastName}`.trim()
    : user.displayName || user.email || 'Member';
  const initials = displayTitle
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() || '')
    .join('') || 'IC';

  return (
    <div className="max-w-[1280px] mx-auto px-6 py-8">
      <div className="grid grid-cols-1 lg:grid-cols-[248px_1fr] gap-8 items-start">
        {/* Sidebar */}
        <aside className="bg-surface border border-line rounded-xl p-4 space-y-6 lg:sticky lg:top-20 no-print">
          <div className="flex items-center gap-3 pb-4 border-b border-line">
            {photoSrc ? (
              <img
                src={photoSrc}
                alt={displayTitle}
                referrerPolicy="no-referrer"
                className="w-11 h-11 rounded-lg object-cover border border-line bg-surface-muted shrink-0"
              />
            ) : (
              <div className="w-11 h-11 rounded-lg bg-navy text-white text-xs font-semibold flex items-center justify-center shrink-0">
                {initials}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink truncate">{displayTitle}</p>
              <p className="text-xs text-ink-muted truncate">
                {role ? ROLE_LABELS[lang][role.roleCode] : ''}
              </p>
            </div>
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

          <div className="pt-4 border-t border-line flex items-center justify-between gap-2">
            {(['uz', 'en', 'ru'] as Lang[]).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => onLangChange(code)}
                className={`flex-1 py-1 text-xs font-medium rounded border transition-colors ${
                  lang === code
                    ? 'bg-forest-soft text-forest border-forest/30'
                    : 'bg-canvas text-ink-muted border-line hover:text-ink'
                }`}
              >
                {code.toUpperCase()}
              </button>
            ))}
          </div>
        </aside>

        {/* Main Workspace */}
        <div className="space-y-6 min-w-0">
          {tab === 'overview' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-semibold text-navy">{t.cabinet.title}</h1>
                  <p className="text-sm text-ink-muted mt-1">{user.email}</p>
                </div>
                {!idCard && applications.every((a) => a.status !== 'pending') && (
                  <button
                    type="button"
                    onClick={() => onNavigate('apply')}
                    className="px-4 py-2 text-sm font-medium text-white bg-forest rounded-lg hover:bg-forest-hover transition-colors whitespace-nowrap shrink-0"
                  >
                    {t.hero.primaryCta}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-surface border border-line rounded-xl p-5">
                  <p className="text-xs text-ink-muted">ICAN ID</p>
                  <p className="font-mono text-lg font-semibold text-navy tabular-nums mt-1">
                    {idCard?.icanId || '—'}
                  </p>
                  <p className="text-xs text-forest mt-1">
                    {profile ? TIER_LABELS[lang][profile.membershipTier] : ''}
                  </p>
                </div>
                <div className="bg-surface border border-line rounded-xl p-5">
                  <p className="text-xs text-ink-muted">
                    {lang === 'uz' ? 'Jami ballar' : lang === 'ru' ? 'Всего баллов' : 'Total points'}
                  </p>
                  <p className="font-mono text-2xl font-semibold text-navy tabular-nums mt-1">
                    {profile?.pointsTotal ?? 0}
                  </p>
                </div>
                <div className="bg-surface border border-line rounded-xl p-5">
                  <p className="text-xs text-ink-muted">{t.cabinet.tabs.certificates}</p>
                  <p className="font-mono text-2xl font-semibold text-navy tabular-nums mt-1">
                    {certs.length}
                  </p>
                </div>
              </div>

              <div className="bg-surface border border-line rounded-xl p-6 space-y-4">
                <h2 className="text-base font-semibold text-ink">
                  {lang === 'uz'
                    ? 'A’zolik arizalari holati'
                    : lang === 'ru'
                      ? 'Статус заявок на членство'
                      : 'Membership applications'}
                </h2>
                {loading ? (
                  <div className="h-16 bg-surface-muted rounded-lg animate-pulse" />
                ) : applications.length === 0 ? (
                  <div className="py-6 text-sm text-ink-muted flex flex-wrap items-center justify-between gap-4">
                    <span>
                      {lang === 'uz'
                        ? 'Hozircha topshirilgan ariza yo‘q.'
                        : lang === 'ru'
                          ? 'Поданных заявок пока нет.'
                          : 'No applications submitted yet.'}
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigate('apply')}
                      className="text-sm font-medium text-forest hover:underline"
                    >
                      {t.hero.primaryCta}
                    </button>
                  </div>
                ) : (
                  <div className="divide-y divide-line">
                    {applications.map((app) => (
                      <div key={app.id} className="py-3.5 flex flex-wrap items-center justify-between gap-4">
                        <div>
                          <p className="text-sm font-medium text-ink">
                            {app.fullName} · {TIER_LABELS[lang][app.requestedTier]}
                          </p>
                          <p className="text-xs text-ink-muted mt-0.5">
                            {app.region}, {app.district} · {app.institution}
                          </p>
                          {app.reviewNote && (
                            <p className="text-xs text-ink-secondary mt-1">{app.reviewNote}</p>
                          )}
                        </div>
                        <div className="text-right">
                          <p
                            className={`text-xs font-semibold ${
                              app.status === 'approved'
                                ? 'text-forest'
                                : app.status === 'rejected'
                                  ? 'text-danger'
                                  : 'text-amber'
                            }`}
                          >
                            {STATUS_LABELS[lang][app.status]}
                          </p>
                          {app.assignedIcanId && (
                            <p className="font-mono text-xs text-navy tabular-nums mt-0.5">
                              {app.assignedIcanId}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'idcard' && (
            <div className="space-y-6">
              <h1 className="text-2xl font-semibold text-navy no-print">{t.cabinet.tabs.idcard}</h1>
              {idCard ? (
                <div className="space-y-5">
                  <DigitalIdCard
                    card={idCard}
                    lang={lang}
                    avatarUrl={profile?.avatarUrl || user.photoURL || undefined}
                  />
                  <div className="flex flex-wrap gap-3 no-print">
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-navy rounded-lg hover:bg-navy-hover transition-colors"
                    >
                      <Printer className="w-4 h-4" />
                      <span>{t.cabinet.printCard}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('verify', idCard.icanId)}
                      className="px-4 py-2 text-sm font-medium text-forest border border-forest/30 bg-forest-soft rounded-lg hover:bg-forest/10 transition-colors"
                    >
                      {t.cabinet.openVerify}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="bg-surface border border-line rounded-xl p-8 space-y-3">
                  <h2 className="text-base font-semibold text-ink">{t.cabinet.noCardTitle}</h2>
                  <p className="text-sm text-ink-secondary max-w-lg">{t.cabinet.noCardDesc}</p>
                </div>
              )}
            </div>
          )}

          {tab === 'certificates' && (
            <div className="space-y-5">
              <h1 className="text-2xl font-semibold text-navy">{t.cabinet.tabs.certificates}</h1>
              {certs.length === 0 ? (
                <div className="bg-surface border border-line rounded-xl p-8 text-sm text-ink-muted">
                  {t.cabinet.noCerts}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {certs.map((cert) => (
                    <div key={cert.certCode} className="bg-surface border border-line rounded-xl p-6 space-y-3">
                      <p className="text-xs text-ink-muted">
                        {cert.category} · <span className="font-mono tabular-nums">{cert.issuedAt}</span>
                      </p>
                      <h3 className="font-serif text-lg font-semibold text-navy">
                        {lang === 'uz' ? cert.titleUz : lang === 'ru' ? cert.titleRu : cert.titleEn}
                      </h3>
                      <p className="font-mono text-xs text-ink-secondary tabular-nums">{cert.certCode}</p>
                      <button
                        type="button"
                        onClick={() => onNavigate('verify', cert.certCode)}
                        className="text-xs font-medium text-forest hover:underline"
                      >
                        {t.cabinet.openVerify}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'points' && (
            <div className="space-y-5">
              <h1 className="text-2xl font-semibold text-navy">{t.cabinet.tabs.points}</h1>
              <div className="bg-surface border border-line rounded-xl overflow-x-auto">
                {points.length === 0 ? (
                  <p className="p-8 text-sm text-ink-muted">{t.cabinet.noPoints}</p>
                ) : (
                  <table className="w-full text-sm text-left">
                    <thead>
                      <tr className="border-b border-line bg-surface-muted/60 text-xs text-ink-muted">
                        <th className="py-3 px-4 font-medium">
                          {lang === 'uz' ? 'Toifa' : lang === 'ru' ? 'Категория' : 'Category'}
                        </th>
                        <th className="py-3 px-4 font-medium">
                          {lang === 'uz' ? 'Sabab' : lang === 'ru' ? 'Причина' : 'Reason'}
                        </th>
                        <th className="py-3 px-4 font-medium text-right">
                          {lang === 'uz' ? 'Ball' : lang === 'ru' ? 'Баллы' : 'Delta'}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {points.map((entry) => (
                        <tr key={entry.id}>
                          <td className="py-3 px-4 text-ink-muted">{entry.category}</td>
                          <td className="py-3 px-4 text-ink">{entry.reason}</td>
                          <td
                            className={`py-3 px-4 text-right font-mono font-semibold tabular-nums ${
                              entry.delta >= 0 ? 'text-forest' : 'text-danger'
                            }`}
                          >
                            {entry.delta > 0 ? `+${entry.delta}` : entry.delta}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {tab === 'roles' && (
            <RolesExplorer
              lang={lang}
              currentRoleCode={role?.roleCode}
              currentTier={profile?.membershipTier}
              showGovernance={Boolean(role && isAdminRoleCode(role.roleCode))}
              onApplyTier={onApplyTier}
              embedded
            />
          )}

          {tab === 'notifications' && (
            <div className="space-y-5">
              <h1 className="text-2xl font-semibold text-navy">{t.cabinet.tabs.notifications}</h1>
              <div className="bg-surface border border-line rounded-xl divide-y divide-line">
                {notifs.length === 0 ? (
                  <p className="p-8 text-sm text-ink-muted">{t.cabinet.noNotifs}</p>
                ) : (
                  notifs.map((n) => (
                    <div
                      key={n.id}
                      className={`p-5 flex flex-wrap items-start justify-between gap-4 ${
                        !n.isRead ? 'bg-forest-soft/40' : ''
                      }`}
                    >
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-ink">
                          {lang === 'uz' ? n.titleUz : lang === 'ru' ? n.titleRu : n.titleEn}
                        </p>
                        <p className="text-sm text-ink-secondary">
                          {lang === 'uz' ? n.bodyUz : lang === 'ru' ? n.bodyRu : n.bodyEn}
                        </p>
                      </div>
                      {!n.isRead && (
                        <button
                          type="button"
                          onClick={async () => {
                            await markNotificationRead(n.id);
                            setNotifs((prev) =>
                              prev.map((item) => (item.id === n.id ? { ...item, isRead: true } : item)),
                            );
                          }}
                          className="text-xs font-medium text-forest hover:underline shrink-0"
                        >
                          {t.cabinet.markRead}
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'support' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-semibold text-navy">
                  {lang === 'uz'
                    ? 'Yordam va murojaatlar'
                    : lang === 'ru'
                      ? 'Помощь и обращения'
                      : 'Help & Support'}
                </h1>
                <p className="text-sm text-ink-secondary mt-1">
                  {lang === 'uz'
                    ? 'A’zolik, ID-karta, sertifikat yoki texnik savollaringizni ICAN ma’muriyatiga yuboring.'
                    : lang === 'ru'
                      ? 'Отправьте вопрос по членству, ID-карте, сертификату или работе платформы.'
                      : 'Send membership, ID card, certificate, or technical questions to the ICAN team.'}
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-[1fr_1.1fr] gap-6 items-start">
                <form
                  onSubmit={(e) => void handleSubmitTicket(e)}
                  className="bg-surface border border-line rounded-xl p-6 space-y-4"
                >
                  <h2 className="text-base font-semibold text-ink">
                    {lang === 'uz'
                      ? 'Yangi murojaat'
                      : lang === 'ru'
                        ? 'Новое обращение'
                        : 'New request'}
                  </h2>

                  <label className="space-y-1.5 block">
                    <span className="text-xs font-medium text-ink-secondary">
                      {lang === 'uz' ? 'Yo‘nalish' : lang === 'ru' ? 'Категория' : 'Category'}
                    </span>
                    <select
                      value={ticketCategory}
                      onChange={(e) => setTicketCategory(e.target.value as SupportCategory)}
                      className="w-full px-3 py-2 text-sm bg-canvas border border-line-strong rounded-lg"
                    >
                      <option value="membership">
                        {lang === 'uz' ? 'A’zolik va ID-karta' : lang === 'ru' ? 'Членство и ID-карта' : 'Membership & ID'}
                      </option>
                      <option value="program">
                        {lang === 'uz' ? 'Dastur / Sertifikat' : lang === 'ru' ? 'Программа / Сертификат' : 'Program / Certificate'}
                      </option>
                      <option value="technical">
                        {lang === 'uz' ? 'Texnik muammo' : lang === 'ru' ? 'Технический вопрос' : 'Technical issue'}
                      </option>
                      <option value="suggestion">
                        {lang === 'uz' ? 'Taklif' : lang === 'ru' ? 'Предложение' : 'Suggestion'}
                      </option>
                      <option value="complaint">
                        {lang === 'uz' ? 'Shikoyat' : lang === 'ru' ? 'Жалоба' : 'Complaint'}
                      </option>
                    </select>
                  </label>

                  <label className="space-y-1.5 block">
                    <span className="text-xs font-medium text-ink-secondary">
                      {lang === 'uz' ? 'Mavzu' : lang === 'ru' ? 'Тема' : 'Subject'} *
                    </span>
                    <input
                      value={ticketSubject}
                      onChange={(e) => setTicketSubject(e.target.value)}
                      maxLength={160}
                      required
                      className="w-full px-3.5 py-2 text-sm bg-canvas border border-line-strong rounded-lg"
                    />
                  </label>

                  <label className="space-y-1.5 block">
                    <span className="text-xs font-medium text-ink-secondary">
                      {lang === 'uz' ? 'Xabar matni' : lang === 'ru' ? 'Сообщение' : 'Message'} *
                    </span>
                    <textarea
                      rows={4}
                      value={ticketMessage}
                      onChange={(e) => setTicketMessage(e.target.value)}
                      maxLength={1200}
                      required
                      className="w-full px-3.5 py-2 text-sm bg-canvas border border-line-strong rounded-lg"
                    />
                  </label>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="submit"
                      disabled={sendingTicket || !ticketSubject.trim() || !ticketMessage.trim()}
                      className="px-5 py-2 text-sm font-medium text-white bg-forest rounded-lg hover:bg-forest-hover disabled:opacity-50"
                    >
                      {sendingTicket
                        ? lang === 'uz'
                          ? 'Yuborilmoqda...'
                          : lang === 'ru'
                            ? 'Отправка...'
                            : 'Sending...'
                        : lang === 'uz'
                          ? 'Yuborish'
                          : lang === 'ru'
                            ? 'Отправить'
                            : 'Submit'}
                    </button>
                    {ticketNotice && (
                      <span className="text-xs font-medium text-forest">{ticketNotice}</span>
                    )}
                  </div>
                </form>

                <div className="bg-surface border border-line rounded-xl divide-y divide-line">
                  <div className="p-4 border-b border-line">
                    <h2 className="text-sm font-semibold text-ink">
                      {lang === 'uz'
                        ? 'Mening murojaatlarim'
                        : lang === 'ru'
                          ? 'Мои обращения'
                          : 'My requests'}
                    </h2>
                  </div>
                  {tickets.length === 0 ? (
                    <p className="p-6 text-sm text-ink-muted">
                      {lang === 'uz'
                        ? 'Hozircha yuborilgan murojaatlar yo‘q.'
                        : lang === 'ru'
                          ? 'Обращений пока нет.'
                          : 'No support requests yet.'}
                    </p>
                  ) : (
                    tickets.map((tk) => (
                      <div key={tk.id} className="p-5 space-y-2">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-ink">{tk.subject}</p>
                            <p className="text-xs text-ink-muted capitalize">{tk.category}</p>
                          </div>
                          <span
                            className={`text-xs font-semibold ${
                              tk.status === 'resolved'
                                ? 'text-forest'
                                : tk.status === 'in_progress'
                                  ? 'text-amber'
                                  : 'text-navy'
                            }`}
                          >
                            {tk.status === 'resolved'
                              ? lang === 'uz'
                                ? 'Hal qilindi'
                                : lang === 'ru'
                                  ? 'Решено'
                                  : 'Resolved'
                              : tk.status === 'in_progress'
                                ? lang === 'uz'
                                  ? 'Ko‘rib chiqilmoqda'
                                  : lang === 'ru'
                                    ? 'В работе'
                                    : 'In progress'
                                : lang === 'uz'
                                  ? 'Ochiq'
                                  : lang === 'ru'
                                    ? 'Открыто'
                                    : 'Open'}
                          </span>
                        </div>
                        <p className="text-sm text-ink-secondary whitespace-pre-line">{tk.message}</p>
                        {tk.adminReply && (
                          <div className="p-3 bg-forest-soft/60 border border-forest/20 rounded-lg text-xs text-ink space-y-1">
                            <p className="font-semibold text-forest">
                              {lang === 'uz'
                                ? 'Ma’muriyat javobi'
                                : lang === 'ru'
                                  ? 'Ответ администрации'
                                  : 'Admin reply'}
                            </p>
                            <p className="whitespace-pre-line">{tk.adminReply}</p>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'profile' && (
            <div className="bg-surface border border-line rounded-xl p-6 sm:p-8 space-y-5 max-w-2xl">
              <h1 className="text-xl font-semibold text-navy">{t.cabinet.tabs.profile}</h1>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="space-y-1.5 block">
                  <span className="text-xs font-medium text-ink-secondary">{t.apply.firstName}</span>
                  <input
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm bg-canvas border border-line-strong rounded-lg"
                  />
                </label>
                <label className="space-y-1.5 block">
                  <span className="text-xs font-medium text-ink-secondary">{t.apply.lastName}</span>
                  <input
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm bg-canvas border border-line-strong rounded-lg"
                  />
                </label>
                <label className="space-y-1.5 block">
                  <span className="text-xs font-medium text-ink-secondary">{t.apply.phone}</span>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-canvas border border-line-strong rounded-lg"
                  />
                </label>
                <label className="space-y-1.5 block">
                  <span className="text-xs font-medium text-ink-secondary">{t.apply.institution}</span>
                  <input
                    value={institution}
                    onChange={(e) => setInstitution(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm bg-canvas border border-line-strong rounded-lg"
                  />
                </label>
                <label className="space-y-1.5 block sm:col-span-2">
                  <span className="text-xs font-medium text-ink-secondary">
                    {lang === 'uz'
                      ? 'Mutaxassislik / yo‘nalish'
                      : lang === 'ru'
                        ? 'Специальность / направление'
                        : 'Specialty / major'}
                  </span>
                  <input
                    value={specialty}
                    onChange={(e) => setSpecialty(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm bg-canvas border border-line-strong rounded-lg"
                  />
                </label>
              </div>
              <label className="space-y-1.5 block">
                <span className="text-xs font-medium text-ink-secondary">{t.apply.joinGoal}</span>
                <textarea
                  rows={3}
                  value={joinGoal}
                  onChange={(e) => setJoinGoal(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-canvas border border-line-strong rounded-lg"
                />
              </label>

              <div className="flex items-center gap-4 pt-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveProfile()}
                  className="px-5 py-2 text-sm font-medium text-white bg-forest rounded-lg hover:bg-forest-hover disabled:opacity-50 transition-colors"
                >
                  {saving ? t.cabinet.saving : t.cabinet.saveProfile}
                </button>
                {savedNotice && (
                  <span className="text-xs font-medium text-forest">{t.cabinet.savedToast}</span>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
