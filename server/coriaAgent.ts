import crypto from 'node:crypto';
import type { Express, Request, Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { requireOwnerSession } from './ownerAuth.ts';

const CORIA_MODEL = 'gemini-3.5-flash-lite';
const CORIA_REQUEST_TIMEOUT_MS = 25_000;
const MAX_UPLOAD_BASE64_LEN = 11_000_000; // ~8 MB decoded
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'application/pdf',
]);

// Lightweight per-IP rate limiting for CORIA endpoints
const rateHits = new Map<string, number[]>();
const CORIA_RATE_WINDOW_MS = 60_000;
const CORIA_RATE_MAX_PER_MIN = 25;

function checkCoriaRateLimit(req: Request): boolean {
  const ip =
    (typeof req.headers['x-forwarded-for'] === 'string'
      ? req.headers['x-forwarded-for'].split(',')[0].trim()
      : req.socket.remoteAddress) || 'unknown';
  const now = Date.now();
  const hits = (rateHits.get(ip) || []).filter((ts) => now - ts < CORIA_RATE_WINDOW_MS);
  if (hits.length >= CORIA_RATE_MAX_PER_MIN) return false;
  hits.push(now);
  rateHits.set(ip, hits);
  return true;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY_MISSING');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

// Schemas
const historyItemSchema = z.object({
  role: z.enum(['user', 'assistant']),
  text: z.string().max(4000),
});

const countrySchema = z.object({
  code: z.string().max(6),
  name: z.string().max(80),
  dialCode: z.string().max(12),
  currency: z.string().max(10),
  active: z.boolean(),
  minAmount: z.number().optional(),
  maxAmount: z.number().optional(),
});

const operatorSchema = z.object({
  id: z.string().max(64),
  countryCode: z.string().max(6),
  name: z.string().max(80),
  shortCode: z.string().max(32).optional(),
  active: z.boolean(),
  canSend: z.boolean().optional(),
  canReceive: z.boolean().optional(),
});

const pricingRuleSchema = z.object({
  id: z.string().max(128),
  sourceCountry: z.string().max(6),
  destCountry: z.string().max(6),
  sourceOperatorId: z.string().max(64),
  destOperatorId: z.string().max(64),
  minAmount: z.number(),
  maxAmount: z.number(),
  fixedFee: z.number(),
  percentFeeBps: z.number(),
  minFee: z.number(),
  maxFee: z.number(),
  partnerCostBps: z.number().optional(),
  partnerFixedCost: z.number().optional(),
  active: z.boolean(),
  label: z.string().max(140).optional(),
});

const txSummarySchema = z.object({
  id: z.string().max(128),
  reference: z.string().max(64),
  userId: z.string().max(128).optional(),
  userEmail: z.string().max(180).optional(),
  sourceCountry: z.string().max(6),
  destCountry: z.string().max(6),
  sourceOperatorId: z.string().max(64).optional(),
  sourceOperatorName: z.string().max(80).optional(),
  destOperatorId: z.string().max(64).optional(),
  destOperatorName: z.string().max(80).optional(),
  senderName: z.string().max(120).optional(),
  recipientName: z.string().max(120).optional(),
  recipientPhone: z.string().max(40).optional(),
  amount: z.number(),
  fee: z.number(),
  totalToPay: z.number(),
  partnerCost: z.number().optional(),
  netRevenue: z.number().optional(),
  status: z.string().max(40),
  paymentStatus: z.string().max(40),
  createdAtIso: z.string().max(50).optional(),
});

const ticketSummarySchema = z.object({
  id: z.string().max(128),
  reference: z.string().max(64),
  category: z.string().max(40),
  subject: z.string().max(200),
  description: z.string().max(2000).optional(),
  transactionRef: z.string().max(64).optional(),
  status: z.string().max(40),
  userId: z.string().max(128).optional(),
  lastReply: z.string().max(1000).optional(),
  createdAtIso: z.string().max(50).optional(),
});

const paymentSummarySchema = z.object({
  id: z.string().max(128),
  transactionId: z.string().max(128),
  transactionRef: z.string().max(64),
  operatorName: z.string().max(80).optional(),
  paymentReference: z.string().max(100),
  payerPhone: z.string().max(40).optional(),
  payerName: z.string().max(120).optional(),
  amount: z.number(),
  status: z.string().max(40),
  proofName: z.string().max(200).optional(),
  createdAtIso: z.string().max(50).optional(),
});

const clientChatRequestSchema = z.object({
  message: z.string().min(1).max(2500),
  language: z.enum(['fr', 'en', 'ha']).default('fr'),
  authenticated: z.boolean().default(false),
  userId: z.string().max(128).optional(),
  userName: z.string().max(120).optional(),
  currentRoute: z.string().max(60).optional(),
  history: z.array(historyItemSchema).max(20).default([]),
  catalog: z.object({
    countries: z.array(countrySchema).max(100),
    operators: z.array(operatorSchema).max(200),
    pricingRules: z.array(pricingRuleSchema).max(200),
    requireTransferScreenshot: z.boolean().optional(),
    supportEmail: z.string().max(180).optional(),
    supportHours: z.string().max(180).optional(),
  }),
  myTransactions: z.array(txSummarySchema).max(100).default([]),
  myTickets: z.array(ticketSummarySchema).max(50).default([]),
});

const ownerChatRequestSchema = z.object({
  message: z.string().min(1).max(3000),
  language: z.enum(['fr', 'en', 'ha']).default('fr'),
  history: z.array(historyItemSchema).max(20).default([]),
  catalog: z.object({
    countries: z.array(countrySchema).max(100),
    operators: z.array(operatorSchema).max(200),
    pricingRules: z.array(pricingRuleSchema).max(200),
  }),
  transactions: z.array(txSummarySchema).max(300).default([]),
  payments: z.array(paymentSummarySchema).max(300).default([]),
  tickets: z.array(ticketSummarySchema).max(200).default([]),
  kycPendingCount: z.number().int().min(0).default(0),
  users: z
    .array(
      z.object({
        uid: z.string().max(128),
        email: z.string().max(180),
        fullName: z.string().max(160).optional(),
        kycStatus: z.string().max(40).optional(),
      })
    )
    .max(300)
    .default([]),
  recentAuthFailures: z.number().int().min(0).default(0),
});

const analyzeProofSchema = z.object({
  fileName: z.string().min(1).max(200),
  mimeType: z.string().min(3).max(80),
  base64Data: z.string().min(20).max(MAX_UPLOAD_BASE64_LEN),
  language: z.enum(['fr', 'en', 'ha']).default('fr'),
  expectedTransaction: txSummarySchema.optional(),
  existingPaymentReferences: z.array(z.string().max(100)).max(500).default([]),
});

function formatFcfaServer(n: number): string {
  return `${Math.round(n).toLocaleString('fr-FR')} FCFA`;
}

function computeServerFee(
  rules: Array<z.infer<typeof pricingRuleSchema>>,
  sourceCountry: string,
  destCountry: string,
  sourceOperatorId: string,
  destOperatorId: string,
  amount: number
) {
  const matches = rules.filter((r) => {
    if (!r.active) return false;
    if (r.sourceCountry !== sourceCountry || r.destCountry !== destCountry) return false;
    if (amount < r.minAmount || amount > r.maxAmount) return false;
    const sOk = r.sourceOperatorId === '*' || r.sourceOperatorId === sourceOperatorId;
    const dOk = r.destOperatorId === '*' || r.destOperatorId === destOperatorId;
    return sOk && dOk;
  });
  if (matches.length === 0) return null;
  matches.sort((a, b) => {
    const sa = (a.sourceOperatorId !== '*' ? 2 : 0) + (a.destOperatorId !== '*' ? 2 : 0);
    const sb = (b.sourceOperatorId !== '*' ? 2 : 0) + (b.destOperatorId !== '*' ? 2 : 0);
    return sb - sa;
  });
  const rule = matches[0];
  let fee = rule.fixedFee + Math.round((amount * rule.percentFeeBps) / 10_000);
  if (rule.minFee > 0 && fee < rule.minFee) fee = rule.minFee;
  if (rule.maxFee > 0 && fee > rule.maxFee) fee = rule.maxFee;
  return {
    amount: Math.round(amount),
    fee: Math.max(0, Math.round(fee)),
    totalToPay: Math.round(amount) + Math.max(0, Math.round(fee)),
    ruleLabel: rule.label || rule.id,
  };
}

function computeOwnerStats(
  data: z.infer<typeof ownerChatRequestSchema>,
  period: 'TODAY' | 'WEEK' | 'MONTH' | 'ALL'
) {
  const now = Date.now();
  const cutoff =
    period === 'TODAY'
      ? now - 24 * 60 * 60 * 1000
      : period === 'WEEK'
      ? now - 7 * 24 * 60 * 60 * 1000
      : period === 'MONTH'
      ? now - 30 * 24 * 60 * 60 * 1000
      : 0;

  const filteredTx =
    cutoff === 0
      ? data.transactions
      : data.transactions.filter((t) => {
          if (!t.createdAtIso) return false;
          const ms = new Date(t.createdAtIso).getTime();
          return Number.isFinite(ms) && ms >= cutoff;
        });

  const completed = filteredTx.filter((t) => t.status === 'TERMINEE');
  const pending = filteredTx.filter((t) =>
    ['EN_ATTENTE', 'EN_VERIFICATION', 'EN_TRAITEMENT'].includes(t.status)
  );
  const rejected = filteredTx.filter((t) => t.status === 'REJETEE');

  const completedVolumeFcfa = completed.reduce((acc, t) => acc + t.amount, 0);
  const grossFeesFcfa = completed.reduce((acc, t) => acc + t.fee, 0);
  const partnerCostsFcfa = completed.reduce((acc, t) => acc + (t.partnerCost || 0), 0);
  const netRevenueFcfa = completed.reduce(
    (acc, t) => acc + (t.netRevenue !== undefined ? t.netRevenue : t.fee),
    0
  );

  const periodLabels = {
    TODAY: 'Dernières 24 heures',
    WEEK: '7 derniers jours',
    MONTH: '30 derniers jours',
    ALL: 'Historique complet',
  };

  return {
    period: periodLabels[period],
    totalTransactions: filteredTx.length,
    pendingTransactions: pending.length,
    completedTransactions: completed.length,
    rejectedTransactions: rejected.length,
    completedVolumeFcfa,
    grossFeesFcfa,
    partnerCostsFcfa,
    netRevenueFcfa,
    openTickets: data.tickets.filter((tk) => tk.status === 'OUVERT' || tk.status === 'EN_COURS').length,
    pendingPayments: data.payments.filter((p) => p.status === 'EN_ATTENTE').length,
    pendingKyc: data.kycPendingCount,
  };
}

function detectAnomaliesDeterministic(data: z.infer<typeof ownerChatRequestSchema>) {
  const alerts: Array<{
    id: string;
    type: string;
    priority: 'FAIBLE' | 'NORMALE' | 'ELEVEE' | 'CRITIQUE';
    title: string;
    description: string;
    relatedRefs: string[];
    recommendation: string;
  }> = [];

  // 1. Duplicate payment references
  const refCount = new Map<string, string[]>();
  for (const p of data.payments) {
    const norm = p.paymentReference.trim().toUpperCase();
    if (!norm) continue;
    const list = refCount.get(norm) || [];
    list.push(p.transactionRef);
    refCount.set(norm, list);
  }
  for (const [ref, txRefs] of refCount.entries()) {
    if (txRefs.length > 1) {
      alerts.push({
        id: `alt_dup_${crypto.randomBytes(3).toString('hex')}`,
        type: 'DUPLICATE_PAYMENT_REF',
        priority: 'CRITIQUE',
        title: `Référence de paiement déclarée plusieurs fois (${ref})`,
        description: `La même référence opérateur apparaît sur ${txRefs.length} déclarations. Signal à vérifier avant toute validation.`,
        relatedRefs: Array.from(new Set(txRefs)),
        recommendation: 'Comparer les reçus opérateur réels et suspendre la validation jusqu’à vérification humaine.',
      });
    }
  }

  // 2. Amount mismatches between payment declaration and expected totalToPay
  const txById = new Map(data.transactions.map((t) => [t.id, t]));
  for (const p of data.payments) {
    const tx = txById.get(p.transactionId);
    if (tx && Math.round(p.amount) !== Math.round(tx.totalToPay)) {
      alerts.push({
        id: `alt_amt_${crypto.randomBytes(3).toString('hex')}`,
        type: 'AMOUNT_MISMATCH',
        priority: 'ELEVEE',
        title: `Écart de montant sur ${p.transactionRef}`,
        description: `Montant déclaré : ${formatFcfaServer(p.amount)} contre ${formatFcfaServer(tx.totalToPay)} attendu.`,
        relatedRefs: [p.transactionRef],
        recommendation: 'Vérifier le montant réellement reçu sur le compte marchand avant toute décision.',
      });
    }
  }

  // 3. Stalled transactions (> 24h in EN_ATTENTE / EN_VERIFICATION / EN_TRAITEMENT)
  const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
  for (const t of data.transactions) {
    if (!['EN_ATTENTE', 'EN_VERIFICATION', 'EN_TRAITEMENT'].includes(t.status)) continue;
    if (!t.createdAtIso) continue;
    const ms = new Date(t.createdAtIso).getTime();
    if (Number.isFinite(ms) && ms < dayAgo) {
      alerts.push({
        id: `alt_stl_${crypto.randomBytes(3).toString('hex')}`,
        type: 'STALLED_TRANSACTION',
        priority: 'NORMALE',
        title: `Transaction en attente depuis plus de 24h (${t.reference})`,
        description: `Statut actuel : ${t.status} (paiement : ${t.paymentStatus}).`,
        relatedRefs: [t.reference],
        recommendation: 'Examiner le paiement déclaré ou relancer le traitement avec le partenaire.',
      });
    }
  }

  // 4. Repeated requests to the same recipient phone (>= 3)
  const phoneCount = new Map<string, string[]>();
  for (const t of data.transactions) {
    const phone = (t.recipientPhone || '').replace(/\s+/g, '');
    if (!phone) continue;
    const list = phoneCount.get(phone) || [];
    list.push(t.reference);
    phoneCount.set(phone, list);
  }
  for (const [phone, refs] of phoneCount.entries()) {
    if (refs.length >= 3) {
      alerts.push({
        id: `alt_rep_${crypto.randomBytes(3).toString('hex')}`,
        type: 'REPEATED_RECIPIENT',
        priority: 'NORMALE',
        title: `Demandes répétées vers un même bénéficiaire`,
        description: `${refs.length} demandes enregistrées vers ${phone.slice(0, 6)}****${phone.slice(-2)}. Signal d'attention, non preuve de fraude.`,
        relatedRefs: refs.slice(0, 5),
        recommendation: 'Vérifier la régularité de la série et la cohérence des paiements.',
      });
    }
  }

  // 5. Multiple open complaints on same transaction
  const ticketRefCount = new Map<string, number>();
  for (const tk of data.tickets) {
    if (!tk.transactionRef) continue;
    ticketRefCount.set(tk.transactionRef, (ticketRefCount.get(tk.transactionRef) || 0) + 1);
  }
  for (const [ref, count] of ticketRefCount.entries()) {
    if (count >= 2) {
      alerts.push({
        id: `alt_tkt_${crypto.randomBytes(3).toString('hex')}`,
        type: 'MULTIPLE_COMPLAINTS',
        priority: 'ELEVEE',
        title: `Plusieurs réclamations liées à ${ref}`,
        description: `${count} tickets associés à cette même référence de transfert.`,
        relatedRefs: [ref],
        recommendation: 'Regrouper le traitement des dossiers et prioriser une réponse au client.',
      });
    }
  }

  // 6. Recent failed owner login attempts
  if (data.recentAuthFailures >= 3) {
    alerts.push({
      id: `alt_auth_${crypto.randomBytes(3).toString('hex')}`,
      type: 'SUSPICIOUS_LOGIN_ATTEMPTS',
      priority: 'CRITIQUE',
      title: 'Tentatives répétées de connexion à l’espace privé',
      description: `${data.recentAuthFailures} échec(s) de connexion récents détectés dans le journal serveur.`,
      relatedRefs: ['AUTH_AUDIT'],
      recommendation: 'Consulter le journal des accès et vérifier la robustesse du mot de passe et du service SMTP.',
    });
  }

  return alerts;
}

const langInstruction = (lang: 'fr' | 'en' | 'ha') =>
  lang === 'en'
    ? 'Respond clearly in English (simple, respectful, fintech-friendly).'
    : lang === 'ha'
    ? 'Respond in simple Hausa (Hausa) when possible, keeping CORIAPAY official status codes and FCFA amounts exact.'
    : 'Réponds en français simple, chaleureux, précis, rassurant et pédagogique, adapté aux utilisateurs africains.';

function mapGeminiError(err: unknown, context: string): { status: number; code: string; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  console.error(`[CORIA:${context}] Upstream error:`, raw.slice(0, 400));

  if (raw === 'GEMINI_API_KEY_MISSING') {
    return {
      status: 503,
      code: 'GEMINI_KEY_MISSING',
      message:
        "Clé API Gemini manquante (GEMINI_API_KEY). Ajoutez-la dans Settings → Secrets puis redémarrez le serveur.",
    };
  }
  if (raw.includes('API_KEY_INVALID') || raw.includes('API key not valid') || raw.includes('PERMISSION_DENIED')) {
    return {
      status: 503,
      code: 'GEMINI_KEY_INVALID',
      message:
        "La clé API Gemini configurée (GEMINI_API_KEY) est invalide ou n’a pas les autorisations nécessaires.",
    };
  }
  if (raw.includes('TIMEOUT') || raw.includes('aborted') || raw.includes('DEADLINE_EXCEEDED')) {
    return {
      status: 504,
      code: 'GEMINI_TIMEOUT',
      message: 'Le service intelligent met plus de temps que prévu à répondre. Réessayez dans quelques secondes.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      code: 'GEMINI_QUOTA',
      message: 'Limite d’utilisation temporairement atteinte. Réessayez dans un instant.',
    };
  }
  if (raw.includes('NOT_FOUND') || raw.includes('model')) {
    return {
      status: 502,
      code: 'GEMINI_MODEL_ERROR',
      message: `Le modèle IA configuré (${CORIA_MODEL}) n’est pas accessible actuellement.`,
    };
  }
  return {
    status: 502,
    code: 'CORIA_UPSTREAM_ERROR',
    message: "Le service intelligent a rencontré une erreur de communication. Réessayez dans un instant.",
  };
}

async function withTimeout<T>(promise: Promise<T>, ms = CORIA_REQUEST_TIMEOUT_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('TIMEOUT')), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function registerCoriaRoutes(app: Express): void {
  // ---------------- CLIENT CORIA ASSISTANT (Level 1 strictly) ----------------
  app.post('/api/coria/client', async (req: Request, res: Response) => {
    if (!checkCoriaRateLimit(req)) {
      res.status(429).json({
        error: 'RATE_LIMITED',
        message: 'Trop de messages envoyés. Patientez quelques secondes avant de continuer.',
      });
      return;
    }

    const parsed = clientChatRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'INVALID_REQUEST',
        message: 'Requête invalide pour CORIA.',
      });
      return;
    }

    const body = parsed.data;
    const activeCountries = body.catalog.countries.filter((c) => c.active);
    const activeOperators = body.catalog.operators.filter((o) => o.active);

    const tools = [
      {
        type: 'function' as const,
        name: 'list_available_corridors',
        description: 'Retourne les pays et opérateurs Mobile Money réellement actifs dans CORIAPAY.',
        parameters: { type: 'object', properties: {} },
      },
      {
        type: 'function' as const,
        name: 'calculate_transfer_fee',
        description: 'Calcule les frais exacts en entiers FCFA à partir des grilles tarifaires actives.',
        parameters: {
          type: 'object',
          properties: {
            sourceCountry: { type: 'string', description: 'Code pays ISO (ex: BJ, NE)' },
            destCountry: { type: 'string', description: 'Code pays ISO (ex: NE, BJ)' },
            sourceOperatorId: { type: 'string', description: 'ID opérateur de départ ou *' },
            destOperatorId: { type: 'string', description: 'ID opérateur de destination ou *' },
            amount: { type: 'integer', description: 'Montant à envoyer en FCFA' },
          },
          required: ['sourceCountry', 'destCountry', 'amount'],
        },
      },
      {
        type: 'function' as const,
        name: 'lookup_my_transaction',
        description:
          "Recherche une transaction appartenant UNIQUEMENT à l'utilisateur connecté par référence (ex: COR-2026-...), montant ou statut.",
        parameters: {
          type: 'object',
          properties: {
            reference: { type: 'string', description: 'Référence exacte ou partielle de la transaction' },
            status: { type: 'string', description: 'Filtre de statut optionnel' },
          },
        },
      },
      {
        type: 'function' as const,
        name: 'draft_support_complaint',
        description:
          "Prépare un dossier structuré de réclamation ou d'assistance à confirmer et enregistrer dans la base CORIAPAY.",
        parameters: {
          type: 'object',
          properties: {
            complaintCategory: {
              type: 'string',
              enum: [
                'PAIEMENT_NON_RECONNU',
                'TRANSFERT_NON_RECU',
                'TRANSACTION_BLOQUEE',
                'ERREUR_MONTANT',
                'ERREUR_BENEFICIAIRE',
                'PROBLEME_REMBOURSEMENT',
                'PROBLEME_TECHNIQUE',
                'SUSPICION_FRAUDE',
                'AUTRE',
              ],
            },
            priority: { type: 'string', enum: ['FAIBLE', 'NORMALE', 'ELEVEE', 'CRITIQUE'] },
            subject: { type: 'string', description: 'Objet clair de la réclamation' },
            description: { type: 'string', description: 'Résumé factuel du problème signalé par le client' },
            transactionRef: { type: 'string', description: 'Référence COR-... associée si disponible' },
          },
          required: ['complaintCategory', 'priority', 'subject', 'description'],
        },
      },
    ];

    const systemInstruction = [
      "Tu es CORIA, l'assistant intelligent officiel de CORIAPAY (« L'argent de l'Afrique, pour l'Afrique. »).",
      'Environnement actuel : ESPACE CLIENT (Niveau 1 — Assistance automatique uniquement).',
      langInstruction(body.language),
      'RÈGLES ABSOLUES :',
      '- Ne JAMAIS révéler de données administratives, de commissions internes, de trésorerie, ni de données appartenant à d’autres utilisateurs.',
      '- Ne JAMAIS mentionner de console propriétaire, de déclencheur caché ni de paramètres secrets.',
      '- Ne JAMAIS demander de code PIN Mobile Money, de mot de passe Mobile Money ni de code OTP bancaire/opérateur. Rappelle-le si le client propose d’en envoyer.',
      '- Ne JAMAIS confirmer un paiement, un remboursement ou une transaction terminée à partir d’une simple capture ou déclaration.',
      '- Distingue clairement une information vérifiée (retournée par un outil), une information déclarée, une recommandation ou une action en attente.',
      '- Si une grille tarifaire ou une transaction n’existe pas, dis-le clairement sans rien inventer.',
      `- État utilisateur : ${body.authenticated ? `Connecté (${body.userName || 'Client'})` : 'Visiteur non connecté — invite-le poliment à se connecter pour suivre une transaction ou déposer une réclamation'}.`,
      `- Pays actifs : ${activeCountries.map((c) => `${c.name} (${c.code}, ${c.dialCode})`).join(', ') || 'Aucun'}.`,
      `- Opérateurs actifs : ${activeOperators.map((o) => `${o.name} [${o.countryCode}, id:${o.id}]`).join(', ') || 'Aucun'}.`,
      `- Grilles tarifaires actives (${body.catalog.pricingRules.filter((r) => r.active).length}) : ${body.catalog.pricingRules
        .filter((r) => r.active)
        .slice(0, 12)
        .map(
          (r) =>
            `${r.sourceCountry}->${r.destCountry} [${r.sourceOperatorId}/${r.destOperatorId}] ${r.minAmount}-${r.maxAmount} FCFA : fixe ${r.fixedFee} + ${(r.percentFeeBps / 100).toFixed(2)}% (min ${r.minFee}, max ${r.maxFee})`
        )
        .join(' ; ') || 'Aucune grille tarifaire configurée'}.`,
      body.authenticated && body.myTransactions.length > 0
        ? `- Transactions du client connecté (${body.myTransactions.length}) : ${body.myTransactions
            .slice(0, 8)
            .map((t) => `${t.reference} (${t.sourceCountry}->${t.destCountry}, ${t.amount} FCFA, statut:${t.status}, paiement:${t.paymentStatus})`)
            .join(' ; ')}.`
        : '- Aucune transaction liée au client connecté.',
      `- Capture dès la demande obligatoire : ${body.catalog.requireTransferScreenshot ? 'Oui' : 'Optionnelle'}.`,
      `- Contact support officiel : ${body.catalog.supportEmail || 'support@coriapay.com'} (${body.catalog.supportHours || 'Lundi au samedi, 8h à 20h'}).`,
      '- Pour calculer un montant exact, appelle calculate_transfer_fee. Pour préparer une réclamation enregistrable, appelle draft_support_complaint.',
    ].join('\n');

    try {
      const ai = getGeminiClient();
      const conversationInput: Array<Record<string, unknown>> = [];
      for (const h of body.history.slice(-10)) {
        conversationInput.push({
          type: h.role === 'user' ? 'user_input' : 'model_output',
          content: [{ type: 'text', text: h.text }],
        });
      }
      conversationInput.push({
        type: 'user_input',
        content: [{ type: 'text', text: body.message }],
      });

      let draftComplaint: Record<string, unknown> | undefined;
      let confidenceLabel: string = 'RECOMMANDATION';
      let suggestedRoute: string | undefined;

      // Up to 2 fast tool-calling continuation rounds with explicit timeout guard
      let currentInteraction = await withTimeout(
        ai.interactions.create({
          model: CORIA_MODEL,
          input: conversationInput as never,
          system_instruction: systemInstruction,
          tools,
          store: false,
        })
      );

      let accumulatedSteps: unknown[] = [...conversationInput, ...(currentInteraction.steps ?? [])];

      for (let round = 0; round < 2; round++) {
        const calls = (currentInteraction.steps ?? []).filter(
          (step): step is Extract<typeof step, { type: 'function_call' }> =>
            step.type === 'function_call'
        );
        if (calls.length === 0) break;

        const resultSteps = calls.map((call) => {
          const args = (call.arguments || {}) as Record<string, unknown>;
          let output: Record<string, unknown> = { ok: false, error: 'OUTIL_INCONNU' };

          if (call.name === 'list_available_corridors') {
            confidenceLabel = 'VERIFIE';
            output = {
              countries: activeCountries,
              operators: activeOperators.map((o) => ({
                id: o.id,
                name: o.name,
                countryCode: o.countryCode,
              })),
            };
          } else if (call.name === 'calculate_transfer_fee') {
            const amount = Number(args.amount) || 0;
            const quote = computeServerFee(
              body.catalog.pricingRules,
              String(args.sourceCountry || '').toUpperCase(),
              String(args.destCountry || '').toUpperCase(),
              String(args.sourceOperatorId || '*'),
              String(args.destOperatorId || '*'),
              amount
            );
            if (quote) {
              confidenceLabel = 'VERIFIE';
              suggestedRoute = 'new-transfer';
              output = { found: true, ...quote };
            } else {
              output = {
                found: false,
                message:
                  "Aucune grille tarifaire active n'est actuellement configurée pour ce corridor et cette tranche de montant.",
              };
            }
          } else if (call.name === 'lookup_my_transaction') {
            if (!body.authenticated) {
              output = {
                authorized: false,
                message:
                  "L'utilisateur doit être connecté à son compte CORIAPAY pour consulter ses transactions.",
              };
            } else {
              const refFilter = String(args.reference || '').trim().toUpperCase();
              const statusFilter = String(args.status || '').trim().toUpperCase();
              const found = body.myTransactions.filter((t) => {
                const refOk = !refFilter || t.reference.toUpperCase().includes(refFilter);
                const stOk = !statusFilter || t.status.toUpperCase() === statusFilter;
                return refOk && stOk;
              });
              confidenceLabel = 'VERIFIE';
              suggestedRoute = 'transactions';
              output = {
                authorized: true,
                count: found.length,
                transactions: found.slice(0, 5),
                note:
                  found.length === 0
                    ? 'Aucune transaction trouvée dans votre compte pour ce critère.'
                    : 'Données réellement présentes dans le compte connecté.',
              };
            }
          } else if (call.name === 'draft_support_complaint') {
            if (!body.authenticated) {
              output = {
                ok: false,
                message:
                  "L'utilisateur doit se connecter avant d'enregistrer un dossier de réclamation traçable.",
              };
            } else {
              const cat = String(args.complaintCategory || 'AUTRE');
              const ticketCategory =
                cat === 'TRANSFERT_NON_RECU' || cat === 'TRANSACTION_BLOQUEE' || cat === 'ERREUR_BENEFICIAIRE'
                  ? 'TRANSFERT'
                  : cat === 'PAIEMENT_NON_RECONNU' || cat === 'ERREUR_MONTANT' || cat === 'PROBLEME_REMBOURSEMENT'
                  ? 'PAIEMENT'
                  : cat === 'PROBLEME_TECHNIQUE'
                  ? 'GENERAL'
                  : 'RECLAMATION';
              draftComplaint = {
                complaintCategory: cat,
                ticketCategory,
                priority: String(args.priority || 'NORMALE'),
                subject: String(args.subject || 'Demande d’assistance').slice(0, 150),
                description: String(args.description || '').slice(0, 1800),
                transactionRef: args.transactionRef ? String(args.transactionRef) : undefined,
              };
              confidenceLabel = 'EN_ATTENTE_AUTORISATION';
              suggestedRoute = 'support';
              output = {
                ok: true,
                draftPrepared: true,
                requiresUserConfirmation: true,
                message:
                  "Dossier préparé. Présente-le clairement au client pour qu'il clique sur « Envoyer ma réclamation ».",
              };
            }
          }

          return {
            type: 'function_result' as const,
            call_id: call.id,
            name: call.name,
            result: JSON.stringify(output),
          };
        });

        accumulatedSteps = [...accumulatedSteps, ...resultSteps];
        currentInteraction = await withTimeout(
          ai.interactions.create({
            model: CORIA_MODEL,
            input: accumulatedSteps as never,
            system_instruction: systemInstruction,
            tools,
            store: false,
          })
        );
        accumulatedSteps = [...accumulatedSteps, ...(currentInteraction.steps ?? [])];
      }

      const replyText =
        currentInteraction.output_text?.trim() ||
        'Je suis à votre écoute. Pouvez-vous préciser votre demande ?';

      res.json({
        text: replyText,
        confidenceLabel,
        draftComplaint,
        suggestedRoute,
      });
    } catch (err) {
      const mapped = mapGeminiError(err, 'client');
      res.status(mapped.status).json({ error: mapped.code, message: mapped.message });
    }
  });

  // ---------------- OWNER CORIA COPILOT (Strictly Bearer-protected!) ----------------
  app.post('/api/coria/owner', requireOwnerSession, async (req: Request, res: Response) => {
    if (!checkCoriaRateLimit(req)) {
      res.status(429).json({
        error: 'RATE_LIMITED',
        message: 'Limite de requêtes atteinte. Patientez quelques secondes.',
      });
      return;
    }

    const parsed = ownerChatRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'INVALID_REQUEST',
        message: 'Requête invalide pour CORIA Copilote.',
      });
      return;
    }

    const body = parsed.data;
    const tools = [
      {
        type: 'function' as const,
        name: 'get_owner_stats',
        description:
          'Calcule les statistiques réelles de CORIAPAY pour une période donnée (TODAY, WEEK, MONTH, ALL).',
        parameters: {
          type: 'object',
          properties: {
            period: { type: 'string', enum: ['TODAY', 'WEEK', 'MONTH', 'ALL'] },
          },
          required: ['period'],
        },
      },
      {
        type: 'function' as const,
        name: 'search_transactions',
        description: 'Recherche des transactions dans toute la plateforme par référence, statut ou corridor.',
        parameters: {
          type: 'object',
          properties: {
            reference: { type: 'string' },
            status: { type: 'string' },
            sourceCountry: { type: 'string' },
            destCountry: { type: 'string' },
          },
        },
      },
      {
        type: 'function' as const,
        name: 'detect_anomalies',
        description:
          'Analyse les transactions, déclarations de paiement, réclamations et échecs de connexion pour signaler des anomalies à vérifier.',
        parameters: { type: 'object', properties: {} },
      },
      {
        type: 'function' as const,
        name: 'propose_admin_action',
        description:
          "Prépare une proposition d'opération administrative (Niveau 2/3) qui restera EN_ATTENTE_VALIDATION jusqu'à approbation humaine explicite.",
        parameters: {
          type: 'object',
          properties: {
            actionType: {
              type: 'string',
              enum: [
                'VALIDATE_PAYMENT',
                'REJECT_PAYMENT',
                'CREATE_REFUND',
                'REJECT_TRANSACTION',
                'TRANSITION_TRANSACTION',
                'REPLY_TICKET',
                'TOGGLE_OPERATOR',
                'SUSPEND_USER_REVIEW',
                'DELETE_USER_REQUEST',
              ],
            },
            title: { type: 'string' },
            targetType: {
              type: 'string',
              enum: ['PAYMENT', 'TRANSACTION', 'REFUND', 'TICKET', 'OPERATOR', 'USER'],
            },
            targetId: { type: 'string' },
            targetRef: { type: 'string' },
            amount: { type: 'number' },
            proposedStatus: { type: 'string' },
            reason: { type: 'string' },
            consequences: { type: 'string' },
          },
          required: ['actionType', 'title', 'targetType', 'targetId', 'targetRef', 'reason', 'consequences'],
        },
      },
    ];

    const precomputedStatsAll = computeOwnerStats(body, 'ALL');
    const precomputedAnomalies = detectAnomaliesDeterministic(body);

    const systemInstruction = [
      "Tu es CORIA, le copilote opérationnel et administratif privé du propriétaire de CORIAPAY.",
      langInstruction(body.language),
      'RÈGLES STRICTES :',
      '- Utilise UNIQUEMENT les données réelles retournées par tes outils ou fournies ci-dessous. N’invente JAMAIS de statistiques, de montants ni de références.',
      '- Indique toujours la période de référence des statistiques.',
      '- Une anomalie détectée est un SIGNAL À VÉRIFIER, jamais une accusation automatique de fraude.',
      '- Tu ne peux EXÉCUTER aucune action financière, de validation, de remboursement, de suspension ou de suppression toi-même. Prépare systématiquement une proposition Niveau 2 ou 3 via propose_admin_action pour validation humaine explicite.',
      '- Pour toute demande de suppression de compte, rappelle la distinction entre désactivation, suspension temporaire, suppression logique et conservation obligatoire des historiques comptables.',
      `- Résumé live (historique complet) : ${precomputedStatsAll.totalTransactions} transactions (${precomputedStatsAll.pendingTransactions} en cours, ${precomputedStatsAll.completedTransactions} terminées, ${precomputedStatsAll.rejectedTransactions} rejetées), volume terminé ${formatFcfaServer(precomputedStatsAll.completedVolumeFcfa)}, frais bruts ${formatFcfaServer(precomputedStatsAll.grossFeesFcfa)}, revenu net ${formatFcfaServer(precomputedStatsAll.netRevenueFcfa)}.`,
      `- File d’attente : ${precomputedStatsAll.pendingPayments} paiements en attente, ${precomputedStatsAll.openTickets} réclamations ouvertes, ${precomputedStatsAll.pendingKyc} dossiers KYC en attente.`,
      `- Anomalies pré-détectées : ${precomputedAnomalies.length}.`,
    ].join('\n');

    try {
      const ai = getGeminiClient();
      const conversationInput: Array<Record<string, unknown>> = [];
      for (const h of body.history.slice(-10)) {
        conversationInput.push({
          type: h.role === 'user' ? 'user_input' : 'model_output',
          content: [{ type: 'text', text: h.text }],
        });
      }
      conversationInput.push({
        type: 'user_input',
        content: [{ type: 'text', text: body.message }],
      });

      const proposals: Array<Record<string, unknown>> = [];
      let anomalies: Array<Record<string, unknown>> | undefined;
      let statsSnapshot: Record<string, unknown> | undefined;
      let confidenceLabel = 'ANALYSE_AUTO';

      let currentInteraction = await withTimeout(
        ai.interactions.create({
          model: CORIA_MODEL,
          input: conversationInput as never,
          system_instruction: systemInstruction,
          tools,
          store: false,
        })
      );

      let accumulatedSteps: unknown[] = [...conversationInput, ...(currentInteraction.steps ?? [])];

      for (let round = 0; round < 3; round++) {
        const calls = (currentInteraction.steps ?? []).filter(
          (step): step is Extract<typeof step, { type: 'function_call' }> =>
            step.type === 'function_call'
        );
        if (calls.length === 0) break;

        const resultSteps = calls.map((call) => {
          const args = (call.arguments || {}) as Record<string, unknown>;
          let output: Record<string, unknown> = { ok: false };

          if (call.name === 'get_owner_stats') {
            const pRaw = String(args.period || 'ALL').toUpperCase();
            const period =
              pRaw === 'TODAY' || pRaw === 'WEEK' || pRaw === 'MONTH' ? pRaw : 'ALL';
            const snap = computeOwnerStats(body, period);
            statsSnapshot = snap;
            confidenceLabel = 'VERIFIE';
            output = snap;
          } else if (call.name === 'search_transactions') {
            const ref = String(args.reference || '').trim().toUpperCase();
            const st = String(args.status || '').trim().toUpperCase();
            const sc = String(args.sourceCountry || '').trim().toUpperCase();
            const dc = String(args.destCountry || '').trim().toUpperCase();
            const hits = body.transactions.filter((t) => {
              if (ref && !t.reference.toUpperCase().includes(ref)) return false;
              if (st && t.status.toUpperCase() !== st) return false;
              if (sc && t.sourceCountry.toUpperCase() !== sc) return false;
              if (dc && t.destCountry.toUpperCase() !== dc) return false;
              return true;
            });
            confidenceLabel = 'VERIFIE';
            output = {
              count: hits.length,
              transactions: hits.slice(0, 12),
            };
          } else if (call.name === 'detect_anomalies') {
            const detected = detectAnomaliesDeterministic(body);
            anomalies = detected;
            confidenceLabel = 'ANALYSE_AUTO';
            output = {
              count: detected.length,
              alerts: detected,
              disclaimer: 'Chaque alerte est un signal à examiner, non une preuve de fraude.',
            };
          } else if (call.name === 'propose_admin_action') {
            const actionType = String(args.actionType || '');
            const isLevel3 = [
              'VALIDATE_PAYMENT',
              'CREATE_REFUND',
              'DELETE_USER_REQUEST',
              'SUSPEND_USER_REVIEW',
            ].includes(actionType);
            const prop = {
              id: `prop_${crypto.randomBytes(5).toString('hex')}`,
              actionType,
              autonomyLevel: isLevel3 ? 3 : 2,
              title: String(args.title || actionType).slice(0, 140),
              targetType: String(args.targetType || 'TRANSACTION'),
              targetId: String(args.targetId || ''),
              targetRef: String(args.targetRef || ''),
              amount: typeof args.amount === 'number' ? Math.round(args.amount) : undefined,
              proposedStatus: args.proposedStatus ? String(args.proposedStatus) : undefined,
              reason: String(args.reason || '').slice(0, 600),
              consequences: String(args.consequences || '').slice(0, 600),
              status: 'EN_ATTENTE_VALIDATION',
              createdBy: 'CORIA',
              createdAt: new Date().toISOString(),
            };
            proposals.push(prop);
            confidenceLabel = 'EN_ATTENTE_AUTORISATION';
            output = {
              ok: true,
              proposalId: prop.id,
              status: 'EN_ATTENTE_VALIDATION',
              note: "Proposition enregistrée en attente de validation humaine explicite du propriétaire.",
            };
          }

          return {
            type: 'function_result' as const,
            call_id: call.id,
            name: call.name,
            result: JSON.stringify(output),
          };
        });

        accumulatedSteps = [...accumulatedSteps, ...resultSteps];
        currentInteraction = await withTimeout(
          ai.interactions.create({
            model: CORIA_MODEL,
            input: accumulatedSteps as never,
            system_instruction: systemInstruction,
            tools,
            store: false,
          })
        );
        accumulatedSteps = [...accumulatedSteps, ...(currentInteraction.steps ?? [])];
      }

      res.json({
        text:
          currentInteraction.output_text?.trim() ||
          "Analyse terminée. Consultez les éléments ci-contre pour décision.",
        confidenceLabel,
        proposals,
        anomalies,
        statsSnapshot,
      });
    } catch (err) {
      const mapped = mapGeminiError(err, 'owner');
      res.status(mapped.status).json({ error: mapped.code, message: mapped.message });
    }
  });

  // ---------------- MULTIMODAL PROOF / SCREENSHOT ANALYZER ----------------
  app.post('/api/coria/analyze-proof', async (req: Request, res: Response) => {
    if (!checkCoriaRateLimit(req)) {
      res.status(429).json({
        error: 'RATE_LIMITED',
        message: 'Trop d’analyses demandées simultanément. Patientez quelques secondes.',
      });
      return;
    }

    const parsed = analyzeProofSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'INVALID_UPLOAD',
        message: 'Fichier ou paramètres d’analyse invalides (formats acceptés : JPG, PNG, PDF jusqu’à 8 Mo).',
      });
      return;
    }

    const { fileName, mimeType, base64Data, expectedTransaction, existingPaymentReferences } =
      parsed.data;
    const normalizedMime = mimeType === 'image/jpg' ? 'image/jpeg' : mimeType.toLowerCase();
    if (!ALLOWED_MIME_TYPES.has(normalizedMime)) {
      res.status(400).json({
        error: 'UNSUPPORTED_FORMAT',
        message: 'Format non pris en charge. Envoyez un fichier JPG, JPEG, PNG ou PDF.',
      });
      return;
    }

    const cleanBase64 = base64Data.includes(',')
      ? base64Data.split(',').pop() || ''
      : base64Data;

    try {
      const ai = getGeminiClient();
      const contentBlock =
        normalizedMime === 'application/pdf'
          ? { type: 'document' as const, mime_type: 'application/pdf', data: cleanBase64 }
          : { type: 'image' as const, mime_type: normalizedMime, data: cleanBase64 };

      const extractionSchema = {
        type: 'object',
        properties: {
          amountDetected: { type: ['integer', 'null'], description: 'Montant entier visible, null si absent' },
          currency: { type: ['string', 'null'] },
          dateTime: { type: ['string', 'null'] },
          operator: { type: ['string', 'null'] },
          paymentReference: { type: ['string', 'null'] },
          phoneNumber: { type: ['string', 'null'] },
          senderName: { type: ['string', 'null'] },
          recipientName: { type: ['string', 'null'] },
          displayedStatus: { type: ['string', 'null'] },
          errorMessage: { type: ['string', 'null'] },
          legibility: { type: 'string', enum: ['BONNE', 'MOYENNE', 'FAIBLE'] },
          summary: { type: 'string', description: 'Résumé court et factuel en français de ce qui est visible' },
        },
        required: ['legibility', 'summary'],
      };

      const interaction = await withTimeout(
        ai.interactions.create({
          model: CORIA_MODEL,
          input: [
            contentBlock,
            {
              type: 'text',
              text:
                'Examine ce justificatif / capture Mobile Money / reçu / message d’erreur et extrais UNIQUEMENT les informations réellement visibles sans rien inventer. Si une information n’est pas lisible, renvoie null.',
            },
          ],
          system_instruction:
            'Tu es le module d’extraction documentaire de CORIAPAY. Ne devine jamais un chiffre illisible. Ne confirme jamais un paiement.',
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: extractionSchema,
          },
          store: false,
        }),
        30_000
      );

      const rawJson = interaction.output_text?.trim() || '{}';
      const extracted = JSON.parse(rawJson) as {
        amountDetected?: number | null;
        currency?: string | null;
        dateTime?: string | null;
        operator?: string | null;
        paymentReference?: string | null;
        phoneNumber?: string | null;
        senderName?: string | null;
        recipientName?: string | null;
        displayedStatus?: string | null;
        errorMessage?: string | null;
        legibility?: 'BONNE' | 'MOYENNE' | 'FAIBLE';
        summary?: string;
      };

      const extraction = {
        amountDetected: extracted.amountDetected ?? null,
        currency: extracted.currency ?? null,
        dateTime: extracted.dateTime ?? null,
        operator: extracted.operator ?? null,
        paymentReference: extracted.paymentReference ?? null,
        phoneNumber: extracted.phoneNumber ?? null,
        senderName: extracted.senderName ?? null,
        recipientName: extracted.recipientName ?? null,
        displayedStatus: extracted.displayedStatus ?? null,
        errorMessage: extracted.errorMessage ?? null,
        legibility: extracted.legibility || 'MOYENNE',
        summary: extracted.summary || 'Analyse visuelle effectuée.',
      };

      // Deterministic consistency verification against expected transaction & duplicates
      const checks: Array<{
        field: string;
        expected: string;
        detected: string;
        match: 'OK' | 'ECART' | 'INCONNU';
      }> = [];
      const warnings: string[] = [];

      if (extraction.legibility === 'FAIBLE') {
        warnings.push('Le document est peu lisible ou incomplet.');
      }
      if (extraction.errorMessage) {
        warnings.push(`Message d’erreur détecté sur le document : ${extraction.errorMessage}`);
      }

      if (extraction.paymentReference) {
        const normRef = extraction.paymentReference.trim().toUpperCase();
        const dup = existingPaymentReferences.some((r) => r.trim().toUpperCase() === normRef);
        if (dup) {
          warnings.push(`Cette référence (${normRef}) a déjà été déclarée auparavant.`);
        }
      }

      if (expectedTransaction) {
        // Amount check
        if (extraction.amountDetected !== null) {
          const matchesAmt =
            Math.round(extraction.amountDetected) === Math.round(expectedTransaction.totalToPay) ||
            Math.round(extraction.amountDetected) === Math.round(expectedTransaction.amount);
          checks.push({
            field: 'Montant',
            expected: formatFcfaServer(expectedTransaction.totalToPay),
            detected: formatFcfaServer(extraction.amountDetected),
            match: matchesAmt ? 'OK' : 'ECART',
          });
          if (!matchesAmt) {
            warnings.push(
              `Écart entre le montant détecté (${formatFcfaServer(extraction.amountDetected)}) et le total attendu (${formatFcfaServer(expectedTransaction.totalToPay)}).`
            );
          }
        } else {
          checks.push({
            field: 'Montant',
            expected: formatFcfaServer(expectedTransaction.totalToPay),
            detected: 'Non visible',
            match: 'INCONNU',
          });
        }

        // Operator check
        if (extraction.operator && expectedTransaction.sourceOperatorName) {
          const opOk =
            extraction.operator
              .toLowerCase()
              .includes(expectedTransaction.sourceOperatorName.toLowerCase().split(' ')[0]) ||
            expectedTransaction.sourceOperatorName
              .toLowerCase()
              .includes(extraction.operator.toLowerCase().split(' ')[0]);
          checks.push({
            field: 'Opérateur',
            expected: expectedTransaction.sourceOperatorName,
            detected: extraction.operator,
            match: opOk ? 'OK' : 'ECART',
          });
          if (!opOk) {
            warnings.push('L’opérateur visible semble différent de celui indiqué sur la demande.');
          }
        } else {
          checks.push({
            field: 'Opérateur',
            expected: expectedTransaction.sourceOperatorName || '—',
            detected: extraction.operator || 'Non visible',
            match: 'INCONNU',
          });
        }

        // Reference presence
        checks.push({
          field: 'Référence paiement',
          expected: 'Présente sur le reçu',
          detected: extraction.paymentReference || 'Non visible',
          match: extraction.paymentReference ? 'OK' : 'INCONNU',
        });
      }

      // Compute one of the 5 official verdicts
      let verdict:
        | 'COHERENT'
        | 'PARTIELLEMENT_COHERENT'
        | 'INCOHERENT'
        | 'INSUFFISANT'
        | 'VERIFICATION_HUMAINE_NECESSAIRE';

      const hasMismatch = checks.some((c) => c.match === 'ECART');
      const hasDuplicate = warnings.some((w) => w.includes('déjà été déclarée'));
      const unknownCount = checks.filter((c) => c.match === 'INCONNU').length;

      if (extraction.legibility === 'FAIBLE' || (expectedTransaction && unknownCount === checks.length)) {
        verdict = 'INSUFFISANT';
      } else if (hasMismatch || hasDuplicate || extraction.errorMessage) {
        verdict = 'INCOHERENT';
      } else if (!expectedTransaction) {
        verdict = 'VERIFICATION_HUMAINE_NECESSAIRE';
      } else if (unknownCount > 0) {
        verdict = 'PARTIELLEMENT_COHERENT';
      } else {
        verdict = 'COHERENT';
      }

      const verdictLabels: Record<typeof verdict, string> = {
        COHERENT: 'Informations cohérentes avec la demande',
        PARTIELLEMENT_COHERENT: 'Informations partiellement cohérentes',
        INCOHERENT: 'Informations incohérentes',
        INSUFFISANT: 'Document insuffisant pour conclure',
        VERIFICATION_HUMAINE_NECESSAIRE: 'Vérification humaine nécessaire',
      };

      const explanation =
        verdict === 'COHERENT'
          ? 'Les champs lisibles sur le justificatif correspondent à votre demande. Une vérification humaine reste obligatoire avant confirmation définitive.'
          : verdict === 'PARTIELLEMENT_COHERENT'
          ? 'Certains éléments correspondent, mais d’autres informations ne sont pas visibles sur le justificatif.'
          : verdict === 'INCOHERENT'
          ? 'Une ou plusieurs anomalies ont été détectées entre le document transmis et les informations attendues.'
          : verdict === 'INSUFFISANT'
          ? 'Le document est trop flou, incomplet ou ne contient pas suffisamment de données exploitables.'
          : 'Document lisible extrait avec succès. Associez-le à une transaction et attendez la vérification humaine.';

      res.json({
        fileName,
        mimeType: normalizedMime,
        verdict,
        verdictLabel: verdictLabels[verdict],
        explanation,
        extraction,
        checks,
        warnings,
        disclaimer:
          'Important : une capture d’écran ne confirme jamais définitivement un paiement. La validation finale provient uniquement d’une vérification autorisée.',
        analyzedAt: new Date().toISOString(),
        transactionRef: expectedTransaction?.reference,
      });
    } catch (err) {
      const mapped = mapGeminiError(err, 'analyze-proof');
      res.status(mapped.status).json({ error: mapped.code, message: mapped.message });
    }
  });
}
