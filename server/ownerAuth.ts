import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';
import nodemailer from 'nodemailer';
import { z } from 'zod';

function cleanEnv(raw: string | undefined): string {
  const trimmed = (raw || '').trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

const OWNER_HASH_FILE = path.resolve(process.cwd(), '.coriapay-owner.hash.json');
const OWNER_EMAIL = (cleanEnv(process.env.OWNER_EMAIL) || 'coriapayafrica@gmail.com').toLowerCase();
const OWNER_PHONE = cleanEnv(process.env.OWNER_PHONE) || '+2290159669946';

const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes
const OTP_MAX_ATTEMPTS = 5;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds

const SESSION_IDLE_MS = 15 * 60 * 1000; // 15 minutes inactivity auto-logout
const SESSION_MAX_MS = 8 * 60 * 60 * 1000; // 8 hours absolute max

const RATE_WINDOW_MS = 15 * 60 * 1000;
const RATE_MAX_FAILURES = 5;
const LOCKOUT_MS = 15 * 60 * 1000;

interface StoredPasswordRecord {
  salt: string;
  hash: string;
  claimedAt: string;
}

interface OtpChallenge {
  id: string;
  email: string;
  codeHash: string;
  expiresAt: number;
  resendAvailableAt: number;
  attempts: number;
  used: boolean;
  createdAt: number;
  ip: string;
}

interface OwnerSession {
  tokenHash: string;
  email: string;
  role: 'OWNER';
  createdAt: number;
  lastActivityAt: number;
  expiresAt: number;
  ip: string;
  userAgent: string;
}

interface RateLimitEntry {
  failures: number[];
  lockedUntil: number;
}

export interface OwnerAuditEvent {
  id: string;
  event:
    | 'owner_claim'
    | 'login_email_mismatch'
    | 'login_password_invalid'
    | 'login_password_unset'
    | 'login_rate_limited'
    | 'otp_email_not_configured'
    | 'otp_send_failed'
    | 'otp_sent'
    | 'otp_resent'
    | 'otp_invalid'
    | 'otp_expired'
    | 'otp_max_attempts'
    | 'login_success'
    | 'session_idle_expired'
    | 'session_expired'
    | 'logout';
  success: boolean;
  timestamp: string;
  ipMasked: string;
  userAgent: string;
  detail: string;
}

let activeHmacSecret = '';
const otpChallenges = new Map<string, OtpChallenge>();
const consumedChallengeIds = new Set<string>();
const sessions = new Map<string, OwnerSession>();
const revokedSessionIds = new Set<string>();
const rateLimits = new Map<string, RateLimitEntry>();
const auditEvents: OwnerAuditEvent[] = [];

interface SignedOtpPayload {
  id: string;
  email: string;
  codeHash: string;
  exp: number;
  resendAt: number;
}

interface SignedSessionPayload {
  jti: string;
  email: string;
  role: 'OWNER';
  iat: number;
  exp: number;
}

function signToken<T extends object>(prefix: string, payload: T, secret: string): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', secret)
    .update(`${prefix}.${encoded}`)
    .digest('base64url');
  return `${prefix}.${encoded}.${sig}`;
}

