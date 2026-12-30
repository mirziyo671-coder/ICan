import { useState } from 'react';
import { ArrowRight, Check, Minus, Search, Shield } from 'lucide-react';
import { ORDERED_ROLES, ROLE_DEFINITIONS, SCOPE_LABELS, type RoleGroup } from '../data/roleDefinitions.ts';
import { ROLE_LABELS } from '../i18n/translations.ts';
import type { Lang, MembershipTier, RoleCode } from '../types/ican.ts';

interface RolesExplorerProps {
  lang: Lang;
  currentRoleCode?: RoleCode | null;
  currentTier?: MembershipTier | null;
  onApplyTier?: (tier: MembershipTier) => void;
  embedded?: boolean;
  showGovernance?: boolean;
}

export function RolesExplorer({
  lang,
  currentRoleCode,
  currentTier,
  onApplyTier,
  embedded = false,
  showGovernance = false,
}: RolesExplorerProps) {
  const availableRoles = showGovernance
    ? ORDERED_ROLES
    : ORDERED_ROLES.filter((code) => ROLE_DEFINITIONS[code].group === 'membership');

  const initialSelected: RoleCode =
    currentRoleCode && availableRoles.includes(currentRoleCode)
      ? currentRoleCode
      : 'official_member';

  const [selectedCode, setSelectedCode] = useState<RoleCode>(initialSelected);
  const [groupFilter, setGroupFilter] = useState<'all' | RoleGroup>(
    showGovernance ? 'all' : 'membership',
  );
  const [searchText, setSearchText] = useState('');

  const filteredRoles = availableRoles.filter((code) => {
    const def = ROLE_DEFINITIONS[code];
    if (showGovernance && groupFilter !== 'all' && def.group !== groupFilter) return false;
    if (searchText.trim()) {
      const q = searchText.toLowerCase();
      const label = ROLE_LABELS[lang][code].toLowerCase();
      const desc = (lang === 'uz' ? def.descUz : lang === 'ru' ? def.descRu : def.descEn).toLowerCase();
      return label.includes(q) || desc.includes(q);
    }
    return true;
  });

  const safeSelectedCode = availableRoles.includes(selectedCode) ? selectedCode : 'official_member';
  const activeDef = ROLE_DEFINITIONS[safeSelectedCode];
  const isCurrentUserRole =
    currentRoleCode === safeSelectedCode ||
    (Boolean(activeDef.requestableTier) && currentTier === activeDef.requestableTier);

  const groupLabels: Record<'all' | RoleGroup, string> = {
    all:
      lang === 'uz'
        ? `Barchasi (${availableRoles.length})`
        : lang === 'ru'
          ? `Все (${availableRoles.length})`
          : `All (${availableRoles.length})`,
    membership:
      lang === 'uz'
        ? 'A’zolik maqomlari'
        : lang === 'ru'
          ? 'Статусы членства'
          : 'Membership tiers',
    governance:
      lang === 'uz'
        ? 'Boshqaruv rollari'
        : lang === 'ru'
          ? 'Роли управления'
          : 'Governance roles',
  };

  return (
    <div className={embedded ? 'space-y-6' : 'max-w-[1200px] mx-auto px-6 py-12 space-y-8'}>
      {!embedded ? (
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <h1 className="text-3xl font-semibold tracking-tight text-navy">
              {showGovernance
                ? lang === 'uz'
                  ? 'Rollar va a’zolik maqomlari'
                  : lang === 'ru'
                    ? 'Роли и статусы членства'
                    : 'Roles & Membership Tiers'
                : lang === 'uz'
                  ? 'A’zolik maqomlari'
                  : lang === 'ru'
                    ? 'Статусы членства'
                    : 'Membership Tiers'}
            </h1>
            <p className="text-base text-ink-secondary">
              {lang === 'uz'
                ? 'Chap tarafdan o‘zingizga mos maqomni tanlang — uning vazifasi, olinish tartibi va imkoniyatlari darhol yonida ochiladi.'
                : lang === 'ru'
                  ? 'Выберите подходящий статус слева — описание, порядок получения и возможности сразу отобразятся рядом.'
                  : 'Select a membership tier on the left to view its purpose, how to join, and included benefits right beside it.'}
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold text-navy">
            {showGovernance
              ? lang === 'uz'
                ? 'Rollar va vakolatlar'
                : lang === 'ru'
                  ? 'Роли и полномочия'
                  : 'Roles & permissions'
              : lang === 'uz'
                ? 'A’zolik maqomlari'
                : lang === 'ru'
                  ? 'Статусы членства'
                  : 'Membership tiers'}
          </h1>
          <p className="text-sm text-ink-secondary">
            {lang === 'uz'
              ? 'Maqomni tanlang va uning barcha imkoniyatlarini yonida ko‘ring.'
              : lang === 'ru'
                ? 'Выберите статус слева, чтобы сразу увидеть его возможности.'
                : 'Select a tier to view its benefits and requirements beside the list.'}
          </p>
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        {showGovernance ? (
          <div className="inline-flex flex-wrap items-center p-1 bg-surface-muted rounded-lg border border-line">
            {(['all', 'membership', 'governance'] as const).map((grp) => (
              <button
                key={grp}
                type="button"
                onClick={() => setGroupFilter(grp)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  groupFilter === grp
                    ? 'bg-surface text-navy shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {groupLabels[grp]}
              </button>
            ))}
          </div>
        ) : (
          <div />
        )}

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder={
              lang === 'uz'
                ? 'Maqom bo‘yicha qidirish...'
                : lang === 'ru'
                  ? 'Поиск по названию...'
                  : 'Search tiers...'
            }
            className="w-full pl-9 pr-3 py-2 text-sm bg-surface border border-line-strong rounded-lg focus:outline-none focus:border-navy"
          />
        </div>
      </div>

      {/* Master-Detail Split View */}
      <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-6 items-start">
        {/* Left Role List */}
        <div className="bg-surface border border-line rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-line bg-surface-muted/60 flex items-center justify-between text-xs text-ink-muted">
            <span className="font-medium text-navy">
              {showGovernance
                ? lang === 'uz'
                  ? 'Rollar ro‘yxati'
                  : lang === 'ru'
                    ? 'Список ролей'
                    : 'Role directory'
                : lang === 'uz'
                  ? 'Maqomlar ro‘yxati'
                  : lang === 'ru'
                    ? 'Список статусов'
                    : 'Membership tiers'}
            </span>
            <span className="font-mono tabular-nums">{filteredRoles.length}</span>
          </div>

          <div className="divide-y divide-line max-h-[620px] overflow-y-auto">
            {filteredRoles.length === 0 ? (
              <p className="p-6 text-sm text-ink-muted text-center">
                {lang === 'uz' ? 'Mos maqom topilmadi.' : lang === 'ru' ? 'Ничего не найдено.' : 'No matching tiers.'}
              </p>
            ) : (
              filteredRoles.map((code) => {
                const def = ROLE_DEFINITIONS[code];
                const isSelected = safeSelectedCode === code;
                const isMine =
                  currentRoleCode === code ||
                  (Boolean(def.requestableTier) && currentTier === def.requestableTier);

                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setSelectedCode(code)}
                    className={`w-full px-4 py-3 text-left flex items-center justify-between gap-3 transition-colors ${
                      isSelected
                        ? 'bg-navy text-white'
                        : 'hover:bg-surface-muted/60 text-ink'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{ROLE_LABELS[lang][code]}</p>
                      <p
                        className={`text-[11px] mt-0.5 truncate ${
                          isSelected ? 'text-white/75' : 'text-ink-muted'
                        }`}
                      >
                        {def.group === 'membership'
                          ? groupLabels.membership
                          : groupLabels.governance}{' '}
                        · {SCOPE_LABELS[lang][def.scope]}
                      </p>
                    </div>
                    {isMine && (
                      <span
                        className={`text-[11px] font-medium shrink-0 ${
                          isSelected ? 'text-gold' : 'text-forest'
                        }`}
                      >
                        {lang === 'uz' ? 'Joriy' : lang === 'ru' ? 'Текущая' : 'Active'}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Side-by-Side Detail Panel */}
        <div className="bg-surface border border-line rounded-xl p-6 sm:p-8 space-y-6 lg:sticky lg:top-20">
          <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-line">
            <div className="space-y-1.5">
              <div className="text-xs text-ink-muted flex flex-wrap items-center gap-2">
                <span className="font-medium text-forest">
                  {activeDef.group === 'membership'
                    ? groupLabels.membership
                    : groupLabels.governance}
                </span>
                <span aria-hidden="true">·</span>
                <span>{SCOPE_LABELS[lang][activeDef.scope]}</span>
                {isCurrentUserRole && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-gold">
                      {lang === 'uz'
                        ? 'Sizning joriy rolingiz'
                        : lang === 'ru'
                          ? 'Ваша текущая роль'
                          : 'Your current role'}
                    </span>
                  </>
                )}
              </div>
              <h2 className="text-2xl font-semibold text-navy">
                {ROLE_LABELS[lang][safeSelectedCode]}
              </h2>
            </div>

            <Shield className="w-6 h-6 text-navy/40 shrink-0" />
          </div>

          <p className="text-sm sm:text-base text-ink-secondary leading-relaxed">
            {lang === 'uz'
              ? activeDef.descUz
              : lang === 'ru'
                ? activeDef.descRu
                : activeDef.descEn}
          </p>

          <div className="p-4 rounded-lg bg-canvas border border-line space-y-1.5">
            <p className="text-xs font-semibold text-navy">
              {lang === 'uz'
                ? 'Qanday beriladi / olinadi?'
                : lang === 'ru'
                  ? 'Как получить эту роль?'
                  : 'How to obtain this role'}
            </p>
            <p className="text-sm text-ink-secondary leading-relaxed">
              {lang === 'uz'
                ? activeDef.howToGetUz
                : lang === 'ru'
                  ? activeDef.howToGetRu
                  : activeDef.howToGetEn}
            </p>
          </div>

          <div className="space-y-3 pt-2 border-t border-line">
            <p className="text-xs font-semibold text-ink-muted">
              {lang === 'uz'
                ? 'Imkoniyatlar va ruxsatlar'
                : lang === 'ru'
                  ? 'Возможности и полномочия'
                  : 'Capabilities & permissions'}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {activeDef.perms.map((perm) => (
                <div
                  key={perm.labelUz}
                  className={`px-3.5 py-2.5 rounded-lg border text-xs flex items-center justify-between gap-2 ${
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
                  {perm.allowed ? (
                    <Check className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <Minus className="w-3.5 h-3.5 shrink-0" />
                  )}
                </div>
              ))}
            </div>
          </div>

          {activeDef.requestableTier && onApplyTier && (
            <div className="pt-4 border-t border-line flex flex-wrap items-center justify-between gap-4">
              <p className="text-xs text-ink-muted">
                {lang === 'uz'
                  ? 'Ushbu maqom bo‘yicha rasmiy ariza topshirishingiz mumkin.'
                  : lang === 'ru'
                    ? 'Вы можете подать официальную заявку на этот статус.'
                    : 'You can apply directly for this membership tier.'}
              </p>
              <button
                type="button"
                onClick={() => onApplyTier(activeDef.requestableTier!)}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-forest rounded-lg hover:bg-forest-hover transition-colors whitespace-nowrap shrink-0"
              >
                <span>
                  {lang === 'uz'
                    ? 'Shu maqomga ariza topshirish'
                    : lang === 'ru'
                      ? 'Подать заявку на статус'
                      : 'Apply for this tier'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
