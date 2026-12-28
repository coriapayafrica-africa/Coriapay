import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type QueryConstraint,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  AppSettings,
  AuditLog,
  CommissionRecord,
  Country,
  KycSubmission,
  MerchantAccount,
  NotificationItem,
  Operator,
  PaymentDeclaration,
  PricingQuote,
  PricingRule,
  RefundRecord,
  SupportTicket,
  TicketStatus,
  TransactionHistoryEvent,
  TransactionStatus,
  TreasuryAccount,
  TreasuryEntry,
  TransferTransaction,
  UserProfile,
} from '../types/coriapay';
import {
  DEFAULT_APP_SETTINGS,
  DEFAULT_COUNTRIES,
  DEFAULT_OPERATORS,
} from '../config/catalogSeed';
import { makeSafeId } from '../utils/format';

// -------- Backend Express API calls (server-side pricing & refs) --------

export async function requestServerQuote(params: {
  sourceCountry: string;
  destCountry: string;
  sourceOperatorId: string;
  destOperatorId: string;
  amount: number;
  pricingRules: PricingRule[];
}): Promise<PricingQuote> {
  const response = await fetch('/api/pricing/quote', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.message || 'Impossible de calculer les frais pour ce transfert.');
  }
  return data as PricingQuote;
}

export async function requestTransactionReference(quote: {
  sourceCountry: string;
  destCountry: string;
  sourceOperatorId: string;
  destOperatorId: string;
  amount: number;
  fee: number;
  totalToPay: number;
  pricingRuleId: string;
  quoteSignature: string;
}): Promise<{ transactionId: string; reference: string }> {
  const response = await fetch('/api/transactions/reference', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(quote),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.message || 'Impossible de générer la référence de transfert.');
  }
  return data;
}

export async function requestSupportReference(): Promise<{
  ticketId: string;
  reference: string;
}> {
  const response = await fetch('/api/tickets/reference', { method: 'POST' });
  const data = await response.json();
  if (!response.ok) throw new Error('Impossible de générer la référence du ticket.');
  return data;
}

export async function requestRefundReference(): Promise<{
  refundId: string;
  reference: string;
}> {
  const response = await fetch('/api/refunds/reference', { method: 'POST' });
  const data = await response.json();
  if (!response.ok) throw new Error('Impossible de générer la référence du remboursement.');
  return data;
}

// -------- Firestore helpers --------

async function safeList<T>(colName: string, constraints: QueryConstraint[] = []): Promise<T[]> {
  try {
    const q = query(collection(db, colName), ...constraints);
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as T);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colName);
  }
}

export async function loadCatalogData(): Promise<{
  countries: Country[];
  operators: Operator[];
  pricingRules: PricingRule[];
  settings: AppSettings;
}> {
  try {
    const [countriesSnap, operatorsSnap, pricingSnap, settingSnap] = await Promise.all([
      getDocs(query(collection(db, 'countries'), limit(100))),
      getDocs(query(collection(db, 'operators'), limit(200))),
      getDocs(query(collection(db, 'pricingRules'), limit(200))),
      getDoc(doc(db, 'appSettings', 'platform')),
    ]);

    const countries = countriesSnap.empty
      ? DEFAULT_COUNTRIES
      : countriesSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Country, 'id'>) }));

    const operators = operatorsSnap.empty
      ? DEFAULT_OPERATORS
      : operatorsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Operator, 'id'>) }));

    const pricingRules = pricingSnap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Omit<PricingRule, 'id'>) })
    );

    const settings: AppSettings = settingSnap.exists()
      ? ({ id: settingSnap.id, ...(settingSnap.data() as Omit<AppSettings, 'id'>) })
      : DEFAULT_APP_SETTINGS;

    return { countries, operators, pricingRules, settings };
  } catch {
    return {
      countries: DEFAULT_COUNTRIES,
      operators: DEFAULT_OPERATORS,
      pricingRules: [],
      settings: DEFAULT_APP_SETTINGS,
    };
  }
}