function verifySignedToken<T>(token: string, prefix: string, secret: string): T | null {
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== prefix) return null;
  const [, encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${prefix}.${encoded}`)
    .digest('base64url');
  const providedBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expected);
  if (providedBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) return null;
  try {
    return JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as T;
  } catch {
    return null;
  }
}

const claimSchema = z.object({
  email: z.string().email().max(180),
  newPassword: z.string().min(12).max(128),
  confirmPassword: z.string().min(12).max(128),
});

const loginSchema = z.object({
  email: z.string().email().max(180),
  password: z.string().min(1).max(128),
});

const verifyOtpSchema = z.object({
  challengeId: z.string().min(16).max(1024),
  code: z.string().regex(/^\d{6}$/),
});

const resendOtpSchema = z.object({
  challengeId: z.string().min(16).max(1024),
});

function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function hashPassword(password: string, salt?: string): { salt: string; hash: string } {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, actualSalt, 64).toString('hex');
  return { salt: actualSalt, hash: derived };
}

function verifyScrypt(password: string, record: StoredPasswordRecord): boolean {
  const derived = crypto.scryptSync(password, record.salt, 64);
  const stored = Buffer.from(record.hash, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function verifyPlaintextConstantTime(provided: string, expected: string): boolean {
  const providedDigest = crypto.createHash('sha256').update(provided).digest();
  const expectedDigest = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(providedDigest, expectedDigest);
}

function loadClaimedRecord(): StoredPasswordRecord | null {
  try {
    if (!fs.existsSync(OWNER_HASH_FILE)) return null;
    const raw = fs.readFileSync(OWNER_HASH_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoredPasswordRecord>;
    if (
      typeof parsed.salt === 'string' &&
      typeof parsed.hash === 'string' &&
      typeof parsed.claimedAt === 'string'
    ) {
      return parsed as StoredPasswordRecord;
    }
    return null;
  } catch {
    return null;
  }
}

function saveClaimedRecord(record: StoredPasswordRecord): void {
  fs.writeFileSync(OWNER_HASH_FILE, JSON.stringify(record, null, 2), {
    encoding: 'utf8',
    mode: 0o600,
  });
}

function isStrongPassword(password: string): boolean {
  return (
    password.length >= 12 &&
    /[A-Z]/.test(password) &&
    /[a-z]/.test(password) &&
    /\d/.test(password) &&
    /[^A-Za-z0-9]/.test(password)
  );
}

function getEnvPassword(): string {
  const raw = cleanEnv(process.env.OWNER_PASSWORD);
  if (!raw || raw === 'CHANGE_ME_STRONG_OWNER_PASSWORD') return '';
  return raw;
}

function getPasswordState(): 'env' | 'claimed' | 'unset' {
  if (getEnvPassword()) return 'env';
  if (loadClaimedRecord()) return 'claimed';
  return 'unset';
}

function verifyOwnerPassword(password: string): boolean {
  const envPass = getEnvPassword();
  if (envPass) {
    return verifyPlaintextConstantTime(password, envPass);
  }
  const claimed = loadClaimedRecord();
  if (claimed) {
    return verifyScrypt(password, claimed);
  }
  return false;
}

function getSmtpConfig() {
  const host = cleanEnv(process.env.SMTP_HOST);
  const port = Number(cleanEnv(process.env.SMTP_PORT)) || 465;
  const user = cleanEnv(process.env.SMTP_USER);
  const rawPass = cleanEnv(process.env.SMTP_PASS);
  // Google displays 16-character App Passwords grouped by spaces; strip spaces for Gmail SMTP.
  const pass = host.toLowerCase().includes('gmail.com') ? rawPass.replace(/\s+/g, '') : rawPass;
  const from = cleanEnv(process.env.SMTP_FROM) || user;
  const secureRaw = cleanEnv(process.env.SMTP_SECURE).toLowerCase();
  const secure = secureRaw ? secureRaw === 'true' : port === 465;

  const isPlaceholder =
    !host ||
    !user ||
    !pass ||
    pass === 'YOUR_APP_PASSWORD' ||
    user === 'your-sender@gmail.com';

  if (isPlaceholder) return null;
  return { host, port, user, pass, from, secure };
}

function isEmailTransportConfigured(): boolean {
  return Boolean(getSmtpConfig());
}

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function maskIp(ip: string): string {
  if (!ip || ip === 'unknown') return 'inconnue';
  if (ip.includes('.')) {
    const parts = ip.split('.');
    if (parts.length === 4) return `${parts[0]}.${parts[1]}.*.*`;
  }
  return ip.slice(0, 8) + '***';
}

function getUserAgent(req: Request): string {
  const ua = req.headers['user-agent'];
  return typeof ua === 'string' ? ua.slice(0, 140) : 'unknown';
}

function pushAudit(
  event: OwnerAuditEvent['event'],
  success: boolean,
  req: Request,
  detail: string
): void {
  auditEvents.unshift({
    id: `aud_${crypto.randomBytes(6).toString('hex')}`,
    event,
    success,
    timestamp: new Date().toISOString(),
    ipMasked: maskIp(getClientIp(req)),
    userAgent: getUserAgent(req),
    detail,
  });
  if (auditEvents.length > 200) {
    auditEvents.length = 200;
  }
}

function getRateKey(ip: string): string {
  return `ip:${ip}`;
}

function checkRateLimit(ip: string): { allowed: boolean; retryAfterSec: number } {
  const key = getRateKey(ip);
  const now = Date.now();
  const entry = rateLimits.get(key);
  if (!entry) return { allowed: true, retryAfterSec: 0 };

  if (entry.lockedUntil > now) {
    return { allowed: false, retryAfterSec: Math.ceil((entry.lockedUntil - now) / 1000) };
  }

  entry.failures = entry.failures.filter((ts) => now - ts < RATE_WINDOW_MS);
  if (entry.failures.length === 0 && entry.lockedUntil <= now) {
    rateLimits.delete(key);
  }
  return { allowed: true, retryAfterSec: 0 };
}

function recordFailure(ip: string): void {
  const key = getRateKey(ip);
  const now = Date.now();
  const entry = rateLimits.get(key) || { failures: [], lockedUntil: 0 };
  entry.failures = entry.failures.filter((ts) => now - ts < RATE_WINDOW_MS);
  entry.failures.push(now);
  if (entry.failures.length >= RATE_MAX_FAILURES) {
    entry.lockedUntil = now + LOCKOUT_MS;
    entry.failures = [];
  }
  rateLimits.set(key, entry);
}

function clearFailures(ip: string): void {
  rateLimits.delete(getRateKey(ip));
}

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '***';
  const visible = local.length <= 2 ? local[0] : `${local[0]}${local[1]}`;
  return `${visible}***@${domain}`;
}

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  return token.length >= 32 ? token : null;
}

function validateAndTouchSession(req: Request): OwnerSession | null {
  const rawToken = extractBearerToken(req);
  if (!rawToken) return null;
  const tokenHash = sha256(rawToken);
  const now = Date.now();

  let session = sessions.get(tokenHash);
  if (!session && activeHmacSecret) {
    const verified = verifySignedToken<SignedSessionPayload>(rawToken, 'os1', activeHmacSecret);
    if (!verified || verified.role !== 'OWNER' || verified.email !== OWNER_EMAIL) {
      return null;
    }
    if (revokedSessionIds.has(verified.jti) || now > verified.exp) {
      return null;
    }
    session = {
      tokenHash,
      email: verified.email,
      role: 'OWNER',
      createdAt: verified.iat,
      lastActivityAt: now,
      expiresAt: verified.exp,
      ip: getClientIp(req),
      userAgent: getUserAgent(req),
    };
    sessions.set(tokenHash, session);
    return session;
  }

  if (!session) return null;

  if (now > session.expiresAt) {
    sessions.delete(tokenHash);
    pushAudit('session_expired', false, req, 'Session expirée (durée maximale atteinte).');
    return null;
  }
  if (now - session.lastActivityAt > SESSION_IDLE_MS) {
    sessions.delete(tokenHash);
    pushAudit('session_idle_expired', false, req, 'Session révoquée pour inactivité (15 min).');
    return null;
  }

  session.lastActivityAt = now;
  return session;
}

async function sendOwnerOtpEmail(toEmail: string, code: string, expiresMinutes: number): Promise<void> {
  const smtp = getSmtpConfig();
  if (!smtp) {
    throw new Error('EMAIL_NOT_CONFIGURED');
  }

  const transporter = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.secure,
    auth: {
      user: smtp.user,
      pass: smtp.pass,
    },
  });

  await transporter.sendMail({
    from: smtp.from,
    to: toEmail,
    subject: 'Code de vérification CORIAPAY',
    text: [
      'Bonjour,',
      '',
      `Votre code de vérification à usage unique CORIAPAY est : ${code}`,
      '',
      `Ce code expire dans ${expiresMinutes} minutes.`,
      "Si vous n'êtes pas à l'origine de cette tentative, changez immédiatement votre mot de passe.",
      '',
      'CORIAPAY — Sécurité',
    ].join('\n'),
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; background: #F7F9F7; color: #202B25;">
        <div style="background: #FFFFFF; border: 1px solid #DDE5E0; border-radius: 16px; padding: 28px;">
          <h2 style="margin: 0 0 12px; color: #123D2B; font-size: 20px;">Vérification de sécurité CORIAPAY</h2>
          <p style="margin: 0 0 20px; font-size: 14px; line-height: 1.6; color: #4A5B52;">
            Saisissez ce code à usage unique pour confirmer votre connexion. Il expire dans <strong>${expiresMinutes} minutes</strong>.
          </p>
          <div style="background: #123D2B; color: #FFFFFF; font-size: 32px; letter-spacing: 8px; font-weight: 700; text-align: center; padding: 18px; border-radius: 12px; margin-bottom: 20px;">
            ${code}
          </div>
          <p style="margin: 0; font-size: 12px; color: #6B7B72; line-height: 1.5;">
            Ne partagez jamais ce code. Si vous n'êtes pas à l'origine de cette demande, ignorez ce message et renouvelez vos identifiants.
          </p>
        </div>
      </div>
    `,
  });
}

