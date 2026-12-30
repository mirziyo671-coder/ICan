import { ShieldCheck } from 'lucide-react';
import { TIER_LABELS } from '../i18n/translations.ts';
import type { IdCard, Lang } from '../types/ican.ts';
import { QrCodeSvg } from './QrCodeSvg.tsx';

interface DigitalIdCardProps {
  card: IdCard;
  lang: Lang;
  avatarUrl?: string;
}

export function DigitalIdCard({ card, lang, avatarUrl }: DigitalIdCardProps) {
  const verifyUrl = `${window.location.origin}/?verify=${encodeURIComponent(card.icanId)}`;
  const statusLabel =
    card.cardStatus === 'active'
      ? lang === 'uz'
        ? 'Faol'
        : lang === 'ru'
          ? 'Активна'
          : 'Active'
      : card.cardStatus === 'suspended'
        ? lang === 'uz'
          ? 'To‘xtatilgan'
          : lang === 'ru'
            ? 'Приостановлена'
            : 'Suspended'
        : lang === 'uz'
          ? 'Bekor qilingan'
          : lang === 'ru'
            ? 'Аннулирована'
            : 'Revoked';

  return (
    <div className="print-only-area w-full max-w-[560px] bg-white border border-line rounded-xl overflow-hidden shadow-sm">
      <div className="bg-navy text-white px-6 py-4 flex items-center justify-between gap-4 border-b-2 border-gold">
        <div>
          <p className="font-sans text-base font-semibold tracking-tight leading-none">
            ICAN GLOBAL
          </p>
          <p className="text-[11px] text-white/75 mt-1">
            International Coalition for Advancement of Nature and Humanity
          </p>
        </div>
        <div className="flex items-center gap-1.5 text-xs font-medium text-white/90 shrink-0">
          <ShieldCheck className="w-4 h-4 text-gold" />
          <span>{statusLabel}</span>
        </div>
      </div>

      <div className="p-6 grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-6 items-center">
        <div className="space-y-4">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-lg overflow-hidden bg-surface-muted border border-line shrink-0">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={card.displayName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-forest-soft text-forest font-serif text-xl font-semibold">
                  {card.displayName.charAt(0).toUpperCase()}
                </div>
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs text-ink-muted">
                {lang === 'uz' ? 'Rasmiy guvohnoma' : lang === 'ru' ? 'Официальное удостоверение' : 'Official credential'}
              </p>
              <h3 className="text-lg font-semibold text-ink truncate">
                {card.displayName}
              </h3>
              <p className="text-sm font-medium text-forest mt-0.5">
                {TIER_LABELS[lang][card.statusTier] || card.statusTier}
              </p>
              {card.extraTiers && card.extraTiers.length > 0 && (
                <p className="text-[11px] text-ink-secondary mt-0.5">
                  {card.extraTiers
                    .filter((tier) => tier !== card.statusTier)
                    .map((tier) => TIER_LABELS[lang][tier] || tier)
                    .join(' · ')}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-x-6 gap-y-3 pt-3 border-t border-line text-sm">
            <div>
              <p className="text-[11px] text-ink-muted">ICAN ID</p>
              <p className="font-mono font-semibold text-navy tabular-nums mt-0.5">
                {card.icanId}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-ink-muted">
                {lang === 'uz' ? 'Hudud' : lang === 'ru' ? 'Регион' : 'Region'}
              </p>
              <p className="text-ink font-medium mt-0.5 truncate">{card.region}</p>
            </div>
            <div>
              <p className="text-[11px] text-ink-muted">
                {lang === 'uz' ? 'Berilgan sana' : lang === 'ru' ? 'Дата выдачи' : 'Issued'}
              </p>
              <p className="font-mono text-xs text-ink-secondary tabular-nums mt-0.5">
                {card.issuedAt}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-ink-muted">
                {lang === 'uz' ? 'Amal qilish muddati' : lang === 'ru' ? 'Действует до' : 'Valid until'}
              </p>
              <p className="font-mono text-xs text-ink-secondary tabular-nums mt-0.5">
                {card.expiresAt}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-col items-center justify-center sm:border-l sm:border-line sm:pl-6 gap-2">
          <div className="p-2 bg-white border border-line rounded-lg">
            <QrCodeSvg value={verifyUrl} size={104} />
          </div>
          <span className="font-mono text-[10px] text-ink-muted tabular-nums">
            {card.icanId}
          </span>
        </div>
      </div>

      <div className="px-6 py-2.5 bg-surface-muted border-t border-line space-y-1.5 text-[11px] text-ink-muted">
        <div className="flex items-center justify-between gap-4">
          <span className="font-serif italic">
            {lang === 'uz'
              ? 'Ildizimiz — qadriyat, maqsadimiz — taraqqiyot.'
              : lang === 'ru'
                ? 'Наши корни — ценности, наша цель — развитие.'
                : 'Rooted in values, driven by progress.'}
          </span>
          <span className="font-mono tabular-nums shrink-0">{card.countryCode}</span>
        </div>
        <p className="text-[10px] leading-snug text-ink-muted/90 border-t border-line/70 pt-1.5">
          {lang === 'uz'
            ? 'ICAN ID-karta ICAN ichki identifikatsiya vositasi hisoblanadi va davlat tomonidan beriladigan shaxsni tasdiqlovchi hujjat o‘rnini bosmaydi.'
            : lang === 'ru'
              ? 'ICAN ID-карта является внутренним средством идентификации ICAN и не заменяет государственный документ, удостоверяющий личность.'
              : 'This ICAN ID card is an internal coalition credential and does not replace any government-issued identity document.'}
        </p>
      </div>
    </div>
  );
}
