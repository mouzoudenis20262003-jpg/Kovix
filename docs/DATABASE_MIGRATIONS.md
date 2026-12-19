# Documentation des Migrations PostgreSQL — KOVIX07 (Phase 2)

## Règles de migration
1. **Préservation des données** : Aucune migration ne doit exécuter `DROP TABLE`, `TRUNCATE` ou supprimer des données existantes sans autorisation explicite.
2. **Moteur** : PostgreSQL (Cloud SQL), géré via Drizzle ORM (`src/db/schema.ts` et `src/db/drizzle.config.ts`).
3. **Application** : `drizzle-kit push` via le workflow Cloud SQL `UpdateSchema`, suivi d'une vérification systématique sur `information_schema.columns`.

## Inventaire des 17 tables créées (Migration initiale Phase 2)
1. `profiles` — Comptes utilisateurs synchronisés via Firebase Auth `uid` (`UNIQUE`), email, nom complet, téléphone, pays, statut actif.
2. `user_roles` — Contrôle d'accès par rôle (`user`, `admin`, extensible pour `analyst`, `moderator`), contrainte d'unicité `(user_id, role)`.
3. `competitions` — Compétitions sportives avec code externe unique et priorité.
4. `teams` — Équipes rattachées aux compétitions.
5. `matches` — Rencontres sportives indexées par `match_date` et `external_ref` unique.
6. `match_statistics` — Statistiques détaillées par match (possession, tirs, xG, xGA, compositions/absences JSON).
7. `team_form` — Forme récente par équipe et fenêtre de matchs (5, 10, 20).
8. `model_versions` — Versions des modèles prédictifs (Phase 4) avec paramètres JSON.
9. `model_metrics` — Métriques d'évaluation (Brier Score, Log Loss, calibration).
10. `predictions` — Pronostics générés/publiés (gratuit/VIP, probabilité, confiance, statut).
11. `prediction_markets` — Comparaisons multi-marchés associées aux pronostics.
12. `prediction_results` — Évaluations post-match des pronostics.
13. `subscriptions` — Abonnements mensuels VIP (`active`, `expired`, `pending`, `suspended`).
14. `payments` — Paiements MTN Mobile Money Bénin avec référence unique et vérification manuelle par administrateur.
15. `coupons` — Coupons IA combinés.
16. `coupon_selections` — Sélections rattachées aux coupons.
17. `audit_logs` — Journal d'audit des opérations sensibles et administratives, indexé par `created_at`.