export async function loadMerchantAccounts(): Promise<MerchantAccount[]> {
  return safeList<MerchantAccount>('merchantAccounts', [limit(100)]);
}

// -------- Seeding initial catalog by Admin (explicit action) --------

export async function seedInitialCatalogByAdmin(adminUid: string, adminEmail: string): Promise<void> {
  const batch = writeBatch(db);
  for (const country of DEFAULT_COUNTRIES) {
    batch.set(doc(db, 'countries', country.id), country, { merge: true });
  }
  for (const op of DEFAULT_OPERATORS) {
    batch.set(doc(db, 'operators', op.id), op, { merge: true });
  }
  batch.set(doc(db, 'appSettings', 'platform'), DEFAULT_APP_SETTINGS, { merge: true });
  const logId = makeSafeId('log');
  batch.set(doc(db, 'auditLogs', logId), {
    id: logId,
    actorUid: adminUid,
    actorEmail: adminEmail,
    action: 'SEED_CATALOG',
    targetType: 'CATALOG',
    targetId: 'platform',
    summary: 'Initialisation du référentiel pays et opérateurs (Bénin, Niger + pays d’expansion)',
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'countries/operators');
  }
}

// -------- User Transactions --------

export async function fetchUserTransactions(uid: string): Promise<TransferTransaction[]> {
  const rows = await safeList<TransferTransaction>('transactions', [
    where('userId', '==', uid),
    limit(100),
  ]);
  return rows.sort((a, b) => getMillis(b.createdAt) - getMillis(a.createdAt));
}

export async function fetchTransactionHistory(txId: string): Promise<TransactionHistoryEvent[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'transactions', txId, 'history'), limit(50))
    );
    const items = snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Omit<TransactionHistoryEvent, 'id'>) })
    );
    return items.sort((a, b) => getMillis(a.createdAt) - getMillis(b.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `transactions/${txId}/history`);
  }
}

