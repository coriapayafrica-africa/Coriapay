import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Paperclip,
  Send,
  ShieldAlert,
  Sparkles,
  XCircle,
} from 'lucide-react';
import {
  adminCreateRefund,
  adminLogAction,
  adminReplyTicket,
  adminReviewPayment,
  adminSaveOperator,
  adminTransitionTransaction,
} from '../../services/coriapayApi';
import {
  analyzeCoriaProof,
  fetchCoriaProposals,
  fileToBase64,
  saveCoriaProposal,
  sendCoriaOwnerMessage,
  updateCoriaProposalStatus,
} from '../../services/coriaService';
import type {
  CoriaAdminProposal,
  CoriaAnomalyAlert,
  CoriaLanguage,
  CoriaMessage,
} from '../../types/coria';
import type {
  Country,
  KycSubmission,
  Operator,
  PaymentDeclaration,
  PricingRule,
  SupportTicket,
  TransactionStatus,
  TransferTransaction,
  UserProfile,
} from '../../types/coriapay';
import { formatFcfa, makeSafeId } from '../../utils/format';
import { CoriaConfidenceBadge, CoriaProofCard } from './CoriaBadgesAndCards';

interface CoriaOwnerCopilotProps {
  ownerSessionToken: string;
  adminUid: string;
  adminEmail: string;
  countries: Country[];
  operators: Operator[];
  pricingRules: PricingRule[];
  transactions: TransferTransaction[];
  payments: PaymentDeclaration[];
  tickets: SupportTicket[];
  kycSubmissions: KycSubmission[];
  users: UserProfile[];
  recentAuthFailures: number;
  onRefresh: () => Promise<void>;
  pushToast: (type: 'success' | 'error' | 'info', msg: string) => void;
}

const OWNER_QUICK_PROMPTS = [
  "Statistiques d'aujourd'hui",
  'Rapport des 7 derniers jours',
  'Détecter les anomalies et signaux à vérifier',
  'Quels paiements sont en attente ?',
  'Résume les réclamations ouvertes',
];

