import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  CheckCircle2,
  Coins,
  CreditCard,
  Database,
  Download,
  FileSpreadsheet,
  Globe,
  Headphones,
  Landmark,
  LayoutDashboard,
  ListChecks,
  LogOut,
  RefreshCw,
  RotateCcw,
  Settings,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Users,
  XCircle,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AppShell } from '../components/common/AppShell';
import {
  KycStatusBadge,
  PaymentStatusBadge,
  RefundStatusBadge,
  TicketStatusBadge,
  TxStatusBadge,
} from '../components/common/StatusBadge';
import {
  CountriesPanel,
  MerchantAccountsPanel,
  OperatorsPanel,
  PricingPanel,
} from '../components/admin/AdminCatalogPanels';
import { CoriaOwnerCopilot } from '../components/coria/CoriaOwnerCopilot';
import { useCoriapay } from '../context/CoriapayContext';
import {
  adminCreateRefund,
  adminCreateTreasuryAdjustment,
  adminReplyTicket,
  adminReviewKyc,
  adminReviewPayment,
  adminSaveAppSettings,
  adminTransitionTransaction,
  loadAdminBundle,
  seedInitialCatalogByAdmin,
} from '../services/coriapayApi';
import type {
  AdminTab,
  AppSettings,
  AuditLog,
  CommissionRecord,
  KycSubmission,
  MerchantAccount,
  PaymentDeclaration,
  RefundRecord,
  SupportTicket,
  TransactionStatus,
  TreasuryEntry,
  TransferTransaction,
  UserProfile,
} from '../types/coriapay';
import { exportToCsv, formatDateTime, formatFcfa } from '../utils/format';

interface ServerOwnerAuditEvent {
  id: string;
  event: string;
  success: boolean;
  timestamp: string;
  ipMasked: string;
  userAgent: string;
  detail: string;
}

interface ServerOwnerAuditData {
  ownerEmail: string;
  ownerPhone: string;
  passwordSource: 'env' | 'claimed' | 'unset';
  emailTransportConfigured: boolean;
  idleTimeoutMinutes: number;
  activeSessionsCount: number;
  events: ServerOwnerAuditEvent[];
}

