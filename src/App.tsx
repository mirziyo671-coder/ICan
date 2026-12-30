import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { Menu, X } from 'lucide-react';
import { AdminView } from './components/AdminView.tsx';
import { ApplyView } from './components/ApplyView.tsx';
import { CabinetView } from './components/CabinetView.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { HomeView } from './components/HomeView.tsx';
import { ModulesView } from './components/ModulesView.tsx';
import { RolesExplorer } from './components/RolesExplorer.tsx';
import { VerifyView } from './components/VerifyView.tsx';
import { COPY } from './i18n/translations.ts';
import { auth, logOut, signInWithGoogle } from './lib/firebase.ts';
import { ensureUserProfile, fetchUserRole, isAdminRoleCode } from './lib/icanService.ts';
import type { Lang, MembershipTier, PageView, UserProfile, UserRole } from './types/ican.ts';

function AppShell() {
  const [lang, setLang] = useState<Lang>('uz');
  const [view, setView] = useState<PageView>('home');
  const [verifyCode, setVerifyCode] = useState('');
  const [selectedApplyTier, setSelectedApplyTier] = useState<MembershipTier | undefined>(undefined);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [role, setRole] = useState<UserRole | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('verify');
    if (code) {
      setVerifyCode(code);
      setView('verify');
    } else if (params.has('admin')) {
      setView('admin');
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        try {
          const [prof, userRole] = await Promise.all([
            ensureUserProfile(nextUser, lang),
            fetchUserRole(nextUser),
          ]);
          setProfile(prof);
          setRole(userRole);
          if (prof.preferredLang && ['uz', 'en', 'ru'].includes(prof.preferredLang)) {
            setLang(prof.preferredLang);
          }
        } catch (err) {
          console.error('Auth profile sync failed:', err);
        }
      } else {
        setProfile(null);
        setRole(null);
      }
    });
    return unsub;
  }, []);

  async function refreshProfile() {
    if (!user) return;
    const prof = await ensureUserProfile(user, lang);
    setProfile(prof);
  }

  async function handleSignIn() {
    await signInWithGoogle();
  }

  async function handleSignOut() {
    await logOut();
    setView('home');
  }

  function handleNavigate(nextView: PageView, code?: string) {
    setView(nextView);
    if (code !== undefined) setVerifyCode(code);
    setMobileMenuOpen(false);
    window.scrollTo(0, 0);
  }

  const t = COPY[lang];
  const isAdmin = Boolean(role && isAdminRoleCode(role.roleCode));

  const navLinks: { id: PageView; label: string }[] = [
    { id: 'home', label: t.nav.home },
    { id: 'roles', label: t.nav.roles },
    { id: 'verify', label: t.nav.verify },
    { id: 'modules', label: t.nav.modules },
    { id: 'apply', label: t.nav.apply },
    ...(isAdmin ? [{ id: 'admin' as PageView, label: t.nav.admin }] : []),
  ];

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink">
      {/* Clean 3-zone Top Bar */}
      <header className="sticky top-0 z-40 bg-surface/95 backdrop-blur-sm border-b border-line no-print">
        <div className="max-w-[1360px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => handleNavigate('home')}
            className="text-base font-semibold tracking-tight text-navy whitespace-nowrap shrink-0"
          >
            {t.brand}
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-ink-secondary">
            {navLinks.map((link) => (
              <button
                key={link.id}
                type="button"
                onClick={() => handleNavigate(link.id)}
                className={`whitespace-nowrap shrink-0 pb-0.5 transition-colors border-b ${
                  view === link.id
                    ? 'text-navy border-forest'
                    : 'border-transparent hover:text-navy hover:border-line-strong'
                }`}
              >
                {link.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            {!authReady ? (
              <div className="w-20 h-9 rounded-lg bg-surface-muted" />
            ) : user ? (
              <button
                type="button"
                onClick={() => handleNavigate(isAdmin && view === 'admin' ? 'cabinet' : 'cabinet')}
                className="px-4 py-2 text-xs font-medium text-white bg-navy rounded-lg hover:bg-navy-hover transition-colors whitespace-nowrap shrink-0"
              >
                {t.nav.cabinet}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleSignIn()}
                className="px-4 py-2 text-xs font-medium text-white bg-forest rounded-lg hover:bg-forest-hover transition-colors whitespace-nowrap shrink-0"
              >
                {t.nav.signIn}
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Menu"
              className="md:hidden p-2 text-ink-secondary hover:text-navy rounded-lg"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-line bg-surface px-6 py-4 space-y-2">
            {navLinks.map((link) => (
              <button
                key={link.id}
                type="button"
                onClick={() => handleNavigate(link.id)}
                className={`block w-full text-left py-2 text-sm font-medium ${
                  view === link.id ? 'text-forest' : 'text-ink-secondary'
                }`}
              >
                {link.label}
              </button>
            ))}
          </div>
        )}
      </header>

      <main className="flex-1">
        {view === 'home' && (
          <HomeView lang={lang} onLangChange={setLang} onNavigate={handleNavigate} />
        )}
        {view === 'roles' && (
          <RolesExplorer
            lang={lang}
            currentRoleCode={role?.roleCode}
            currentTier={profile?.membershipTier}
            showGovernance={isAdmin}
            onApplyTier={(tier) => {
              setSelectedApplyTier(tier);
              handleNavigate('apply');
            }}
          />
        )}
        {view === 'verify' && <VerifyView lang={lang} initialCode={verifyCode} />}
        {view === 'modules' && (
          <ModulesView
            lang={lang}
            user={user}
            profile={profile}
            onSignIn={handleSignIn}
            onNavigate={handleNavigate}
          />
        )}
        {view === 'apply' && (
          <ApplyView
            lang={lang}
            user={user}
            initialTier={selectedApplyTier}
            onSignIn={handleSignIn}
            onNavigate={handleNavigate}
          />
        )}
        {view === 'cabinet' && (
          <CabinetView
            lang={lang}
            onLangChange={setLang}
            user={user}
            profile={profile}
            role={role}
            onProfileRefresh={refreshProfile}
            onSignIn={handleSignIn}
            onNavigate={handleNavigate}
            onApplyTier={(tier) => {
              setSelectedApplyTier(tier);
              handleNavigate('apply');
            }}
          />
        )}
        {view === 'admin' && (
          <AdminView lang={lang} user={user} role={role} onNavigate={handleNavigate} />
        )}
      </main>

      <footer className="bg-surface border-t border-line py-8 no-print">
        <div className="max-w-[1360px] mx-auto px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-ink-muted">
          <div className="space-y-1">
            <p className="font-semibold text-navy">{t.brand}</p>
            <p className="font-serif italic">{t.motto}</p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            {(['uz', 'en', 'ru'] as Lang[]).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setLang(code)}
                className={`font-medium transition-colors ${
                  lang === code ? 'text-navy underline' : 'hover:text-ink'
                }`}
              >
                {code.toUpperCase()}
              </button>
            ))}
            {user ? (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className="hover:text-danger transition-colors"
                >
                  {t.nav.signOut}
                </button>
              </>
            ) : (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => handleNavigate('admin')}
                  className="hover:text-navy transition-colors"
                >
                  {t.nav.admin}
                </button>
              </>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