export async function createTransferRequest(params: {
  txId: string;
  reference: string;
  idempotencyKey: string;
  user: UserProfile;
  sourceCountry: string;
  destCountry: string;
  sourceOperator: Operator;
  destOperator: Operator;
  senderName: string;
  senderPhone: string;
  recipientName: string;
  recipientPhone: string;
  quote: PricingQuote;
  attachmentName?: string;
}): Promise<TransferTransaction> {
  const batch = writeBatch(db);
  const txRef = doc(db, 'transactions', params.txId);
  const histRef = doc(db, 'transactions', params.txId, 'history', makeSafeId('evt'));
  const notifId = makeSafeId('ntf');
  const notifRef = doc(db, 'notifications', notifId);

  const txDoc: TransferTransaction = {
    id: params.txId,
    reference: params.reference,
    idempotencyKey: params.idempotencyKey,
    userId: params.user.uid,
    userEmail: params.user.email,
    sourceCountry: params.sourceCountry,
    destCountry: params.destCountry,
    sourceOperatorId: params.sourceOperator.id,
    sourceOperatorName: params.sourceOperator.name,
    destOperatorId: params.destOperator.id,
    destOperatorName: params.destOperator.name,
    senderName: params.senderName.trim(),
    senderPhone: params.senderPhone.trim(),
    recipientName: params.recipientName.trim(),
    recipientPhone: params.recipientPhone.trim(),
    amount: params.quote.amount,
    fee: params.quote.fee,
    totalToPay: params.quote.totalToPay,
    estimatedReceived: params.quote.estimatedReceived,
    partnerCost: params.quote.partnerCost,
    netRevenue: params.quote.netRevenue,
    pricingRuleId: params.quote.pricingRuleId,
    quoteSignature: params.quote.quoteSignature,
    status: 'EN_ATTENTE',
    paymentStatus: 'EN_ATTENTE',
    ...(params.attachmentName ? { attachmentName: params.attachmentName } : {}),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  batch.set(txRef, txDoc);
  batch.set(histRef, {
    oldStatus: 'NOUVELLE',
    newStatus: 'EN_ATTENTE',
    actorUid: params.user.uid,
    actorRole: params.user.role,
    origin: 'CLIENT_WEB',
    comment: 'Demande de transfert enregistrée. En attente de paiement client.',
    createdAt: serverTimestamp(),
  });
  batch.set(notifRef, {
    id: notifId,
    userId: params.user.uid,
    type: 'TRANSFERT',
    title: `Demande créée (${params.reference})`,
    message: `Votre demande de ${params.quote.amount.toLocaleString('fr-FR')} FCFA est enregistrée. Procédez au paiement pour démarrer la vérification.`,
    transactionRef: params.reference,
    read: false,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return txDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `transactions/${params.txId}`);
  }
}

export async function submitPaymentDeclaration(params: {
  tx: TransferTransaction;
  userId: string;
  operatorId: string;
  operatorName: string;
  payerPhone: string;
  payerName: string;
  paymentReference: string;
  amount: number;
  paidAt: string;
  proofName: string;
}): Promise<void> {
  const paymentId = makeSafeId('pay');
  const notifId = makeSafeId('ntf');
  const batch = writeBatch(db);

  batch.set(doc(db, 'payments', paymentId), {
    id: paymentId,
    transactionId: params.tx.id,
    transactionRef: params.tx.reference,
    userId: params.userId,
    operatorId: params.operatorId,
    operatorName: params.operatorName,
    payerPhone: params.payerPhone.trim(),
    payerName: params.payerName.trim(),
    paymentReference: params.paymentReference.trim(),
    amount: Math.round(params.amount),
    paidAt: params.paidAt,
    proofName: params.proofName,
    status: 'EN_ATTENTE',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'transactions', params.tx.id), {
    status: 'EN_VERIFICATION',
    paymentStatus: 'DECLARE',
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'transactions', params.tx.id, 'history', makeSafeId('evt')), {
    oldStatus: params.tx.status,
    newStatus: 'EN_VERIFICATION',
    actorUid: params.userId,
    actorRole: 'USER',
    origin: 'DECLARATION_PAIEMENT',
    comment: `Paiement déclaré (réf opérateur: ${params.paymentReference.trim()}). En attente de vérification manuelle par l'administration.`,
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'notifications', notifId), {
    id: notifId,
    userId: params.userId,
    type: 'PAIEMENT',
    title: `Paiement déclaré (${params.tx.reference})`,
    message: 'Votre preuve de paiement a été transmise. Elle sera vérifiée par notre équipe avant exécution du transfert.',
    transactionRef: params.tx.reference,
    read: false,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `payments/${paymentId}`);
  }
}

// -------- Notifications --------

export async function fetchUserNotifications(uid: string): Promise<NotificationItem[]> {
  const items = await safeList<NotificationItem>('notifications', [
    where('userId', '==', uid),
    limit(100),
  ]);
  return items.sort((a, b) => getMillis(b.createdAt) - getMillis(a.createdAt));
}

export async function markNotificationRead(notifId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notifId), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notifId}`);
  }
}

// -------- KYC --------

export async function fetchUserKycSubmissions(uid: string): Promise<KycSubmission[]> {
  const items = await safeList<KycSubmission>('kycSubmissions', [
    where('userId', '==', uid),
    limit(20),
  ]);
  return items.sort((a, b) => getMillis(b.createdAt) - getMillis(a.createdAt));
}

export async function submitKycDossier(params: {
  userId: string;
  fullName: string;
  birthDate: string;
  phone: string;
  idType: KycSubmission['idType'];
  idNumber: string;
  documentName: string;
}): Promise<void> {
  const subId = makeSafeId('kyc');
  const notifId = makeSafeId('ntf');
  const batch = writeBatch(db);

  batch.set(doc(db, 'kycSubmissions', subId), {
    id: subId,
    userId: params.userId,
    fullName: params.fullName.trim(),
    birthDate: params.birthDate,
    phone: params.phone.trim(),
    idType: params.idType,
    idNumber: params.idNumber.trim(),
    documentName: params.documentName,
    status: 'EN_ATTENTE',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'users', params.userId), {
    kycStatus: 'EN_ATTENTE',
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'notifications', notifId), {
    id: notifId,
    userId: params.userId,
    type: 'KYC',
    title: 'Dossier KYC soumis',
    message: "Vos documents d'identité ont été envoyés et sont en attente de vérification.",
    read: false,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `kycSubmissions/${subId}`);
  }
}

// -------- Support Tickets & Complaints --------

export async function fetchUserTickets(uid: string): Promise<SupportTicket[]> {
  const items = await safeList<SupportTicket>('supportTickets', [
    where('userId', '==', uid),
    limit(50),
  ]);
  return items.sort((a, b) => getMillis(b.createdAt) - getMillis(a.createdAt));
}

export async function createSupportTicket(params: {
  user: UserProfile;
  category: SupportTicket['category'];
  subject: string;
  description: string;
  transactionRef?: string;
}): Promise<SupportTicket> {
  const { ticketId, reference } = await requestSupportReference();
  const ticket: SupportTicket = {
    id: ticketId,
    reference,
    userId: params.user.uid,
    userEmail: params.user.email,
    category: params.category,
    subject: params.subject.trim(),
    description: params.description.trim(),
    ...(params.transactionRef ? { transactionRef: params.transactionRef.trim() } : {}),
    status: 'OUVERT',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'supportTickets', ticketId), ticket);
    return ticket;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `supportTickets/${ticketId}`);
  }
}

// -------- Admin Data & Actions --------

export async function loadAdminBundle(): Promise<{
  transactions: TransferTransaction[];
  payments: PaymentDeclaration[];
  users: UserProfile[];
  kycSubmissions: KycSubmission[];
  commissions: CommissionRecord[];
  treasuryAccounts: TreasuryAccount[];
  treasuryEntries: TreasuryEntry[];
  refunds: RefundRecord[];
  tickets: SupportTicket[];
  auditLogs: AuditLog[];
  merchantAccounts: MerchantAccount[];
}> {
  const [
    transactions,
    payments,
    users,
    kycSubmissions,
    commissions,
    treasuryAccounts,
    treasuryEntries,
    refunds,
    tickets,
    auditLogs,
    merchantAccounts,
  ] = await Promise.all([
    safeList<TransferTransaction>('transactions', [limit(200)]),
    safeList<PaymentDeclaration>('payments', [limit(200)]),
    safeList<UserProfile>('users', [limit(200)]),
    safeList<KycSubmission>('kycSubmissions', [limit(100)]),
    safeList<CommissionRecord>('commissions', [limit(200)]),
    safeList<TreasuryAccount>('treasuryAccounts', [limit(50)]),
    safeList<TreasuryEntry>('treasuryEntries', [limit(200)]),
    safeList<RefundRecord>('refunds', [limit(100)]),
    safeList<SupportTicket>('supportTickets', [limit(100)]),
    safeList<AuditLog>('auditLogs', [limit(200)]),
    safeList<MerchantAccount>('merchantAccounts', [limit(100)]),
  ]);

  const byDateDesc = <T extends { createdAt?: unknown }>(arr: T[]) =>
    arr.sort((a, b) => getMillis(b.createdAt) - getMillis(a.createdAt));

  return {
    transactions: byDateDesc(transactions),
    payments: byDateDesc(payments),
    users: byDateDesc(users),
    kycSubmissions: byDateDesc(kycSubmissions),
    commissions: byDateDesc(commissions),
    treasuryAccounts,
    treasuryEntries: byDateDesc(treasuryEntries),
    refunds: byDateDesc(refunds),
    tickets: byDateDesc(tickets),
    auditLogs: byDateDesc(auditLogs),
    merchantAccounts,
  };
}

export async function adminLogAction(params: {
  adminUid: string;
  adminEmail: string;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
}): Promise<void> {
  const id = makeSafeId('log');
  try {
    await setDoc(doc(db, 'auditLogs', id), {
      id,
      actorUid: params.adminUid,
      actorEmail: params.adminEmail,
      action: params.action,
      targetType: params.targetType,
      targetId: params.targetId,
      summary: params.summary,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `auditLogs/${id}`);
  }
}

export async function adminSaveCountry(country: Country, adminUid: string, adminEmail: string): Promise<void> {
  try {
    await setDoc(doc(db, 'countries', country.id), country, { merge: true });
    await adminLogAction({
      adminUid,
      adminEmail,
      action: 'UPSERT_COUNTRY',
      targetType: 'COUNTRY',
      targetId: country.id,
      summary: `Pays ${country.name} (${country.code}) — actif: ${country.active ? 'oui' : 'non'}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `countries/${country.id}`);
  }
}

