import { useEffect, useState } from 'react';
import { ArrowRight, Search, ShieldCheck } from 'lucide-react';
import { ORDERED_ROLES, ROLE_DEFINITIONS } from '../data/roleDefinitions.ts';
import { COPY, MODULE_LABELS } from '../i18n/translations.ts';
import { fetchPublicModules, getCachedModules } from '../lib/icanService.ts';
import type { Lang, ModuleItem, PageView } from '../types/ican.ts';

interface HomeViewProps {
  lang: Lang;
  onLangChange: (lang: Lang) => void;
  onNavigate: (view: PageView, verifyCode?: string) => void;
}

const HERO_IMG = '/src/assets/images/hero_ican_coalition_1798646560783.jpg';
const SUMMIT_IMG = '/src/assets/images/community_youth_summit_1798646562008.jpg';
const FIELD_IMG = '/src/assets/images/nature_conservation_field_1798646560727.jpg';

export function HomeView({ lang, onLangChange, onNavigate }: HomeViewProps) {
  const t = COPY[lang];
  const [quickCode, setQuickCode] = useState('');
  const [modules, setModules] = useState<ModuleItem[]>(() => getCachedModules());

  useEffect(() => {
    let active = true;
    fetchPublicModules().then((items) => {
      if (active) setModules(items);
    });
    return () => {
      active = false;
    };
  }, []);

  const featured = modules.slice(0, 3);

  function handleQuickVerify(e: React.FormEvent) {
    e.preventDefault();
    const clean = quickCode.trim().toUpperCase();
    if (!clean) return;
    onNavigate('verify', clean);
  }

  return (
    <div className="space-y-20 pb-20">
      {/* Hero section */}
      <section className="max-w-[1200px] mx-auto px-6 pt-8">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-line">
          <div className="text-xs text-ink-muted flex flex-wrap items-center gap-2">
            <span className="font-medium text-navy">{t.hero.eyebrow}</span>
            <span aria-hidden="true">·</span>
            <span className="font-serif italic">{t.motto}</span>
          </div>

          <div
            className="inline-flex items-center p-1 bg-surface-muted rounded-lg border border-line"
            role="group"
            aria-label="Language"
          >
            {(['uz', 'en', 'ru'] as Lang[]).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => onLangChange(code)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  lang === code
                    ? 'bg-surface text-navy shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {code.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 pt-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between gap-8">
            <div className="space-y-6">
              <h1 className="text-[clamp(2.1rem,3.8vw,3.35rem)] leading-[1.1] font-semibold tracking-tight text-navy">
                {t.hero.title}
              </h1>
              <p className="text-base leading-relaxed text-ink-secondary max-w-xl">
                {t.hero.subtitle}
              </p>
            </div>

            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('apply')}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-white bg-forest rounded-lg hover:bg-forest-hover transition-colors whitespace-nowrap shrink-0"
                >
                  <span>{t.hero.primaryCta}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('verify')}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-navy bg-surface border border-line-strong rounded-lg hover:bg-surface-muted transition-colors whitespace-nowrap shrink-0"
                >
                  <ShieldCheck className="w-4 h-4 text-forest" />
                  <span>{t.hero.secondaryCta}</span>
                </button>
              </div>

              {/* Quick ID / Certificate verification */}
              <form
                onSubmit={handleQuickVerify}
                className="flex flex-col sm:flex-row gap-2 max-w-md pt-2"
              >
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={quickCode}
                    onChange={(e) => setQuickCode(e.target.value.toUpperCase())}
                    placeholder="ICAN-UZ-000001"
                    className="w-full pl-9 pr-3 py-2 text-xs font-mono bg-surface border border-line-strong rounded-lg focus:outline-none focus:border-navy"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium text-white bg-navy rounded-lg hover:bg-navy-hover transition-colors whitespace-nowrap shrink-0"
                >
                  {t.verify.checkBtn}
                </button>
              </form>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative h-full min-h-[300px] lg:min-h-[390px] rounded-xl overflow-hidden bg-navy">
              <img
                src={HERO_IMG}
                alt={t.fullName}
                referrerPolicy="no-referrer"
                loading="eager"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-navy/80 via-navy/20 to-transparent" />
              <div className="absolute bottom-0 inset-x-0 p-6 text-white">
                <p className="text-xs text-white/80 font-mono tabular-nums">{t.fullName}</p>
                <p className="font-serif italic text-lg text-white mt-1">“{t.motto}”</p>
              </div>
            </div>
          </div>
        </div>

        {/* Full-width 4-column institutional figures row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 mt-12 pt-8 border-t border-line">
          <div>
            <p className="font-mono text-3xl font-semibold text-navy tabular-nums">14</p>
            <p className="text-sm text-ink-muted mt-1">{t.metrics.regions}</p>
          </div>
          <div>
            <p className="font-mono text-3xl font-semibold text-navy tabular-nums">11</p>
            <p className="text-sm text-ink-muted mt-1">{t.metrics.pillars}</p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('roles')}
            className="text-left group"
          >
            <p className="font-mono text-3xl font-semibold text-navy tabular-nums group-hover:text-forest transition-colors">
              {ORDERED_ROLES.filter((code) => ROLE_DEFINITIONS[code].group === 'membership').length}
            </p>
            <p className="text-sm text-ink-muted mt-1 group-hover:text-navy transition-colors">
              {t.metrics.roles} →
            </p>
          </button>
          <div>
            <p className="font-mono text-3xl font-semibold text-navy tabular-nums">3</p>
            <p className="text-sm text-ink-muted mt-1">{t.metrics.languages}</p>
          </div>
        </div>
      </section>

      {/* Core priority pillars */}
      <section className="bg-surface border-y border-line py-16">
        <div className="max-w-[1200px] mx-auto px-6">
          <div className="max-w-2xl mb-12">
            <h2 className="text-2xl lg:text-3xl font-semibold tracking-tight text-navy">
              {t.pillars.title}
            </h2>
            <p className="text-base text-ink-secondary mt-2">{t.pillars.subtitle}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
            {[
              { num: '01.', title: t.pillars.c1Title, desc: t.pillars.c1Desc },
              { num: '02.', title: t.pillars.c2Title, desc: t.pillars.c2Desc },
              { num: '03.', title: t.pillars.c3Title, desc: t.pillars.c3Desc },
              { num: '04.', title: t.pillars.c4Title, desc: t.pillars.c4Desc },
            ].map((item) => (
              <div key={item.num} className="space-y-3 pt-4 border-t border-line-strong">
                <span className="font-mono text-xs font-semibold text-gold tabular-nums">
                  {item.num}
                </span>
                <h3 className="text-base font-semibold text-ink">{item.title}</h3>
                <p className="text-sm leading-relaxed text-ink-secondary">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How Membership Works */}
      <section className="max-w-[1200px] mx-auto px-6 space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="text-2xl font-semibold tracking-tight text-navy">
            {lang === 'uz'
              ? 'A’zolikka qo‘shilish tartibi'
              : lang === 'ru'
                ? 'Порядок вступления в коалицию'
                : 'How membership works'}
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('apply')}
            className="text-sm font-medium text-forest hover:underline inline-flex items-center gap-1.5"
          >
            <span>{t.hero.primaryCta}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              step: '01',
              title:
                lang === 'uz'
                  ? 'Onlayn ariza to‘ldiring'
                  : lang === 'ru'
                    ? 'Заполните онлайн-заявку'
                    : 'Submit online application',
              desc:
                lang === 'uz'
                  ? 'Shaxsiy ma’lumot, hudud, ta’lim bosqichi va maqsadingizni kiriting. Voyaga yetmaganlar uchun vasiy roziligi olinadi.'
                  : lang === 'ru'
                    ? 'Укажите данные, регион, учёбу и цель участия. Для несовершеннолетних требуется согласие опекуна.'
                    : 'Provide personal details, region, institution, and motivation with built-in minor safeguarding consent.',
            },
            {
              step: '02',
              title:
                lang === 'uz'
                  ? 'Koordinator tasdig‘i'
                  : lang === 'ru'
                    ? 'Проверка координатором'
                    : 'Coordinator review',
              desc:
                lang === 'uz'
                  ? 'Hududiy yoki markaziy administrator arizangizni tekshiradi va mos a’zolik maqomini belgilaydi.'
                  : lang === 'ru'
                    ? 'Региональный или центральный администратор проверяет заявку и утверждает статус членства.'
                    : 'Regional or central administrators review the application and confirm your official tier.',
            },
            {
              step: '03',
              title:
                lang === 'uz'
                  ? 'ICAN ID va QR guvohnoma'
                  : lang === 'ru'
                    ? 'ICAN ID и QR-карта'
                    : 'ICAN ID & QR credential',
              desc:
                lang === 'uz'
                  ? 'Tasdiqlangach yagona ICAN-UZ-000001 raqami, QR-kodli raqamli karta va My ICAN kabineti faollashadi.'
                  : lang === 'ru'
                    ? 'Присваивается уникальный номер ICAN-UZ-000001, выдаётся цифровая карта с QR-кодом и доступ к My ICAN.'
                    : 'Your unique ICAN-UZ-000001 ID and scannable digital card activate immediately in My ICAN.',
            },
          ].map((item) => (
            <div key={item.step} className="bg-surface border border-line rounded-xl p-6 space-y-2.5">
              <span className="font-mono text-xs font-semibold text-gold tabular-nums">
                {item.step}.
              </span>
              <h3 className="text-base font-semibold text-navy">{item.title}</h3>
              <p className="text-sm text-ink-secondary leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Featured live ecosystem programs (only rendered when real modules exist) */}
      {featured.length > 0 && (
        <section className="max-w-[1200px] mx-auto px-6 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 className="text-2xl font-semibold tracking-tight text-navy">
              {lang === 'uz'
                ? 'Faol dasturlar va tashabbuslar'
                : lang === 'ru'
                  ? 'Активные программы и инициативы'
                  : 'Active programs & initiatives'}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('modules')}
              className="text-sm font-medium text-navy hover:underline inline-flex items-center gap-1.5"
            >
              <span>{t.community.exploreModules}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {featured.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate('modules')}
                className="text-left bg-surface border border-line rounded-xl p-6 space-y-2.5 hover:border-line-strong transition-colors"
              >
                <p className="text-xs text-ink-muted">
                  <span className="font-medium text-forest">
                    {MODULE_LABELS[lang][item.moduleType]}
                  </span>
                  <span className="mx-2">·</span>
                  <span>{item.dateLabel}</span>
                </p>
                <h3 className="text-base font-semibold text-ink">
                  {lang === 'uz' ? item.titleUz : lang === 'ru' ? item.titleRu : item.titleEn}
                </h3>
                <p className="text-sm text-ink-secondary line-clamp-3">
                  {lang === 'uz' ? item.summaryUz : lang === 'ru' ? item.summaryRu : item.summaryEn}
                </p>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Editorial mission showcase */}
      <section className="max-w-[1200px] mx-auto px-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-5 space-y-6">
            <p className="text-xs font-medium text-forest">{t.community.eyebrow}</p>
            <h2 className="text-2xl lg:text-3xl font-semibold tracking-tight text-navy">
              {t.community.title}
            </h2>
            <p className="text-base leading-relaxed text-ink-secondary">{t.community.desc}</p>
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => onNavigate('roles')}
                className="inline-flex items-center gap-2 text-sm font-medium text-forest hover:text-forest-hover transition-colors"
              >
                <span>
                  {lang === 'uz'
                    ? 'A’zolik maqomlari'
                    : lang === 'ru'
                      ? 'Статусы членства'
                      : 'Explore membership tiers'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <span aria-hidden="true" className="text-line-strong">·</span>
              <button
                type="button"
                onClick={() => onNavigate('apply')}
                className="inline-flex items-center gap-2 text-sm font-medium text-navy hover:text-navy-hover transition-colors"
              >
                <span>{t.community.exploreApply}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-6">
            <figure className="space-y-2.5">
              <div className="aspect-[4/3] rounded-xl overflow-hidden bg-surface-muted border border-line">
                <img
                  src={SUMMIT_IMG}
                  alt={t.community.title}
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  className="w-full h-full object-cover"
                />
              </div>
              <figcaption className="text-xs text-ink-muted font-serif italic">
                {lang === 'uz'
                  ? 'Rasm 1 — Yoshlar yetakchilari va tadqiqotchilarning hududiy muloqot uchrashuvi'
                  : lang === 'ru'
                    ? 'Рис. 1 — Региональная встреча молодёжных лидеров и исследователей'
                    : 'Fig. 1 — Regional youth leaders and researchers policy roundtable'}
              </figcaption>
            </figure>

            <figure className="space-y-2.5">
              <div className="aspect-[4/3] rounded-xl overflow-hidden bg-surface-muted border border-line">
                <img
                  src={FIELD_IMG}
                  alt={t.community.eyebrow}
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  className="w-full h-full object-cover"
                />
              </div>
              <figcaption className="text-xs text-ink-muted font-serif italic">
                {lang === 'uz'
                  ? 'Rasm 2 — Volontyorlarning tog‘oldi hududlarida ko‘kalamzorlashtirish tashabbusi'
                  : lang === 'ru'
                    ? 'Рис. 2 — Волонтёрская кампания по озеленению предгорных территорий'
                    : 'Fig. 2 — Volunteer native reforestation field initiative'}
              </figcaption>
            </figure>
          </div>
        </div>
      </section>
    </div>
  );
}
