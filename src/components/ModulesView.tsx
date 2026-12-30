import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  Circle,
  ExternalLink,
  Search,
  X,
} from 'lucide-react';
import { MODULE_LABELS } from '../i18n/translations.ts';
import {
  enrollInModule,
  fetchMyEnrollments,
  fetchPublicModules,
  fetchPublicTeams,
  getCachedModules,
  getCachedTeams,
  removeSavedBookmark,
  submitVolunteerLog,
  updateAcademyProgress,
} from '../lib/icanService.ts';
import { checkRateLimit, markRateLimit } from '../lib/rateLimit.ts';
import type {
  AcademyLesson,
  AcademyQuizQuestion,
  Lang,
  ModuleEnrollment,
  ModuleItem,
  ModuleType,
  PageView,
  Team,
  UserProfile,
} from '../types/ican.ts';

interface ModulesViewProps {
  lang: Lang;
  user?: User | null;
  profile?: UserProfile | null;
  onSignIn?: () => Promise<void>;
  onNavigate?: (view: PageView) => void;
}

const MODULE_TYPES: ('all' | ModuleType)[] = [
  'all',
  'academy',
  'projects',
  'volunteer',
  'opportunities',
  'research',
  'events',
  'media',
  'help',
];

function parseLessons(raw?: string): AcademyLesson[] {
  if (!raw || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item.title === 'string')
      .map((item) => ({
        title: String(item.title),
        summary: String(item.summary || ''),
        durationMin: Number(item.durationMin) || 0,
      }))
      .slice(0, 30);
  } catch {
    return [];
  }
}

function parseQuiz(raw?: string): AcademyQuizQuestion[] {
  if (!raw || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item) =>
          item &&
          typeof item.question === 'string' &&
          Array.isArray(item.options) &&
          item.options.length >= 2,
      )
      .map((item) => ({
        question: String(item.question),
        options: item.options.map((o: unknown) => String(o)).slice(0, 6),
        answerIndex: Number(item.answerIndex) || 0,
      }))
      .slice(0, 20);
  } catch {
    return [];
  }
}

