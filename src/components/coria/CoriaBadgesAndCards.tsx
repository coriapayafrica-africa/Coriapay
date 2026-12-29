import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  FileSearch,
  HelpCircle,
  Info,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type {
  CoriaConfidenceLabel,
  CoriaProofAnalysisResult,
  ProofVerdict,
} from '../../types/coria';

const CONFIDENCE_META: Record<
  CoriaConfidenceLabel,
  { label: string; className: string; icon: React.ReactNode }
> = {
  VERIFIE: {
    label: 'Donnée vérifiée',
    className:
      'bg-[#ECF6F0] text-[#123D2B] border-[#B8D9C6] dark:bg-[#143023] dark:text-[#7FE0A8] dark:border-[#245A40]',
    icon: <ShieldCheck className="w-3 h-3" />,
  },
  DECLARE: {
    label: 'Information déclarée',
    className:
      'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800/70 dark:text-slate-200 dark:border-slate-700',
    icon: <Info className="w-3 h-3" />,
  },
  ANALYSE_AUTO: {
    label: 'Analyse automatique',
    className:
      'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/50 dark:text-sky-200 dark:border-sky-800',
    icon: <Sparkles className="w-3 h-3" />,
  },
  HYPOTHESE: {
    label: 'Hypothèse à vérifier',
    className:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-800',
    icon: <HelpCircle className="w-3 h-3" />,
  },
  RECOMMANDATION: {
    label: 'Recommandation CORIA',
    className:
      'bg-emerald-50 text-[#16834B] border-emerald-200 dark:bg-[#132E22] dark:text-[#6EE7A6] dark:border-[#224F3A]',
    icon: <Sparkles className="w-3 h-3" />,
  },
  EN_ATTENTE_AUTORISATION: {
    label: 'En attente de validation',
    className:
      'bg-orange-50 text-[#B85E08] border-orange-200 dark:bg-orange-950/40 dark:text-orange-200 dark:border-orange-800',
    icon: <AlertTriangle className="w-3 h-3" />,
  },
  EXECUTE: {
    label: 'Exécuté',
    className:
      'bg-[#16834B] text-white border-[#16834B]',
    icon: <CheckCircle2 className="w-3 h-3" />,
  },
};

