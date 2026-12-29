import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../firebase';
import type {
  CoriaAdminProposal,
  CoriaAnomalyAlert,
  CoriaConfidenceLabel,
  CoriaConversation,
  CoriaDraftComplaint,
  CoriaLanguage,
  CoriaMessage,
  CoriaMode,
  CoriaProofAnalysisResult,
  CoriaStatSnapshot,
} from '../types/coria';
import type {
  AppSettings,
  Country,
  Operator,
  PaymentDeclaration,
  PricingRule,
  SupportTicket,
  TransferTransaction,
  UserProfile,
} from '../types/coriapay';

function toIsoSafe(val: unknown): string | undefined {
  if (!val) return undefined;
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (val instanceof Date) return val.toISOString();
  return undefined;
}

export function serializeTxForCoria(tx: TransferTransaction) {
  return {
    id: tx.id,
    reference: tx.reference,
    userId: tx.userId,
    userEmail: tx.userEmail,
    sourceCountry: tx.sourceCountry,
    destCountry: tx.destCountry,
    sourceOperatorId: tx.sourceOperatorId,
    sourceOperatorName: tx.sourceOperatorName,
    destOperatorId: tx.destOperatorId,
    destOperatorName: tx.destOperatorName,
    senderName: tx.senderName,
    recipientName: tx.recipientName,
    recipientPhone: tx.recipientPhone,
    amount: tx.amount,
    fee: tx.fee,
    totalToPay: tx.totalToPay,
    partnerCost: tx.partnerCost,
    netRevenue: tx.netRevenue,
    status: tx.status,
    paymentStatus: tx.paymentStatus,
    createdAtIso: toIsoSafe(tx.createdAt),
  };
}

export function serializeTicketForCoria(t: SupportTicket) {
  return {
    id: t.id,
    reference: t.reference,
    category: t.category,
    subject: t.subject,
    description: t.description?.slice(0, 1000),
    transactionRef: t.transactionRef,
    status: t.status,
    userId: t.userId,
    lastReply: t.lastReply?.slice(0, 500),
    createdAtIso: toIsoSafe(t.createdAt),
  };
}

export function serializePaymentForCoria(p: PaymentDeclaration) {
  return {
    id: p.id,
    transactionId: p.transactionId,
    transactionRef: p.transactionRef,
    operatorName: p.operatorName,
    paymentReference: p.paymentReference,
    payerPhone: p.payerPhone,
    payerName: p.payerName,
    amount: p.amount,
    status: p.status,
    proofName: p.proofName,
    createdAtIso: toIsoSafe(p.createdAt),
  };
}

export interface CoriaClientApiResponse {
  text: string;
  confidenceLabel?: CoriaConfidenceLabel;
  draftComplaint?: CoriaDraftComplaint;
  suggestedRoute?: string;
}

export interface CoriaOwnerApiResponse {
  text: string;
  confidenceLabel?: CoriaConfidenceLabel;
  proposals?: CoriaAdminProposal[];
  anomalies?: CoriaAnomalyAlert[];
  statsSnapshot?: CoriaStatSnapshot;
}

