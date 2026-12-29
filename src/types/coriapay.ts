export type UserRole = 'USER' | 'ADMIN';
export type KycStatus = 'NON_VERIFIE' | 'EN_ATTENTE' | 'VERIFIE' | 'REJETE';
export type TransactionStatus =
  | 'EN_ATTENTE'
  | 'EN_VERIFICATION'
  | 'EN_TRAITEMENT'
  | 'TERMINEE'
  | 'REJETEE';
export type TransactionPaymentStatus = 'EN_ATTENTE' | 'DECLARE' | 'CONFIRME' | 'REJETE';
export type PaymentDeclarationStatus = 'EN_ATTENTE' | 'CONFIRME' | 'REJETE';
export type TicketCategory = 'TRANSFERT' | 'PAIEMENT' | 'GENERAL' | 'RECLAMATION';
export type TicketStatus = 'OUVERT' | 'EN_COURS' | 'RESOLU' | 'CLOTURE';
export type RefundStatus = 'EN_ATTENTE' | 'APPROUVE' | 'EFFECTUE' | 'REJETE';
export type AppLanguage = 'fr' | 'en';
export type AppTheme = 'light' | 'dark' | 'system';

export interface UserProfile {
  uid: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  countryCode: string;
  city: string;
  birthDate: string;
  role: UserRole;
  kycStatus: KycStatus;
  emailVerified: boolean;
  phoneVerified: boolean;
  language: AppLanguage;
  theme: AppTheme;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Country {
  id: string;
  code: string;
  name: string;
  dialCode: string;
  currency: string;
  flag: string;
  active: boolean;
  isLaunchCountry: boolean;
  phoneLength: number;
  minAmount: number;
  maxAmount: number;
}

export interface Operator {
  id: string;
  countryCode: string;
  name: string;
  shortCode: string;
  color: string;
  accentColor: string;
  description: string;
  logoUrl?: string;
  apiConnected: boolean;
  active: boolean;
  canSend: boolean;
  canReceive: boolean;
}

export interface PricingRule {
  id: string;
  sourceCountry: string;
  destCountry: string;
  sourceOperatorId: string; // '*' means any operator in country
  destOperatorId: string;   // '*' means any operator in country
  minAmount: number;        // integer FCFA
  maxAmount: number;        // integer FCFA
  fixedFee: number;         // integer FCFA
  percentFeeBps: number;    // basis points (100 = 1.00%)
  minFee: number;           // integer FCFA
  maxFee: number;           // integer FCFA
  partnerCostBps: number;   // basis points
  partnerFixedCost: number; // integer FCFA
  active: boolean;
  label: string;
}

export interface MerchantAccount {
  id: string;
  countryCode: string;
  operatorId: string;
  accountName: string;
  accountNumber: string;
  instructions: string;
  verified: boolean;
  active: boolean;
}

export interface PricingQuote {
  amount: number;
  fee: number;
  totalToPay: number;
  estimatedReceived: number;
  partnerCost: number;
  netRevenue: number;
  pricingRuleId: string;
  pricingRuleLabel: string;
  fixedFee: number;
  percentFeeBps: number;
  quoteSignature: string;
  quotedAt: string;
}

export interface TransferTransaction {
  id: string;
  reference: string;
  idempotencyKey?: string;
  userId: string;
  userEmail: string;
  sourceCountry: string;
  destCountry: string;
  sourceOperatorId: string;
  sourceOperatorName: string;
  destOperatorId: string;
  destOperatorName: string;
  senderName: string;
  senderPhone: string;
  recipientName: string;
  recipientPhone: string;
  amount: number;
  fee: number;
  totalToPay: number;
  estimatedReceived: number;
  partnerCost: number;
  netRevenue: number;
  pricingRuleId: string;
  quoteSignature: string;
  status: TransactionStatus;
  paymentStatus: TransactionPaymentStatus;
  attachmentName?: string;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TransactionHistoryEvent {
  id?: string;
  oldStatus: string;
  newStatus: string;
  actorUid: string;
  actorRole: string;
  origin: string;
  comment: string;
  createdAt?: unknown;
}

export interface PaymentDeclaration {
  id: string;
  transactionId: string;
  transactionRef: string;
  userId: string;
  operatorId: string;
  operatorName: string;
  payerPhone: string;
  payerName: string;
  paymentReference: string;
  amount: number;
  paidAt: string;
  proofName: string;
  status: PaymentDeclarationStatus;
  reviewedBy?: string;
  reviewComment?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CommissionRecord {
  id: string;
  transactionId: string;
  transactionRef: string;
  sourceCountry: string;
  destCountry: string;
  operatorId: string;
  grossFee: number;
  partnerCost: number;
  netRevenue: number;
  createdAt?: unknown;
}

export interface TreasuryAccount {
  id: string;
  countryCode: string;
  currency: string;
  receivedTotal: number;
  sentTotal: number;
  availableBalance: number;
  pendingAmount: number;
  refundedTotal: number;
  reconciliationGap: number;
  updatedAt?: unknown;
}

export interface TreasuryEntry {
  id: string;
  countryCode: string;
  entryType: 'CREDIT_RECU' | 'DEBIT_ENVOI' | 'FRAIS_COMMISSION' | 'REMBOURSEMENT' | 'AJUSTEMENT';
  debitAccount: string;
  creditAccount: string;
  amount: number;
  transactionRef?: string;
  description: string;
  actorUid: string;
  createdAt?: unknown;
}

export interface KycSubmission {
  id: string;
  userId: string;
  fullName: string;
  birthDate: string;
  phone: string;
  idType: 'CNI' | 'PASSEPORT' | 'PERMIS' | 'CARTE_CONSULAIRE';
  idNumber: string;
  documentName: string;
  status: 'EN_ATTENTE' | 'VERIFIE' | 'REJETE';
  reviewComment?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SupportTicket {
  id: string;
  reference: string;
  userId: string;
  userEmail: string;
  category: TicketCategory;
  subject: string;
  description: string;
  transactionRef?: string;
  status: TicketStatus;
  assignedTo?: string;
  lastReply?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RefundRecord {
  id: string;
  reference: string;
  transactionId: string;
  transactionRef: string;
  userId: string;
  amount: number;
  reason: string;
  status: RefundStatus;
  actorUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface NotificationItem {
  id: string;
  userId: string;
  type: 'TRANSFERT' | 'PAIEMENT' | 'SECURITE' | 'ASSISTANCE' | 'REMBOURSEMENT' | 'KYC' | 'COMPTE';
  title: string;
  message: string;
  transactionRef?: string;
  read: boolean;
  createdAt?: unknown;
}

export interface AuditLog {
  id: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  createdAt?: unknown;
}

export interface AppSettings {
  id: string;
  requireTransferScreenshot: boolean;
  maintenanceMode: boolean;
  supportEmail: string;
  supportHours: string;
  defaultLanguage: AppLanguage;
  environmentLabel: 'DEVELOPPEMENT' | 'TEST' | 'PRODUCTION';
}

export type AppRoute =
  | 'home'
  | 'login'
  | 'register'
  | 'forgot-password'
  | 'verify-email'
  | 'dashboard'
  | 'new-transfer'
  | 'confirm-transfer'
  | 'payment'
  | 'transactions'
  | 'history'
  | 'notifications'
  | 'profile'
  | 'kyc'
  | 'support'
  | 'settings';

export type AdminTab =
  | 'coria'
  | 'overview'
  | 'transactions'
  | 'requests'
  | 'payments'
  | 'users'
  | 'countries'
  | 'operators'
  | 'pricing'
  | 'commissions'
  | 'treasury'
  | 'refunds'
  | 'tickets'
  | 'notifications'
  | 'reports'
  | 'settings'
  | 'audit';
