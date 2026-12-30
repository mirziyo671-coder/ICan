import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Minus, ShieldAlert } from 'lucide-react';
import { ROLE_DEFINITIONS, SCOPE_LABELS } from '../data/roleDefinitions.ts';
import { COPY, EDU_LABELS, INTEREST_LABELS, ROLE_LABELS, TIER_LABELS } from '../i18n/translations.ts';
import { submitMembershipApplication } from '../lib/icanService.ts';
import { checkRateLimit, markRateLimit } from '../lib/rateLimit.ts';
import {
  calculateIsMinor,
  COUNTRIES,
  EDUCATION_STAGES,
  INTEREST_OPTIONS,
  LANGUAGE_OPTIONS,
  UZ_REGIONS,
  type Lang,
  type MembershipTier,
  type PageView,
  type RoleCode,
} from '../types/ican.ts';

interface ApplyViewProps {
  lang: Lang;
  user: User | null;
  initialTier?: MembershipTier;
  onSignIn: () => Promise<void>;
  onNavigate: (view: PageView) => void;
}

const REQUESTABLE_TIERS: MembershipTier[] = [
  'official_member',
  'volunteer',
  'youth_leader',
  'expert',
  'partner',
  'participant',
];

export function ApplyView({ lang, user, initialTier, onSignIn, onNavigate }: ApplyViewProps) {
  const t = COPY[lang];
  const [step, setStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const nameParts = (user?.displayName || '').trim().split(/\s+/).filter(Boolean);
  const [firstName, setFirstName] = useState(nameParts[0] || '');
  const [lastName, setLastName] = useState(nameParts.slice(1).join(' ') || '');
  const [middleName, setMiddleName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [phone, setPhone] = useState('+998 ');
  const [guardianName, setGuardianName] = useState('');
  const [guardianPhone, setGuardianPhone] = useState('+998 ');
  const [guardianRelation, setGuardianRelation] = useState('Ota-ona');
  const [guardianConsent, setGuardianConsent] = useState(false);

  const [countryCode, setCountryCode] = useState('UZ');
  const [region, setRegion] = useState('Toshkent shahri');
  const [district, setDistrict] = useState(UZ_REGIONS['Toshkent shahri'][0]);
  const [institution, setInstitution] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [educationStage, setEducationStage] = useState<string>('bachelor');
  const [requestedTier, setRequestedTier] = useState<MembershipTier>(initialTier || 'official_member');

  const [interests, setInterests] = useState<string[]>([]);
  const [languages, setLanguages] = useState<string[]>([]);
  const [joinGoal, setJoinGoal] = useState('');
  const [dataConsent, setDataConsent] = useState(false);

  useEffect(() => {
    if (initialTier) setRequestedTier(initialTier);
  }, [initialTier]);

  const isMinor = calculateIsMinor(birthDate);
  const availableDistricts = UZ_REGIONS[region] || [];

  function toggleItem(list: string[], setList: (v: string[]) => void, item: string) {
    if (list.includes(item)) {
      setList(list.filter((i) => i !== item));
    } else if (list.length < 10) {
      setList([...list, item]);
    }
  }

  function validateCurrentStep(): boolean {
    setErrorMsg('');
    if (step === 0) {
      if (!firstName.trim() || !lastName.trim() || !birthDate || phone.trim().length < 7) {
        setErrorMsg(
          lang === 'uz'
            ? 'Iltimos, ism, familiya, tug‘ilgan sana va telefon raqamni to‘liq kiriting.'
            : lang === 'ru'
              ? 'Пожалуйста, заполните имя, фамилию, дату рождения и телефон.'
              : 'Please complete first name, last name, birth date, and phone number.',
        );
        return false;
      }
      if (isMinor && (!guardianConsent || guardianName.trim().length < 3 || guardianPhone.trim().length < 7)) {
        setErrorMsg(
          lang === 'uz'
            ? 'Voyaga yetmaganlar uchun ota-ona/vasiy ismi, telefon raqami va roziligi majburiy.'
            : lang === 'ru'
              ? 'Для несовершеннолетних обязательны ФИО, телефон и согласие родителя/опекуна.'
              : 'Guardian name, phone number, and consent are required for applicants under 18.',
        );
        return false;
      }
    }
    if (step === 1) {
      if (!region.trim() || !district.trim() || !institution.trim()) {
        setErrorMsg(
          lang === 'uz'
            ? 'Hudud, tuman va o‘qish/ish joyingizni kiriting.'
            : lang === 'ru'
              ? 'Укажите регион, район и место учёбы или работы.'
              : 'Please enter region, district, and institution.',
        );
        return false;
      }
    }
    if (step === 2) {
      if (joinGoal.trim().length < 10) {
        setErrorMsg(
          lang === 'uz'
            ? 'Qo‘shilish maqsadingizni qisqacha bayon eting (kamida 10 belgi).'
            : lang === 'ru'
              ? 'Кратко опишите вашу цель вступления (не менее 10 символов).'
              : 'Please briefly describe your goal for joining (at least 10 characters).',
        );
        return false;
      }
    }
    if (step === 3 && !dataConsent) {
      setErrorMsg(
        lang === 'uz'
          ? 'Davom etish uchun shaxsiy ma’lumotlarni qayta ishlashga rozilik bering.'
          : lang === 'ru'
            ? 'Подтвердите согласие на обработку персональных данных.'
            : 'Please agree to personal data processing before submitting.',
      );
      return false;
    }
    return true;
  }

  async function handleSubmit() {
    if (!user || !validateCurrentStep()) return;
    const rl = checkRateLimit('apply_submit', 30_000);
    if (!rl.allowed) {
      setErrorMsg(
        lang === 'uz'
          ? `Iltimos, qayta yuborishdan oldin ${rl.waitSeconds} soniya kuting.`
          : `Please wait ${rl.waitSeconds}s before submitting again.`,
      );
      return;
    }
    setSubmitting(true);
    setErrorMsg('');
    try {
      await submitMembershipApplication({
        user,
        firstName,
        lastName,
        middleName,
        phone,
        birthDate,
        guardianConsent,
        guardianName,
        guardianPhone,
        guardianRelation,
        countryCode,
        region,
        district,
        institution,
        specialty: specialty.trim(),
        educationStage,
        interests,
        languages,
        joinGoal,
        requestedTier,
        preferredLang: lang,
      });
      markRateLimit('apply_submit');
      setSubmitted(true);
    } catch (err) {
      console.error(err);
      setErrorMsg(
        lang === 'uz'
          ? 'Ariza yuborishda xatolik yuz berdi. Qayta urinib ko‘ring.'
          : lang === 'ru'
            ? 'Ошибка при отправке заявки. Попробуйте снова.'
            : 'Could not submit application. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (!user) {
    return (
      <div className="max-w-[560px] mx-auto px-6 py-20">
        <div className="bg-surface border border-line rounded-xl p-8 text-center space-y-5">
          <h1 className="text-2xl font-semibold text-navy">{t.apply.signInRequiredTitle}</h1>
          <p className="text-sm text-ink-secondary leading-relaxed">
            {t.apply.signInRequiredDesc}
          </p>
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

  if (submitted) {
    return (
      <div className="max-w-[600px] mx-auto px-6 py-20">
        <div className="bg-surface border border-line rounded-xl p-10 text-center space-y-5">
          <CheckCircle2 className="w-10 h-10 text-forest mx-auto" />
          <h1 className="text-2xl font-semibold text-navy">{t.apply.successTitle}</h1>
          <p className="text-sm text-ink-secondary leading-relaxed">{t.apply.successDesc}</p>
          <button
            type="button"
            onClick={() => onNavigate('cabinet')}
            className="px-6 py-2.5 text-sm font-medium text-white bg-navy rounded-lg hover:bg-navy-hover transition-colors"
          >
            {t.apply.goCabinet}
          </button>
        </div>
      </div>
    );
  }

  const selectedRoleDef = ROLE_DEFINITIONS[requestedTier as RoleCode] || ROLE_DEFINITIONS.official_member;

  return (
    <div className="max-w-[1160px] mx-auto px-6 py-12 space-y-8">
      <div className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight text-navy">{t.apply.title}</h1>
        <p className="text-sm text-ink-secondary">{t.apply.subtitle}</p>
      </div>

      {/* Step progress rail */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-b border-line pb-5">
        {t.apply.steps.map((label, idx) => (
          <div key={label} className="space-y-1.5">
            <div
              className={`h-1 rounded-full ${
                idx <= step ? 'bg-forest' : 'bg-line'
              }`}
            />
            <p
              className={`text-xs ${
                idx === step ? 'font-semibold text-navy' : 'text-ink-muted'
              }`}
            >
              <span className="font-mono tabular-nums mr-1">0{idx + 1}.</span>
              {label}
            </p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-8 items-start">
        <div className="bg-surface border border-line rounded-xl p-6 sm:p-8 space-y-6">
        {step === 0 && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="space-y-1.5 block">
                <span className="text-xs font-medium text-ink-secondary">{t.apply.lastName} *</span>
                <input
                  type="text"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-canvas border border-line-strong rounded-lg focus:outline-none focus:border-navy"
                />
              </label>
              <label className="space-y-1.5 block">
                <span className="text-xs font-medium text-ink-secondary">{t.apply.firstName} *</span>
                <input
                  type="text"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-canvas border border-line-strong rounded-lg focus:outline-none focus:border-navy"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="space-y-1.5 block">
                <span className="text-xs font-medium text-ink-secondary">{t.apply.middleName}</span>
                <input
                  type="text"
                  value={middleName}
                  onChange={(e) => setMiddleName(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-canvas border border-line-strong rounded-lg focus:outline-none focus:border-navy"
                />
              </label>
              <label className="space-y-1.5 block">
                <span className="text-xs font-medium text-ink-secondary">{t.apply.birthDate} *</span>
                <input
                  type="date"
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-canvas border border-line-strong rounded-lg focus:outline-none focus:border-navy"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="space-y-1.5 block">
                <span className="text-xs font-medium text-ink-secondary">{t.apply.phone} *</span>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-canvas border border-line-strong rounded-lg focus:outline-none focus:border-navy"
                />
              </label>
              <label className="space-y-1.5 block">
                <span className="text-xs font-medium text-ink-secondary">{t.apply.email}</span>
                <input
                  type="email"
                  value={user.email || ''}
                  disabled
                  className="w-full px-3.5 py-2 text-sm bg-surface-muted border border-line rounded-lg text-ink-muted"
                />
              </label>
            </div>

            <p className="text-xs text-ink-muted bg-surface-muted border border-line rounded-lg px-3.5 py-2.5">
              {lang === 'uz'
                ? 'Dastlabki ro‘yxatdan o‘tish uchun pasport yoki davlat ID-kartasi ma’lumotlari talab qilinmaydi.'
                : lang === 'ru'
                  ? 'Для первичной регистрации паспорт или государственное удостоверение личности не требуются.'
                  : 'Passport or government-issued ID details are not required for initial registration.'}
            </p>

            {isMinor && (
              <div className="p-4 rounded-lg bg-amber-soft border border-amber/25 space-y-3">
                <div className="flex items-start gap-2.5 text-xs text-amber">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{t.apply.minorWarning}</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1.5 block sm:col-span-2">
                    <span className="text-xs font-medium text-ink">{t.apply.guardianName} *</span>
                    <input
                      type="text"
                      value={guardianName}
                      onChange={(e) => setGuardianName(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm bg-white border border-line-strong rounded-lg focus:outline-none focus:border-navy"
                    />
                  </label>
                  <label className="space-y-1.5 block">
                    <span className="text-xs font-medium text-ink">
                      {lang === 'uz'
                        ? 'Vasiy telefon raqami *'
                        : lang === 'ru'
                          ? 'Телефон опекуна *'
                          : 'Guardian phone *'}
                    </span>
                    <input
                      type="tel"
                      value={guardianPhone}
                      onChange={(e) => setGuardianPhone(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-white border border-line-strong rounded-lg focus:outline-none focus:border-navy"
                    />
                  </label>
                  <label className="space-y-1.5 block">
                    <span className="text-xs font-medium text-ink">
                      {lang === 'uz'
                        ? 'Qarindoshlik turi'
                        : lang === 'ru'
                          ? 'Кем приходится'
                          : 'Relationship'}
                    </span>
                    <select
                      value={guardianRelation}
                      onChange={(e) => setGuardianRelation(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-line-strong rounded-lg focus:outline-none focus:border-navy"
                    >
                      <option value="Ota-ona">
                        {lang === 'uz' ? 'Ota / Ona' : lang === 'ru' ? 'Родитель' : 'Parent'}
                      </option>
                      <option value="Vasiy">
                        {lang === 'uz' ? 'Qonuniy vasiy' : lang === 'ru' ? 'Опекун' : 'Legal guardian'}
                      </option>
                    </select>
                  </label>
                </div>
                <label className="flex items-start gap-2.5 text-xs text-ink cursor-pointer">
                  <input
                    type="checkbox"
                    checked={guardianConsent}
                    onChange={(e) => setGuardianConsent(e.target.checked)}
                    className="mt-0.5 rounded border-line-strong accent-forest"
                  />
                  <span>{t.apply.guardianConsent}</span>
                </label>
              </div>
            )}
          </div>
        )}

        {step === 1 && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <label className="space-y-1.5 block">
                <span className="text-xs font-medium text-ink-secondary">{t.apply.country}</span>
                <select
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-canvas border border-line-strong rounded-lg focus:outline-none focus:border-navy"
                >
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label} ({c.code})
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5 block">
                <span className="text-xs font-medium text-ink-secondary">{t.apply.region} *</span>
                {countryCode === 'UZ' ? (
                  <select
                    value={region}
                    onChange={(e) => {
                      const next = e.target.value;
                      setRegion(next);
                      setDistrict(UZ_REGIONS[next]?.[0] || '');
                    }}
                    className="w-full px-3 py-2 text-sm bg-canvas border border-line-strong rounded-lg focus:outline-none focus:border-navy"
                  >
                    {Object.keys(UZ_REGIONS).map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={region}
                    onChange={(e) => setRegion(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-canvas border border-line-strong rounded-lg focus:outline-none focus:border-navy"
                  />
                )}
              </label>

              <label className="space-y-1.5 block">
                <span className="text-xs font-medium text-ink-secondary">{t.apply.district} *</span>
                {countryCode === 'UZ' && availableDistricts.length > 0 ? (
                  <select
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-canvas border border-line-strong rounded-lg focus:outline-none focus:border-navy"
                  >
                    {availableDistricts.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-canvas border border-line-strong rounded-lg focus:outline-none focus:border-navy"
                  />
                )}
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="space-y-1.5 block">
                <span className="text-xs font-medium text-ink-secondary">{t.apply.institution} *</span>
                <input
                  type="text"
                  value={institution}
                  onChange={(e) => setInstitution(e.target.value)}
                  placeholder={lang === 'uz' ? 'Masalan: Toshkent davlat universiteti' : 'e.g., National University of Uzbekistan'}
                  className="w-full px-3.5 py-2 text-sm bg-canvas border border-line-strong rounded-lg focus:outline-none focus:border-navy"
                />
              </label>
              <label className="space-y-1.5 block">
                <span className="text-xs font-medium text-ink-secondary">
                  {lang === 'uz'
                    ? 'Mutaxassislik / yo‘nalish'
                    : lang === 'ru'
                      ? 'Специальность / направление'
                      : 'Specialty / major'}
                </span>
                <input
                  type="text"
                  value={specialty}
                  onChange={(e) => setSpecialty(e.target.value)}
                  placeholder={
                    lang === 'uz'
                      ? 'Masalan: Ekologiya, huquq, IT'
                      : lang === 'ru'
                        ? 'Например: экология, право, IT'
                        : 'e.g., Ecology, Law, Computer Science'
                  }
                  className="w-full px-3.5 py-2 text-sm bg-canvas border border-line-strong rounded-lg focus:outline-none focus:border-navy"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="space-y-1.5 block">
                <span className="text-xs font-medium text-ink-secondary">{t.apply.educationStage}</span>
                <select
                  value={educationStage}
                  onChange={(e) => setEducationStage(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-canvas border border-line-strong rounded-lg focus:outline-none focus:border-navy"
                >
                  {EDUCATION_STAGES.map((stage) => (
                    <option key={stage} value={stage}>
                      {EDU_LABELS[lang][stage]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1.5 block">
                <span className="text-xs font-medium text-ink-secondary">{t.apply.requestedTier}</span>
                <select
                  value={requestedTier}
                  onChange={(e) => setRequestedTier(e.target.value as MembershipTier)}
                  className="w-full px-3 py-2 text-sm bg-canvas border border-line-strong rounded-lg focus:outline-none focus:border-navy"
                >
                  {REQUESTABLE_TIERS.map((tier) => (
                    <option key={tier} value={tier}>
                      {TIER_LABELS[lang][tier]}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-6">
            <div className="space-y-2.5">
              <p className="text-xs font-medium text-ink-secondary">{t.apply.interests}</p>
              <div className="flex flex-wrap gap-2">
                {INTEREST_OPTIONS.map((opt) => {
                  const selected = interests.includes(opt);
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => toggleItem(interests, setInterests, opt)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                        selected
                          ? 'bg-forest text-white border-forest'
                          : 'bg-canvas text-ink-secondary border-line-strong hover:border-forest'
                      }`}
                    >
                      {INTEREST_LABELS[lang][opt]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-medium text-ink-secondary">{t.apply.languages}</p>
              <div className="flex flex-wrap gap-2">
                {LANGUAGE_OPTIONS.map((opt) => {
                  const selected = languages.includes(opt);
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => toggleItem(languages, setLanguages, opt)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                        selected
                          ? 'bg-navy text-white border-navy'
                          : 'bg-canvas text-ink-secondary border-line-strong hover:border-navy'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="space-y-1.5 block">
              <span className="text-xs font-medium text-ink-secondary">{t.apply.joinGoal} *</span>
              <textarea
                rows={4}
                value={joinGoal}
                onChange={(e) => setJoinGoal(e.target.value)}
                maxLength={1000}
                className="w-full px-3.5 py-2.5 text-sm bg-canvas border border-line-strong rounded-lg focus:outline-none focus:border-navy"
              />
            </label>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-5">
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm pb-5 border-b border-line">
              <div>
                <dt className="text-xs text-ink-muted">{t.verify.fields.name}</dt>
                <dd className="font-medium text-ink mt-0.5">
                  {[lastName, firstName, middleName].filter(Boolean).join(' ')}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">{t.apply.phone}</dt>
                <dd className="font-mono text-xs tabular-nums text-ink mt-0.5">{phone}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">{t.apply.region}</dt>
                <dd className="text-ink mt-0.5">{region} · {district}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">{t.apply.requestedTier}</dt>
                <dd className="font-medium text-forest mt-0.5">{TIER_LABELS[lang][requestedTier]}</dd>
              </div>
              <div className={specialty.trim() ? '' : 'sm:col-span-2'}>
                <dt className="text-xs text-ink-muted">{t.apply.institution}</dt>
                <dd className="text-ink mt-0.5">{institution}</dd>
              </div>
              {specialty.trim() && (
                <div>
                  <dt className="text-xs text-ink-muted">
                    {lang === 'uz'
                      ? 'Mutaxassislik / yo‘nalish'
                      : lang === 'ru'
                        ? 'Специальность / направление'
                        : 'Specialty / major'}
                  </dt>
                  <dd className="text-ink mt-0.5">{specialty.trim()}</dd>
                </div>
              )}
            </dl>

            <label className="flex items-start gap-3 text-sm text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={dataConsent}
                onChange={(e) => setDataConsent(e.target.checked)}
                className="mt-1 rounded border-line-strong accent-forest"
              />
              <span>{t.apply.dataConsent}</span>
            </label>
          </div>
        )}

        {errorMsg && (
          <div className="p-3 rounded-lg bg-danger-soft border border-danger/25 text-xs text-danger">
            {errorMsg}
          </div>
        )}

        <div className="flex items-center justify-between pt-4 border-t border-line">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => {
              setErrorMsg('');
              setStep((s) => Math.max(0, s - 1));
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-ink-secondary border border-line-strong rounded-lg hover:bg-surface-muted disabled:opacity-40 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t.apply.prev}</span>
          </button>

          {step < 3 ? (
            <button
              type="button"
              onClick={() => {
                if (validateCurrentStep()) setStep((s) => s + 1);
              }}
              className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-medium text-white bg-navy rounded-lg hover:bg-navy-hover transition-colors"
            >
              <span>{t.apply.next}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleSubmit()}
              className="px-6 py-2 text-sm font-medium text-white bg-forest rounded-lg hover:bg-forest-hover disabled:opacity-50 transition-colors"
            >
              {submitting ? t.apply.submitting : t.apply.submit}
            </button>
          )}
        </div>
        </div>

        {/* Side-by-side Live Role & Tier Info Panel */}
        <aside className="bg-surface border border-line rounded-xl p-6 space-y-5 lg:sticky lg:top-20">
          <div className="space-y-1 border-b border-line pb-4">
            <p className="text-xs font-medium text-forest">
              {lang === 'uz'
                ? 'Tanlangan maqom haqida'
                : lang === 'ru'
                  ? 'О выбранном статусе'
                  : 'Selected membership tier'}
            </p>
            <h2 className="text-lg font-semibold text-navy">
              {ROLE_LABELS[lang][selectedRoleDef.code]}
            </h2>
            <p className="text-xs text-ink-muted">{SCOPE_LABELS[lang][selectedRoleDef.scope]}</p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {REQUESTABLE_TIERS.map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => setRequestedTier(tier)}
                className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                  requestedTier === tier
                    ? 'bg-navy text-white border-navy'
                    : 'bg-canvas text-ink-secondary border-line hover:border-navy/40'
                }`}
              >
                {TIER_LABELS[lang][tier]}
              </button>
            ))}
          </div>

          <p className="text-xs sm:text-sm text-ink-secondary leading-relaxed">
            {lang === 'uz'
              ? selectedRoleDef.descUz
              : lang === 'ru'
                ? selectedRoleDef.descRu
                : selectedRoleDef.descEn}
          </p>

          <div className="space-y-2 pt-3 border-t border-line">
            <p className="text-xs font-medium text-ink-muted">
              {lang === 'uz'
                ? 'Beriladigan imkoniyatlar'
                : lang === 'ru'
                  ? 'Доступные возможности'
                  : 'Included capabilities'}
            </p>
            <div className="space-y-1.5">
              {selectedRoleDef.perms.map((perm) => (
                <div
                  key={perm.labelUz}
                  className={`text-xs flex items-center justify-between gap-2 ${
                    perm.allowed ? 'text-forest' : 'text-ink-muted'
                  }`}
                >
                  <span>
                    {lang === 'uz' ? perm.labelUz : lang === 'ru' ? perm.labelRu : perm.labelEn}
                  </span>
                  {perm.allowed ? (
                    <Check className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <Minus className="w-3.5 h-3.5 shrink-0" />
                  )}
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
