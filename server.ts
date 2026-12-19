import express from 'express';
import { createServer as createHttpServer } from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { promisify } from 'util';
import { gzip as gzipCb } from 'zlib';
import * as dotenv from 'dotenv';
import { createPool } from './src/db/index.ts';
import {
  optionalAuth,
  requireAuth,
  requireAdmin,
  requireVip,
  type AuthRequest,
} from './src/middleware/auth.ts';
import {
  assignUserRoleByAdmin,
  claimFirstAdmin,
  countAdmins,
  createAuditLog,
  createManualPaymentRequest,
  getAdminOverview,
  getPaymentProofImage,
  getUserPayments,
  listAdminPayments,
  listAdminUsers,
  listAuditLogs,
  reviewPaymentByAdmin,
  updateOwnProfile,
} from './src/db/users.ts';
import {
  FINISHED_MATCH_RETENTION_DAYS,
  getCompetitionsList,
  getDataSyncStatus,
  getMatchesList,
  getStandingsGrouped,
  purgeExpiredFinishedMatches,
} from './src/db/football.ts';
import {
  getLivePulseStatus,
  runFootballSync,
  runLiveScoreboardSync,
} from './src/services/footballSync.ts';
import {
  fetchEspnLeagueLeaders,
  fetchOpenMeteoVenueWeather,
  getOpenDataHubSnapshot,
  searchOpenClubProfile,
} from './src/services/openDataProviders.ts';
import { getAiOverviewData, runKovixAiEngine } from './src/services/kovixAiEngine.ts';
import {
  adminManageSubscription,
  adminUpdatePrediction,
  generatePredictionsAndCoupons,
  getAdminAllPredictions,
  getCouponsByTier,
  getPlatformSettings,
  getPublicPredictionsHistory,
  getPublishedPredictionsByTier,
  listAdminSubscriptions,
  updatePlatformSettings,
} from './src/services/predictionsService.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// Security response headers (iframe-compatible: intentionally omits X-Frame-Options)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

// Route-scoped higher limit strictly for MTN MoMo screenshot proofs (up to 3 compressed images)
app.use('/api/subscriptions/payment-request', express.json({ limit: '4mb' }));
app.use(express.json({ limit: '1mb' }));
app.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (err instanceof SyntaxError && 'body' in err) {
    res.status(400).json({ error: 'Corps JSON invalide.' });
    return;
  }
  next(err);
});

const gzipAsync = promisify(gzipCb);

// Lightweight API-only gzip compression to speed up mobile match & AI payloads without touching Vite HMR streams
app.use('/api', (req, res, next) => {
  const accept = req.headers['accept-encoding'];
  if (typeof accept !== 'string' || !accept.includes('gzip')) {
    next();
    return;
  }

  const origJson = res.json.bind(res);
  res.json = ((body: unknown) => {
    if (res.headersSent) {
      return origJson(body);
    }
    const serialized = JSON.stringify(body);
    if (!serialized || serialized.length < 1024) {
      return origJson(body);
    }
    const rawBuf = Buffer.from(serialized, 'utf8');
    gzipAsync(rawBuf)
      .then((compressed) => {
        if (res.headersSent) return;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Content-Encoding', 'gzip');
        res.setHeader('Vary', 'Accept-Encoding');
        res.setHeader('Content-Length', String(compressed.length));
        res.send(compressed);
      })
      .catch(() => {
        if (!res.headersSent) {
          origJson(body);
        }
      });
    return res;
  }) as typeof res.json;

  next();
});

// Memory-bounded in-memory rate limiter for sensitive auth, profile, payment & admin mutation routes
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of rateBuckets.entries()) {
    if (bucket.resetAt <= now) {
      rateBuckets.delete(key);
    }
  }
}, 5 * 60 * 1000).unref();

