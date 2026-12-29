import type { TicketCategory } from './coriapay';

export type CoriaLanguage = 'fr' | 'en' | 'ha';
export type CoriaMode = 'CLIENT' | 'OWNER';

export type CoriaConfidenceLabel =
  | 'VERIFIE'
  | 'DECLARE'
  | 'ANALYSE_AUTO'
  | 'HYPOTHESE'
  | 'RECOMMANDATION'
  | 'EN_ATTENTE_AUTORISATION'
  | 'EXECUTE';

export type ProofVerdict =
  | 'COHERENT'
  | 'PARTIELLEMENT_COHERENT'
  | 'INCOHERENT'
  | 'INSUFFISANT'
  | 'VERIFICATION_HUMAINE_NECESSAIRE';

export type ComplaintPriority = 'FAIBLE' | 'NORMALE' | 'ELEVEE' | 'CRITIQUE';

export type ComplaintCategory =
  | 'PAIEMENT_NON_RECONNU'
  | 'TRANSFERT_NON_RECU'
  | 'TRANSACTION_BLOQUEE'
  | 'ERREUR_MONTANT'
  | 'ERREUR_BENEFICIAIRE'
  | 'PROBLEME_REMBOURSEMENT'
  | 'PROBLEME_TECHNIQUE'
  | 'SUSPICION_FRAUDE'
  | 'AUTRE';

export interface CoriaProofExtraction {
  amountDetected: number | null;
  currency: string | null;
  dateTime: string | null;
  operator: string | null;
  paymentReference: string | null;
  phoneNumber: string | null;
  senderName: string | null;
  recipientName: string | null;
  displayedStatus: string | null;
  errorMessage: string | null;
  legibility: 'BONNE' | 'MOYENNE' | 'FAIBLE';
  summary: string;
}

export interface CoriaProofCheck {
  field: string;
  expected: string;
  detected: string;
  match: 'OK' | 'ECART' | 'INCONNU';
}

export interface CoriaProofAnalysisResult {
  fileName: string;
  mimeType: string;
  verdict: ProofVerdict;
  verdictLabel: string;
  explanation: string;
  extraction: CoriaProofExtraction;
  checks: CoriaProofCheck[];
  warnings: string[];
  disclaimer: string;
  analyzedAt: string;
  transactionRef?: string;
}

export interface CoriaDraftComplaint {
  complaintCategory: ComplaintCategory;
  ticketCategory: TicketCategory;
  priority: ComplaintPriority;
  subject: string;
  description: string;
  transactionRef?: string;
  createdTicketRef?: string;
}

export type CoriaProposalActionType =
  | 'VALIDATE_PAYMENT'
  | 'REJECT_PAYMENT'
  | 'CREATE_REFUND'
  | 'REJECT_TRANSACTION'
  | 'TRANSITION_TRANSACTION'
  | 'REPLY_TICKET'
  | 'TOGGLE_OPERATOR'
  | 'SUSPEND_USER_REVIEW'
  | 'DELETE_USER_REQUEST';

export interface CoriaAdminProposal {
  id: string;
  actionType: CoriaProposalActionType;
  autonomyLevel: 2 | 3;
  title: string;
  targetType: 'PAYMENT' | 'TRANSACTION' | 'REFUND' | 'TICKET' | 'OPERATOR' | 'USER';
  targetId: string;
  targetRef: string;
  amount?: number;
  proposedStatus?: string;
  reason: string;
  consequences: string;
  status: 'EN_ATTENTE_VALIDATION' | 'APPROUVE' | 'REFUSE';
  createdBy: 'CORIA';
  reviewedBy?: string;
  reviewedAt?: string;
  createdAt: string;
}

export interface CoriaAnomalyAlert {
  id: string;
  type:
    | 'DUPLICATE_PAYMENT_REF'
    | 'AMOUNT_MISMATCH'
    | 'STALLED_TRANSACTION'
    | 'REPEATED_RECIPIENT'
    | 'MULTIPLE_COMPLAINTS'
    | 'SUSPICIOUS_LOGIN_ATTEMPTS';
  priority: ComplaintPriority;
  title: string;
  description: string;
  relatedRefs: string[];
  recommendation: string;
}

export interface CoriaStatSnapshot {
  period: string;
  totalTransactions: number;
  pendingTransactions: number;
  completedTransactions: number;
  rejectedTransactions: number;
  completedVolumeFcfa: number;
  grossFeesFcfa: number;
  partnerCostsFcfa: number;
  netRevenueFcfa: number;
  openTickets: number;
  pendingPayments: number;
  pendingKyc: number;
}

export interface CoriaMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  confidenceLabel?: CoriaConfidenceLabel;
  proofAnalysis?: CoriaProofAnalysisResult;
  draftComplaint?: CoriaDraftComplaint;
  proposals?: CoriaAdminProposal[];
  anomalies?: CoriaAnomalyAlert[];
  statsSnapshot?: CoriaStatSnapshot;
  suggestedRoute?: string;
}

export interface CoriaConversation {
  id: string;
  userId: string;
  mode: CoriaMode;
  language: CoriaLanguage;
  title: string;
  messages: CoriaMessage[];
  updatedAt?: unknown;
  createdAt?: unknown;
}
