import { useEffect, useState } from 'react';
import { ArrowRight, ExternalLink, Search, X } from 'lucide-react';
import { MODULE_LABELS } from '../i18n/translations.ts';
import {
  fetchPublicModules,
  fetchPublicTeams,
  getCachedModules,
  getCachedTeams,
} from '../lib/icanService.ts';
import type { Lang, ModuleItem, ModuleType, PageView, Team } from '../types/ican.ts';

interface ModulesViewProps {
  lang: Lang;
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

export function ModulesView({ lang, onNavigate }: ModulesViewProps) {
  const [filter, setFilter] = useState<'all' | ModuleType>('all');
  const [searchText, setSearchText] = useState('');
  const [levelFilter, setLevelFilter] = useState<'all' | Team['level']>('all');
  const [selectedModule, setSelectedModule] = useState<ModuleItem | null>(null);

  // Instant cached render — refreshes silently in background
  const [modules, setModules] = useState<ModuleItem[]>(() => getCachedModules());
  const [teams, setTeams] = useState<Team[]>(() => getCachedTeams());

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
                        {item.status}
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

                <div className="space-y-2.5">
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

                  {onNavigate && (
                    <button
                      type="button"
                      onClick={() =>
                        onNavigate(selectedModule.moduleType === 'help' ? 'cabinet' : 'apply')
                      }
                      className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-medium text-white bg-forest rounded-lg hover:bg-forest-hover"
                    >
                      <span>
                        {selectedModule.moduleType === 'help'
                          ? lang === 'uz'
                            ? 'Murojaat yuborish (My ICAN)'
                            : lang === 'ru'
                              ? 'Отправить обращение (My ICAN)'
                              : 'Open support (My ICAN)'
                          : lang === 'uz'
                            ? 'Ishtirok etish'
                            : lang === 'ru'
                              ? 'Участвовать'
                              : 'Join now'}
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
