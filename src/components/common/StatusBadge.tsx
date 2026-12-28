import React from 'react';
import {
  CheckCircle2,
  Clock,
  Eye,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type {
  KycStatus,
  PaymentDeclarationStatus,
  RefundStatus,
  TicketStatus,
  TransactionPaymentStatus,
  TransactionStatus,
} from '../../types/coriapay';

export function TxStatusBadge({ status }: { status: TransactionStatus }) {
  const cfg: Record<
    TransactionStatus,
    { label: string; cls: string; icon: React.ReactNode }
  > = {
    EN_ATTENTE: {
      label: 'En attente de paiement',
      cls: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-800',
      icon: <Clock className="w-3.5 h-3.5 shrink-0" />,
    },
    EN_VERIFICATION: {
      label: 'En vérification',
      cls: 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/50 dark:text-sky-200 dark:border-sky-800',
      icon: <Eye className="w-3.5 h-3.5 shrink-0" />,
    },
    EN_TRAITEMENT: {
      label: 'En traitement',
      cls: 'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-200 dark:border-indigo-800',
      icon: <Loader2 className="w-3.5 h-3.5 shrink-0" />,
    },
    TERMINEE: {
      label: 'Terminée',
      cls: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-800',
      icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />,
    },
    REJETEE: {
      label: 'Rejetée',
      cls: 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-800',
      icon: <XCircle className="w-3.5 h-3.5 shrink-0" />,
    },
  };
  const item = cfg[status] || cfg.EN_ATTENTE;
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold whitespace-nowrap ${item.cls}`}>
      {item.icon}
      <span>{item.label}</span>
    </span>
  );
}

export function PaymentStatusBadge({
  status,
}: {
  status: TransactionPaymentStatus | PaymentDeclarationStatus;
}) {
  const cfg = {
    EN_ATTENTE: {
      label: 'En attente',
      cls: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-800',
      icon: <Clock className="w-3.5 h-3.5" />,
    },
    DECLARE: {
      label: 'Paiement déclaré',
      cls: 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/50 dark:text-sky-200 dark:border-sky-800',
      icon: <Eye className="w-3.5 h-3.5" />,
    },
    CONFIRME: {
      label: 'Confirmé',
      cls: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-800',
      icon: <CheckCircle2 className="w-3.5 h-3.5" />,
    },
    REJETE: {
      label: 'Rejeté',
      cls: 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-800',
      icon: <XCircle className="w-3.5 h-3.5" />,
    },
  };
  const item = cfg[status] || cfg.EN_ATTENTE;
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold whitespace-nowrap ${item.cls}`}>
      {item.icon}
      <span>{item.label}</span>
    </span>
  );
}

export function KycStatusBadge({ status }: { status: KycStatus }) {
  const cfg = {
    NON_VERIFIE: {
      label: 'Non vérifié',
      cls: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-800',
      icon: <ShieldAlert className="w-3.5 h-3.5" />,
    },
    EN_ATTENTE: {
      label: 'Vérification en cours',
      cls: 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/50 dark:text-sky-200 dark:border-sky-800',
      icon: <Clock className="w-3.5 h-3.5" />,
    },
    VERIFIE: {
      label: 'Identité vérifiée',
      cls: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-800',
      icon: <ShieldCheck className="w-3.5 h-3.5" />,
    },
    REJETE: {
      label: 'Dossier rejeté',
      cls: 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-800',
      icon: <XCircle className="w-3.5 h-3.5" />,
    },
  };
  const item = cfg[status] || cfg.NON_VERIFIE;
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold whitespace-nowrap ${item.cls}`}>
      {item.icon}
      <span>{item.label}</span>
    </span>
  );
}

export function TicketStatusBadge({ status }: { status: TicketStatus }) {
  const map = {
    OUVERT: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-800',
    EN_COURS: 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/50 dark:text-sky-200 dark:border-sky-800',
    RESOLU: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-800',
    CLOTURE: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  };
  const labels = {
    OUVERT: 'Ouvert',
    EN_COURS: 'En cours',
    RESOLU: 'Résolu',
    CLOTURE: 'Clôturé',
  };
  return (
    <span className={`inline-flex items-center px-2.5 py-1 rounded-lg border text-xs font-semibold whitespace-nowrap ${map[status]}`}>
      {labels[status]}
    </span>
  );
}

export function RefundStatusBadge({ status }: { status: RefundStatus }) {
  const map = {
    EN_ATTENTE: 'bg-amber-50 text-amber-800 border-amber-200',
    APPROUVE: 'bg-sky-50 text-sky-800 border-sky-200',
    EFFECTUE: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    REJETE: 'bg-rose-50 text-rose-800 border-rose-200',
  };
  const labels = {
    EN_ATTENTE: 'En attente',
    APPROUVE: 'Approuvé',
    EFFECTUE: 'Effectué',
    REJETE: 'Rejeté',
  };
  return (
    <span className={`inline-flex items-center px-2.5 py-1 rounded-lg border text-xs font-semibold whitespace-nowrap ${map[status]}`}>
      {labels[status]}
    </span>
  );
}