function rateLimitSensitive(maxRequests: number, windowMs: number) {
  return (req: express.Request, res: express.Response, next: express.NextFunction): void => {
    const key = `${req.ip || 'unknown'}:${req.baseUrl}${req.path}`;
    const now = Date.now();
    if (rateBuckets.size > 5000) {
      for (const [k, b] of rateBuckets.entries()) {
        if (b.resetAt <= now) rateBuckets.delete(k);
        if (rateBuckets.size <= 4000) break;
      }
    }
    const bucket = rateBuckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (bucket.count >= maxRequests) {
      res.status(429).json({ error: 'Trop de requêtes. Veuillez patienter quelques instants.' });
      return;
    }
    bucket.count += 1;
    next();
  };
}

// Real health check verifying PostgreSQL availability without exposing internal details
app.get('/api/health', async (_req, res) => {
  try {
    await Promise.race([
      createPool().query('SELECT 1'),
      new Promise((_, reject) => setTimeout(() => reject(new Error('DB timeout')), 4000)),
    ]);
    res.json({ status: 'ok', service: 'KOVIX07', database: 'connected' });
  } catch (err) {
    console.error('Health check database ping failed:', err);
    res.status(503).json({ status: 'degraded', service: 'KOVIX07', database: 'unavailable' });
  }
});

// Current authenticated user session & PostgreSQL profile
app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const adminTotal = await countAdmins();
    res.json({
      profile: req.account!.profile,
      roles: req.account!.roles,
      isAdmin: req.account!.isAdmin,
      isVip: req.account!.isVip,
      activeSubscription: req.account!.activeSubscription,
      canClaimFirstAdmin: adminTotal === 0,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Erreur serveur.';
    res.status(500).json({ error: message });
  }
});

// Secure one-time bootstrap for initial administrator (forbidden once 1 admin exists)
app.post('/api/auth/bootstrap-admin', rateLimitSensitive(10, 60_000), requireAuth, async (req: AuthRequest, res) => {
  try {
    const secret = typeof req.body?.secret === 'string' ? req.body.secret : undefined;
    const result = await claimFirstAdmin(
      req.account!.profile.id,
      req.account!.profile.email,
      secret,
      req.ip ?? ''
    );
    res.status(result.status).json({ message: result.message, ok: result.ok });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Erreur serveur.';
    res.status(500).json({ error: message });
  }
});

// Update own profile (explicitly rejects privilege escalation fields)
app.patch('/api/profile', rateLimitSensitive(20, 60_000), requireAuth, async (req: AuthRequest, res) => {
  try {
    if (
      req.body &&
      ('role' in req.body ||
        'roles' in req.body ||
        'isAdmin' in req.body ||
        'isVip' in req.body ||
        'subscriptionStatus' in req.body)
    ) {
      res.status(403).json({
        error: 'Modification directe des rôles ou abonnements strictement interdite.',
      });
      return;
    }

    const updated = await updateOwnProfile(req.account!.profile.id, {
      fullName: req.body?.fullName,
      phone: req.body?.phone,
      country: req.body?.country,
    });
    res.json({ profile: updated });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Erreur serveur.';
    res.status(500).json({ error: message });
  }
});

// Authenticated user's own payment requests (isolated by userId)
app.get('/api/profile/payments', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await getUserPayments(req.account!.profile.id);
    res.json({ payments: rows });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Erreur serveur.';
    res.status(500).json({ error: message });
  }
});

