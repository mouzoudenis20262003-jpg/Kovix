import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// 1. User profiles linked to Firebase Auth UID
export const profiles = pgTable(
  'profiles',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email').notNull(),
    fullName: text('full_name').notNull().default(''),
    phone: text('phone').notNull().default(''),
    country: text('country').notNull().default('Bénin'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('profiles_uid_idx').on(table.uid)]
);

// 2. Role-based access control (extensible roles; never self-editable)
export const userRoles = pgTable(
  'user_roles',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    role: text('role').notNull().default('user'), // 'user' | 'admin' | extensible
    assignedBy: integer('assigned_by'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('user_roles_user_role_idx').on(table.userId, table.role)]
);

// 3. Competitions
export const competitions = pgTable('competitions', {
  id: serial('id').primaryKey(),
  externalCode: text('external_code').notNull().unique(),
  name: text('name').notNull(),
  country: text('country').notNull(),
  category: text('category').notNull().default('championnat'), // 'championnat' | 'competition'
  season: text('season').notNull(),
  priority: integer('priority').notNull().default(10),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 4. Teams
export const teams = pgTable('teams', {
  id: serial('id').primaryKey(),
  externalCode: text('external_code').notNull().unique(),
  competitionId: integer('competition_id').references(() => competitions.id, { onDelete: 'set null' }),
  name: text('name').notNull(),
  shortName: text('short_name').notNull(),
  code: text('code').notNull(),
  logoUrl: text('logo_url'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 5. Matches
export const matches = pgTable(
  'matches',
  {
    id: serial('id').primaryKey(),
    externalRef: text('external_ref').notNull().unique(),
    competitionId: integer('competition_id')
      .references(() => competitions.id, { onDelete: 'cascade' })
      .notNull(),
    homeTeamId: integer('home_team_id')
      .references(() => teams.id, { onDelete: 'cascade' })
      .notNull(),
    awayTeamId: integer('away_team_id')
      .references(() => teams.id, { onDelete: 'cascade' })
      .notNull(),
    round: text('round').notNull().default(''),
    matchDate: text('match_date').notNull(),
    kickoffTime: text('kickoff_time').notNull(),
    venue: text('venue'),
    status: text('status').notNull().default('upcoming'), // 'live' | 'upcoming' | 'finished'
    minute: integer('minute'),
    homeScore: integer('home_score'),
    awayScore: integer('away_score'),
    halfTimeScore: text('half_time_score'),
    oddsHome: doublePrecision('odds_home'),
    oddsDraw: doublePrecision('odds_draw'),
    oddsAway: doublePrecision('odds_away'),
    oddsOver25: doublePrecision('odds_over_25'),
    oddsUnder25: doublePrecision('odds_under_25'),
    spreadLine: doublePrecision('spread_line'),
    oddsProvider: text('odds_provider'),
    dataSource: text('data_source').notNull().default('espn_public'),
    lastSyncedAt: timestamp('last_synced_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('matches_date_idx').on(table.matchDate)]
);

// 6. Match statistics
export const matchStatistics = pgTable('match_statistics', {
  id: serial('id').primaryKey(),
  matchId: integer('match_id')
    .references(() => matches.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  possessionHome: integer('possession_home'),
  possessionAway: integer('possession_away'),
  shotsHome: integer('shots_home'),
  shotsAway: integer('shots_away'),
  shotsOnTargetHome: integer('shots_on_target_home'),
  shotsOnTargetAway: integer('shots_on_target_away'),
  xgHome: doublePrecision('xg_home'),
  xgAway: doublePrecision('xg_away'),
  xgaHome: doublePrecision('xga_home'),
  xgaAway: doublePrecision('xga_away'),
  cornersHome: integer('corners_home'),
  cornersAway: integer('corners_away'),
  foulsHome: integer('fouls_home'),
  foulsAway: integer('fouls_away'),
  yellowCardsHome: integer('yellow_cards_home'),
  yellowCardsAway: integer('yellow_cards_away'),
  redCardsHome: integer('red_cards_home'),
  redCardsAway: integer('red_cards_away'),
  savesHome: integer('saves_home'),
  savesAway: integer('saves_away'),
  passesHome: integer('passes_home'),
  passesAway: integer('passes_away'),
  passAccuracyHome: integer('pass_accuracy_home'),
  passAccuracyAway: integer('pass_accuracy_away'),
  homeRecord: text('home_record'),
  awayRecord: text('away_record'),
  homeRecentMatchesJson: jsonb('home_recent_matches_json'),
  awayRecentMatchesJson: jsonb('away_recent_matches_json'),
  lineupsJson: jsonb('lineups_json'),
  absencesJson: jsonb('absences_json'),
  h2hJson: jsonb('h2h_json'),
  dataSource: text('data_source').notNull().default('espn_public'),
  lastSyncedAt: timestamp('last_synced_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 7. Team form snapshots
export const teamForm = pgTable(
  'team_form',
  {
    id: serial('id').primaryKey(),
    teamId: integer('team_id')
      .references(() => teams.id, { onDelete: 'cascade' })
      .notNull(),
    competitionId: integer('competition_id')
      .references(() => competitions.id, { onDelete: 'cascade' })
      .notNull(),
    windowSize: integer('window_size').notNull().default(5),
    wins: integer('wins').notNull().default(0),
    draws: integer('draws').notNull().default(0),
    losses: integer('losses').notNull().default(0),
    goalsFor: integer('goals_for').notNull().default(0),
    goalsAgainst: integer('goals_against').notNull().default(0),
    formString: text('form_string').notNull().default(''),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('team_form_team_comp_idx').on(table.teamId, table.competitionId)]
);

// 7b. Standings
export const standings = pgTable(
  'standings',
  {
    id: serial('id').primaryKey(),
    competitionId: integer('competition_id')
      .references(() => competitions.id, { onDelete: 'cascade' })
      .notNull(),
    teamId: integer('team_id')
      .references(() => teams.id, { onDelete: 'cascade' })
      .notNull(),
    rank: integer('rank').notNull(),
    played: integer('played').notNull().default(0),
    won: integer('won').notNull().default(0),
    drawn: integer('drawn').notNull().default(0),
    lost: integer('lost').notNull().default(0),
    goalsFor: integer('goals_for').notNull().default(0),
    goalsAgainst: integer('goals_against').notNull().default(0),
    goalDiff: integer('goal_diff').notNull().default(0),
    points: integer('points').notNull().default(0),
    formString: text('form_string').notNull().default(''),
    dataSource: text('data_source').notNull().default('espn_public'),
    lastSyncedAt: timestamp('last_synced_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('standings_comp_team_idx').on(table.competitionId, table.teamId)]
);

// 7c. Data synchronization history & quota tracking
export const syncRuns = pgTable(
  'sync_runs',
  {
    id: serial('id').primaryKey(),
    providerName: text('provider_name').notNull(),
    triggerType: text('trigger_type').notNull().default('auto'), // 'auto' | 'manual'
    status: text('status').notNull().default('success'), // 'success' | 'partial' | 'failed'
    competitionsCount: integer('competitions_count').notNull().default(0),
    matchesUpserted: integer('matches_upserted').notNull().default(0),
    standingsUpserted: integer('standings_upserted').notNull().default(0),
    errorCount: integer('error_count').notNull().default(0),
    errorsJson: jsonb('errors_json'),
    quotaNote: text('quota_note').notNull().default(''),
    startedAt: timestamp('started_at').defaultNow().notNull(),
    finishedAt: timestamp('finished_at'),
  },
  (table) => [index('sync_runs_started_idx').on(table.startedAt)]
);

// 8. Predictive model versions
export const modelVersions = pgTable('model_versions', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  versionTag: text('version_tag').notNull().unique(),
  algorithm: text('algorithm').notNull(),
  parametersJson: jsonb('parameters_json'),
  isActive: boolean('is_active').notNull().default(false),
  trainedAt: timestamp('trained_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 9. Model evaluation metrics
export const modelMetrics = pgTable('model_metrics', {
  id: serial('id').primaryKey(),
  modelVersionId: integer('model_version_id')
    .references(() => modelVersions.id, { onDelete: 'cascade' })
    .notNull(),
  periodLabel: text('period_label').notNull(),
  sampleSize: integer('sample_size').notNull().default(0),
  winRate: doublePrecision('win_rate'),
  brierScore: doublePrecision('brier_score'),
  logLoss: doublePrecision('log_loss'),
  calibrationError: doublePrecision('calibration_error'),
  leaderboardJson: jsonb('leaderboard_json'),
  computedAt: timestamp('computed_at').defaultNow().notNull(),
});

// 10. Predictions
export const predictions = pgTable(
  'predictions',
  {
    id: serial('id').primaryKey(),
    matchId: integer('match_id')
      .references(() => matches.id, { onDelete: 'cascade' })
      .notNull(),
    modelVersionId: integer('model_version_id').references(() => modelVersions.id, {
      onDelete: 'set null',
    }),
    tier: text('tier').notNull().default('free'), // 'free' | 'vip'
    market: text('market').notNull(),
    selection: text('selection').notNull(),
    probability: doublePrecision('probability').notNull(),
    referenceOdd: doublePrecision('reference_odd'),
    confidence: text('confidence').notNull(),
    explanation: text('explanation').notNull(),
    isPublished: boolean('is_published').notNull().default(false),
    status: text('status').notNull().default('pending'), // 'pending' | 'won' | 'lost' | 'void'
    createdBy: integer('created_by').references(() => profiles.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('predictions_match_tier_idx').on(table.matchId, table.tier)]
);

// 11. Prediction market comparisons
export const predictionMarkets = pgTable('prediction_markets', {
  id: serial('id').primaryKey(),
  predictionId: integer('prediction_id')
    .references(() => predictions.id, { onDelete: 'cascade' })
    .notNull(),
  marketName: text('market_name').notNull(),
  selectionName: text('selection_name').notNull(),
  modelProbability: doublePrecision('model_probability').notNull(),
  impliedProbability: doublePrecision('implied_probability'),
  bookmakerOdd: doublePrecision('bookmaker_odd'),
  theoreticalEdge: doublePrecision('theoretical_edge'),
  riskNote: text('risk_note').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 12. Prediction results
export const predictionResults = pgTable('prediction_results', {
  id: serial('id').primaryKey(),
  predictionId: integer('prediction_id')
    .references(() => predictions.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  actualOutcome: text('actual_outcome').notNull(),
  isWin: boolean('is_win'),
  brierScore: doublePrecision('brier_score'),
  logLoss: doublePrecision('log_loss'),
  evaluatedAt: timestamp('evaluated_at').defaultNow().notNull(),
});

// 12b. Persisted KOVIX07 AI match analyses (Poisson + Dixon-Coles + Elo)
export const matchAiAnalyses = pgTable(
  'match_ai_analyses',
  {
    id: serial('id').primaryKey(),
    matchId: integer('match_id')
      .references(() => matches.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    modelVersionId: integer('model_version_id')
      .references(() => modelVersions.id, { onDelete: 'cascade' })
      .notNull(),
    dataReady: boolean('data_ready').notNull().default(false),
    missingReason: text('missing_reason').notNull().default(''),
    eloHome: doublePrecision('elo_home').notNull().default(1500),
    eloAway: doublePrecision('elo_away').notNull().default(1500),
    lambdaHome: doublePrecision('lambda_home').notNull().default(0),
    lambdaAway: doublePrecision('lambda_away').notNull().default(0),
    probHome: doublePrecision('prob_home').notNull().default(0),
    probDraw: doublePrecision('prob_draw').notNull().default(0),
    probAway: doublePrecision('prob_away').notNull().default(0),
    probOver15: doublePrecision('prob_over15').notNull().default(0),
    probOver25: doublePrecision('prob_over25').notNull().default(0),
    probOver35: doublePrecision('prob_over35').notNull().default(0),
    probBtts: doublePrecision('prob_btts').notNull().default(0),
    scoreMatrixJson: jsonb('score_matrix_json'),
    topScoresJson: jsonb('top_scores_json'),
    marketsJson: jsonb('markets_json'),
    modelsBreakdownJson: jsonb('models_breakdown_json'),
    consensusScore: doublePrecision('consensus_score').notNull().default(0),
    volatilityIndex: doublePrecision('volatility_index').notNull().default(0),
    monteCarloSummaryJson: jsonb('monte_carlo_summary_json'),
    kellyEdgePercent: doublePrecision('kelly_edge_percent'),
    recommendedMarket: text('recommended_market').notNull().default(''),
    recommendedSelection: text('recommended_selection').notNull().default(''),
    recommendedProbability: doublePrecision('recommended_probability'),
    recommendedOdd: doublePrecision('recommended_odd'),
    confidenceLevel: text('confidence_level').notNull().default('Données insuffisantes'),
    confidenceScore: integer('confidence_score').notNull().default(0),
    summary: text('summary').notNull().default(''),
    favorableJson: jsonb('favorable_json'),
    unfavorableJson: jsonb('unfavorable_json'),
    risksJson: jsonb('risks_json'),
    computedAt: timestamp('computed_at').defaultNow().notNull(),
  },
  (table) => [index('match_ai_analyses_match_idx').on(table.matchId)]
);

// 13. Subscriptions
export const subscriptions = pgTable(
  'subscriptions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    planCode: text('plan_code').notNull().default('monthly'), // 'monthly' | 'yearly' | 'lifetime'
    planName: text('plan_name').notNull().default('VIP Mensuel'),
    priceXof: integer('price_xof').notNull().default(5000),
    isLifetime: boolean('is_lifetime').notNull().default(false),
    status: text('status').notNull().default('pending'), // 'active' | 'expired' | 'pending' | 'suspended' | 'rejected'
    startsAt: timestamp('starts_at'),
    expiresAt: timestamp('expires_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('subscriptions_user_idx').on(table.userId)]
);

// 14. Payments (MTN Mobile Money Benin manual validation workflow with screenshots)
export const payments = pgTable(
  'payments',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    subscriptionId: integer('subscription_id').references(() => subscriptions.id, {
      onDelete: 'set null',
    }),
    planCode: text('plan_code').notNull().default('monthly'), // 'monthly' | 'yearly' | 'lifetime'
    provider: text('provider').notNull().default('mtn_momo_benin'),
    amountXof: integer('amount_xof').notNull().default(5000),
    currency: text('currency').notNull().default('XOF'),
    senderPhone: text('sender_phone').notNull(),
    reference: text('reference').notNull().unique(),
    proofNote: text('proof_note').notNull().default(''),
    proofImagesJson: jsonb('proof_images_json'),
    rejectionReason: text('rejection_reason').notNull().default(''),
    status: text('status').notNull().default('pending'), // 'pending' | 'approved' | 'rejected'
    reviewedBy: integer('reviewed_by').references(() => profiles.id, { onDelete: 'set null' }),
    reviewedAt: timestamp('reviewed_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('payments_user_idx').on(table.userId)]
);

// 15. AI Coupons
export const coupons = pgTable('coupons', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  tier: text('tier').notNull().default('free'), // 'free' | 'vip'
  combinedProbability: doublePrecision('combined_probability').notNull(),
  combinedOdd: doublePrecision('combined_odd'),
  riskProfile: text('risk_profile').notNull().default('Modéré'),
  warningNote: text('warning_note').notNull().default(''),
  createdBy: integer('created_by').references(() => profiles.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 16. Coupon selections
export const couponSelections = pgTable('coupon_selections', {
  id: serial('id').primaryKey(),
  couponId: integer('coupon_id')
    .references(() => coupons.id, { onDelete: 'cascade' })
    .notNull(),
  matchId: integer('match_id')
    .references(() => matches.id, { onDelete: 'cascade' })
    .notNull(),
  market: text('market').notNull(),
  selection: text('selection').notNull(),
  probability: doublePrecision('probability').notNull(),
  odd: doublePrecision('odd'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 17. Audit logs (admin & sensitive actions)
export const auditLogs = pgTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),
    actorUserId: integer('actor_user_id').references(() => profiles.id, { onDelete: 'set null' }),
    actorEmail: text('actor_email').notNull().default('system'),
    action: text('action').notNull(),
    targetEntity: text('target_entity').notNull(),
    targetId: text('target_id').notNull().default(''),
    detailsJson: jsonb('details_json'),
    ipAddress: text('ip_address').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('audit_logs_created_idx').on(table.createdAt)]
);

// 18. Platform settings (configurable by Admin: MoMo beneficiary, VIP price, limits)
export const platformSettings = pgTable('platform_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedBy: integer('updated_by').references(() => profiles.id, { onDelete: 'set null' }),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Relations
export const profilesRelations = relations(profiles, ({ many }) => ({
  roles: many(userRoles),
  subscriptions: many(subscriptions),
  payments: many(payments),
}));

export const userRolesRelations = relations(userRoles, ({ one }) => ({
  user: one(profiles, {
    fields: [userRoles.userId],
    references: [profiles.id],
  }),
}));

export const subscriptionsRelations = relations(subscriptions, ({ one }) => ({
  user: one(profiles, {
    fields: [subscriptions.userId],
    references: [profiles.id],
  }),
}));

export const paymentsRelations = relations(payments, ({ one }) => ({
  user: one(profiles, {
    fields: [payments.userId],
    references: [profiles.id],
  }),
}));