export async function adminSaveOperator(operator: Operator, adminUid: string, adminEmail: string): Promise<void> {
  try {
    await setDoc(doc(db, 'operators', operator.id), operator, { merge: true });
    await adminLogAction({
      adminUid,
      adminEmail,
      action: 'UPSERT_OPERATOR',
      targetType: 'OPERATOR',
      targetId: operator.id,
      summary: `Opérateur ${operator.name} (${operator.countryCode}) — actif: ${operator.active ? 'oui' : 'non'}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `operators/${operator.id}`);
  }
}

export async function adminSavePricingRule(rule: PricingRule, adminUid: string, adminEmail: string): Promise<void> {
  try {
    await setDoc(doc(db, 'pricingRules', rule.id), rule, { merge: true });
    await adminLogAction({
      adminUid,
      adminEmail,
      action: 'UPSERT_PRICING_RULE',
      targetType: 'PRICING_RULE',
      targetId: rule.id,
      summary: `Tarif ${rule.sourceCountry}->${rule.destCountry} (${rule.minAmount}-${rule.maxAmount} FCFA, fixe ${rule.fixedFee} FCFA, ${(rule.percentFeeBps / 100).toFixed(2)}%)`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `pricingRules/${rule.id}`);
  }
}

export async function adminSaveMerchantAccount(
  account: MerchantAccount,
  adminUid: string,
  adminEmail: string
): Promise<void> {
  try {
    await setDoc(doc(db, 'merchantAccounts', account.id), account, { merge: true });
    await adminLogAction({
      adminUid,
      adminEmail,
      action: 'UPSERT_MERCHANT_ACCOUNT',
      targetType: 'MERCHANT_ACCOUNT',
      targetId: account.id,
      summary: `Compte marchand ${account.operatorId} (${account.countryCode}) — vérifié: ${account.verified ? 'oui' : 'non'}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `merchantAccounts/${account.id}`);
  }
}

export async function adminSaveAppSettings(
  settings: AppSettings,
  adminUid: string,
  adminEmail: string
): Promise<void> {
  try {
    await setDoc(doc(db, 'appSettings', 'platform'), settings, { merge: true });
    await adminLogAction({
      adminUid,
      adminEmail,
      action: 'UPDATE_SETTINGS',
      targetType: 'APP_SETTINGS',
      targetId: 'platform',
      summary: `Paramètres mis à jour (capture obligatoire: ${settings.requireTransferScreenshot ? 'oui' : 'non'}, env: ${settings.environmentLabel})`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'appSettings/platform');
  }
}

export async function adminReviewPayment(params: {
  payment: PaymentDeclaration;
  tx: TransferTransaction;
  decision: 'CONFIRME' | 'REJETE';
  comment: string;
  adminUid: string;
  adminEmail: string;
}): Promise<void> {
  const batch = writeBatch(db);
  const nextTxStatus: TransactionStatus =
    params.decision === 'CONFIRME' ? 'EN_TRAITEMENT' : 'REJETEE';

  batch.update(doc(db, 'payments', params.payment.id), {
    status: params.decision,
    reviewedBy: params.adminUid,
    reviewComment: params.comment,
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'transactions', params.tx.id), {
    status: nextTxStatus,
    paymentStatus: params.decision,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'transactions', params.tx.id, 'history', makeSafeId('evt')), {
    oldStatus: params.tx.status,
    newStatus: nextTxStatus,
    actorUid: params.adminUid,
    actorRole: 'ADMIN',
    origin: 'VERIFICATION_PAIEMENT',
    comment:
      params.comment ||
      (params.decision === 'CONFIRME'
        ? 'Paiement vérifié et confirmé par administration.'
        : 'Paiement rejeté par administration.'),
    createdAt: serverTimestamp(),
  });

  if (params.decision === 'CONFIRME') {
    const entryId = makeSafeId('tre');
    batch.set(doc(db, 'treasuryEntries', entryId), {
      id: entryId,
      countryCode: params.tx.sourceCountry,
      entryType: 'CREDIT_RECU',
      debitAccount: `CLIENT_${params.tx.sourceCountry}`,
      creditAccount: `TRESORERIE_${params.tx.sourceCountry}`,
      amount: params.tx.totalToPay,
      transactionRef: params.tx.reference,
      description: `Réception paiement vérifié ${params.tx.reference}`,
      actorUid: params.adminUid,
      createdAt: serverTimestamp(),
    });
  }

  const notifId = makeSafeId('ntf');
  batch.set(doc(db, 'notifications', notifId), {
    id: notifId,
    userId: params.tx.userId,
    type: 'PAIEMENT',
    title:
      params.decision === 'CONFIRME'
        ? `Paiement confirmé (${params.tx.reference})`
        : `Paiement rejeté (${params.tx.reference})`,
    message:
      params.comment ||
      (params.decision === 'CONFIRME'
        ? 'Votre paiement a été validé. Votre transfert passe en traitement.'
        : "Votre paiement n'a pas pu être validé. Contactez l'assistance."),
    transactionRef: params.tx.reference,
    read: false,
    createdAt: serverTimestamp(),
  });

  const logId = makeSafeId('log');
  batch.set(doc(db, 'auditLogs', logId), {
    id: logId,
    actorUid: params.adminUid,
    actorEmail: params.adminEmail,
    action: params.decision === 'CONFIRME' ? 'CONFIRM_PAYMENT' : 'REJECT_PAYMENT',
    targetType: 'PAYMENT',
    targetId: params.payment.id,
    summary: `Paiement ${params.tx.reference} -> ${params.decision}`,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `payments/${params.payment.id}`);
  }
}

export async function adminTransitionTransaction(params: {
  tx: TransferTransaction;
  newStatus: TransactionStatus;
  comment: string;
  adminUid: string;
  adminEmail: string;
}): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'transactions', params.tx.id), {
    status: params.newStatus,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'transactions', params.tx.id, 'history', makeSafeId('evt')), {
    oldStatus: params.tx.status,
    newStatus: params.newStatus,
    actorUid: params.adminUid,
    actorRole: 'ADMIN',
    origin: 'CONSOLE_ADMIN',
    comment: params.comment || `Statut mis à jour vers ${params.newStatus}`,
    createdAt: serverTimestamp(),
  });

  // Record commission & destination treasury debit strictly when TERMINEE
  if (params.newStatus === 'TERMINEE' && params.tx.status !== 'TERMINEE') {
    const comId = makeSafeId('com');
    batch.set(doc(db, 'commissions', comId), {
      id: comId,
      transactionId: params.tx.id,
      transactionRef: params.tx.reference,
      sourceCountry: params.tx.sourceCountry,
      destCountry: params.tx.destCountry,
      operatorId: params.tx.sourceOperatorId,
      grossFee: params.tx.fee,
      partnerCost: params.tx.partnerCost || 0,
      netRevenue: params.tx.netRevenue ?? params.tx.fee,
      createdAt: serverTimestamp(),
    });

    const entryId = makeSafeId('tre');
    batch.set(doc(db, 'treasuryEntries', entryId), {
      id: entryId,
      countryCode: params.tx.destCountry,
      entryType: 'DEBIT_ENVOI',
      debitAccount: `TRESORERIE_${params.tx.destCountry}`,
      creditAccount: `BENEFICIAIRE_${params.tx.destCountry}`,
      amount: params.tx.amount,
      transactionRef: params.tx.reference,
      description: `Décaissement transfert terminé ${params.tx.reference}`,
      actorUid: params.adminUid,
      createdAt: serverTimestamp(),
    });
  }

  const notifId = makeSafeId('ntf');
  batch.set(doc(db, 'notifications', notifId), {
    id: notifId,
    userId: params.tx.userId,
    type: 'TRANSFERT',
    title: `Statut mis à jour (${params.tx.reference})`,
    message: params.comment || `Votre transfert est désormais : ${params.newStatus}.`,
    transactionRef: params.tx.reference,
    read: false,
    createdAt: serverTimestamp(),
  });

  const logId = makeSafeId('log');
  batch.set(doc(db, 'auditLogs', logId), {
    id: logId,
    actorUid: params.adminUid,
    actorEmail: params.adminEmail,
    action: 'TRANSITION_TX',
    targetType: 'TRANSACTION',
    targetId: params.tx.id,
    summary: `Transaction ${params.tx.reference}: ${params.tx.status} -> ${params.newStatus}`,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `transactions/${params.tx.id}`);
  }
}

