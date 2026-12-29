import crypto from 'node:crypto';
import dotenv from 'dotenv';
import express from 'express';
import { z } from 'zod';
import { registerCoriaRoutes } from './coriaAgent.ts';
import { registerOwnerAuthRoutes } from './ownerAuth.ts';

dotenv.config();

// Derive a deterministic HMAC secret across serverless cold starts when any server secret is configured.
// Falls back to an ephemeral random secret only if no environment secret is set (local dev).
function resolveSigningSecret(): string {
  const explicit = (process.env.CORIAPAY_QUOTE_SECRET || '').trim();
  if (explicit) return explicit;

  const ownerPass = (process.env.OWNER_PASSWORD || '').trim();
  const ownerEmail = (process.env.OWNER_EMAIL || '').trim();
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();

  if (ownerPass || geminiKey) {
    return crypto
      .createHash('sha256')
      .update(`coriapay-hmac-v1:${ownerEmail}:${ownerPass}:${geminiKey}`)
      .digest('hex');
  }

  return crypto.randomBytes(32).toString('hex');
}

export const QUOTE_SECRET = resolveSigningSecret();

// Schemas
const pricingRuleSchema = z.object({
  id: z.string().min(1).max(128),
  sourceCountry: z.string().min(2).max(4),
  destCountry: z.string().min(2).max(4),
  sourceOperatorId: z.string().min(1).max(64),
  destOperatorId: z.string().min(1).max(64),
  minAmount: z.number().int().min(1),
  maxAmount: z.number().int().min(1),
  fixedFee: z.number().int().min(0),
  percentFeeBps: z.number().int().min(0).max(5000),
  minFee: z.number().int().min(0),
  maxFee: z.number().int().min(0),
  partnerCostBps: z.number().int().min(0).max(5000),
  partnerFixedCost: z.number().int().min(0),
  active: z.boolean(),
  label: z.string().max(120),
});

const quoteRequestSchema = z.object({
  sourceCountry: z.string().min(2).max(4),
  destCountry: z.string().min(2).max(4),
  sourceOperatorId: z.string().min(1).max(64),
  destOperatorId: z.string().min(1).max(64),
  amount: z.number().int().min(1).max(500_000_000),
  pricingRules: z.array(pricingRuleSchema).max(200),
});

const verifyQuoteSchema = z.object({
  sourceCountry: z.string().min(2).max(4),
  destCountry: z.string().min(2).max(4),
  sourceOperatorId: z.string().min(1).max(64),
  destOperatorId: z.string().min(1).max(64),
  amount: z.number().int().min(1).max(500_000_000),
  fee: z.number().int().min(0),
  totalToPay: z.number().int().min(1),
  pricingRuleId: z.string().min(1).max(128),
  quoteSignature: z.string().min(16).max(128),
});

function signQuotePayload(payload: string): string {
  return crypto.createHmac('sha256', QUOTE_SECRET).update(payload).digest('hex');
}

function generateSecureRef(prefix: string, bytesLen = 4): string {
  const year = new Date().getFullYear();
  const code = crypto.randomBytes(bytesLen).toString('hex').toUpperCase();
  return `${prefix}-${year}-${code}`;
}

function computeMatchingRule(input: z.infer<typeof quoteRequestSchema>) {
  const activeMatches = input.pricingRules.filter((rule) => {
    if (!rule.active) return false;
    if (rule.sourceCountry !== input.sourceCountry) return false;
    if (rule.destCountry !== input.destCountry) return false;
    if (input.amount < rule.minAmount || input.amount > rule.maxAmount) return false;
    const srcMatch =
      rule.sourceOperatorId === '*' || rule.sourceOperatorId === input.sourceOperatorId;
    const dstMatch =
      rule.destOperatorId === '*' || rule.destOperatorId === input.destOperatorId;
    return srcMatch && dstMatch;
  });

  if (activeMatches.length === 0) return null;

  // Prefer the most specific operator rule over wildcard '*'
  activeMatches.sort((a, b) => {
    const scoreA =
      (a.sourceOperatorId !== '*' ? 2 : 0) + (a.destOperatorId !== '*' ? 2 : 0);
    const scoreB =
      (b.sourceOperatorId !== '*' ? 2 : 0) + (b.destOperatorId !== '*' ? 2 : 0);
    return scoreB - scoreA;
  });

  return activeMatches[0];
}