export function ModulesView({ lang, user, profile, onSignIn, onNavigate }: ModulesViewProps) {
  const [filter, setFilter] = useState<'all' | ModuleType>('all');
  const [searchText, setSearchText] = useState('');
  const [levelFilter, setLevelFilter] = useState<'all' | Team['level']>('all');
  const [selectedModule, setSelectedModule] = useState<ModuleItem | null>(null);

  const [modules, setModules] = useState<ModuleItem[]>(() => getCachedModules());
  const [teams, setTeams] = useState<Team[]>(() => getCachedTeams());
  const [enrollments, setEnrollments] = useState<ModuleEnrollment[]>([]);

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Project motivation
  const [motivation, setMotivation] = useState('');

  // Academy quiz selections
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});

  // Volunteer log form
  const [volHours, setVolHours] = useState('2');
  const [volDate, setVolDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [volReport, setVolReport] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([fetchPublicModules(), fetchPublicTeams()]).then(([m, t]) => {
      if (!active) return;
      setModules(m);
      setTeams(t);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    if (!user) {
      setEnrollments([]);
      return;
    }
    fetchMyEnrollments(user.uid).then((list) => {
      if (active) setEnrollments(list);
    });
    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    setNotice('');
    setErrorMsg('');
    setMotivation('');
    setQuizAnswers({});
    setVolReport('');
  }, [selectedModule?.id]);

  async function refreshEnrollments() {
    if (!user) return;
    const list = await fetchMyEnrollments(user.uid);
    setEnrollments(list);
  }

  function showSuccess(msg: string) {
    setErrorMsg('');
    setNotice(msg);
    setTimeout(() => setNotice(''), 5000);
  }

  function showError(msg: string) {
    setNotice('');
    setErrorMsg(msg);
  }

  const visibleModules = modules.filter((m) => {
    if (filter !== 'all' && m.moduleType !== filter) return false;
    if (searchText.trim()) {
      const q = searchText.toLowerCase();
      return (
        m.titleUz.toLowerCase().includes(q) ||
        m.titleEn.toLowerCase().includes(q) ||
        m.titleRu.toLowerCase().includes(q) ||
        m.summaryUz.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const visibleTeams = teams
    .filter((team) => levelFilter === 'all' || team.level === levelFilter)
    .sort((a, b) => b.membersCount - a.membersCount);

  const currentEnrollment = selectedModule
    ? enrollments.find((e) => e.moduleId === selectedModule.id)
    : undefined;

  async function handleEnrollOrAction(
    status: 'enrolled' | 'applied' | 'registered' | 'saved',
    extraMotivation?: string,
  ) {
    if (!selectedModule) return;
    if (!user) {
      if (onSignIn) await onSignIn();
      return;
    }
    const key = `module_action_${status}_${selectedModule.id}`;
    const rl = checkRateLimit(key, 8_000);
    if (!rl.allowed) {
      showError(
        lang === 'uz'
          ? `Iltimos, ${rl.waitSeconds} soniyadan keyin qayta urining.`
          : lang === 'ru'
            ? `Повторите попытку через ${rl.waitSeconds} сек.`
            : `Please wait ${rl.waitSeconds}s before trying again.`,
      );
      return;
    }

    setBusy(true);
    try {
      await enrollInModule({
        user,
        profile: profile || null,
        module: selectedModule,
        status,
        motivation: extraMotivation,
      });
      markRateLimit(key);
      await refreshEnrollments();
      setMotivation('');
      showSuccess(
        status === 'enrolled'
          ? lang === 'uz'
            ? 'Kursga yozildingiz!'
            : lang === 'ru'
              ? 'Вы записались на курс!'
              : 'Enrolled successfully!'
          : status === 'applied'
            ? lang === 'uz'
              ? 'Loyihaga arizangiz yuborildi!'
              : lang === 'ru'
                ? 'Заявка на проект отправлена!'
                : 'Application submitted!'
            : status === 'registered'
              ? lang === 'uz'
                ? 'Tadbirga ro‘yxatdan o‘tdingiz!'
                : lang === 'ru'
                  ? 'Вы зарегистрированы на событие!'
                  : 'Registered for event!'
              : lang === 'uz'
                ? 'Saqlanganlarga qo‘shildi.'
                : lang === 'ru'
                  ? 'Добавлено в сохранённые.'
                  : 'Saved to your cabinet.',
      );
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Xatolik yuz berdi.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRemoveBookmark() {
    if (!currentEnrollment) return;
    setBusy(true);
    try {
      await removeSavedBookmark(currentEnrollment.id);
      await refreshEnrollments();
      showSuccess(
        lang === 'uz'
          ? 'Saqlanganlardan olib tashlandi.'
          : lang === 'ru'
            ? 'Удалено из сохранённых.'
            : 'Removed from saved.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleLesson(idx: number) {
    if (!currentEnrollment) return;
    const prev = currentEnrollment.completedLessons || [];
    const next = prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx];
    setBusy(true);
    try {
      await updateAcademyProgress({
        enrollmentId: currentEnrollment.id,
        completedLessons: next,
      });
      await refreshEnrollments();
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitQuiz(quiz: AcademyQuizQuestion[]) {
    if (!currentEnrollment || quiz.length === 0) return;
    let correct = 0;
    quiz.forEach((q, idx) => {
      if (quizAnswers[idx] === q.answerIndex) correct += 1;
    });
    const score = Math.round((correct / quiz.length) * 100);
    const passed = score >= 60;
    setBusy(true);
    try {
      await updateAcademyProgress({
        enrollmentId: currentEnrollment.id,
        completedLessons: currentEnrollment.completedLessons || [],
        quizScore: score,
        markCompleted: passed,
      });
      await refreshEnrollments();
      showSuccess(
        passed
          ? lang === 'uz'
            ? `Natija: ${score}% — Kurs yakunlandi! Sertifikat uchun adminga yuborildi.`
            : lang === 'ru'
              ? `Результат: ${score}% — Курс завершён! Запрос на сертификат отправлен.`
              : `Score: ${score}% — Completed! Queued for admin certificate.`
          : lang === 'uz'
            ? `Natija: ${score}% — Kamida 60% kerak. Qayta urinib ko‘ring.`
            : lang === 'ru'
              ? `Результат: ${score}% — Нужно минимум 60%. Попробуйте ещё раз.`
              : `Score: ${score}% — At least 60% required. Try again.`,
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitVolunteer(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedModule) return;
    if (!user) {
      if (onSignIn) await onSignIn();
      return;
    }
    if (!volReport.trim()) return;
    const rl = checkRateLimit('volunteer_log_submit', 20_000);
    if (!rl.allowed) {
      showError(
        lang === 'uz'
          ? `Iltimos, ${rl.waitSeconds} soniya kuting.`
          : lang === 'ru'
            ? `Подождите ${rl.waitSeconds} сек.`
            : `Please wait ${rl.waitSeconds}s.`,
      );
      return;
    }
    setBusy(true);
    try {
      await submitVolunteerLog({
        user,
        profile: profile || null,
        moduleId: selectedModule.id,
        taskTitle: selectedModule.titleUz,
        hours: Number(volHours) || 1,
        activityDate: volDate,
        report: volReport,
      });
      markRateLimit('volunteer_log_submit');
      setVolReport('');
      showSuccess(
        lang === 'uz'
          ? 'Volontyorlik hisoboti yuborildi. Tasdiqlangach ball qo‘shiladi.'
          : lang === 'ru'
            ? 'Отчёт волонтёра отправлен. После проверки начислятся баллы.'
            : 'Volunteer report submitted. Points will be awarded after approval.',
      );
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Xatolik yuz berdi.');
    } finally {
      setBusy(false);
    }
  }

  function renderSelectedBody(mod: ModuleItem) {
    const body =
      lang === 'uz' ? mod.bodyUz : lang === 'ru' ? mod.bodyRu || mod.bodyUz : mod.bodyEn || mod.bodyUz;
    const lessons = parseLessons(mod.lessonsJson);
    const quiz = parseQuiz(mod.quizJson);
    const completedLessons = currentEnrollment?.completedLessons || [];

    return (
      <>
        {body && (
          <div className="text-sm text-ink-secondary leading-relaxed whitespace-pre-line border-t border-line pt-4">
            {body}
          </div>
        )}

        {notice && (
          <div className="p-3 rounded-lg bg-forest-soft border border-forest/25 text-xs text-forest font-medium">
            {notice}
          </div>
        )}
        {errorMsg && (
          <div className="p-3 rounded-lg bg-danger-soft border border-danger/25 text-xs text-danger font-medium">
            {errorMsg}
          </div>
        )}

        {/* ACADEMY */}
        {mod.moduleType === 'academy' && (
          <div className="space-y-4 pt-4 border-t border-line">
            {!currentEnrollment ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleEnrollOrAction('enrolled')}
                className="w-full px-4 py-2.5 text-sm font-medium text-white bg-forest rounded-lg hover:bg-forest-hover disabled:opacity-50"
              >
                {user
                  ? lang === 'uz'
                    ? 'Kursga yozilish'
                    : lang === 'ru'
                      ? 'Записаться на курс'
                      : 'Enroll in course'
                  : lang === 'uz'
                    ? 'Kirish va kursga yozilish'
                    : lang === 'ru'
                      ? 'Войти и записаться'
                      : 'Sign in to enroll'}
              </button>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-forest capitalize">
                    {lang === 'uz' ? 'Holat:' : 'Status:'} {currentEnrollment.status}
                  </span>
                  {typeof currentEnrollment.quizScore === 'number' && (
                    <span className="font-mono font-semibold text-navy">
                      Test: {currentEnrollment.quizScore}%
                    </span>
                  )}
                </div>

                {currentEnrollment.certCode && (
                  <div className="p-3 rounded-lg bg-gold/10 border border-gold/30 text-xs text-navy">
                    {lang === 'uz' ? 'Berilgan sertifikat:' : 'Issued certificate:'}{' '}
                    <span className="font-mono font-semibold">{currentEnrollment.certCode}</span>
                  </div>
                )}

                {lessons.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-navy">
                      {lang === 'uz'
                        ? `Darslar (${completedLessons.length}/${lessons.length})`
                        : lang === 'ru'
                          ? `Уроки (${completedLessons.length}/${lessons.length})`
                          : `Lessons (${completedLessons.length}/${lessons.length})`}
                    </p>
                    <div className="space-y-2">
                      {lessons.map((ls, idx) => {
                        const done = completedLessons.includes(idx);
                        return (
                          <button
                            key={idx}
                            type="button"
                            disabled={busy}
                            onClick={() => void handleToggleLesson(idx)}
                            className={`w-full text-left p-3 rounded-lg border flex items-start gap-2.5 transition-colors ${
                              done
                                ? 'bg-forest-soft/50 border-forest/25'
                                : 'bg-canvas border-line hover:border-navy/30'
                            }`}
                          >
                            {done ? (
                              <CheckCircle2 className="w-4 h-4 text-forest shrink-0 mt-0.5" />
                            ) : (
                              <Circle className="w-4 h-4 text-ink-muted shrink-0 mt-0.5" />
                            )}
                            <div className="min-w-0">
                              <p className="text-xs font-medium text-ink">
                                {idx + 1}. {ls.title}
                                {ls.durationMin > 0 && (
                                  <span className="text-ink-muted font-normal ml-1.5">
                                    ({ls.durationMin} min)
                                  </span>
                                )}
                              </p>
                              {ls.summary && (
                                <p className="text-[11px] text-ink-secondary mt-0.5">{ls.summary}</p>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {quiz.length > 0 && currentEnrollment.status !== 'completed' && (
                  <div className="space-y-3 pt-3 border-t border-line">
                    <p className="text-xs font-semibold text-navy">
                      {lang === 'uz'
                        ? 'Yakuniy test (kamida 60% kerak)'
                        : lang === 'ru'
                          ? 'Итоговый тест (минимум 60%)'
                          : 'Final quiz (60% to pass)'}
                    </p>
                    {quiz.map((q, qIdx) => (
                      <div key={qIdx} className="space-y-1.5 text-xs">
                        <p className="font-medium text-ink">
                          {qIdx + 1}. {q.question}
                        </p>
                        <div className="space-y-1">
                          {q.options.map((opt, optIdx) => (
                            <label
                              key={optIdx}
                              className={`flex items-center gap-2 p-2 rounded border cursor-pointer ${
                                quizAnswers[qIdx] === optIdx
                                  ? 'bg-forest-soft border-forest/40 text-forest'
                                  : 'bg-canvas border-line text-ink-secondary'
                              }`}
                            >
                              <input
                                type="radio"
                                name={`quiz-${qIdx}`}
                                checked={quizAnswers[qIdx] === optIdx}
                                onChange={() =>
                                  setQuizAnswers((prev) => ({ ...prev, [qIdx]: optIdx }))
                                }
                              />
                              <span>{opt}</span>
                            </label>
                          ))}
                        </div>
                      </div>
                    ))}
                    <button
                      type="button"
                      disabled={busy || Object.keys(quizAnswers).length < quiz.length}
                      onClick={() => void handleSubmitQuiz(quiz)}
                      className="w-full py-2 text-xs font-medium text-white bg-navy rounded-lg hover:bg-navy-hover disabled:opacity-50"
                    >
                      {lang === 'uz'
                        ? 'Testni yakunlash'
                        : lang === 'ru'
                          ? 'Завершить тест'
                          : 'Submit quiz'}
                    </button>
                  </div>
                )}

                {quiz.length === 0 && currentEnrollment.status !== 'completed' && (
                  <p className="text-[11px] text-ink-muted">
                    {lang === 'uz'
                      ? 'Darslarni belgilab boring. Yakuniy sertifikat ma’muriyat tomonidan beriladi.'
                      : 'Track your lessons here. Certificates are issued by administration.'}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {/* PROJECTS */}
        {mod.moduleType === 'projects' && (
          <div className="space-y-3 pt-4 border-t border-line">
            {currentEnrollment ? (
              <div className="p-3 rounded-lg bg-forest-soft border border-forest/25 text-xs text-forest">
                {lang === 'uz'
                  ? `Siz ariza topshirgansiz (${currentEnrollment.status}).`
                  : `Application status: ${currentEnrollment.status}.`}
                {currentEnrollment.reviewNote && (
                  <p className="text-ink-secondary mt-1">{currentEnrollment.reviewNote}</p>
                )}
              </div>
            ) : (
              <>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-ink-secondary">
                    {lang === 'uz'
                      ? 'Qisqa motivatsiya / tajribangiz'
                      : lang === 'ru'
                        ? 'Краткая мотивация / опыт'
                        : 'Brief motivation / experience'}
                  </span>
                  <textarea
                    rows={3}
                    value={motivation}
                    onChange={(e) => setMotivation(e.target.value)}
                    maxLength={800}
                    className="w-full px-3 py-2 text-xs bg-canvas border border-line-strong rounded-lg"
                  />
                </label>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleEnrollOrAction('applied', motivation)}
                  className="w-full px-4 py-2.5 text-sm font-medium text-white bg-forest rounded-lg hover:bg-forest-hover disabled:opacity-50"
                >
                  {user
                    ? lang === 'uz'
                      ? 'Loyihaga ariza topshirish'
                      : lang === 'ru'
                        ? 'Подать заявку в проект'
                        : 'Apply to project'
                    : lang === 'uz'
                      ? 'Kirish va ariza topshirish'
                      : 'Sign in to apply'}
                </button>
              </>
            )}
          </div>
        )}

        {/* EVENTS */}
        {mod.moduleType === 'events' && (
          <div className="pt-4 border-t border-line">
            {currentEnrollment ? (
              <div className="p-3 rounded-lg bg-forest-soft border border-forest/25 text-xs font-medium text-forest">
                {lang === 'uz'
                  ? `Siz tadbirga ro‘yxatdan o‘tgansiz (${currentEnrollment.status}).`
                  : `Registered (${currentEnrollment.status}).`}
              </div>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleEnrollOrAction('registered')}
                className="w-full px-4 py-2.5 text-sm font-medium text-white bg-forest rounded-lg hover:bg-forest-hover disabled:opacity-50"
              >
                {user
                  ? lang === 'uz'
                    ? 'Tadbirga ro‘yxatdan o‘tish'
                    : lang === 'ru'
                      ? 'Зарегистрироваться'
                      : 'Register for event'
                  : lang === 'uz'
                    ? 'Kirish va ro‘yxatdan o‘tish'
                    : 'Sign in to register'}
              </button>
            )}
          </div>
        )}

        {/* VOLUNTEER */}
        {mod.moduleType === 'volunteer' && (
          <form onSubmit={(e) => void handleSubmitVolunteer(e)} className="space-y-3 pt-4 border-t border-line">
            <p className="text-xs font-semibold text-navy">
              {lang === 'uz'
                ? 'Volontyorlik soat va hisoboti'
                : lang === 'ru'
                  ? 'Отчёт о волонтёрских часах'
                  : 'Log volunteer hours & report'}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1 block">
                <span className="text-[11px] text-ink-muted">
                  {lang === 'uz' ? 'Soatlar' : lang === 'ru' ? 'Часы' : 'Hours'}
                </span>
                <input
                  type="number"
                  min={0.5}
                  max={100}
                  step={0.5}
                  value={volHours}
                  onChange={(e) => setVolHours(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs font-mono bg-canvas border border-line-strong rounded-lg"
                />
              </label>
              <label className="space-y-1 block">
                <span className="text-[11px] text-ink-muted">
                  {lang === 'uz' ? 'Sana' : lang === 'ru' ? 'Дата' : 'Date'}
                </span>
                <input
                  type="date"
                  value={volDate}
                  onChange={(e) => setVolDate(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs bg-canvas border border-line-strong rounded-lg"
                />
              </label>
            </div>
            <label className="space-y-1 block">
              <span className="text-[11px] text-ink-muted">
                {lang === 'uz' ? 'Bajarilgan ish hisoboti' : lang === 'ru' ? 'Отчёт о работе' : 'Activity report'} *
              </span>
              <textarea
                rows={3}
                required
                value={volReport}
                onChange={(e) => setVolReport(e.target.value)}
                maxLength={1000}
                className="w-full px-3 py-2 text-xs bg-canvas border border-line-strong rounded-lg"
              />
            </label>
            <button
              type="submit"
              disabled={busy || !volReport.trim()}
              className="w-full px-4 py-2 text-xs font-medium text-white bg-forest rounded-lg hover:bg-forest-hover disabled:opacity-50"
            >
              {user
                ? lang === 'uz'
                  ? 'Hisobot yuborish'
                  : lang === 'ru'
                    ? 'Отправить отчёт'
                    : 'Submit report'
                : lang === 'uz'
                  ? 'Kirish va yuborish'
                  : 'Sign in to submit'}
            </button>
          </form>
        )}

        {/* OPPORTUNITIES / RESEARCH / MEDIA BOOKMARK */}
        {(mod.moduleType === 'opportunities' ||
          mod.moduleType === 'research' ||
          mod.moduleType === 'media') && (
          <div className="pt-2">
            {currentEnrollment ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleRemoveBookmark()}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-forest bg-forest-soft border border-forest/30 rounded-lg"
              >
                <BookmarkCheck className="w-4 h-4" />
                <span>
                  {lang === 'uz'
                    ? 'Saqlangan (olib tashlash)'
                    : lang === 'ru'
                      ? 'Сохранено (убрать)'
                      : 'Saved (remove)'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleEnrollOrAction('saved')}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-navy bg-canvas border border-line-strong rounded-lg hover:bg-surface-muted"
              >
                <Bookmark className="w-4 h-4" />
                <span>
                  {lang === 'uz'
                    ? 'Kabinetga saqlash'
                    : lang === 'ru'
                      ? 'Сохранить в кабинет'
                      : 'Save to cabinet'}
                </span>
              </button>
            )}
          </div>
        )}
      </>
    );
  }

  return (
    <div className="max-w-[1200px] mx-auto px-6 py-12 space-y-14">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div className="space-y-3 max-w-2xl">
          <h1 className="text-3xl font-semibold tracking-tight text-navy">
            {lang === 'uz'
              ? 'ICAN Ekotizim modullari'
              : lang === 'ru'
                ? 'Модули экосистемы ICAN'
                : 'ICAN Ecosystem Modules'}
          </h1>
          <p className="text-base text-ink-secondary">
            {lang === 'uz'
              ? 'Academy, loyihalar, volontyorlik, grantlar, tadqiqotlar, tadbirlar, media va hududiy jamoalar.'
              : lang === 'ru'
                ? 'Обучение, проекты, волонтёрство, гранты, исследования, события, медиа и региональные команды.'
                : 'Academy, projects, volunteering, grants, research, events, media, and regional chapters.'}
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder={
              lang === 'uz' ? 'Dastur qidirish...' : lang === 'ru' ? 'Поиск...' : 'Search programs...'
            }
            className="w-full pl-9 pr-3 py-2 text-sm bg-surface border border-line-strong rounded-lg focus:outline-none focus:border-navy"
          />
        </div>
      </div>

      <section className="space-y-6">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-surface-muted rounded-lg border border-line w-fit">
          {MODULE_TYPES.map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => setFilter(type)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                filter === type
                  ? 'bg-surface text-navy shadow-xs'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              {type === 'all'
                ? lang === 'uz'
                  ? 'Barchasi'
                  : lang === 'ru'
                    ? 'Все'
                    : 'All'
                : MODULE_LABELS[lang][type]}
            </button>
          ))}
        </div>

        {visibleModules.length === 0 ? (
          <div className="bg-surface border border-line rounded-xl p-10 text-center text-sm text-ink-muted">
            {lang === 'uz'
              ? 'Hozircha e’lon qilingan dasturlar yo‘q.'
              : lang === 'ru'
                ? 'Опубликованных программ пока нет.'
                : 'No published programs yet.'}
          </div>
        ) : (
          <div
            className={`grid grid-cols-1 gap-6 items-start ${
              selectedModule ? 'lg:grid-cols-[1.2fr_1fr]' : ''
            }`}
          >
            <div
              className={`grid grid-cols-1 gap-5 ${
                selectedModule ? 'md:grid-cols-2' : 'md:grid-cols-2 lg:grid-cols-3'
              }`}
            >
              {visibleModules.map((item) => {
                const title = lang === 'uz' ? item.titleUz : lang === 'ru' ? item.titleRu : item.titleEn;
                const summary =
                  lang === 'uz' ? item.summaryUz : lang === 'ru' ? item.summaryRu : item.summaryEn;
                const isSelected = selectedModule?.id === item.id;
                const enrolled = enrollments.some((e) => e.moduleId === item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedModule(item)}
                    className={`text-left border rounded-xl p-6 flex flex-col justify-between gap-4 transition-colors ${
                      isSelected
                        ? 'bg-navy text-white border-navy'
                        : 'bg-surface border-line hover:border-navy/40'
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div
                        className={`text-xs flex flex-wrap items-center gap-2 ${
                          isSelected ? 'text-white/80' : 'text-ink-muted'
                        }`}
                      >
                        <span className={`font-medium ${isSelected ? 'text-gold' : 'text-forest'}`}>
                          {MODULE_LABELS[lang][item.moduleType]}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{item.dateLabel}</span>
                        {enrolled && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className={isSelected ? 'text-white font-medium' : 'text-navy font-medium'}>
                              ✓
                            </span>
                          </>
                        )}
                      </div>
                      <h2 className={`text-base font-semibold ${isSelected ? 'text-white' : 'text-ink'}`}>
                        {title}
                      </h2>
                      <p
                        className={`text-sm leading-relaxed line-clamp-3 ${
                          isSelected ? 'text-white/85' : 'text-ink-secondary'
                        }`}
                      >
                        {summary}
                      </p>
                    </div>
                    <div
                      className={`pt-3 border-t w-full flex items-center justify-between text-xs ${
                        isSelected ? 'border-white/20 text-white/80' : 'border-line text-ink-muted'
                      }`}
                    >
                      <span>{item.region || 'Global'}</span>
                      <span className={`font-medium capitalize ${isSelected ? 'text-white' : 'text-navy'}`}>
                        {item.pointsReward ? `+${item.pointsReward} ball` : item.status}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {selectedModule && (
              <div className="bg-surface border border-navy/30 rounded-xl p-6 space-y-5 lg:sticky lg:top-20">
                <div className="flex items-start justify-between gap-4 border-b border-line pb-4">
                  <div className="text-xs text-ink-muted">
                    <span className="font-medium text-forest">
                      {MODULE_LABELS[lang][selectedModule.moduleType]}
                    </span>
                    <span className="mx-2">·</span>
                    <span>{selectedModule.category}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedModule(null)}
                    aria-label="Close"
                    className="text-ink-muted hover:text-ink"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <h3 className="text-xl font-semibold text-navy">
                  {lang === 'uz'
                    ? selectedModule.titleUz
                    : lang === 'ru'
                      ? selectedModule.titleRu
                      : selectedModule.titleEn}
                </h3>

                <p className="text-sm text-ink-secondary leading-relaxed">
                  {lang === 'uz'
                    ? selectedModule.summaryUz
                    : lang === 'ru'
                      ? selectedModule.summaryRu
                      : selectedModule.summaryEn}
                </p>

                <dl className="grid grid-cols-2 gap-4 pt-4 border-t border-line text-sm">
                  <div>
                    <dt className="text-xs text-ink-muted">
                      {lang === 'uz' ? 'Muddat' : lang === 'ru' ? 'Срок' : 'Schedule'}
                    </dt>
                    <dd className="text-ink mt-0.5">{selectedModule.dateLabel}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink-muted">
                      {lang === 'uz' ? 'Hudud' : lang === 'ru' ? 'Регион' : 'Region'}
                    </dt>
                    <dd className="text-ink mt-0.5">{selectedModule.region || 'Global'}</dd>
                  </div>
                  {selectedModule.pointsReward ? (
                    <div>
                      <dt className="text-xs text-ink-muted">
                        {lang === 'uz' ? 'Ball mukofoti' : lang === 'ru' ? 'Баллы' : 'Reward'}
                      </dt>
                      <dd className="font-mono font-semibold text-forest mt-0.5">
                        +{selectedModule.pointsReward}
                      </dd>
                    </div>
                  ) : null}
                  {selectedModule.capacity ? (
                    <div>
                      <dt className="text-xs text-ink-muted">
                        {lang === 'uz' ? 'O‘rinlar' : lang === 'ru' ? 'Мест' : 'Capacity'}
                      </dt>
                      <dd className="font-mono text-ink mt-0.5">{selectedModule.capacity}</dd>
                    </div>
                  ) : null}
                  {selectedModule.organization && (
                    <div>
                      <dt className="text-xs text-ink-muted">
                        {lang === 'uz' ? 'Tashkilot' : lang === 'ru' ? 'Организация' : 'Organization'}
                      </dt>
                      <dd className="text-ink mt-0.5">{selectedModule.organization}</dd>
                    </div>
                  )}
                  {selectedModule.country && (
                    <div>
                      <dt className="text-xs text-ink-muted">
                        {lang === 'uz' ? 'Davlat' : lang === 'ru' ? 'Страна' : 'Country'}
                      </dt>
                      <dd className="text-ink mt-0.5">{selectedModule.country}</dd>
                    </div>
                  )}
                  {selectedModule.funding && (
                    <div className="col-span-2">
                      <dt className="text-xs text-ink-muted">
                        {lang === 'uz' ? 'Moliyalashtirish' : lang === 'ru' ? 'Финансирование' : 'Funding'}
                      </dt>
                      <dd className="text-forest font-medium mt-0.5">{selectedModule.funding}</dd>
                    </div>
                  )}
                  {selectedModule.requirements && (
                    <div className="col-span-2">
                      <dt className="text-xs text-ink-muted">
                        {lang === 'uz' ? 'Talablar' : lang === 'ru' ? 'Требования' : 'Requirements'}
                      </dt>
                      <dd className="text-ink-secondary mt-0.5 whitespace-pre-line">
                        {selectedModule.requirements}
                      </dd>
                    </div>
                  )}
                </dl>

                {selectedModule.moduleType === 'opportunities' && (
                  <p className="text-[11px] text-ink-muted bg-surface-muted border border-line rounded-lg px-3 py-2">
                    {lang === 'uz'
                      ? 'Xalqaro imkoniyatlar faqat tekshirilgan hamkor va rasmiy manbalar asosida joylashtiriladi.'
                      : lang === 'ru'
                        ? 'Международные возможности публикуются только на основе проверенных партнёров и официальных источников.'
                        : 'International opportunities are listed only from verified partner and official sources.'}
                  </p>
                )}

                {renderSelectedBody(selectedModule)}

                <div className="space-y-2.5 pt-2">
                  {selectedModule.sourceUrl &&
                    /^https?:\/\//i.test(selectedModule.sourceUrl.trim()) && (
                      <a
                        href={selectedModule.sourceUrl.trim()}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium text-navy bg-canvas border border-line-strong rounded-lg hover:bg-surface-muted transition-colors"
                      >
                        <span>
                          {lang === 'uz'
                            ? 'Rasmiy manba'
                            : lang === 'ru'
                              ? 'Официальный источник'
                              : 'Official source'}
                        </span>
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    )}

                  {selectedModule.moduleType === 'help' && onNavigate && (
                    <button
                      type="button"
                      onClick={() => onNavigate('cabinet')}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-medium text-white bg-forest rounded-lg hover:bg-forest-hover"
                    >
                      <span>
                        {lang === 'uz'
                          ? 'Murojaat yuborish (My ICAN)'
                          : lang === 'ru'
                            ? 'Отправить обращение (My ICAN)'
                            : 'Open support (My ICAN)'}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Regional Network & Ranking */}
      <section className="space-y-6 pt-8 border-t border-line">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight text-navy">
              {lang === 'uz'
                ? 'ICAN Network — Jamoalar reytingi'
                : lang === 'ru'
                  ? 'ICAN Network — Рейтинг команд'
                  : 'ICAN Network — Chapter Ranking'}
            </h2>
            <p className="text-sm text-ink-secondary mt-1">
              {lang === 'uz'
                ? 'Viloyat, shahar/tuman, universitet va maktab kesimidagi tasdiqlangan bo‘linmalar.'
                : lang === 'ru'
                  ? 'Утверждённые отделения на уровне регионов, городов, вузов и школ.'
                  : 'Recognized chapters across regions, districts, universities, and schools.'}
            </p>
          </div>

          <div className="inline-flex items-center p-1 bg-surface-muted rounded-lg border border-line">
            {(['all', 'region', 'university', 'school'] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setLevelFilter(lvl)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors capitalize ${
                  levelFilter === lvl
                    ? 'bg-surface text-navy shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {lvl === 'all' ? (lang === 'uz' ? 'Barchasi' : 'All') : lvl}
              </button>
            ))}
          </div>
        </div>

        {visibleTeams.length === 0 ? (
          <div className="bg-surface border border-line rounded-xl p-10 text-center text-sm text-ink-muted">
            {lang === 'uz'
              ? 'Hozircha tasdiqlangan hududiy jamoalar kiritilmagan.'
              : lang === 'ru'
                ? 'Утверждённые региональные команды пока не добавлены.'
                : 'No regional chapters added yet.'}
          </div>
        ) : (
          <div className="bg-surface border border-line rounded-xl overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-line bg-surface-muted/60 text-xs text-ink-muted">
                  <th className="py-3 px-4 font-medium w-12">#</th>
                  <th className="py-3 px-4 font-medium">
                    {lang === 'uz' ? 'Jamoa nomi' : lang === 'ru' ? 'Название команды' : 'Chapter'}
                  </th>
                  <th className="py-3 px-4 font-medium">
                    {lang === 'uz' ? 'Hudud' : lang === 'ru' ? 'Регион' : 'Region'}
                  </th>
                  <th className="py-3 px-4 font-medium">
                    {lang === 'uz' ? 'Koordinator' : lang === 'ru' ? 'Координатор' : 'Coordinator'}
                  </th>
                  <th className="py-3 px-4 font-medium text-right">
                    {lang === 'uz' ? 'A’zolar' : lang === 'ru' ? 'Участники' : 'Members'}
                  </th>
                  <th className="py-3 px-4 font-medium">
                    {lang === 'uz' ? 'Holat' : lang === 'ru' ? 'Статус' : 'Status'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {visibleTeams.map((team, idx) => (
                  <tr key={team.id} className="hover:bg-surface-muted/40 transition-colors">
                    <td className="py-3 px-4 font-mono text-xs text-gold font-semibold tabular-nums">
                      {String(idx + 1).padStart(2, '0')}
                    </td>
                    <td className="py-3 px-4 font-medium text-ink">
                      {lang === 'uz' ? team.nameUz : lang === 'ru' ? team.nameRu : team.nameEn}
                      <span className="block text-xs text-ink-muted font-normal capitalize">
                        {team.level}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-ink-secondary">{team.region}</td>
                    <td className="py-3 px-4 text-ink-secondary">{team.coordinatorName}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-navy">
                      {team.membersCount}
                    </td>
                    <td className="py-3 px-4 text-xs font-medium text-forest capitalize">
                      {team.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