// Authenticated private access to MTN MoMo proof screenshots (owner or admin only)
app.get('/api/payments/:id/proof/:index', requireAuth, async (req: AuthRequest, res) => {
  try {
    const paymentId = Number(req.params.id);
    const imageIndex = Number(req.params.index);
    if (!Number.isInteger(paymentId) || paymentId <= 0 || !Number.isInteger(imageIndex) || imageIndex < 0) {
      res.status(400).json({ error: 'Paramètres de preuve invalides.' });
      return;
    }

    const proof = await getPaymentProofImage(
      paymentId,
      imageIndex,
      req.account!.profile.id,
      req.account!.isAdmin
    );
    if (!proof) {
      res.status(404).json({ error: 'Capture introuvable.' });
      return;
    }

    res.setHeader('Content-Type', proof.mime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.send(proof.buffer);
  } catch (error: unknown) {
    if (error instanceof Error && error.message === 'FORBIDDEN') {
      res.status(403).json({ error: 'Accès refusé à cette preuve de paiement.' });
      return;
    }
    res.status(500).json({ error: 'Erreur lors du chargement de la capture.' });
  }
});

// Submit manual MTN Mobile Money Benin payment with plan selection & proof screenshots (always stays 'pending')
app.post('/api/subscriptions/payment-request', rateLimitSensitive(10, 60_000), requireAuth, async (req: AuthRequest, res) => {
  try {
    const planCode = typeof req.body?.planCode === 'string' ? req.body.planCode.trim() : 'monthly';
    const senderPhone = typeof req.body?.senderPhone === 'string' ? req.body.senderPhone.trim() : '';
    const reference = typeof req.body?.reference === 'string' ? req.body.reference.trim() : '';
    const proofNote = typeof req.body?.proofNote === 'string' ? req.body.proofNote.trim() : '';
    const proofImages = req.body?.proofImages;

    if (!['monthly', 'yearly', 'lifetime'].includes(planCode)) {
      res.status(400).json({ error: 'Catégorie d’abonnement invalide.' });
      return;
    }
    if (senderPhone.length < 6 || reference.length < 4) {
      res.status(400).json({ error: 'Numéro de téléphone et référence de transaction requis.' });
      return;
    }

    const created = await createManualPaymentRequest(
      req.account!.profile.id,
      req.account!.profile.email,
      { planCode, senderPhone, reference, proofNote, proofImages },
      req.ip ?? ''
    );
    res.status(201).json({ payment: created });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Erreur serveur.';
    res.status(400).json({ error: message });
  }
});

// Server-side VIP protection verification route
app.get('/api/vip/access', requireAuth, requireVip, (_req: AuthRequest, res) => {
  res.json({ vipAccess: true, message: 'Accès VIP vérifié côté serveur.' });
});

// Admin Routes (protected by requireAuth + requireAdmin)
app.get('/api/admin/overview', requireAuth, requireAdmin, async (_req: AuthRequest, res) => {
  try {
    const overview = await getAdminOverview();
    res.json({ overview });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Erreur serveur.';
    res.status(500).json({ error: message });
  }
});

app.get('/api/admin/users', requireAuth, requireAdmin, async (_req: AuthRequest, res) => {
  try {
    const users = await listAdminUsers();
    res.json({ users });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Erreur serveur.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/admin/users/:id/role', rateLimitSensitive(30, 60_000), requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const targetId = Number(req.params.id);
    const role = req.body?.role;
    const action = req.body?.action === 'revoke' ? 'revoke' : 'grant';
    if (!Number.isInteger(targetId) || targetId <= 0) {
      res.status(400).json({ error: 'Identifiant utilisateur invalide.' });
      return;
    }
    if (!['user', 'admin', 'analyst', 'moderator'].includes(role)) {
      res.status(400).json({ error: 'Rôle invalide.' });
      return;
    }

    await assignUserRoleByAdmin(
      req.account!.profile.id,
      req.account!.profile.email,
      targetId,
      role,
      action,
      req.ip ?? ''
    );
    res.json({ ok: true });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Erreur serveur.';
    res.status(400).json({ error: message });
  }
});

app.get('/api/admin/payments', requireAuth, requireAdmin, async (_req: AuthRequest, res) => {
  try {
    const rows = await listAdminPayments();
    res.json({ payments: rows });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Erreur serveur.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/admin/payments/:id/review', rateLimitSensitive(30, 60_000), requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const paymentId = Number(req.params.id);
    const decision = req.body?.decision;
    if (!Number.isInteger(paymentId) || paymentId <= 0) {
      res.status(400).json({ error: 'Identifiant paiement invalide.' });
      return;
    }
    if (decision !== 'approved' && decision !== 'rejected') {
      res.status(400).json({ error: 'Décision invalide.' });
      return;
    }

    const rejectionReason = typeof req.body?.rejectionReason === 'string' ? req.body.rejectionReason : '';

    const updated = await reviewPaymentByAdmin(
      req.account!.profile.id,
      req.account!.profile.email,
      paymentId,
      decision,
      req.ip ?? '',
      rejectionReason
    );
    res.json({ payment: updated });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Erreur serveur.';
    res.status(400).json({ error: message });
  }
});

app.get('/api/admin/audit-logs', requireAuth, requireAdmin, async (_req: AuthRequest, res) => {
  try {
    const logs = await listAuditLogs(50);
    res.json({ logs });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Erreur serveur.';
    res.status(500).json({ error: message });
  }
});

// Phase 3: Real Football Data API Routes (always fresh, zero cache)
app.use(['/api/football', '/api/ai'], (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  next();
});

app.get('/api/football/live-pulse', (_req, res) => {
  res.json({
    serverTime: new Date().toISOString(),
    ...getLivePulseStatus(),
  });
});

app.get('/api/football/competitions', async (_req, res) => {
  try {
    const competitions = await getCompetitionsList();
    res.json({ competitions });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Erreur serveur.';
    res.status(500).json({ error: message });
  }
});

app.get('/api/football/matches', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const competitionCode = typeof req.query.competition === 'string' ? req.query.competition : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const date = typeof req.query.date === 'string' ? req.query.date : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const includeAiAnalysis = Boolean(req.account && (req.account.isVip || req.account.isAdmin));
    const matches = await getMatchesList({
      competitionCode,
      status,
      date,
      search,
      includeAiAnalysis,
    });
    res.json({
      matches,
      serverTime: new Date().toISOString(),
      livePulse: getLivePulseStatus(),
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Erreur serveur.';
    res.status(500).json({ error: message });
  }
});

app.get('/api/football/standings', async (_req, res) => {
  try {
    const standings = await getStandingsGrouped();
    res.json({ standings });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Erreur serveur.';
    res.status(500).json({ error: message });
  }
});

// Zero-API-Key Open Sports Data Providers Hub (10 verified public sources, cached)
app.get('/api/data-providers/open', async (_req, res) => {
  try {
    const snapshot = await getOpenDataHubSnapshot();
    res.json(snapshot);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Erreur serveur.';
    res.status(500).json({ error: message });
  }
});

app.get('/api/data-providers/club', async (req, res) => {
  try {
    const name = typeof req.query.name === 'string' ? req.query.name : 'Arsenal';
    const result = await searchOpenClubProfile(name);
    res.json(result);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Erreur serveur.';
    res.status(500).json({ error: message });
  }
});

app.get('/api/data-providers/leaders', async (req, res) => {
  try {
    const league = typeof req.query.league === 'string' ? req.query.league : 'eng.1';
    const result = await fetchEspnLeagueLeaders(league);
    res.json(result);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Erreur serveur.';
    res.status(500).json({ error: message });
  }
});

app.get('/api/data-providers/weather', async (req, res) => {
  try {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    const venue = typeof req.query.venue === 'string' ? req.query.venue.slice(0, 80) : 'Emirates Stadium, Londres';
    const result = await fetchOpenMeteoVenueWeather(
      Number.isFinite(lat) ? lat : 51.5549,
      Number.isFinite(lon) ? lon : -0.1084,
      venue
    );
    res.json(result);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Erreur serveur.';
    res.status(500).json({ error: message });
  }
});

// Admin Data Management & Manual Sync
app.get('/api/admin/data/status', requireAuth, requireAdmin, async (_req: AuthRequest, res) => {
  try {
    const status = await getDataSyncStatus();
    res.json(status);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Erreur serveur.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/admin/data/sync', rateLimitSensitive(10, 60_000), requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const result = await runFootballSync('manual');
    await createAuditLog({
      actorUserId: req.account!.profile.id,
      actorEmail: req.account!.profile.email,
      action: 'MANUAL_FOOTBALL_SYNC',
      targetEntity: 'sync_runs',
      detailsJson: result,
      ipAddress: req.ip ?? '',
    });
    res.json(result);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Erreur serveur.';
    res.status(500).json({ error: message });
  }
});

// Phase 4: KOVIX07 AI Statistical Engine Routes (strictly VIP / Admin)
app.get('/api/ai/overview', requireAuth, requireVip, async (_req: AuthRequest, res) => {
  try {
    const overview = await getAiOverviewData();
    res.json(overview);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Erreur serveur.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/admin/ai/recompute', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const result = await runKovixAiEngine();
    await createAuditLog({
      actorUserId: req.account!.profile.id,
      actorEmail: req.account!.profile.email,
      action: 'MANUAL_AI_RECOMPUTE',
      targetEntity: 'match_ai_analyses',
      detailsJson: result,
      ipAddress: req.ip ?? '',
    });
    res.json(result);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Erreur serveur.';
    res.status(500).json({ error: message });
  }
});

// Phase 5: Predictions, Coupons, History, Subscriptions & Platform Settings
app.get('/api/settings/public', async (_req, res) => {
  try {
    const settings = await getPlatformSettings();
    res.json({ settings });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Erreur serveur.';
    res.status(500).json({ error: message });
  }
});

app.get('/api/predictions/free', requireAuth, requireVip, async (_req: AuthRequest, res) => {
  try {
    const predictionsList = await getPublishedPredictionsByTier('free');
    res.json({ predictions: predictionsList });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Erreur serveur.';
    res.status(500).json({ error: message });
  }
});

app.get('/api/predictions/vip', requireAuth, requireVip, async (_req: AuthRequest, res) => {
  try {
    const predictionsList = await getPublishedPredictionsByTier('vip');
    res.json({ predictions: predictionsList });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Erreur serveur.';
    res.status(500).json({ error: message });
  }
});

app.get('/api/predictions/history', requireAuth, requireVip, async (_req: AuthRequest, res) => {
  try {
    const history = await getPublicPredictionsHistory();
    res.json(history);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Erreur serveur.';
    res.status(500).json({ error: message });
  }
});

app.get('/api/coupons/free', requireAuth, requireVip, async (_req: AuthRequest, res) => {
  try {
    const list = await getCouponsByTier('free');
    res.json({ coupons: list });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Erreur serveur.';
    res.status(500).json({ error: message });
  }
});

app.get('/api/coupons/vip', requireAuth, requireVip, async (_req: AuthRequest, res) => {
  try {
    const list = await getCouponsByTier('vip');
    res.json({ coupons: list });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Erreur serveur.';
    res.status(500).json({ error: message });
  }
});

// Admin Phase 5 management routes
app.get('/api/admin/predictions', requireAuth, requireAdmin, async (_req: AuthRequest, res) => {
  try {
    const predictionsList = await getAdminAllPredictions();
    res.json({ predictions: predictionsList });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Erreur serveur.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/admin/predictions/generate', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const result = await generatePredictionsAndCoupons(req.account!.profile.id);
    await createAuditLog({
      actorUserId: req.account!.profile.id,
      actorEmail: req.account!.profile.email,
      action: 'GENERATE_PREDICTIONS_AND_COUPONS',
      targetEntity: 'predictions',
      detailsJson: result,
      ipAddress: req.ip ?? '',
    });
    res.json(result);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Erreur serveur.';
    res.status(500).json({ error: message });
  }
});

app.patch('/api/admin/predictions/:id', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Identifiant invalide.' });
      return;
    }
    const updated = await adminUpdatePrediction(
      req.account!.profile.id,
      req.account!.profile.email,
      id,
      {
        tier: req.body?.tier === 'vip' ? 'vip' : req.body?.tier === 'free' ? 'free' : undefined,
        isPublished: typeof req.body?.isPublished === 'boolean' ? req.body.isPublished : undefined,
        status: req.body?.status === 'void' ? 'void' : undefined,
      },
      req.ip ?? ''
    );
    res.json({ prediction: updated });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Erreur serveur.';
    res.status(400).json({ error: message });
  }
});