export async function sendCoriaClientMessage(params: {
  message: string;
  language: CoriaLanguage;
  authenticated: boolean;
  userId?: string;
  userName?: string;
  currentRoute?: string;
  history: CoriaMessage[];
  countries: Country[];
  operators: Operator[];
  pricingRules: PricingRule[];
  settings: AppSettings;
  myTransactions: TransferTransaction[];
  myTickets: SupportTicket[];
}): Promise<CoriaClientApiResponse> {
  const res = await fetch('/api/coria/client', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: params.message,
      language: params.language,
      authenticated: params.authenticated,
      userId: params.userId,
      userName: params.userName,
      currentRoute: params.currentRoute,
      history: params.history.slice(-10).map((m) => ({
        role: m.role,
        text: m.text.slice(0, 3500),
      })),
      catalog: {
        countries: params.countries.map((c) => ({
          code: c.code,
          name: c.name,
          dialCode: c.dialCode,
          currency: c.currency,
          active: c.active,
          minAmount: c.minAmount,
          maxAmount: c.maxAmount,
        })),
        operators: params.operators.map((o) => ({
          id: o.id,
          countryCode: o.countryCode,
          name: o.name,
          shortCode: o.shortCode,
          active: o.active,
          canSend: o.canSend,
          canReceive: o.canReceive,
        })),
        pricingRules: params.pricingRules.map((r) => ({
          id: r.id,
          sourceCountry: r.sourceCountry,
          destCountry: r.destCountry,
          sourceOperatorId: r.sourceOperatorId,
          destOperatorId: r.destOperatorId,
          minAmount: r.minAmount,
          maxAmount: r.maxAmount,
          fixedFee: r.fixedFee,
          percentFeeBps: r.percentFeeBps,
          minFee: r.minFee,
          maxFee: r.maxFee,
          active: r.active,
          label: r.label,
        })),
        requireTransferScreenshot: params.settings.requireTransferScreenshot,
        supportEmail: params.settings.supportEmail,
        supportHours: params.settings.supportHours,
      },
      myTransactions: params.authenticated
        ? params.myTransactions.slice(0, 60).map(serializeTxForCoria)
        : [],
      myTickets: params.authenticated
        ? params.myTickets.slice(0, 30).map(serializeTicketForCoria)
        : [],
    }),
  });

  const data = (await res.json().catch(() => ({}))) as Partial<CoriaClientApiResponse> & {
    message?: string;
  };
  if (!res.ok) {
    throw new Error(data.message || 'CORIA est temporairement indisponible.');
  }
  return {
    text: data.text || 'Je reste à votre disposition.',
    confidenceLabel: data.confidenceLabel,
    draftComplaint: data.draftComplaint,
    suggestedRoute: data.suggestedRoute,
  };
}