export function AdminPage() {
  const {
    firebaseUser,
    isAdmin,
    ownerSessionToken,
    ownerSessionEmail,
    logoutOwner,
    signInWithGoogle,
    countries,
    operators,
    pricingRules,
    settings,
    reloadCatalog,
    pushToast,
  } = useCoriapay();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);
  const [serverAudit, setServerAudit] = useState<ServerOwnerAuditData | null>(null);

  const [transactions, setTransactions] = useState<TransferTransaction[]>([]);
  const [payments, setPayments] = useState<PaymentDeclaration[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [kycSubmissions, setKycSubmissions] = useState<KycSubmission[]>([]);
  const [commissions, setCommissions] = useState<CommissionRecord[]>([]);
  const [treasuryEntries, setTreasuryEntries] = useState<TreasuryEntry[]>([]);
  const [refunds, setRefunds] = useState<RefundRecord[]>([]);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [merchantAccounts, setMerchantAccounts] = useState<MerchantAccount[]>([]);

  const [draftSettings, setDraftSettings] = useState<AppSettings>(settings);
  const [replyDraft, setReplyDraft] = useState<Record<string, string>>({});
  const [refundTxId, setRefundTxId] = useState('');
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [treasuryCountry, setTreasuryCountry] = useState('BJ');
  const [treasuryType, setTreasuryType] = useState<TreasuryEntry['entryType']>('AJUSTEMENT');
  const [treasuryAmount, setTreasuryAmount] = useState('');
  const [treasuryDesc, setTreasuryDesc] = useState('');

  useEffect(() => {
    setDraftSettings(settings);
  }, [settings]);

  const fetchServerAudit = useCallback(async () => {
    if (!ownerSessionToken) return;
    try {
      const res = await fetch('/api/owner/audit', {
        headers: { Authorization: `Bearer ${ownerSessionToken}` },
      });
      if (res.status === 401) {
        await logoutOwner();
        pushToast('info', 'Session expirée. Veuillez vous reconnecter.');
        return;
      }
      if (res.ok) {
        const data = (await res.json()) as ServerOwnerAuditData;
        setServerAudit(data);
      }
    } catch {
      // ignore transient network error
    }
  }, [logoutOwner, ownerSessionToken, pushToast]);

  const refreshAll = useCallback(async () => {
    if (!ownerSessionToken) return;
    setLoading(true);
    try {
      await fetchServerAudit();
      if (firebaseUser && isAdmin) {
        const [bundle] = await Promise.all([loadAdminBundle(), reloadCatalog()]);
        setTransactions(bundle.transactions);
        setPayments(bundle.payments);
        setUsers(bundle.users);
        setKycSubmissions(bundle.kycSubmissions);
        setCommissions(bundle.commissions);
        setTreasuryEntries(bundle.treasuryEntries);
        setRefunds(bundle.refunds);
        setTickets(bundle.tickets);
        setAuditLogs(bundle.auditLogs);
        setMerchantAccounts(bundle.merchantAccounts);
      }
    } catch (err) {
      pushToast(
        'error',
        err instanceof Error ? err.message : 'Erreur lors du chargement des données.'
      );
    } finally {
      setLoading(false);
    }
  }, [fetchServerAudit, firebaseUser, isAdmin, ownerSessionToken, pushToast, reloadCatalog]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const adminUid = firebaseUser?.uid || '';
  const adminEmail = ownerSessionEmail || firebaseUser?.email || '';

  const stats = useMemo(() => {
    const total = transactions.length;
    const pending = transactions.filter((t) =>
      ['EN_ATTENTE', 'EN_VERIFICATION', 'EN_TRAITEMENT'].includes(t.status)
    ).length;
    const done = transactions.filter((t) => t.status === 'TERMINEE').length;
    const rejected = transactions.filter((t) => t.status === 'REJETEE').length;
    const volume = transactions
      .filter((t) => t.status === 'TERMINEE')
      .reduce((acc, t) => acc + t.amount, 0);
    const grossFees = commissions.reduce((acc, c) => acc + c.grossFee, 0);
    const partnerCosts = commissions.reduce((acc, c) => acc + c.partnerCost, 0);
    const netRevenue = commissions.reduce((acc, c) => acc + c.netRevenue, 0);

    const byCountryMap: Record<string, number> = {};
    transactions.forEach((t) => {
      byCountryMap[t.destCountry] = (byCountryMap[t.destCountry] || 0) + t.amount;
    });
    const byCountry = Object.entries(byCountryMap).map(([country, amount]) => ({
      country,
      amount,
    }));

    return { total, pending, done, rejected, volume, grossFees, partnerCosts, netRevenue, byCountry };
  }, [commissions, transactions]);

  const treasuryByCountry = useMemo(() => {
    const map: Record<string, { received: number; sent: number; refunded: number; adjustments: number }> = {};
    for (const c of countries.filter((x) => x.active)) {
      map[c.code] = { received: 0, sent: 0, refunded: 0, adjustments: 0 };
    }
    for (const e of treasuryEntries) {
      if (!map[e.countryCode]) {
        map[e.countryCode] = { received: 0, sent: 0, refunded: 0, adjustments: 0 };
      }
      if (e.entryType === 'CREDIT_RECU') map[e.countryCode].received += e.amount;
      if (e.entryType === 'DEBIT_ENVOI') map[e.countryCode].sent += e.amount;
      if (e.entryType === 'REMBOURSEMENT') map[e.countryCode].refunded += e.amount;
      if (e.entryType === 'AJUSTEMENT') map[e.countryCode].adjustments += e.amount;
    }
    return Object.entries(map).map(([code, v]) => ({
      code,
      ...v,
      available: v.received + v.adjustments - v.sent - v.refunded,
    }));
  }, [countries, treasuryEntries]);

  const menu: Array<{ id: AdminTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Tableau de bord', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'coria', label: 'CORIA Copilote', icon: <Sparkles className="w-4 h-4 text-[#F28C28]" /> },
    { id: 'transactions', label: 'Transactions', icon: <ListChecks className="w-4 h-4" /> },
    { id: 'requests', label: 'Nouvelles demandes', icon: <Activity className="w-4 h-4" /> },
    { id: 'payments', label: 'Paiements', icon: <CreditCard className="w-4 h-4" /> },
    { id: 'users', label: 'Utilisateurs & KYC', icon: <Users className="w-4 h-4" /> },
    { id: 'countries', label: 'Pays', icon: <Globe className="w-4 h-4" /> },
    { id: 'operators', label: 'Opérateurs', icon: <Smartphone className="w-4 h-4" /> },
    { id: 'pricing', label: 'Tarification', icon: <Coins className="w-4 h-4" /> },
    { id: 'commissions', label: 'Commissions', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'treasury', label: 'Trésorerie', icon: <Landmark className="w-4 h-4" /> },
    { id: 'refunds', label: 'Remboursements', icon: <RotateCcw className="w-4 h-4" /> },
    { id: 'tickets', label: 'Réclamations', icon: <Headphones className="w-4 h-4" /> },
    { id: 'notifications', label: 'Notifications', icon: <Bell className="w-4 h-4" /> },
    { id: 'reports', label: 'Rapports', icon: <FileSpreadsheet className="w-4 h-4" /> },
    { id: 'settings', label: 'Paramètres', icon: <Settings className="w-4 h-4" /> },
    { id: 'audit', label: 'Journal d’activité', icon: <ShieldCheck className="w-4 h-4" /> },
  ];

  const handleSeedCatalog = async () => {
    await seedInitialCatalogByAdmin(adminUid, adminEmail);
    await refreshAll();
    pushToast('success', 'Catalogue pays et opérateurs initialisé dans Firestore.');
  };

  if (!ownerSessionToken) {
    return null;
  }

  return (
    <AppShell
      title="Console de gestion CORIAPAY"
      subtitle={`Session vérifiée · ${adminEmail} · Environnement : ${settings.environmentLabel}`}
    >
      <div className="space-y-5">
        {(!firebaseUser || !isAdmin) && (
          <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-200">
            <span>
              Votre session sécurisée est active. Connectez maintenant votre compte Firebase vérifié (<strong>{adminEmail}</strong>) pour lire et modifier les données Firestore.
            </span>
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="px-4 py-2 rounded-xl bg-[#123D2B] text-white font-bold whitespace-nowrap cursor-pointer"
            >
              Connecter avec Google
            </button>
          </div>
        )}

        {/* Top bar controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5 bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-2">
            {menu.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  tab === item.id
                    ? 'bg-[#123D2B] text-white'
                    : 'text-[#4B5B52] dark:text-[#A9BEB2] hover:bg-[#ECF6F0] dark:hover:bg-[#193A2B]'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void refreshAll()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#DCE5DF] dark:border-[#244134] bg-white dark:bg-[#12221B] text-xs font-bold cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Actualiser
            </button>
            <button
              type="button"
              onClick={() => void logoutOwner()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#123D2B] text-white text-xs font-bold hover:bg-red-700 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Verrouiller
            </button>
          </div>
        </div>

        {/* CORIA OWNER COPILOT */}
        {tab === 'coria' && (
          <CoriaOwnerCopilot
            ownerSessionToken={ownerSessionToken}
            adminUid={adminUid}
            adminEmail={adminEmail}
            countries={countries}
            operators={operators}
            pricingRules={pricingRules}
            transactions={transactions}
            payments={payments}
            tickets={tickets}
            kycSubmissions={kycSubmissions}
            users={users}
            recentAuthFailures={
              serverAudit
                ? serverAudit.events.filter((ev) => !ev.success).length
                : 0
            }
            onRefresh={refreshAll}
            pushToast={pushToast}
          />
        )}

        {/* OVERVIEW */}
        {tab === 'overview' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { label: 'Transactions totales', value: String(stats.total), sub: `${stats.pending} en cours · ${stats.done} terminées` },
                { label: 'Volume transféré (terminé)', value: formatFcfa(stats.volume), sub: `${stats.rejected} rejetées` },
                { label: 'Frais bruts collectés', value: formatFcfa(stats.grossFees), sub: `Coûts partenaires : ${formatFcfa(stats.partnerCosts)}` },
                { label: 'Revenu net CORIAPAY', value: formatFcfa(stats.netRevenue), sub: 'Opérations réellement terminées' },
              ].map((k, idx) => (
                <div key={idx} className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5">
                  <div className="text-xs text-[#607368] dark:text-[#9CB3A6]">{k.label}</div>
                  <div className="font-display font-extrabold text-2xl text-[#123D2B] dark:text-white tabular-nums mt-1">
                    {k.value}
                  </div>
                  <div className="text-[11px] text-[#607368] dark:text-[#9CB3A6] mt-1">{k.sub}</div>
                </div>
              ))}
            </div>

            <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-6">
              <h3 className="font-display font-bold text-base text-[#123D2B] dark:text-white mb-4">
                Volume par pays de destination (données réelles)
              </h3>
              {stats.byCountry.length === 0 ? (
                <p className="text-xs text-[#607368] py-10 text-center">
                  Aucune transaction enregistrée pour le moment. Les graphiques se rempliront automatiquement avec vos opérations réelles.
                </p>
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stats.byCountry}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#DCE5DF" />
                      <XAxis dataKey="country" fontSize={12} />
                      <YAxis fontSize={12} />
                      <Tooltip formatter={(val) => formatFcfa(Number(val) || 0)} />
                      <Bar dataKey="amount" fill="#16834B" radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TRANSACTIONS & REQUESTS */}
        {(tab === 'transactions' || tab === 'requests') && (
          <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5 overflow-x-auto">
            <h3 className="font-display font-bold text-base text-[#123D2B] dark:text-white mb-4">
              {tab === 'requests' ? 'Nouvelles demandes en attente' : 'Toutes les transactions'}
            </h3>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#DCE5DF] dark:border-[#1E362B] text-[#607368]">
                  <th className="py-2 pr-3">Référence</th>
                  <th className="py-2 px-3">Client / Bénéficiaire</th>
                  <th className="py-2 px-3">Corridor</th>
                  <th className="py-2 px-3 text-right">Montant</th>
                  <th className="py-2 px-3">Statut</th>
                  <th className="py-2 pl-3 text-right">Transitions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF2EF] dark:divide-[#1E362B]">
                {(tab === 'requests'
                  ? transactions.filter((t) => t.status === 'EN_ATTENTE')
                  : transactions
                ).map((tx) => (
                  <tr key={tx.id}>
                    <td className="py-3 pr-3 font-mono font-bold">{tx.reference}</td>
                    <td className="py-3 px-3">
                      <div className="font-semibold">{tx.senderName} → {tx.recipientName}</div>
                      <div className="text-[11px] text-[#607368]">{tx.userEmail}</div>
                    </td>
                    <td className="py-3 px-3">{tx.sourceCountry} → {tx.destCountry}</td>
                    <td className="py-3 px-3 text-right font-mono font-bold tabular-nums">
                      {formatFcfa(tx.amount)}
                      <div className="text-[10px] font-normal text-[#607368]">+{formatFcfa(tx.fee)}</div>
                    </td>
                    <td className="py-3 px-3">
                      <TxStatusBadge status={tx.status} />
                    </td>
                    <td className="py-3 pl-3 text-right whitespace-nowrap">
                      {tx.status !== 'TERMINEE' && tx.status !== 'REJETEE' ? (
                        <div className="inline-flex gap-1.5">
                          {(['EN_TRAITEMENT', 'TERMINEE', 'REJETEE'] as TransactionStatus[]).map((st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={async () => {
                                await adminTransitionTransaction({
                                  tx,
                                  newStatus: st,
                                  comment: `Statut mis à jour vers ${st} depuis la console admin.`,
                                  adminUid,
                                  adminEmail,
                                });
                                await refreshAll();
                                pushToast('success', `${tx.reference} → ${st}`);
                              }}
                              className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                                st === 'TERMINEE'
                                  ? 'bg-[#16834B] text-white'
                                  : st === 'REJETEE'
                                  ? 'bg-rose-600 text-white'
                                  : 'bg-[#EEF3EF] dark:bg-[#193326] text-[#123D2B] dark:text-white'
                              }`}
                            >
                              {st === 'EN_TRAITEMENT' ? 'Traiter' : st === 'TERMINEE' ? 'Terminer' : 'Rejeter'}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <span className="text-[11px] text-[#607368]">Verrouillée</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* PAYMENTS */}
        {tab === 'payments' && (
          <div className="space-y-5">
            <MerchantAccountsPanel
              countries={countries}
              operators={operators}
              merchantAccounts={merchantAccounts}
              adminUid={adminUid}
              adminEmail={adminEmail}
              onRefresh={refreshAll}
              pushToast={pushToast}
            />
            <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5 overflow-x-auto">
              <h3 className="font-display font-bold text-base text-[#123D2B] dark:text-white mb-4">
                Déclarations de paiement client
              </h3>
              {payments.length === 0 ? (
                <p className="text-xs text-[#607368] text-center py-6">Aucun paiement déclaré.</p>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#DCE5DF] dark:border-[#1E362B] text-[#607368]">
                      <th className="py-2 pr-3">Transaction / Réf Opérateur</th>
                      <th className="py-2 px-3">Payeur</th>
                      <th className="py-2 px-3 text-right">Montant</th>
                      <th className="py-2 px-3">Preuve</th>
                      <th className="py-2 px-3">Statut</th>
                      <th className="py-2 pl-3 text-right">Validation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EDF2EF] dark:divide-[#1E362B]">
                    {payments.map((pay) => {
                      const linkedTx = transactions.find((t) => t.id === pay.transactionId);
                      return (
                        <tr key={pay.id}>
                          <td className="py-3 pr-3 font-mono">
                            <div className="font-bold">{pay.transactionRef}</div>
                            <div className="text-[11px] text-[#607368]">Op: {pay.paymentReference}</div>
                          </td>
                          <td className="py-3 px-3">
                            <div>{pay.payerName}</div>
                            <div className="text-[11px] font-mono text-[#607368]">{pay.payerPhone}</div>
                          </td>
                          <td className="py-3 px-3 text-right font-mono font-bold tabular-nums">
                            {formatFcfa(pay.amount)}
                          </td>
                          <td className="py-3 px-3 text-[#607368]">{pay.proofName}</td>
                          <td className="py-3 px-3"><PaymentStatusBadge status={pay.status} /></td>
                          <td className="py-3 pl-3 text-right whitespace-nowrap">
                            {pay.status === 'EN_ATTENTE' && linkedTx && (
                              <div className="inline-flex gap-1.5">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await adminReviewPayment({
                                      payment: pay,
                                      tx: linkedTx,
                                      decision: 'CONFIRME',
                                      comment: 'Paiement vérifié manuellement et validé.',
                                      adminUid,
                                      adminEmail,
                                    });
                                    await refreshAll();
                                    pushToast('success', 'Paiement confirmé et crédité en trésorerie.');
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#16834B] text-white font-bold cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Confirmer
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await adminReviewPayment({
                                      payment: pay,
                                      tx: linkedTx,
                                      decision: 'REJETE',
                                      comment: 'Preuve de paiement non conforme ou introuvable.',
                                      adminUid,
                                      adminEmail,
                                    });
                                    await refreshAll();
                                    pushToast('info', 'Paiement rejeté.');
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  Rejeter
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {/* USERS & KYC */}
        {tab === 'users' && (
          <div className="space-y-5">
            <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5 overflow-x-auto">
              <h3 className="font-display font-bold text-base text-[#123D2B] dark:text-white mb-4">
                Dossiers de vérification d’identité (KYC)
              </h3>
              {kycSubmissions.length === 0 ? (
                <p className="text-xs text-[#607368] text-center py-4">Aucun dossier KYC soumis.</p>
              ) : (
                <div className="space-y-3">
                  {kycSubmissions.map((sub) => (
                    <div key={sub.id} className="p-4 rounded-xl bg-[#F7F9F7] dark:bg-[#0E1C16] flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div>
                        <div className="font-bold">{sub.fullName} · {sub.idType} ({sub.idNumber})</div>
                        <div className="text-[#607368]">Pièce : {sub.documentName} · {sub.phone}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <KycStatusBadge status={sub.status} />
                        {sub.status === 'EN_ATTENTE' && (
                          <>
                            <button
                              type="button"
                              onClick={async () => {
                                await adminReviewKyc({ submission: sub, decision: 'VERIFIE', comment: 'Identité vérifiée.', adminUid, adminEmail });
                                await refreshAll();
                                pushToast('success', `KYC vérifié pour ${sub.fullName}.`);
                              }}
                              className="px-3 py-1.5 rounded-lg bg-[#16834B] text-white font-bold cursor-pointer"
                            >
                              Valider
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await adminReviewKyc({ submission: sub, decision: 'REJETE', comment: 'Document illisible ou incomplet.', adminUid, adminEmail });
                                await refreshAll();
                                pushToast('info', `KYC rejeté pour ${sub.fullName}.`);
                              }}
                              className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
                            >
                              Rejeter
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5 overflow-x-auto">
              <h3 className="font-display font-bold text-base text-[#123D2B] dark:text-white mb-4">
                Comptes utilisateurs ({users.length})
              </h3>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#DCE5DF] dark:border-[#1E362B] text-[#607368]">
                    <th className="py-2 pr-3">Nom</th>
                    <th className="py-2 px-3">E-mail</th>
                    <th className="py-2 px-3">Pays</th>
                    <th className="py-2 px-3">Rôle</th>
                    <th className="py-2 pl-3">KYC</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF2EF] dark:divide-[#1E362B]">
                  {users.map((u) => (
                    <tr key={u.uid}>
                      <td className="py-2.5 pr-3 font-bold">{u.firstName} {u.lastName}</td>
                      <td className="py-2.5 px-3">{u.email}</td>
                      <td className="py-2.5 px-3">{u.countryCode}</td>
                      <td className="py-2.5 px-3 font-mono">{u.role}</td>
                      <td className="py-2.5 pl-3"><KycStatusBadge status={u.kycStatus} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'countries' && (
          <CountriesPanel
            countries={countries}
            adminUid={adminUid}
            adminEmail={adminEmail}
            onRefresh={refreshAll}
            pushToast={pushToast}
          />
        )}

        {tab === 'operators' && (
          <OperatorsPanel
            countries={countries}
            operators={operators}
            adminUid={adminUid}
            adminEmail={adminEmail}
            onRefresh={refreshAll}
            pushToast={pushToast}
          />
        )}

        {tab === 'pricing' && (
          <PricingPanel
            countries={countries}
            operators={operators}
            pricingRules={pricingRules}
            adminUid={adminUid}
            adminEmail={adminEmail}
            onRefresh={refreshAll}
            pushToast={pushToast}
          />
        )}

        {/* COMMISSIONS */}
        {tab === 'commissions' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5">
                <div className="text-xs text-[#607368]">Frais facturés aux clients</div>
                <div className="font-mono font-extrabold text-2xl mt-1 tabular-nums">{formatFcfa(stats.grossFees)}</div>
              </div>
              <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5">
                <div className="text-xs text-[#607368]">Coûts partenaires</div>
                <div className="font-mono font-extrabold text-2xl mt-1 text-[#F28C28] tabular-nums">{formatFcfa(stats.partnerCosts)}</div>
              </div>
              <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5">
                <div className="text-xs text-[#607368]">Revenu net réel CORIAPAY</div>
                <div className="font-mono font-extrabold text-2xl mt-1 text-[#16834B] tabular-nums">{formatFcfa(stats.netRevenue)}</div>
              </div>
            </div>
            <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#DCE5DF] dark:border-[#1E362B] text-[#607368]">
                    <th className="py-2 pr-3">Référence</th>
                    <th className="py-2 px-3">Corridor</th>
                    <th className="py-2 px-3 text-right">Frais client</th>
                    <th className="py-2 px-3 text-right">Coût partenaire</th>
                    <th className="py-2 pl-3 text-right">Revenu net</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF2EF] dark:divide-[#1E362B]">
                  {commissions.map((c) => (
                    <tr key={c.id}>
                      <td className="py-2.5 pr-3 font-mono font-bold">{c.transactionRef}</td>
                      <td className="py-2.5 px-3">{c.sourceCountry} → {c.destCountry}</td>
                      <td className="py-2.5 px-3 text-right font-mono">{formatFcfa(c.grossFee)}</td>
                      <td className="py-2.5 px-3 text-right font-mono">{formatFcfa(c.partnerCost)}</td>
                      <td className="py-2.5 pl-3 text-right font-mono font-bold text-[#16834B]">{formatFcfa(c.netRevenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TREASURY */}
        {tab === 'treasury' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {treasuryByCountry.map((acc) => (
                <div key={acc.code} className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5 space-y-2 text-xs">
                  <div className="font-display font-bold text-base text-[#123D2B] dark:text-white">
                    Trésorerie — {acc.code}
                  </div>
                  <div className="flex justify-between"><span>Fonds reçus</span><span className="font-mono font-semibold">{formatFcfa(acc.received)}</span></div>
                  <div className="flex justify-between"><span>Fonds envoyés</span><span className="font-mono font-semibold">{formatFcfa(acc.sent)}</span></div>
                  <div className="flex justify-between"><span>Remboursements</span><span className="font-mono font-semibold">{formatFcfa(acc.refunded)}</span></div>
                  <div className="pt-2 border-t border-[#DCE5DF] dark:border-[#1E362B] flex justify-between font-bold text-sm">
                    <span>Solde disponible</span>
                    <span className="font-mono text-[#16834B]">{formatFcfa(acc.available)}</span>
                  </div>
                </div>
              ))}
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const amt = parseInt(treasuryAmount, 10);
                if (!amt || !treasuryDesc.trim()) return;
                await adminCreateTreasuryAdjustment({
                  countryCode: treasuryCountry,
                  entryType: treasuryType,
                  amount: amt,
                  description: treasuryDesc,
                  debitAccount: `COMPTE_CONTREPARTIE_${treasuryCountry}`,
                  creditAccount: `TRESORERIE_${treasuryCountry}`,
                  adminUid,
                  adminEmail,
                });
                setTreasuryAmount('');
                setTreasuryDesc('');
                await refreshAll();
                pushToast('success', 'Écriture comptable enregistrée.');
              }}
              className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-5 gap-3 text-xs items-end"
            >
              <div>
                <label className="block font-semibold mb-1">Pays</label>
                <select value={treasuryCountry} onChange={(e) => setTreasuryCountry(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16]">
                  {countries.filter((c) => c.active).map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Type d’écriture</label>
                <select value={treasuryType} onChange={(e) => setTreasuryType(e.target.value as TreasuryEntry['entryType'])} className="w-full px-3 py-2 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16]">
                  <option value="AJUSTEMENT">Ajustement / Dotation</option>
                  <option value="CREDIT_RECU">Crédit reçu</option>
                  <option value="DEBIT_ENVOI">Débit envoi</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Montant (FCFA)</label>
                <input type="number" value={treasuryAmount} onChange={(e) => setTreasuryAmount(e.target.value)} required className="w-full px-3 py-2 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] font-mono" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Libellé comptable</label>
                <input value={treasuryDesc} onChange={(e) => setTreasuryDesc(e.target.value)} required placeholder="Dotation initiale..." className="w-full px-3 py-2 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16]" />
              </div>
              <button type="submit" className="py-2 px-3 rounded-xl bg-[#123D2B] text-white font-bold cursor-pointer">
                Passer l’écriture
              </button>
            </form>

            <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5 overflow-x-auto">
              <h3 className="font-display font-bold text-sm mb-3">Grand livre à double entrée (immuable)</h3>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#DCE5DF] dark:border-[#1E362B] text-[#607368]">
                    <th className="py-2 pr-3">Date</th>
                    <th className="py-2 px-3">Pays</th>
                    <th className="py-2 px-3">Débit → Crédit</th>
                    <th className="py-2 px-3">Description</th>
                    <th className="py-2 pl-3 text-right">Montant</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF2EF] dark:divide-[#1E362B]">
                  {treasuryEntries.map((e) => (
                    <tr key={e.id}>
                      <td className="py-2 pr-3 whitespace-nowrap">{formatDateTime(e.createdAt)}</td>
                      <td className="py-2 px-3 font-mono">{e.countryCode}</td>
                      <td className="py-2 px-3 font-mono text-[11px]">{e.debitAccount} → {e.creditAccount}</td>
                      <td className="py-2 px-3">{e.description}</td>
                      <td className="py-2 pl-3 text-right font-mono font-bold">{formatFcfa(e.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* REFUNDS */}
        {tab === 'refunds' && (
          <div className="space-y-5">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const tx = transactions.find((t) => t.id === refundTxId);
                const amt = parseInt(refundAmount, 10);
                if (!tx || !amt || !refundReason.trim()) return;
                await adminCreateRefund({ tx, amount: amt, reason: refundReason, adminUid, adminEmail });
                setRefundTxId('');
                setRefundAmount('');
                setRefundReason('');
                await refreshAll();
                pushToast('success', 'Remboursement enregistré et journalisé.');
              }}
              className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs items-end"
            >
              <div>
                <label className="block font-semibold mb-1">Transaction</label>
                <select value={refundTxId} onChange={(e) => setRefundTxId(e.target.value)} required className="w-full px-3 py-2 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16]">
                  <option value="">Sélectionner...</option>
                  {transactions.map((t) => <option key={t.id} value={t.id}>{t.reference} ({formatFcfa(t.totalToPay)})</option>)}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Montant (FCFA)</label>
                <input type="number" value={refundAmount} onChange={(e) => setRefundAmount(e.target.value)} required className="w-full px-3 py-2 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16] font-mono" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Motif</label>
                <input value={refundReason} onChange={(e) => setRefundReason(e.target.value)} required placeholder="Annulation opérateur..." className="w-full px-3 py-2 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16]" />
              </div>
              <button type="submit" className="py-2 px-3 rounded-xl bg-[#F28C28] text-white font-bold cursor-pointer">
                Créer le remboursement
              </button>
            </form>

            <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5 space-y-3 text-xs">
              {refunds.length === 0 ? (
                <p className="text-[#607368] text-center py-4">Aucun remboursement enregistré.</p>
              ) : (
                refunds.map((r) => (
                  <div key={r.id} className="p-3.5 rounded-xl bg-[#F7F9F7] dark:bg-[#0E1C16] flex flex-wrap justify-between gap-2">
                    <div>
                      <span className="font-mono font-bold mr-2">{r.reference}</span>
                      <span>({r.transactionRef}) — {r.reason}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold">{formatFcfa(r.amount)}</span>
                      <RefundStatusBadge status={r.status} />
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* SUPPORT TICKETS */}
        {tab === 'tickets' && (
          <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5 space-y-4">
            <h3 className="font-display font-bold text-base text-[#123D2B] dark:text-white">
              Tickets d’assistance et réclamations ({tickets.length})
            </h3>
            {tickets.map((tk) => (
              <div key={tk.id} className="p-4 rounded-xl bg-[#F7F9F7] dark:bg-[#0E1C16] border border-[#DCE5DF] dark:border-[#1E362B] space-y-2.5 text-xs">
                <div className="flex flex-wrap justify-between gap-2">
                  <div>
                    <span className="font-mono font-bold text-[#16834B] mr-2">{tk.reference}</span>
                    <span className="font-bold">{tk.subject}</span>
                    <span className="text-[#607368] ml-2">({tk.userEmail})</span>
                  </div>
                  <TicketStatusBadge status={tk.status} />
                </div>
                <p>{tk.description}</p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    value={replyDraft[tk.id] || ''}
                    onChange={(e) => setReplyDraft((p) => ({ ...p, [tk.id]: e.target.value }))}
                    placeholder="Saisir la réponse officielle..."
                    className="flex-1 px-3 py-2 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-white dark:bg-[#12221B]"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const reply = replyDraft[tk.id] || '';
                      if (!reply.trim()) return;
                      await adminReplyTicket({ ticket: tk, status: 'RESOLU', reply, adminUid, adminEmail });
                      setReplyDraft((p) => ({ ...p, [tk.id]: '' }));
                      await refreshAll();
                      pushToast('success', `Réponse envoyée sur ${tk.reference}.`);
                    }}
                    className="px-4 py-2 rounded-xl bg-[#16834B] text-white font-bold cursor-pointer"
                  >
                    Répondre & Résoudre
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* NOTIFICATIONS */}
        {tab === 'notifications' && (
          <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-6 text-xs text-[#4B5B52] dark:text-[#A9BEB2]">
            Toutes les notifications clients sont générées automatiquement à partir des événements réels : création de demande, déclaration/confirmation/rejet de paiement, transition de statut, KYC, remboursement et réponse support.
          </div>
        )}

        {/* REPORTS */}
        {tab === 'reports' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[
              {
                title: 'Export Transactions (CSV)',
                action: () =>
                  exportToCsv(
                    'coriapay_transactions.csv',
                    transactions.map((t) => ({
                      reference: t.reference,
                      corridor: `${t.sourceCountry}->${t.destCountry}`,
                      amount: t.amount,
                      fee: t.fee,
                      totalToPay: t.totalToPay,
                      status: t.status,
                      paymentStatus: t.paymentStatus,
                    }))
                  ),
              },
              {
                title: 'Export Commissions (CSV)',
                action: () =>
                  exportToCsv(
                    'coriapay_commissions.csv',
                    commissions.map((c) => ({
                      transactionRef: c.transactionRef,
                      grossFee: c.grossFee,
                      partnerCost: c.partnerCost,
                      netRevenue: c.netRevenue,
                    }))
                  ),
              },
              {
                title: 'Export Trésorerie (CSV)',
                action: () =>
                  exportToCsv(
                    'coriapay_tresorerie.csv',
                    treasuryEntries.map((e) => ({
                      country: e.countryCode,
                      type: e.entryType,
                      debit: e.debitAccount,
                      credit: e.creditAccount,
                      amount: e.amount,
                      description: e.description,
                    }))
                  ),
              },
            ].map((rep, idx) => (
              <button
                key={idx}
                type="button"
                onClick={rep.action}
                className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-6 text-left hover:border-[#16834B] transition-colors cursor-pointer"
              >
                <Download className="w-6 h-6 text-[#16834B] mb-2" />
                <div className="font-display font-bold text-sm text-[#123D2B] dark:text-white">
                  {rep.title}
                </div>
                <div className="text-xs text-[#607368] mt-1">Télécharger depuis les données réelles</div>
              </button>
            ))}
          </div>
        )}

        {/* PLATFORM SETTINGS */}
        {tab === 'settings' && (
          <div className="space-y-5">
            <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-6 space-y-4">
              <h3 className="font-display font-bold text-base text-[#123D2B] dark:text-white">
                Configuration globale de la plateforme
              </h3>
              <label className="flex items-center justify-between gap-4 text-sm cursor-pointer">
                <span>
                  <span className="font-bold block">Capture d’écran obligatoire dès la demande</span>
                  <span className="text-xs text-[#607368]">Active la variante stricte de l’Interface 06</span>
                </span>
                <input
                  type="checkbox"
                  checked={draftSettings.requireTransferScreenshot}
                  onChange={(e) =>
                    setDraftSettings((s) => ({ ...s, requireTransferScreenshot: e.target.checked }))
                  }
                  className="w-5 h-5 accent-[#16834B]"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block font-semibold mb-1">Environnement</label>
                  <select
                    value={draftSettings.environmentLabel}
                    onChange={(e) =>
                      setDraftSettings((s) => ({
                        ...s,
                        environmentLabel: e.target.value as AppSettings['environmentLabel'],
                      }))
                    }
                    className="w-full px-3 py-2.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16]"
                  >
                    <option value="DEVELOPPEMENT">DEVELOPPEMENT</option>
                    <option value="TEST">TEST</option>
                    <option value="PRODUCTION">PRODUCTION</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">E-mail d’assistance</label>
                  <input
                    value={draftSettings.supportEmail}
                    onChange={(e) => setDraftSettings((s) => ({ ...s, supportEmail: e.target.value }))}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0E1C16]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  onClick={async () => {
                    await adminSaveAppSettings(draftSettings, adminUid, adminEmail);
                    await reloadCatalog();
                    pushToast('success', 'Paramètres globaux enregistrés.');
                  }}
                  className="px-5 py-2.5 rounded-xl bg-[#123D2B] text-white text-xs font-bold cursor-pointer"
                >
                  Enregistrer les paramètres
                </button>
                <button
                  type="button"
                  onClick={() => void handleSeedCatalog()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-[#16834B] text-[#16834B] text-xs font-bold cursor-pointer"
                >
                  <Database className="w-4 h-4" />
                  Initialiser le catalogue (Bénin / Niger & opérateurs)
                </button>
              </div>
            </div>

            {serverAudit && (
              <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-6 space-y-3 text-xs">
                <h3 className="font-display font-bold text-base text-[#123D2B] dark:text-white">
                  Coordonnées et sécurité du compte propriétaire (privé)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div className="p-3.5 rounded-xl bg-[#F7F9F7] dark:bg-[#0E1C16]">
                    <div className="text-[#607368]">E-mail autorisé</div>
                    <div className="font-mono font-bold mt-0.5">{serverAudit.ownerEmail}</div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#F7F9F7] dark:bg-[#0E1C16]">
                    <div className="text-[#607368]">Téléphone privé</div>
                    <div className="font-mono font-bold mt-0.5">{serverAudit.ownerPhone}</div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#F7F9F7] dark:bg-[#0E1C16]">
                    <div className="text-[#607368]">Verrouillage d’inactivité</div>
                    <div className="font-bold mt-0.5">{serverAudit.idleTimeoutMinutes} minutes · {serverAudit.activeSessionsCount} session(s)</div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#F7F9F7] dark:bg-[#0E1C16]">
                    <div className="text-[#607368]">Source du mot de passe</div>
                    <div className="font-bold mt-0.5">
                      {serverAudit.passwordSource === 'env'
                        ? 'Variable serveur (OWNER_PASSWORD)'
                        : serverAudit.passwordSource === 'claimed'
                        ? 'Initialisé (empreinte scrypt)'
                        : 'Non configuré'}
                    </div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#F7F9F7] dark:bg-[#0E1C16]">
                    <div className="text-[#607368]">Service e-mail OTP (SMTP)</div>
                    <div className="font-bold mt-0.5">
                      {serverAudit.emailTransportConfigured ? 'Configuré' : 'Non configuré'}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* AUDIT LOG */}
        {tab === 'audit' && (
          <div className="space-y-5">
            {serverAudit && (
              <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5 overflow-x-auto">
                <h3 className="font-display font-bold text-base text-[#123D2B] dark:text-white mb-4">
                  Journal des accès et tentatives de connexion ({serverAudit.events.length})
                </h3>
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#DCE5DF] dark:border-[#1E362B] text-[#607368]">
                      <th className="py-2 pr-3">Date</th>
                      <th className="py-2 px-3">Événement</th>
                      <th className="py-2 px-3">Résultat</th>
                      <th className="py-2 px-3">IP masquée</th>
                      <th className="py-2 pl-3">Détail</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EDF2EF] dark:divide-[#1E362B]">
                    {serverAudit.events.map((ev) => (
                      <tr key={ev.id}>
                        <td className="py-2 pr-3 whitespace-nowrap">{formatDateTime(ev.timestamp)}</td>
                        <td className="py-2 px-3 font-mono font-semibold">{ev.event}</td>
                        <td className="py-2 px-3">
                          <span className={ev.success ? 'text-[#16834B] font-bold' : 'text-red-600 font-bold'}>
                            {ev.success ? 'OK' : 'Échec'}
                          </span>
                        </td>
                        <td className="py-2 px-3 font-mono">{ev.ipMasked}</td>
                        <td className="py-2 pl-3">{ev.detail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-5 overflow-x-auto">
              <h3 className="font-display font-bold text-base text-[#123D2B] dark:text-white mb-4">
                Journal d’activité immuable ({auditLogs.length})
              </h3>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#DCE5DF] dark:border-[#1E362B] text-[#607368]">
                    <th className="py-2 pr-3">Date</th>
                    <th className="py-2 px-3">Opérateur</th>
                    <th className="py-2 px-3">Action</th>
                    <th className="py-2 pl-3">Résumé</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF2EF] dark:divide-[#1E362B]">
                  {auditLogs.map((l) => (
                    <tr key={l.id}>
                      <td className="py-2 pr-3 whitespace-nowrap">{formatDateTime(l.createdAt)}</td>
                      <td className="py-2 px-3">{l.actorEmail}</td>
                      <td className="py-2 px-3 font-mono font-semibold">{l.action}</td>
                      <td className="py-2 pl-3">{l.summary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