export function CoriaOwnerCopilot({
  ownerSessionToken,
  adminUid,
  adminEmail,
  countries,
  operators,
  pricingRules,
  transactions,
  payments,
  tickets,
  kycSubmissions,
  users,
  recentAuthFailures,
  onRefresh,
  pushToast,
}: CoriaOwnerCopilotProps) {
  const [language, setLanguage] = useState<CoriaLanguage>('fr');
  const [messages, setMessages] = useState<CoriaMessage[]>(() => [
    {
      id: 'owner_welcome',
      role: 'assistant',
      text: "Bonjour. Je suis **CORIA Copilote**, votre assistant opérationnel privé. J’analyse vos transactions réelles, vos déclarations de paiement, vos réclamations et les signaux de sécurité. Toute opération sensible (Niveau 2 ou 3) reste en attente de votre validation humaine explicite avant exécution.",
      timestamp: new Date().toISOString(),
      confidenceLabel: 'VERIFIE',
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [analyzingProof, setAnalyzingProof] = useState(false);
  const [selectedTxId, setSelectedTxId] = useState('');
  const [proposals, setProposals] = useState<CoriaAdminProposal[]>([]);
  const [latestAnomalies, setLatestAnomalies] = useState<CoriaAnomalyAlert[]>([]);
  const [confirmProposal, setConfirmProposal] = useState<CoriaAdminProposal | null>(null);
  const [executingPropId, setExecutingPropId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const kycPendingCount = useMemo(
    () => kycSubmissions.filter((k) => k.status === 'EN_ATTENTE').length,
    [kycSubmissions]
  );

  const loadProposals = useCallback(async () => {
    if (!adminUid) return;
    try {
      const list = await fetchCoriaProposals();
      setProposals(list);
    } catch {
      // ignore if collection is empty or Firebase admin not yet signed in
    }
  }, [adminUid]);

  useEffect(() => {
    void loadProposals();
  }, [loadProposals]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending, analyzingProof]);

  const handleSend = async (forced?: string) => {
    const text = (forced ?? input).trim();
    if (!text || sending || analyzingProof) return;

    const userMsg: CoriaMessage = {
      id: makeSafeId('msg'),
      role: 'user',
      text,
      timestamp: new Date().toISOString(),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setSending(true);

    try {
      const reply = await sendCoriaOwnerMessage(ownerSessionToken, {
        message: text,
        language,
        history: nextHistory,
        countries,
        operators,
        pricingRules,
        transactions,
        payments,
        tickets,
        kycPendingCount,
        users,
        recentAuthFailures,
      });

      const assistantMsg: CoriaMessage = {
        id: makeSafeId('msg'),
        role: 'assistant',
        text: reply.text,
        timestamp: new Date().toISOString(),
        confidenceLabel: reply.confidenceLabel,
        proposals: reply.proposals,
        anomalies: reply.anomalies,
        statsSnapshot: reply.statsSnapshot,
      };
      setMessages([...nextHistory, assistantMsg]);

      if (reply.anomalies) {
        setLatestAnomalies(reply.anomalies);
      }

      if (reply.proposals && reply.proposals.length > 0) {
        for (const prop of reply.proposals) {
          setProposals((prev) => [prop, ...prev.filter((x) => x.id !== prop.id)]);
          if (adminUid) {
            try {
              await saveCoriaProposal(prop);
            } catch {
              // Keep in local state if Firestore write fails
            }
          }
        }
        pushToast(
          'info',
          `${reply.proposals.length} proposition(s) préparée(s) en attente de votre validation.`
        );
      }
    } catch (err) {
      const msg =
        err instanceof Error && err.message === 'OWNER_UNAUTHORIZED'
          ? 'Votre session propriétaire a expiré. Verrouillez puis reconnectez-vous.'
          : err instanceof Error
          ? err.message
          : 'Erreur lors de la consultation de CORIA Copilote.';
      pushToast('error', msg);
      setMessages([
        ...nextHistory,
        {
          id: makeSafeId('msg'),
          role: 'assistant',
          text: msg,
          timestamp: new Date().toISOString(),
          confidenceLabel: 'HYPOTHESE',
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleAnalyzeProof = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'application/pdf'];
    if (!validTypes.includes(file.type.toLowerCase()) || file.size > 8 * 1024 * 1024) {
      pushToast('error', 'Format JPG, JPEG, PNG ou PDF requis (8 Mo max).');
      return;
    }

    const expectedTx = transactions.find((t) => t.id === selectedTxId);
    const existingRefs = payments.map((p) => p.paymentReference).filter(Boolean);

    const userMsg: CoriaMessage = {
      id: makeSafeId('msg'),
      role: 'user',
      text: `Inspection de preuve : ${file.name}${
        expectedTx ? ` (transaction cible : ${expectedTx.reference})` : ''
      }`,
      timestamp: new Date().toISOString(),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setAnalyzingProof(true);

    try {
      const base64Data = await fileToBase64(file);
      const analysis = await analyzeCoriaProof({
        fileName: file.name,
        mimeType: file.type,
        base64Data,
        language,
        expectedTransaction: expectedTx,
        existingPaymentReferences: existingRefs,
      });

      setMessages([
        ...nextHistory,
        {
          id: makeSafeId('msg'),
          role: 'assistant',
          text: `Analyse documentaire terminée pour **${file.name}** :`,
          timestamp: new Date().toISOString(),
          confidenceLabel: 'ANALYSE_AUTO',
          proofAnalysis: analysis,
        },
      ]);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Erreur d’analyse.');
    } finally {
      setAnalyzingProof(false);
    }
  };

  const executeApprovedProposal = async (prop: CoriaAdminProposal) => {
    if (!adminUid) {
      pushToast('error', 'Connectez votre compte Firebase vérifié pour exécuter cette action.');
      return;
    }
    setExecutingPropId(prop.id);
    try {
      switch (prop.actionType) {
        case 'VALIDATE_PAYMENT':
        case 'REJECT_PAYMENT': {
          const pay = payments.find(
            (p) => p.id === prop.targetId || p.transactionRef === prop.targetRef
          );
          const tx = pay
            ? transactions.find((t) => t.id === pay.transactionId)
            : transactions.find((t) => t.reference === prop.targetRef);
          if (!pay || !tx) throw new Error('Déclaration de paiement introuvable.');
          await adminReviewPayment({
            payment: pay,
            tx,
            decision: prop.actionType === 'VALIDATE_PAYMENT' ? 'CONFIRME' : 'REJETE',
            comment: `${prop.reason} (Approuvé via CORIA Copilote)`,
            adminUid,
            adminEmail,
          });
          break;
        }
        case 'CREATE_REFUND': {
          const tx = transactions.find(
            (t) => t.id === prop.targetId || t.reference === prop.targetRef
          );
          if (!tx) throw new Error('Transaction introuvable pour le remboursement.');
          await adminCreateRefund({
            tx,
            amount: prop.amount || tx.totalToPay,
            reason: `${prop.reason} (Approuvé via CORIA Copilote)`,
            adminUid,
            adminEmail,
          });
          break;
        }
        case 'REJECT_TRANSACTION':
        case 'TRANSITION_TRANSACTION': {
          const tx = transactions.find(
            (t) => t.id === prop.targetId || t.reference === prop.targetRef
          );
          if (!tx) throw new Error('Transaction introuvable.');
          const nextStatus: TransactionStatus =
            prop.actionType === 'REJECT_TRANSACTION'
              ? 'REJETEE'
              : (['EN_TRAITEMENT', 'TERMINEE', 'REJETEE'].includes(prop.proposedStatus || '')
                  ? (prop.proposedStatus as TransactionStatus)
                  : 'EN_TRAITEMENT');
          await adminTransitionTransaction({
            tx,
            newStatus: nextStatus,
            comment: `${prop.reason} (Approuvé via CORIA Copilote)`,
            adminUid,
            adminEmail,
          });
          break;
        }
        case 'REPLY_TICKET': {
          const tk = tickets.find(
            (t) => t.id === prop.targetId || t.reference === prop.targetRef
          );
          if (!tk) throw new Error('Ticket d’assistance introuvable.');
          await adminReplyTicket({
            ticket: tk,
            status: 'RESOLU',
            reply: prop.reason,
            adminUid,
            adminEmail,
          });
          break;
        }
        case 'TOGGLE_OPERATOR': {
          const op = operators.find((o) => o.id === prop.targetId);
          if (!op) throw new Error('Opérateur introuvable.');
          await adminSaveOperator({ ...op, active: !op.active }, adminUid, adminEmail);
          break;
        }
        case 'SUSPEND_USER_REVIEW':
        case 'DELETE_USER_REQUEST': {
          // Never delete accounting/financial history automatically — record formal traceable audit event.
          await adminLogAction({
            adminUid,
            adminEmail,
            action:
              prop.actionType === 'SUSPEND_USER_REVIEW'
                ? 'CORIA_SUSPEND_USER_REVIEW'
                : 'CORIA_DELETE_USER_REQUEST',
            targetType: 'USER',
            targetId: prop.targetId,
            summary: `${prop.title} — ${prop.reason} (Historique comptable et financier intégralement conservé.)`,
          });
          break;
        }
      }

      setProposals((prev) =>
        prev.map((p) =>
          p.id === prop.id
            ? { ...p, status: 'APPROUVE', reviewedBy: adminEmail, reviewedAt: new Date().toISOString() }
            : p
        )
      );
      try {
        await updateCoriaProposalStatus(prop.id, 'APPROUVE', adminEmail);
      } catch {
        // ignore if proposal wasn't yet persisted
      }
      await onRefresh();
      pushToast('success', `Action approuvée et exécutée : ${prop.title}`);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : "Échec de l'exécution.");
    } finally {
      setExecutingPropId(null);
      setConfirmProposal(null);
    }
  };

  const handleRejectProposal = async (prop: CoriaAdminProposal) => {
    setProposals((prev) =>
      prev.map((p) =>
        p.id === prop.id
          ? { ...p, status: 'REFUSE', reviewedBy: adminEmail, reviewedAt: new Date().toISOString() }
          : p
      )
    );
    try {
      await updateCoriaProposalStatus(prop.id, 'REFUSE', adminEmail);
    } catch {
      // ignore if local-only
    }
    pushToast('info', `Proposition refusée : ${prop.title}`);
  };

  const pendingProposalsCount = proposals.filter((p) => p.status === 'EN_ATTENTE_VALIDATION').length;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* LEFT: Owner Copilot Chat */}
      <div className="lg:col-span-7 xl:col-span-8 bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl flex flex-col h-[680px] overflow-hidden">
        <div className="px-5 py-3.5 bg-[#123D2B] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-white flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5 text-[#F28C28]" />
            </div>
            <div>
              <div className="font-display font-extrabold text-sm">
                CORIA Copilote — Espace privé
              </div>
              <div className="text-[11px] text-emerald-100/85">
                {transactions.length} transactions ·{' '}
                {payments.filter((p) => p.status === 'EN_ATTENTE').length} paiements en attente ·{' '}
                {tickets.filter((t) => t.status === 'OUVERT' || t.status === 'EN_COURS').length}{' '}
                réclamations ouvertes
              </div>
            </div>
          </div>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as CoriaLanguage)}
            className="bg-white/10 text-white text-xs font-semibold rounded-lg px-2.5 py-1 border border-white/15 outline-none cursor-pointer"
          >
            <option value="fr" className="text-[#123D2B]">FR</option>
            <option value="en" className="text-[#123D2B]">EN</option>
            <option value="ha" className="text-[#123D2B]">HA</option>
          </select>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F7F9F7] dark:bg-[#0B1611]">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[92%] rounded-2xl px-4 py-3 text-xs leading-relaxed shadow-sm ${
                  msg.role === 'user'
                    ? 'bg-[#123D2B] text-white rounded-br-sm'
                    : 'bg-white dark:bg-[#14271E] text-[#202B25] dark:text-[#E8EFEA] border border-[#DCE5DF] dark:border-[#1E362B] rounded-bl-sm'
                }`}
              >
                {msg.role === 'assistant' && msg.confidenceLabel && (
                  <div className="mb-1.5">
                    <CoriaConfidenceBadge label={msg.confidenceLabel} />
                  </div>
                )}
                <div className="whitespace-pre-wrap">{msg.text}</div>

                {/* Live Stats Snapshot */}
                {msg.statsSnapshot && (
                  <div className="mt-3 p-3 rounded-xl bg-[#F7F9F7] dark:bg-[#0D1A14] border border-[#DCE5DF] dark:border-[#1E362B] grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-[11px]">
                    <div className="col-span-full text-[10px] font-bold uppercase tracking-wide text-[#16834B]">
                      Période : {msg.statsSnapshot.period}
                    </div>
                    <div>
                      <span className="text-[#607368] block">Volume terminé</span>
                      <span className="font-mono font-extrabold text-[#123D2B] dark:text-white">
                        {formatFcfa(msg.statsSnapshot.completedVolumeFcfa)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#607368] block">Frais bruts</span>
                      <span className="font-mono font-bold">
                        {formatFcfa(msg.statsSnapshot.grossFeesFcfa)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#607368] block">Revenu net</span>
                      <span className="font-mono font-bold text-[#16834B]">
                        {formatFcfa(msg.statsSnapshot.netRevenueFcfa)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#607368] block">En cours</span>
                      <span className="font-bold">{msg.statsSnapshot.pendingTransactions}</span>
                    </div>
                    <div>
                      <span className="text-[#607368] block">Terminées</span>
                      <span className="font-bold">{msg.statsSnapshot.completedTransactions}</span>
                    </div>
                    <div>
                      <span className="text-[#607368] block">Rejetées</span>
                      <span className="font-bold">{msg.statsSnapshot.rejectedTransactions}</span>
                    </div>
                  </div>
                )}

                {/* Proof analysis */}
                {msg.proofAnalysis && <CoriaProofCard analysis={msg.proofAnalysis} />}

                {/* Anomalies list inside reply */}
                {msg.anomalies && msg.anomalies.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {msg.anomalies.map((alt) => (
                      <div
                        key={alt.id}
                        className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800 text-[11px] space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2 font-bold text-amber-900 dark:text-amber-200">
                          <span className="flex items-center gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                            {alt.title}
                          </span>
                          <span className="font-mono text-[10px]">{alt.priority}</span>
                        </div>
                        <p className="text-[#202B25] dark:text-[#DDE7E1]">{alt.description}</p>
                        <p className="text-[10px] text-[#607368]">
                          Recommandation : {alt.recommendation}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}

          {(sending || analyzingProof) && (
            <div className="flex items-center gap-2 text-xs text-[#607368] px-2">
              <Loader2 className="w-4 h-4 animate-spin text-[#16834B]" />
              <span>
                {analyzingProof
                  ? 'Inspection du justificatif en cours...'
                  : 'CORIA interroge les données réelles...'}
              </span>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Quick prompts */}
        <div className="px-4 py-2 bg-white dark:bg-[#12221B] border-t border-[#EDF2EF] dark:border-[#1E362B] flex flex-wrap gap-1.5 shrink-0">
          {OWNER_QUICK_PROMPTS.map((q) => (
            <button
              key={q}
              type="button"
              onClick={() => void handleSend(q)}
              className="px-2.5 py-1 rounded-lg bg-[#ECF6F0] hover:bg-[#DCEFE4] dark:bg-[#163125] text-[11px] font-medium text-[#123D2B] dark:text-emerald-200 cursor-pointer"
            >
              {q}
            </button>
          ))}
        </div>

        {/* Target tx selector for proof inspection */}
        <div className="px-4 pt-2 bg-white dark:bg-[#12221B] border-t border-[#DCE5DF] dark:border-[#1E362B] flex items-center gap-2 text-[11px] shrink-0">
          <span className="text-[#607368] whitespace-nowrap">Vérifier un reçu contre :</span>
          <select
            value={selectedTxId}
            onChange={(e) => setSelectedTxId(e.target.value)}
            className="flex-1 min-w-0 rounded-lg border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0D1A14] px-2 py-1 text-[11px] font-mono outline-none"
          >
            <option value="">Inspection libre (sans transaction liée)</option>
            {transactions.slice(0, 40).map((tx) => (
              <option key={tx.id} value={tx.id}>
                {tx.reference} · {tx.totalToPay.toLocaleString('fr-FR')} FCFA · {tx.status}
              </option>
            ))}
          </select>
        </div>

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSend();
          }}
          className="p-3 bg-white dark:bg-[#12221B] flex items-end gap-2 shrink-0"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,application/pdf"
            className="hidden"
            onChange={(e) => void handleAnalyzeProof(e)}
          />
          <button
            type="button"
            disabled={analyzingProof || sending}
            onClick={() => fileInputRef.current?.click()}
            title="Inspecter un justificatif client"
            className="p-2.5 rounded-xl border border-[#CED9D2] dark:border-[#244134] hover:bg-[#ECF6F0] dark:hover:bg-[#163125] cursor-pointer disabled:opacity-50"
          >
            <Paperclip className="w-4 h-4 text-[#123D2B] dark:text-emerald-200" />
          </button>
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ex: Détecte les anomalies, ou prépare la validation du paiement..."
            className="flex-1 rounded-xl border border-[#CED9D2] dark:border-[#244134] bg-[#F9FBF9] dark:bg-[#0D1A14] px-3.5 py-2.5 text-xs outline-none focus:border-[#16834B]"
          />
          <button
            type="submit"
            disabled={!input.trim() || sending || analyzingProof}
            className="px-4 py-2.5 rounded-xl bg-[#F28C28] hover:bg-[#dc7a1a] disabled:opacity-50 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Envoyer</span>
          </button>
        </form>
      </div>

      {/* RIGHT: Pending Human-Approval Queue & Alerts */}
      <div className="lg:col-span-5 xl:col-span-4 space-y-4">
        <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display font-bold text-sm text-[#123D2B] dark:text-white">
              Propositions en attente ({pendingProposalsCount})
            </h3>
            <span className="text-[10px] font-bold text-[#F28C28]">Niveau 2 / 3</span>
          </div>
          <p className="text-[11px] text-[#607368]">
            Aucune action financière, de statut, de suspension ou de suppression n’est exécutée sans votre clic explicite.
          </p>

          {proposals.length === 0 ? (
            <div className="text-xs text-[#607368] text-center py-6 bg-[#F7F9F7] dark:bg-[#0D1A14] rounded-xl">
              Aucune proposition générée pour le moment. Demandez par exemple à CORIA de vérifier les paiements en attente.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
              {proposals.map((prop) => (
                <div
                  key={prop.id}
                  className={`p-3 rounded-xl border text-xs space-y-2 ${
                    prop.status === 'EN_ATTENTE_VALIDATION'
                      ? 'border-[#F28C28]/50 bg-orange-50/40 dark:bg-orange-950/20'
                      : prop.status === 'APPROUVE'
                      ? 'border-emerald-200 bg-emerald-50/40 dark:bg-emerald-950/20'
                      : 'border-slate-200 bg-slate-50/60 dark:bg-slate-900/40 opacity-80'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-bold text-[#123D2B] dark:text-white">{prop.title}</div>
                    <span className="text-[10px] font-mono font-bold shrink-0 px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/10">
                      N{prop.autonomyLevel}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#4B5B52] dark:text-[#A9BEB2]">
                    Cible : <span className="font-mono font-semibold">{prop.targetRef}</span>
                    {prop.amount ? ` · ${formatFcfa(prop.amount)}` : ''}
                  </div>
                  <div className="text-[11px]">{prop.reason}</div>
                  <div className="text-[10px] text-[#607368]">
                    Conséquence : {prop.consequences}
                  </div>

                  {prop.status === 'EN_ATTENTE_VALIDATION' ? (
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setConfirmProposal(prop)}
                        className="flex-1 py-1.5 rounded-lg bg-[#16834B] hover:bg-[#126b3d] text-white font-bold text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Approuver</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRejectProposal(prop)}
                        className="flex-1 py-1.5 rounded-lg bg-white dark:bg-[#102019] border border-rose-300 text-rose-600 font-bold text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Refuser</span>
                      </button>
                    </div>
                  ) : (
                    <div className="text-[10px] font-bold pt-1">
                      {prop.status === 'APPROUVE' ? (
                        <span className="text-[#16834B]">✓ Approuvée et exécutée</span>
                      ) : (
                        <span className="text-rose-600">✕ Refusée</span>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Latest Detected Anomalies */}
        <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center gap-1.5 font-display font-bold text-sm text-[#123D2B] dark:text-white">
            <ShieldAlert className="w-4 h-4 text-[#F28C28]" />
            <span>Signaux & anomalies ({latestAnomalies.length})</span>
          </div>
          {latestAnomalies.length === 0 ? (
            <p className="text-[11px] text-[#607368]">
              Cliquez sur « Détecter les anomalies et signaux à vérifier » pour lancer un contrôle complet des doublons, montants, délais et accès.
            </p>
          ) : (
            <div className="space-y-2 max-h-56 overflow-y-auto">
              {latestAnomalies.map((a) => (
                <div
                  key={a.id}
                  className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-[11px]"
                >
                  <div className="font-bold text-amber-900 dark:text-amber-200">{a.title}</div>
                  <div className="text-[#4B5B52] dark:text-[#A9BEB2] mt-0.5">{a.description}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Explicit Human Confirmation Modal for Level 2/3 Actions */}
      {confirmProposal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#12221B] border border-[#DCE5DF] dark:border-[#1E362B] rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-6 h-6 text-[#F28C28] shrink-0 mt-0.5" />
              <div>
                <h4 className="font-display font-extrabold text-base text-[#123D2B] dark:text-white">
                  Confirmer l’exécution (Niveau {confirmProposal.autonomyLevel})
                </h4>
                <p className="text-xs text-[#607368] mt-1">
                  Cette opération va être enregistrée dans le journal d’audit officiel CORIAPAY.
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#F7F9F7] dark:bg-[#0D1A14] border border-[#DCE5DF] dark:border-[#1E362B] text-xs space-y-1.5">
              <div>
                <span className="text-[#607368]">Action : </span>
                <span className="font-bold">{confirmProposal.title}</span>
              </div>
              <div>
                <span className="text-[#607368]">Référence cible : </span>
                <span className="font-mono font-bold">{confirmProposal.targetRef}</span>
              </div>
              {confirmProposal.amount && (
                <div>
                  <span className="text-[#607368]">Montant concerné : </span>
                  <span className="font-mono font-bold text-[#16834B]">
                    {formatFcfa(confirmProposal.amount)}
                  </span>
                </div>
              )}
              <div>
                <span className="text-[#607368]">Conséquence : </span>
                <span>{confirmProposal.consequences}</span>
              </div>
            </div>

            <div className="flex gap-2.5 justify-end">
              <button
                type="button"
                disabled={Boolean(executingPropId)}
                onClick={() => setConfirmProposal(null)}
                className="px-4 py-2 rounded-xl border border-[#DCE5DF] dark:border-[#244134] text-xs font-bold cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={Boolean(executingPropId)}
                onClick={() => void executeApprovedProposal(confirmProposal)}
                className="px-4 py-2 rounded-xl bg-[#16834B] hover:bg-[#126b3d] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {executingPropId && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Approuver et exécuter</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