export async function sendCoriaOwnerMessage(
  ownerSessionToken: string,
  params: {
    message: string;
    language: CoriaLanguage;
    history: CoriaMessage[];
    countries: Country[];
    operators: Operator[];
    pricingRules: PricingRule[];
    transactions: TransferTransaction[];
    payments: PaymentDeclaration[];
    tickets: SupportTicket[];
    kycPendingCount: number;
    users: UserProfile[];
    recentAuthFailures: number;
  }
): Promise<CoriaOwnerApiResponse> {
  const res = await fetch('/api/coria/owner', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${ownerSessionToken}`,
    },
    body: JSON.stringify({
      message: params.message,
      language: params.language,
      history: params.history.slice(-10).map((m) => ({
        role: m.role,
        text: m.text.slice(0, 3500),
      })),
      catalog: {
        countries: params.countries.map((c) => ({
          code: c.code,
          name: c.name,
          dialCode: c.dialCode,
          currency: c.currency,
          active: c.active,
        })),
        operators: params.operators.map((o) => ({
          id: o.id,
          countryCode: o.countryCode,
          name: o.name,
          shortCode: o.shortCode,
          active: o.active,
        })),
        pricingRules: params.pricingRules.map((r) => ({
          id: r.id,
          sourceCountry: r.sourceCountry,
          destCountry: r.destCountry,
          sourceOperatorId: r.sourceOperatorId,
          destOperatorId: r.destOperatorId,
          minAmount: r.minAmount,
          maxAmount: r.maxAmount,
          fixedFee: r.fixedFee,
          percentFeeBps: r.percentFeeBps,
          minFee: r.minFee,
          maxFee: r.maxFee,
          partnerCostBps: r.partnerCostBps,
          partnerFixedCost: r.partnerFixedCost,
          active: r.active,
          label: r.label,
        })),
      },
      transactions: params.transactions.slice(0, 200).map(serializeTxForCoria),
      payments: params.payments.slice(0, 200).map(serializePaymentForCoria),
      tickets: params.tickets.slice(0, 120).map(serializeTicketForCoria),
      kycPendingCount: params.kycPendingCount,
      users: params.users.slice(0, 200).map((u) => ({
        uid: u.uid,
        email: u.email,
        fullName: `${u.firstName || ''} ${u.lastName || ''}`.trim(),
        kycStatus: u.kycStatus,
      })),
      recentAuthFailures: params.recentAuthFailures,
    }),
  });

  const data = (await res.json().catch(() => ({}))) as Partial<CoriaOwnerApiResponse> & {
    message?: string;
    error?: string;
  };
  if (res.status === 401) {
    throw new Error('OWNER_UNAUTHORIZED');
  }
  if (!res.ok) {
    throw new Error(data.message || 'CORIA Copilote est temporairement indisponible.');
  }
  return {
    text: data.text || 'Analyse effectuée.',
    confidenceLabel: data.confidenceLabel,
    proposals: data.proposals || [],
    anomalies: data.anomalies,
    statsSnapshot: data.statsSnapshot,
  };
}

export async function analyzeCoriaProof(params: {
  fileName: string;
  mimeType: string;
  base64Data: string;
  language: CoriaLanguage;
  expectedTransaction?: TransferTransaction;
  existingPaymentReferences?: string[];
}): Promise<CoriaProofAnalysisResult> {
  const res = await fetch('/api/coria/analyze-proof', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fileName: params.fileName,
      mimeType: params.mimeType,
      base64Data: params.base64Data,
      language: params.language,
      expectedTransaction: params.expectedTransaction
        ? serializeTxForCoria(params.expectedTransaction)
        : undefined,
      existingPaymentReferences: params.existingPaymentReferences || [],
    }),
  });

  const data = (await res.json().catch(() => ({}))) as Partial<CoriaProofAnalysisResult> & {
    message?: string;
  };
  if (!res.ok) {
    throw new Error(data.message || "Impossible d'analyser ce justificatif pour le moment.");
  }
  return data as CoriaProofAnalysisResult;
}

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Lecture du fichier impossible.'));
      }
    };
    reader.onerror = () => reject(new Error('Erreur de lecture du fichier.'));
    reader.readAsDataURL(file);
  });
}

// ---------- Firestore persistence for CORIA conversations & proposals ----------

function sanitizeForFirestore<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj)) as T;
}

export async function fetchCoriaConversations(
  userId: string,
  mode: CoriaMode
): Promise<CoriaConversation[]> {
  if (!userId) return [];
  const q = query(
    collection(db, 'coriaConversations'),
    where('userId', '==', userId),
    where('mode', '==', mode),
    orderBy('updatedAt', 'desc')
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data() as CoriaConversation);
}

export async function saveCoriaConversation(conv: CoriaConversation): Promise<void> {
  if (!conv.userId || !conv.id) return;
  const ref = doc(db, 'coriaConversations', conv.id);
  const safeMessages = sanitizeForFirestore(conv.messages.slice(-80));
  const payload = {
    id: conv.id,
    userId: conv.userId,
    mode: conv.mode,
    language: conv.language,
    title: conv.title.slice(0, 150) || 'Conversation CORIA',
    messages: safeMessages,
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(ref, payload);
  } catch {
    await setDoc(ref, {
      ...payload,
      createdAt: serverTimestamp(),
    });
  }
}

export async function deleteCoriaConversation(convId: string): Promise<void> {
  await deleteDoc(doc(db, 'coriaConversations', convId));
}

export async function fetchCoriaProposals(): Promise<CoriaAdminProposal[]> {
  const q = query(collection(db, 'coriaProposals'), orderBy('createdAt', 'desc'));
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data() as CoriaAdminProposal);
}

export async function saveCoriaProposal(prop: CoriaAdminProposal): Promise<void> {
  const safe = sanitizeForFirestore({
    ...prop,
    status: 'EN_ATTENTE_VALIDATION',
    createdBy: 'CORIA',
  });
  await setDoc(doc(db, 'coriaProposals', prop.id), safe);
}

export async function updateCoriaProposalStatus(
  propId: string,
  status: 'APPROUVE' | 'REFUSE',
  reviewedBy: string
): Promise<void> {
  await updateDoc(doc(db, 'coriaProposals', propId), {
    status,
    reviewedBy,
    reviewedAt: new Date().toISOString(),
  });
}