export async function adminReviewKyc(params: {
  submission: KycSubmission;
  decision: 'VERIFIE' | 'REJETE';
  comment: string;
  adminUid: string;
  adminEmail: string;
}): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'kycSubmissions', params.submission.id), {
    status: params.decision,
    reviewComment: params.comment,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'users', params.submission.userId), {
    kycStatus: params.decision,
    updatedAt: serverTimestamp(),
  });
  const notifId = makeSafeId('ntf');
  batch.set(doc(db, 'notifications', notifId), {
    id: notifId,
    userId: params.submission.userId,
    type: 'KYC',
    title: params.decision === 'VERIFIE' ? 'Identité vérifiée' : 'Vérification KYC rejetée',
    message:
      params.comment ||
      (params.decision === 'VERIFIE'
        ? 'Votre compte CORIAPAY est désormais vérifié.'
        : 'Veuillez soumettre un nouveau document lisible.'),
    read: false,
    createdAt: serverTimestamp(),
  });
  const logId = makeSafeId('log');
  batch.set(doc(db, 'auditLogs', logId), {
    id: logId,
    actorUid: params.adminUid,
    actorEmail: params.adminEmail,
    action: `KYC_${params.decision}`,
    targetType: 'KYC',
    targetId: params.submission.id,
    summary: `Dossier KYC ${params.submission.fullName} -> ${params.decision}`,
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `kycSubmissions/${params.submission.id}`);
  }
}