export function createApiApp(): express.Express {
  const app = express();
  app.disable('x-powered-by');
  // Allow larger payloads strictly on CORIA proof-analysis endpoint
  app.use('/api/coria', express.json({ limit: '12mb' }));
  app.use(express.json({ limit: '512kb' }));

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'coriapay-backend',
      runtime: process.env.VERCEL ? 'vercel-serverless' : 'node-server',
      environment: process.env.NODE_ENV || 'development',
      mobileMoneyApiConnected: false,
      timestamp: new Date().toISOString(),
    });
  });

  // Server-side integer FCFA pricing engine
  app.post('/api/pricing/quote', (req, res) => {
    const parsed = quoteRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'INVALID_REQUEST',
        message: 'Paramètres de tarification invalides.',
        details: parsed.error.flatten(),
      });
      return;
    }

    const input = parsed.data;
    if (input.sourceCountry === input.destCountry) {
      res.status(400).json({
        error: 'SAME_COUNTRY',
        message: 'Le pays de départ et le pays de destination doivent être différents.',
      });
      return;
    }

    const rule = computeMatchingRule(input);
    if (!rule) {
      res.status(422).json({
        error: 'NO_PRICING_RULE',
        message:
          "Aucune règle tarifaire active n'est configurée pour ce corridor et cette tranche de montant. Contactez l'équipe CORIAPAY.",
      });
      return;
    }

    const percentFee = Math.round((input.amount * rule.percentFeeBps) / 10_000);
    let rawFee = rule.fixedFee + percentFee;
    if (rule.minFee > 0 && rawFee < rule.minFee) rawFee = rule.minFee;
    if (rule.maxFee > 0 && rawFee > rule.maxFee) rawFee = rule.maxFee;

    const fee = Math.max(0, Math.round(rawFee));
    const totalToPay = input.amount + fee;
    const estimatedReceived = input.amount;

    const partnerPercentCost = Math.round((input.amount * rule.partnerCostBps) / 10_000);
    const partnerCost = Math.max(0, rule.partnerFixedCost + partnerPercentCost);
    const netRevenue = fee - partnerCost;

    const payload = [
      input.sourceCountry,
      input.destCountry,
      input.sourceOperatorId,
      input.destOperatorId,
      input.amount,
      fee,
      totalToPay,
      rule.id,
    ].join('|');

    const quoteSignature = signQuotePayload(payload);

    res.json({
      amount: input.amount,
      fee,
      totalToPay,
      estimatedReceived,
      partnerCost,
      netRevenue,
      pricingRuleId: rule.id,
      pricingRuleLabel: rule.label,
      fixedFee: rule.fixedFee,
      percentFeeBps: rule.percentFeeBps,
      quoteSignature,
      quotedAt: new Date().toISOString(),
    });
  });

  // Generate unique transaction reference after validating quote integrity
  app.post('/api/transactions/reference', (req, res) => {
    const parsed = verifyQuoteSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'INVALID_QUOTE',
        message: 'Le devis tarifaire est incomplet ou invalide.',
      });
      return;
    }

    const q = parsed.data;
    if (q.totalToPay !== q.amount + q.fee) {
      res.status(400).json({
        error: 'AMOUNT_MISMATCH',
        message: 'Incohérence détectée entre le montant, les frais et le total à payer.',
      });
      return;
    }

    const payload = [
      q.sourceCountry,
      q.destCountry,
      q.sourceOperatorId,
      q.destOperatorId,
      q.amount,
      q.fee,
      q.totalToPay,
      q.pricingRuleId,
    ].join('|');
    const expectedSig = signQuotePayload(payload);
    const providedBuf = Buffer.from(q.quoteSignature);
    const expectedBuf = Buffer.from(expectedSig);

    if (
      providedBuf.length !== expectedBuf.length ||
      !crypto.timingSafeEqual(providedBuf, expectedBuf)
    ) {
      res.status(403).json({
        error: 'INVALID_SIGNATURE',
        message: 'La signature du devis tarifaire est invalide ou a expiré. Recalculez votre transfert.',
      });
      return;
    }

    const reference = generateSecureRef('COR', 4);
    const transactionId = `tx_${crypto.randomBytes(6).toString('hex')}`;
    res.json({
      transactionId,
      reference,
      createdAt: new Date().toISOString(),
    });
  });

  // Generate unique support ticket reference
  app.post('/api/tickets/reference', (_req, res) => {
    res.json({
      ticketId: `tkt_${crypto.randomBytes(6).toString('hex')}`,
      reference: generateSecureRef('SUP', 3),
    });
  });

  // Generate unique refund reference
  app.post('/api/refunds/reference', (_req, res) => {
    res.json({
      refundId: `rmb_${crypto.randomBytes(6).toString('hex')}`,
      reference: generateSecureRef('RMB', 3),
    });
  });

  // Register private server-side owner authentication & real SMTP OTP routes
  registerOwnerAuthRoutes(app, QUOTE_SECRET);

  // Register CORIA intelligent assistant routes (client + Bearer-protected owner copilot + proof analyzer)
  registerCoriaRoutes(app);

  // Never let unknown /api/* requests fall through to HTML SPA fallback
  app.use('/api', (req, res) => {
    res.status(404).json({
      error: 'API_ROUTE_NOT_FOUND',
      message: `Route API introuvable : ${req.method} ${req.originalUrl}`,
    });
  });

  return app;
}