app.get('/api/admin/subscriptions', requireAuth, requireAdmin, async (_req: AuthRequest, res) => {
  try {
    const subs = await listAdminSubscriptions();
    res.json({ subscriptions: subs });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Erreur serveur.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/admin/subscriptions/:id/manage', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const id = Number(req.params.id);
    const action = req.body?.action;
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Identifiant invalide.' });
      return;
    }
    if (!['activate_30d', 'activate_1y', 'activate_lifetime', 'suspend', 'expire'].includes(action)) {
      res.status(400).json({ error: 'Action invalide.' });
      return;
    }
    const updated = await adminManageSubscription(
      req.account!.profile.id,
      req.account!.profile.email,
      id,
      action,
      req.ip ?? ''
    );
    res.json({ subscription: updated });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Erreur serveur.';
    res.status(400).json({ error: message });
  }
});

app.get('/api/admin/settings', requireAuth, requireAdmin, async (_req: AuthRequest, res) => {
  try {
    const settings = await getPlatformSettings();
    res.json({ settings });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Erreur serveur.';
    res.status(500).json({ error: message });
  }
});

app.patch('/api/admin/settings', requireAuth, requireAdmin, async (req: AuthRequest, res) => {
  try {
    const settings = await updatePlatformSettings(
      req.account!.profile.id,
      req.account!.profile.email,
      req.body || {},
      req.ip ?? ''
    );
    res.json({ settings });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Erreur serveur.';
    res.status(400).json({ error: message });
  }
});