export async function adminReplyTicket(params: {
  ticket: SupportTicket;
  status: TicketStatus;
  reply: string;
  adminUid: string;
  adminEmail: string;
}): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'supportTickets', params.ticket.id), {
    status: params.status,
    lastReply: params.reply.trim(),
    assignedTo: params.adminUid,
    updatedAt: serverTimestamp(),
  });
  const notifId = makeSafeId('ntf');
  batch.set(doc(db, 'notifications', notifId), {
    id: notifId,
    userId: params.ticket.userId,
    type: 'ASSISTANCE',
    title: `Réponse assistance (${params.ticket.reference})`,
    message: params.reply.trim(),
    transactionRef: params.ticket.transactionRef || '',
    read: false,
    createdAt: serverTimestamp(),
  });
  const logId = makeSafeId('log');
  batch.set(doc(db, 'auditLogs', logId), {
    id: logId,
    actorUid: params.adminUid,
    actorEmail: params.adminEmail,
    action: 'REPLY_TICKET',
    targetType: 'SUPPORT_TICKET',
    targetId: params.ticket.id,
    summary: `Réponse ticket ${params.ticket.reference} (statut: ${params.status})`,
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `supportTickets/${params.ticket.id}`);
  }
}

export async function adminCreateRefund(params: {
  tx: TransferTransaction;
  amount: number;
  reason: string;
  adminUid: string;
  adminEmail: string;
}): Promise<void> {
  const { refundId, reference } = await requestRefundReference();
  const batch = writeBatch(db);

  batch.set(doc(db, 'refunds', refundId), {
    id: refundId,
    reference,
    transactionId: params.tx.id,
    transactionRef: params.tx.reference,
    userId: params.tx.userId,
    amount: Math.round(params.amount),
    reason: params.reason.trim(),
    status: 'EFFECTUE',
    actorUid: params.adminUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const entryId = makeSafeId('tre');
  batch.set(doc(db, 'treasuryEntries', entryId), {
    id: entryId,
    countryCode: params.tx.sourceCountry,
    entryType: 'REMBOURSEMENT',
    debitAccount: `TRESORERIE_${params.tx.sourceCountry}`,
    creditAccount: `CLIENT_${params.tx.sourceCountry}`,
    amount: Math.round(params.amount),
    transactionRef: params.tx.reference,
    description: `Remboursement ${reference} (${params.reason.trim()})`,
    actorUid: params.adminUid,
    createdAt: serverTimestamp(),
  });

  const notifId = makeSafeId('ntf');
  batch.set(doc(db, 'notifications', notifId), {
    id: notifId,
    userId: params.tx.userId,
    type: 'REMBOURSEMENT',
    title: `Remboursement effectué (${reference})`,
    message: `Un remboursement de ${Math.round(params.amount).toLocaleString('fr-FR')} FCFA lié à ${params.tx.reference} a été enregistré.`,
    transactionRef: params.tx.reference,
    read: false,
    createdAt: serverTimestamp(),
  });

  const logId = makeSafeId('log');
  batch.set(doc(db, 'auditLogs', logId), {
    id: logId,
    actorUid: params.adminUid,
    actorEmail: params.adminEmail,
    action: 'CREATE_REFUND',
    targetType: 'REFUND',
    targetId: refundId,
    summary: `Remboursement ${reference} de ${Math.round(params.amount)} FCFA sur ${params.tx.reference}`,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `refunds/${refundId}`);
  }
}

export async function adminCreateTreasuryAdjustment(params: {
  countryCode: string;
  entryType: TreasuryEntry['entryType'];
  amount: number;
  description: string;
  debitAccount: string;
  creditAccount: string;
  adminUid: string;
  adminEmail: string;
}): Promise<void> {
  const entryId = makeSafeId('tre');
  const batch = writeBatch(db);
  batch.set(doc(db, 'treasuryEntries', entryId), {
    id: entryId,
    countryCode: params.countryCode,
    entryType: params.entryType,
    debitAccount: params.debitAccount,
    creditAccount: params.creditAccount,
    amount: Math.round(params.amount),
    description: params.description.trim(),
    actorUid: params.adminUid,
    createdAt: serverTimestamp(),
  });
  const logId = makeSafeId('log');
  batch.set(doc(db, 'auditLogs', logId), {
    id: logId,
    actorUid: params.adminUid,
    actorEmail: params.adminEmail,
    action: 'TREASURY_ENTRY',
    targetType: 'TREASURY',
    targetId: params.countryCode,
    summary: `Écriture ${params.entryType} de ${Math.round(params.amount)} FCFA (${params.countryCode})`,
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `treasuryEntries/${entryId}`);
  }
}

function getMillis(value: unknown): number {
  if (!value) return 0;
  if (typeof value === 'object' && value !== null && 'toMillis' in value && typeof (value as { toMillis: () => number }).toMillis === 'function') {
    return (value as { toMillis: () => number }).toMillis();
  }
  if (typeof value === 'string' || typeof value === 'number') {
    return new Date(value).getTime() || 0;
  }
  return 0;
}