function cleanupExpiredState(): void {
  const now = Date.now();
  for (const [id, ch] of otpChallenges.entries()) {
    if (now > ch.expiresAt + 60_000 || ch.used) {
      otpChallenges.delete(id);
    }
  }
  for (const [hash, s] of sessions.entries()) {
    if (now > s.expiresAt || now - s.lastActivityAt > SESSION_IDLE_MS) {
      sessions.delete(hash);
    }
  }
}

setInterval(cleanupExpiredState, 60_000).unref();

export function requireOwnerSession(req: Request, res: Response, next: NextFunction): void {
  const session = validateAndTouchSession(req);
  if (!session) {
    res.status(401).json({
      error: 'OWNER_UNAUTHORIZED',
      message: 'Session non valide ou expirée.',
    });
    return;
  }
  next();
}

export function registerOwnerAuthRoutes(app: import('express').Express, hmacSecret: string): void {
  activeHmacSecret = hmacSecret;
  // Status check — intentionally leaks NO email, NO phone, NO secrets
  app.get('/api/owner/status', (_req, res) => {
    const passwordState = getPasswordState();
    res.json({
      passwordConfigured: passwordState !== 'unset',
      needsFirstRunSetup: passwordState === 'unset',
      emailTransportConfigured: isEmailTransportConfigured(),
    });
  });

  // One-time atomic first-run password setup (only allowed when OWNER_PASSWORD env unset and unclaimed)
  app.post('/api/owner/claim', (req, res) => {
    const ip = getClientIp(req);
    const limit = checkRateLimit(ip);
    if (!limit.allowed) {
      pushAudit('login_rate_limited', false, req, 'Configuration initiale bloquée temporairement.');
      res.status(429).json({
        error: 'RATE_LIMITED',
        retryAfterSec: limit.retryAfterSec,
        message: `Trop de tentatives. Réessayez dans ${Math.ceil(limit.retryAfterSec / 60)} minute(s).`,
      });
      return;
    }

    if (getPasswordState() !== 'unset') {
      res.status(409).json({
        error: 'ALREADY_CONFIGURED',
        message: 'Le mot de passe est déjà configuré.',
      });
      return;
    }

    const parsed = claimSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'INVALID_REQUEST',
        message: 'Veuillez renseigner un e-mail valide et un mot de passe d’au moins 12 caractères.',
      });
      return;
    }

    const emailNormalized = parsed.data.email.trim().toLowerCase();
    if (!verifyPlaintextConstantTime(emailNormalized, OWNER_EMAIL)) {
      recordFailure(ip);
      pushAudit('login_email_mismatch', false, req, 'Tentative de configuration avec un e-mail non autorisé.');
      res.status(403).json({
        error: 'ACCESS_DENIED',
        message: 'Identifiants non autorisés.',
      });
      return;
    }

    if (parsed.data.newPassword !== parsed.data.confirmPassword) {
      res.status(400).json({
        error: 'PASSWORD_MISMATCH',
        message: 'La confirmation du mot de passe ne correspond pas.',
      });
      return;
    }

    if (!isStrongPassword(parsed.data.newPassword)) {
      res.status(400).json({
        error: 'WEAK_PASSWORD',
        message: 'Le mot de passe doit contenir au moins 12 caractères, une majuscule, une minuscule, un chiffre et un caractère spécial.',
      });
      return;
    }

    const { salt, hash } = hashPassword(parsed.data.newPassword);
    saveClaimedRecord({ salt, hash, claimedAt: new Date().toISOString() });
    clearFailures(ip);
    pushAudit('owner_claim', true, req, 'Mot de passe propriétaire initialisé (chiffré scrypt).');

    res.json({
      ok: true,
      message: 'Mot de passe enregistré avec succès. Vous pouvez maintenant vous connecter.',
    });
  });

  // Factor 1 (authorized email) + Factor 2 (password) → triggers Factor 3 (real email OTP)
  app.post('/api/owner/login', async (req, res) => {
    const ip = getClientIp(req);
    const limit = checkRateLimit(ip);
    if (!limit.allowed) {
      pushAudit('login_rate_limited', false, req, 'Trop de tentatives échouées (blocage temporaire).');
      res.status(429).json({
        error: 'RATE_LIMITED',
        retryAfterSec: limit.retryAfterSec,
        message: `Trop de tentatives. Réessayez dans ${Math.ceil(limit.retryAfterSec / 60)} minute(s).`,
      });
      return;
    }

    const passwordState = getPasswordState();
    if (passwordState === 'unset') {
      pushAudit('login_password_unset', false, req, 'Connexion tentée avant configuration du mot de passe.');
      res.status(409).json({
        error: 'SETUP_REQUIRED',
        message: 'La configuration initiale du mot de passe est requise.',
      });
      return;
    }

    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      recordFailure(ip);
      res.status(400).json({
        error: 'INVALID_CREDENTIALS',
        message: 'Identifiants invalides.',
      });
      return;
    }

    const emailNormalized = parsed.data.email.trim().toLowerCase();
    const emailMatches = verifyPlaintextConstantTime(emailNormalized, OWNER_EMAIL);
    const passwordMatches = emailMatches && verifyOwnerPassword(parsed.data.password);

    if (!emailMatches) {
      recordFailure(ip);
      pushAudit('login_email_mismatch', false, req, 'Tentative avec une adresse e-mail non autorisée.');
      res.status(401).json({
        error: 'INVALID_CREDENTIALS',
        message: 'Identifiants invalides.',
      });
      return;
    }

    if (!passwordMatches) {
      recordFailure(ip);
      pushAudit('login_password_invalid', false, req, 'Mot de passe incorrect.');
      res.status(401).json({
        error: 'INVALID_CREDENTIALS',
        message: 'Identifiants invalides.',
      });
      return;
    }

    // Factor 1 & 2 passed — check email transport strictly before issuing OTP
    if (!isEmailTransportConfigured()) {
      pushAudit('otp_email_not_configured', false, req, 'Transport SMTP non configuré pour envoyer le code OTP.');
      res.status(503).json({
        error: 'EMAIL_NOT_CONFIGURED',
        message:
          "Service d'envoi d'e-mail non configuré. Ajoutez les variables SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS et SMTP_FROM dans les secrets du serveur pour recevoir le code à 6 chiffres.",
      });
      return;
    }

    // Invalidate any previous unused challenges
    for (const [id, existing] of otpChallenges.entries()) {
      if (existing.email === OWNER_EMAIL) otpChallenges.delete(id);
    }

    const rawChallengeId = crypto.randomBytes(16).toString('hex');
    const code = crypto.randomInt(100_000, 1_000_000).toString();
    const codeHash = crypto
      .createHmac('sha256', hmacSecret)
      .update(`${code}:${rawChallengeId}`)
      .digest('hex');

    const now = Date.now();
    const expiresAt = now + OTP_TTL_MS;
    const resendAvailableAt = now + OTP_RESEND_COOLDOWN_MS;
    const challengeToken = signToken<SignedOtpPayload>(
      'oc1',
      { id: rawChallengeId, email: OWNER_EMAIL, codeHash, exp: expiresAt, resendAt: resendAvailableAt },
      hmacSecret
    );

    otpChallenges.set(rawChallengeId, {
      id: rawChallengeId,
      email: OWNER_EMAIL,
      codeHash,
      expiresAt,
      resendAvailableAt,
      attempts: 0,
      used: false,
      createdAt: now,
      ip,
    });

    try {
      await sendOwnerOtpEmail(OWNER_EMAIL, code, Math.round(OTP_TTL_MS / 60_000));
    } catch (smtpErr: unknown) {
      otpChallenges.delete(rawChallengeId);
      const errCode =
        typeof smtpErr === 'object' && smtpErr !== null && 'code' in smtpErr
          ? String((smtpErr as { code: string }).code)
          : 'UNKNOWN';
      const respCode =
        typeof smtpErr === 'object' && smtpErr !== null && 'responseCode' in smtpErr
          ? String((smtpErr as { responseCode: number }).responseCode)
          : '';
      console.error(`[OWNER_AUTH] OTP SMTP send failed: code=${errCode} responseCode=${respCode}`);
      pushAudit(
        'otp_send_failed',
        false,
        req,
        `Échec SMTP (${errCode}${respCode ? `/${respCode}` : ''}) lors de l'envoi du code OTP.`
      );
      const hint =
        errCode === 'EAUTH' || respCode === '535'
          ? 'Authentification SMTP refusée. Utilisez un mot de passe d’application (App Password) pour SMTP_PASS.'
          : errCode === 'ETIMEDOUT' || errCode === 'ECONNECTION' || errCode === 'ESOCKET'
          ? 'Connexion au serveur SMTP impossible. Vérifiez SMTP_HOST, SMTP_PORT et SMTP_SECURE.'
          : "Impossible d'envoyer le code de vérification par e-mail. Vérifiez vos variables SMTP.";
      res.status(502).json({
        error: 'OTP_SEND_FAILED',
        smtpCode: errCode,
        message: hint,
      });
      return;
    }

    clearFailures(ip);
    pushAudit('otp_sent', true, req, 'Code à usage unique envoyé par e-mail.');

    res.json({
      challengeId: challengeToken,
      emailMasked: maskEmail(OWNER_EMAIL),
      expiresInSec: Math.round(OTP_TTL_MS / 1000),
      resendCooldownSec: Math.round(OTP_RESEND_COOLDOWN_MS / 1000),
    });
  });

  // Resend OTP respecting cooldown (supports signed stateless challenge across serverless instances)
  app.post('/api/owner/resend-otp', async (req, res) => {
    const parsed = resendOtpSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'INVALID_REQUEST', message: 'Demande invalide.' });
      return;
    }

    const signed = verifySignedToken<SignedOtpPayload>(parsed.data.challengeId, 'oc1', hmacSecret);
    if (!signed || signed.email !== OWNER_EMAIL || consumedChallengeIds.has(signed.id)) {
      res.status(404).json({ error: 'CHALLENGE_NOT_FOUND', message: 'Demande expirée. Reconnectez-vous.' });
      return;
    }

    const existing = otpChallenges.get(signed.id);
    if (existing?.used) {
      res.status(404).json({ error: 'CHALLENGE_NOT_FOUND', message: 'Demande expirée. Reconnectez-vous.' });
      return;
    }

    const now = Date.now();
    const resendAvailableAt = existing?.resendAvailableAt ?? signed.resendAt;
    if (now < resendAvailableAt) {
      const waitSec = Math.ceil((resendAvailableAt - now) / 1000);
      res.status(429).json({
        error: 'RESEND_COOLDOWN',
        retryAfterSec: waitSec,
        message: `Veuillez patienter ${waitSec} seconde(s) avant de demander un nouveau code.`,
      });
      return;
    }

    const newId = crypto.randomBytes(16).toString('hex');
    const code = crypto.randomInt(100_000, 1_000_000).toString();
    const codeHash = crypto
      .createHmac('sha256', hmacSecret)
      .update(`${code}:${newId}`)
      .digest('hex');
    const expiresAt = now + OTP_TTL_MS;
    const nextResendAt = now + OTP_RESEND_COOLDOWN_MS;
    const newChallengeToken = signToken<SignedOtpPayload>(
      'oc1',
      { id: newId, email: OWNER_EMAIL, codeHash, exp: expiresAt, resendAt: nextResendAt },
      hmacSecret
    );

    try {
      await sendOwnerOtpEmail(OWNER_EMAIL, code, Math.round(OTP_TTL_MS / 60_000));
    } catch {
      pushAudit('otp_send_failed', false, req, 'Échec du renvoi SMTP du code OTP.');
      res.status(502).json({
        error: 'OTP_SEND_FAILED',
        message: "Impossible de renvoyer le code pour l'instant. Vérifiez la configuration SMTP.",
      });
      return;
    }

    consumedChallengeIds.add(signed.id);
    otpChallenges.delete(signed.id);
    otpChallenges.set(newId, {
      id: newId,
      email: OWNER_EMAIL,
      codeHash,
      expiresAt,
      resendAvailableAt: nextResendAt,
      attempts: 0,
      used: false,
      createdAt: now,
      ip: getClientIp(req),
    });

    pushAudit('otp_resent', true, req, 'Nouveau code OTP envoyé par e-mail.');
    res.json({
      challengeId: newChallengeToken,
      expiresInSec: Math.round(OTP_TTL_MS / 1000),
      resendCooldownSec: Math.round(OTP_RESEND_COOLDOWN_MS / 1000),
    });
  });

  // Factor 3 verification → issues HMAC-signed Bearer session token (works on both Node server & Vercel Serverless)
  app.post('/api/owner/verify-otp', (req, res) => {
    const ip = getClientIp(req);
    const limit = checkRateLimit(ip);
    if (!limit.allowed) {
      pushAudit('login_rate_limited', false, req, 'Vérification OTP bloquée temporairement.');
      res.status(429).json({
        error: 'RATE_LIMITED',
        retryAfterSec: limit.retryAfterSec,
        message: `Trop de tentatives. Réessayez dans ${Math.ceil(limit.retryAfterSec / 60)} minute(s).`,
      });
      return;
    }

    const parsed = verifyOtpSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'INVALID_CODE', message: 'Veuillez saisir un code à 6 chiffres.' });
      return;
    }

    const signed = verifySignedToken<SignedOtpPayload>(parsed.data.challengeId, 'oc1', hmacSecret);
    if (!signed || signed.email !== OWNER_EMAIL || consumedChallengeIds.has(signed.id)) {
      res.status(401).json({
        error: 'CHALLENGE_INVALID',
        message: 'Demande invalide ou expirée. Veuillez recommencer.',
      });
      return;
    }

    const now = Date.now();
    let challenge = otpChallenges.get(signed.id);
    if (!challenge) {
      // Cold-start serverless instance: reconstruct from verified HMAC-signed payload
      challenge = {
        id: signed.id,
        email: signed.email,
        codeHash: signed.codeHash,
        expiresAt: signed.exp,
        resendAvailableAt: signed.resendAt,
        attempts: 0,
        used: false,
        createdAt: now,
        ip,
      };
      otpChallenges.set(signed.id, challenge);
    }

    if (challenge.used) {
      res.status(401).json({
        error: 'CHALLENGE_INVALID',
        message: 'Demande invalide ou expirée. Veuillez recommencer.',
      });
      return;
    }

    if (now > challenge.expiresAt) {
      otpChallenges.delete(challenge.id);
      consumedChallengeIds.add(challenge.id);
      pushAudit('otp_expired', false, req, 'Code OTP expiré.');
      res.status(401).json({
        error: 'OTP_EXPIRED',
        message: 'Ce code a expiré. Demandez un nouveau code ou reconnectez-vous.',
      });
      return;
    }

    if (challenge.attempts >= OTP_MAX_ATTEMPTS) {
      otpChallenges.delete(challenge.id);
      consumedChallengeIds.add(challenge.id);
      recordFailure(ip);
      pushAudit('otp_max_attempts', false, req, 'Nombre maximal de tentatives OTP atteint.');
      res.status(429).json({
        error: 'OTP_MAX_ATTEMPTS',
        message: 'Nombre maximal de tentatives atteint. Reconnectez-vous.',
      });
      return;
    }

    challenge.attempts += 1;
    const expectedBuf = Buffer.from(challenge.codeHash, 'hex');
    const providedHash = crypto
      .createHmac('sha256', hmacSecret)
      .update(`${parsed.data.code}:${challenge.id}`)
      .digest('hex');
    const providedBuf = Buffer.from(providedHash, 'hex');

    if (
      providedBuf.length !== expectedBuf.length ||
      !crypto.timingSafeEqual(providedBuf, expectedBuf)
    ) {
      recordFailure(ip);
      const remaining = Math.max(0, OTP_MAX_ATTEMPTS - challenge.attempts);
      pushAudit('otp_invalid', false, req, `Code OTP incorrect (${remaining} tentative(s) restante(s)).`);
      res.status(401).json({
        error: 'OTP_INVALID',
        remainingAttempts: remaining,
        message:
          remaining > 0
            ? `Code incorrect. Il vous reste ${remaining} tentative(s).`
            : 'Code incorrect. Nombre maximal de tentatives atteint.',
      });
      return;
    }

    // Consume single-use challenge immediately
    challenge.used = true;
    consumedChallengeIds.add(challenge.id);
    otpChallenges.delete(challenge.id);
    clearFailures(ip);

    const jti = crypto.randomBytes(16).toString('hex');
    const expiresAt = now + SESSION_MAX_MS;
    const token = signToken<SignedSessionPayload>(
      'os1',
      { jti, email: OWNER_EMAIL, role: 'OWNER', iat: now, exp: expiresAt },
      hmacSecret
    );
    const tokenHash = sha256(token);
    const session: OwnerSession = {
      tokenHash,
      email: OWNER_EMAIL,
      role: 'OWNER',
      createdAt: now,
      lastActivityAt: now,
      expiresAt,
      ip,
      userAgent: getUserAgent(req),
    };
    sessions.set(tokenHash, session);

    pushAudit('login_success', true, req, 'Connexion propriétaire vérifiée (3 facteurs).');

    res.json({
      token,
      role: 'OWNER',
      email: OWNER_EMAIL,
      phoneMasked: OWNER_PHONE.slice(0, 6) + '****' + OWNER_PHONE.slice(-2),
      idleTimeoutMs: SESSION_IDLE_MS,
      expiresAt: new Date(session.expiresAt).toISOString(),
    });
  });

  // Validate active Bearer session & refresh idle timestamp
  app.get('/api/owner/session', requireOwnerSession, (req, res) => {
    const rawToken = extractBearerToken(req)!;
    const session = sessions.get(sha256(rawToken))!;
    res.json({
      valid: true,
      role: session.role,
      email: session.email,
      idleTimeoutMs: SESSION_IDLE_MS,
      expiresAt: new Date(session.expiresAt).toISOString(),
    });
  });

  // Revoke session token
  app.post('/api/owner/logout', (req, res) => {
    const rawToken = extractBearerToken(req);
    if (rawToken) {
      const verified = verifySignedToken<SignedSessionPayload>(rawToken, 'os1', hmacSecret);
      if (verified?.jti) {
        revokedSessionIds.add(verified.jti);
      }
      const hash = sha256(rawToken);
      if (sessions.delete(hash) || verified) {
        pushAudit('logout', true, req, 'Déconnexion manuelle et révocation du jeton.');
      }
    }
    res.json({ ok: true });
  });

  // Protected audit log & private owner config (NEVER exposed publicly)
  app.get('/api/owner/audit', requireOwnerSession, (_req, res) => {
    res.json({
      ownerEmail: OWNER_EMAIL,
      ownerPhone: OWNER_PHONE,
      passwordSource: getPasswordState(),
      emailTransportConfigured: isEmailTransportConfigured(),
      idleTimeoutMinutes: Math.round(SESSION_IDLE_MS / 60_000),
      activeSessionsCount: sessions.size,
      events: auditEvents.slice(0, 100),
    });
  });
}