// Ensure unknown /api/* routes always return structured JSON 404 rather than falling back to index.html
app.all('/api/*', (_req, res) => {
  res.status(404).json({ error: 'Endpoint API introuvable.' });
});

// Safe API fallback error handler preventing stack-trace leakage
app.use('/api', (err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Unhandled API error:', err);
  if (!res.headersSent) {
    res.status(500).json({ error: 'Une erreur serveur inattendue est survenue.' });
  }
});

// Mount Vite dev middleware or serve static production build
async function startServer() {
  const httpServer = createHttpServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env['PORT'] || 3000);
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`KOVIX07 server listening on http://0.0.0.0:${port}`);

    // Automatic startup & periodic cleanup of finished matches older than 7 days
    purgeExpiredFinishedMatches(FINISHED_MATCH_RETENTION_DAYS)
      .then((res) => {
        if (res.deletedMatchesCount > 0 || res.deletedEmptyCouponsCount > 0) {
          console.log(
            `Purge 7j effectuée (<= ${res.cutoffDate}): ${res.deletedMatchesCount} matchs terminés supprimés, ${res.deletedEmptyCouponsCount} coupons vides nettoyés.`
          );
        }
      })
      .catch((err) => {
        console.error('Initial 7-day finished match purge failed:', err);
      });

    setInterval(() => {
      purgeExpiredFinishedMatches(FINISHED_MATCH_RETENTION_DAYS).catch((err) => {
        console.error('Scheduled 7-day finished match purge failed:', err);
      });
    }, 6 * 60 * 60 * 1000);

    // Non-blocking initial data sync + periodic 10-minute deep refresh
    setTimeout(() => {
      runFootballSync('auto').catch((err) => {
        console.error('Initial background football sync failed:', err);
      });
    }, 2000);

    setInterval(() => {
      runFootballSync('auto').catch((err) => {
        console.error('Scheduled football sync failed:', err);
      });
    }, 10 * 60 * 1000);

    // Automatic 60-second live scoreboard & match telemetry updater across all 27 competitions
    setTimeout(() => {
      runLiveScoreboardSync().catch((err) => {
        console.error('Initial live 60s sync failed:', err);
      });
    }, 5 * 1000);

    setInterval(() => {
      runLiveScoreboardSync().catch((err) => {
        console.error('Scheduled live 60s sync failed:', err);
      });
    }, 60 * 1000);
  });
}

startServer().catch((err) => {
  console.error('Server startup error:', err);
  process.exit(1);
});
