import { useEffect, useState } from 'react';
import { Award, CheckCircle2, Search, ShieldAlert, ShieldOff } from 'lucide-react';
import { COPY, TIER_LABELS } from '../i18n/translations.ts';
import { verifyCertificatePublic, verifyIdCardPublic } from '../lib/icanService.ts';
import type { Certificate, IdCard, Lang } from '../types/ican.ts';
import { QrCodeSvg } from './QrCodeSvg.tsx';

interface VerifyViewProps {
  lang: Lang;
  initialCode?: string;
}

export function VerifyView({ lang, initialCode = '' }: VerifyViewProps) {
  const t = COPY[lang];
  const [mode, setMode] = useState<'id' | 'cert'>(
    initialCode.toUpperCase().includes('CERT') ? 'cert' : 'id',
  );
  const [queryText, setQueryText] = useState(initialCode);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [idResult, setIdResult] = useState<IdCard | null>(null);
  const [certResult, setCertResult] = useState<Certificate | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  async function runVerify(codeOverride?: string, modeOverride?: 'id' | 'cert') {
    const code = (codeOverride ?? queryText).trim().toUpperCase();
    const activeMode = modeOverride ?? mode;
    if (!code) return;
    setLoading(true);
    setSearched(true);
    setErrorMsg('');
    setIdResult(null);
    setCertResult(null);

    try {
      if (activeMode === 'id') {
        const res = await verifyIdCardPublic(code);
        setIdResult(res);
      } else {
        const res = await verifyCertificatePublic(code);
        setCertResult(res);
      }
    } catch (err) {
      console.error(err);
      setErrorMsg(t.verify.notFound);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (initialCode) {
      const targetMode = initialCode.toUpperCase().includes('CERT') ? 'cert' : 'id';
      setMode(targetMode);
      setQueryText(initialCode);
      void runVerify(initialCode, targetMode);
    }
  }, [initialCode]);

  const verifyLink = idResult
    ? `${window.location.origin}/?verify=${encodeURIComponent(idResult.icanId)}`
    : certResult
      ? `${window.location.origin}/?verify=${encodeURIComponent(certResult.certCode)}`
      : '';

  return (
    <div className="max-w-[900px] mx-auto px-6 py-12 space-y-8">
      <div className="space-y-3">
        <h1 className="text-3xl font-semibold tracking-tight text-navy">{t.verify.title}</h1>
        <p className="text-base text-ink-secondary">{t.verify.subtitle}</p>
      </div>

      <div className="bg-surface border border-line rounded-xl p-6 space-y-6">
        <div className="inline-flex items-center p-1 bg-surface-muted rounded-lg border border-line">
          <button
            type="button"
            onClick={() => {
              setMode('id');
              setSearched(false);
              setIdResult(null);
              setCertResult(null);
            }}
            className={`px-4 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              mode === 'id' ? 'bg-surface text-navy shadow-xs' : 'text-ink-muted hover:text-ink'
            }`}
          >
            {t.verify.tabId}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('cert');
              setSearched(false);
              setIdResult(null);
              setCertResult(null);
            }}
            className={`px-4 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              mode === 'cert' ? 'bg-surface text-navy shadow-xs' : 'text-ink-muted hover:text-ink'
            }`}
          >
            {t.verify.tabCert}
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runVerify();
          }}
          className="flex flex-col sm:flex-row gap-3"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value.toUpperCase())}
              placeholder={mode === 'id' ? t.verify.placeholderId : t.verify.placeholderCert}
              className="w-full pl-10 pr-4 py-2.5 font-mono text-sm bg-canvas border border-line-strong rounded-lg text-ink focus:outline-none focus:ring-2 focus:ring-navy/20 focus:border-navy"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !queryText.trim()}
            className="px-6 py-2.5 text-sm font-medium text-white bg-forest rounded-lg hover:bg-forest-hover disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            {loading ? t.verify.checking : t.verify.checkBtn}
          </button>
        </form>

        <p className="text-xs text-ink-muted">{t.verify.trySample}</p>
      </div>

      {searched && !loading && !idResult && !certResult && (
        <div className="bg-surface border border-line rounded-xl p-8 text-center space-y-2">
          <ShieldAlert className="w-7 h-7 text-amber mx-auto" />
          <p className="text-sm text-ink-secondary">{errorMsg || t.verify.notFound}</p>
        </div>
      )}

      {idResult && (
        <div className="print-only-area bg-surface border border-line rounded-xl overflow-hidden">
          <div className="px-6 py-4 bg-navy text-white flex flex-wrap items-center justify-between gap-3 border-b-2 border-gold">
            <div className="flex items-center gap-2">
              {idResult.cardStatus === 'active' ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-300" />
              ) : (
                <ShieldOff className="w-5 h-5 text-amber-300" />
              )}
              <span className="font-medium text-sm">
                {idResult.cardStatus === 'active'
                  ? t.verify.validBadge
                  : idResult.cardStatus === 'suspended'
                    ? t.verify.suspendedBadge
                    : t.verify.revokedBadge}
              </span>
            </div>
            <span className="font-mono text-sm font-semibold tabular-nums">
              {idResult.icanId}
            </span>
          </div>

          <div className="p-6 grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-6 items-center">
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4 text-sm">
              <div>
                <dt className="text-xs text-ink-muted">{t.verify.fields.name}</dt>
                <dd className="font-semibold text-ink mt-0.5">{idResult.displayName}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">{t.verify.fields.id}</dt>
                <dd className="font-mono font-semibold text-navy tabular-nums mt-0.5">
                  {idResult.icanId}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">{t.verify.fields.tier}</dt>
                <dd className="font-medium text-forest mt-0.5">
                  {TIER_LABELS[lang][idResult.statusTier] || idResult.statusTier}
                  {idResult.extraTiers &&
                    idResult.extraTiers.filter((tier) => tier !== idResult.statusTier).length > 0 && (
                      <span className="block text-xs font-normal text-ink-secondary mt-0.5">
                        {idResult.extraTiers
                          .filter((tier) => tier !== idResult.statusTier)
                          .map((tier) => TIER_LABELS[lang][tier] || tier)
                          .join(' · ')}
                      </span>
                    )}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">{t.verify.fields.region}</dt>
                <dd className="text-ink mt-0.5">{idResult.region}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">{t.verify.fields.issued}</dt>
                <dd className="font-mono text-xs text-ink-secondary tabular-nums mt-0.5">
                  {idResult.issuedAt}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-ink-muted">{t.verify.fields.expires}</dt>
                <dd className="font-mono text-xs text-ink-secondary tabular-nums mt-0.5">
                  {idResult.expiresAt}
                </dd>
              </div>
            </dl>

            <div className="flex flex-col items-center gap-2 sm:border-l sm:border-line sm:pl-6">
              <div className="p-2 border border-line rounded-lg bg-white">
                <QrCodeSvg value={verifyLink} size={104} />
              </div>
              <span className="text-[11px] font-mono text-ink-muted">QR VERIFIED</span>
            </div>
          </div>

          {idResult.isMinor && (
            <div className="px-6 py-3 bg-surface-muted border-t border-line text-xs text-ink-secondary">
              {t.verify.minorNotice}
            </div>
          )}

          <div className="px-6 py-3 bg-canvas border-t border-line text-[11px] text-ink-muted">
            {lang === 'uz'
              ? 'ICAN ID-karta ICAN ichki identifikatsiya vositasi hisoblanadi va davlat tomonidan beriladigan shaxsni tasdiqlovchi hujjat o‘rnini bosmaydi.'
              : lang === 'ru'
                ? 'ICAN ID-карта является внутренним средством идентификации ICAN и не заменяет государственный документ, удостоверяющий личность.'
                : 'This ICAN ID card is an internal coalition credential and does not replace any government-issued identity document.'}
          </div>
        </div>
      )}

      {certResult && (
        <div className="print-only-area bg-surface border border-line rounded-xl overflow-hidden">
          <div className="px-6 py-4 bg-forest text-white flex flex-wrap items-center justify-between gap-3 border-b-2 border-gold">
            <div className="flex items-center gap-2">
              <Award className="w-5 h-5 text-gold" />
              <span className="font-medium text-sm">
                {certResult.status === 'active' ? t.verify.validBadge : t.verify.revokedBadge}
              </span>
            </div>
            <span className="font-mono text-sm font-semibold tabular-nums">
              {certResult.certCode}
            </span>
          </div>

          <div className="p-6 grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-6 items-center">
            <div className="space-y-4">
              <div>
                <p className="text-xs text-ink-muted">{certResult.category}</p>
                <h2 className="font-serif text-2xl font-semibold text-navy mt-1">
                  {lang === 'uz'
                    ? certResult.titleUz
                    : lang === 'ru'
                      ? certResult.titleRu
                      : certResult.titleEn}
                </h2>
              </div>
              <dl className="grid grid-cols-2 gap-4 text-sm pt-3 border-t border-line">
                <div>
                  <dt className="text-xs text-ink-muted">{t.verify.fields.name}</dt>
                  <dd className="font-semibold text-ink mt-0.5">{certResult.recipientName}</dd>
                </div>
                <div>
                  <dt className="text-xs text-ink-muted">{t.verify.fields.issuer}</dt>
                  <dd className="text-ink mt-0.5">{certResult.issuerName}</dd>
                </div>
                <div>
                  <dt className="text-xs text-ink-muted">{t.verify.fields.issued}</dt>
                  <dd className="font-mono text-xs text-ink-secondary tabular-nums mt-0.5">
                    {certResult.issuedAt}
                  </dd>
                </div>
                {certResult.icanId && (
                  <div>
                    <dt className="text-xs text-ink-muted">{t.verify.fields.id}</dt>
                    <dd className="font-mono text-xs text-navy tabular-nums mt-0.5">
                      {certResult.icanId}
                    </dd>
                  </div>
                )}
              </dl>
            </div>
            <div className="flex flex-col items-center gap-2 sm:border-l sm:border-line sm:pl-6">
              <div className="p-2 border border-line rounded-lg bg-white">
                <QrCodeSvg value={verifyLink} size={104} />
              </div>
              <span className="text-[10px] font-mono text-ink-muted tabular-nums">
                {certResult.certCode}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