export function CoriaConfidenceBadge({ label }: { label: CoriaConfidenceLabel }) {
  const meta = CONFIDENCE_META[label] || CONFIDENCE_META.RECOMMANDATION;
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold tracking-tight ${meta.className}`}
    >
      {meta.icon}
      <span>{meta.label}</span>
    </span>
  );
}

const VERDICT_META: Record<
  ProofVerdict,
  { border: string; bg: string; text: string; icon: React.ReactNode }
> = {
  COHERENT: {
    border: 'border-emerald-300 dark:border-emerald-700',
    bg: 'bg-emerald-50/80 dark:bg-emerald-950/35',
    text: 'text-[#123D2B] dark:text-emerald-200',
    icon: <CheckCircle2 className="w-4 h-4 text-[#16834B]" />,
  },
  PARTIELLEMENT_COHERENT: {
    border: 'border-amber-300 dark:border-amber-700',
    bg: 'bg-amber-50/80 dark:bg-amber-950/35',
    text: 'text-amber-900 dark:text-amber-200',
    icon: <AlertTriangle className="w-4 h-4 text-amber-600" />,
  },
  INCOHERENT: {
    border: 'border-rose-300 dark:border-rose-700',
    bg: 'bg-rose-50/80 dark:bg-rose-950/35',
    text: 'text-rose-900 dark:text-rose-200',
    icon: <XCircle className="w-4 h-4 text-rose-600" />,
  },
  INSUFFISANT: {
    border: 'border-slate-300 dark:border-slate-600',
    bg: 'bg-slate-50 dark:bg-slate-900/50',
    text: 'text-slate-800 dark:text-slate-200',
    icon: <Eye className="w-4 h-4 text-slate-500" />,
  },
  VERIFICATION_HUMAINE_NECESSAIRE: {
    border: 'border-orange-300 dark:border-orange-700',
    bg: 'bg-orange-50/80 dark:bg-orange-950/35',
    text: 'text-orange-900 dark:text-orange-200',
    icon: <ShieldAlert className="w-4 h-4 text-[#F28C28]" />,
  },
};

export function CoriaProofCard({ analysis }: { analysis: CoriaProofAnalysisResult }) {
  const vm = VERDICT_META[analysis.verdict] || VERDICT_META.VERIFICATION_HUMAINE_NECESSAIRE;
  const ex = analysis.extraction;

  return (
    <div className={`mt-2.5 rounded-xl border ${vm.border} ${vm.bg} p-3 text-[11px] space-y-2.5`}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-1.5 font-bold">
          {vm.icon}
          <span className={vm.text}>{analysis.verdictLabel}</span>
        </div>
        <span className="inline-flex items-center gap-1 text-[10px] text-[#607368] dark:text-[#9CB3A6] truncate max-w-[140px]">
          <FileSearch className="w-3 h-3 shrink-0" />
          <span className="truncate">{analysis.fileName}</span>
        </span>
      </div>

      <p className="text-[#202B25] dark:text-[#E4ECE7] leading-relaxed">{analysis.explanation}</p>

      {/* Extracted visible fields */}
      <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 bg-white/80 dark:bg-[#0D1A14]/70 rounded-lg p-2.5 border border-black/5 dark:border-white/5">
        <div>
          <span className="text-[10px] text-[#607368] block">Montant détecté</span>
          <span className="font-mono font-bold text-[#123D2B] dark:text-white">
            {ex.amountDetected !== null
              ? `${Math.round(ex.amountDetected).toLocaleString('fr-FR')} ${ex.currency || 'FCFA'}`
              : 'Non lisible'}
          </span>
        </div>
        <div>
          <span className="text-[10px] text-[#607368] block">Opérateur</span>
          <span className="font-semibold text-[#123D2B] dark:text-white">
            {ex.operator || 'Non visible'}
          </span>
        </div>
        <div>
          <span className="text-[10px] text-[#607368] block">Référence détectée</span>
          <span className="font-mono font-semibold text-[#123D2B] dark:text-white break-all">
            {ex.paymentReference || 'Non visible'}
          </span>
        </div>
        <div>
          <span className="text-[10px] text-[#607368] block">Lisibilité</span>
          <span className="font-semibold text-[#123D2B] dark:text-white">{ex.legibility}</span>
        </div>
        {ex.dateTime && (
          <div>
            <span className="text-[10px] text-[#607368] block">Date / heure</span>
            <span className="text-[#202B25] dark:text-[#DDE7E1]">{ex.dateTime}</span>
          </div>
        )}
        {ex.displayedStatus && (
          <div>
            <span className="text-[10px] text-[#607368] block">Statut affiché</span>
            <span className="font-semibold text-[#202B25] dark:text-[#DDE7E1]">{ex.displayedStatus}</span>
          </div>
        )}
      </div>

      {/* Deterministic comparisons */}
      {analysis.checks && analysis.checks.length > 0 && (
        <div className="space-y-1">
          <div className="font-semibold text-[10px] uppercase tracking-wide text-[#607368]">
            Comparaison avec la transaction {analysis.transactionRef || ''}
          </div>
          <div className="divide-y divide-black/5 dark:divide-white/5 rounded-lg bg-white/80 dark:bg-[#0D1A14]/70 border border-black/5 dark:border-white/5">
            {analysis.checks.map((chk, idx) => (
              <div key={idx} className="px-2.5 py-1.5 flex items-center justify-between gap-2">
                <div>
                  <span className="font-semibold">{chk.field} :</span>{' '}
                  <span className="text-[#607368]">{chk.detected}</span>
                  <span className="text-[10px] text-[#607368]"> (attendu : {chk.expected})</span>
                </div>
                <span
                  className={`font-bold text-[10px] shrink-0 ${
                    chk.match === 'OK'
                      ? 'text-[#16834B]'
                      : chk.match === 'ECART'
                      ? 'text-rose-600'
                      : 'text-amber-600'
                  }`}
                >
                  {chk.match === 'OK' ? 'Cohérent' : chk.match === 'ECART' ? 'Écart' : 'À vérifier'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Warnings */}
      {analysis.warnings && analysis.warnings.length > 0 && (
        <ul className="space-y-1 text-amber-900 dark:text-amber-200 bg-amber-100/60 dark:bg-amber-950/40 rounded-lg p-2">
          {analysis.warnings.map((w, i) => (
            <li key={i} className="flex items-start gap-1.5">
              <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5 text-amber-600" />
              <span>{w}</span>
            </li>
          ))}
        </ul>
      )}

      {/* Mandatory disclaimer */}
      <div className="flex items-start gap-1.5 text-[10px] text-[#4B5B52] dark:text-[#9CB3A6] border-t border-black/10 dark:border-white/10 pt-2">
        <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#F28C28]" />
        <span>{analysis.disclaimer}</span>
      </div>
    </div>
  );
}
