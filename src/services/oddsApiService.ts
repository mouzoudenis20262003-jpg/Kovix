import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { competitions, matches, teams } from '../db/schema.ts';

// Official sport_key mapping for The Odds API v4 (https://the-odds-api.com)
const COMP_TO_ODDS_API_SPORT: Record<string, string> = {
  'eng.1': 'soccer_epl',
  'esp.1': 'soccer_spain_la_liga',
  'ita.1': 'soccer_italy_serie_a',
  'ger.1': 'soccer_germany_bundesliga',
  'fra.1': 'soccer_france_ligue_one',
  'uefa.champions': 'soccer_uefa_champs_league',
  'uefa.europa': 'soccer_uefa_europa_league',
  'uefa.europa.conf': 'soccer_uefa_europa_conference_league',
  'ned.1': 'soccer_netherlands_eredivisie',
  'por.1': 'soccer_portugal_primeira_liga',
  'bel.1': 'soccer_belgium_first_div',
  'tur.1': 'soccer_turkey_super_league',
  'eng.2': 'soccer_efl_champ',
  'sco.1': 'soccer_spl',
  'bra.1': 'soccer_brazil_campeonato',
  'arg.1': 'soccer_argentina_primera_division',
  'usa.1': 'soccer_usa_mls',
  'mex.1': 'soccer_mexico_ligamx',
  'eng.fa': 'soccer_fa_cup',
  'esp.copa_del_rey': 'soccer_spain_copa_del_rey',
  'ger.dfb_pokal': 'soccer_germany_dfb_pokal',
  'ita.coppa_italia': 'soccer_italy_coppa_italia',
  'fra.coupe_de_france': 'soccer_france_coupe_de_france',
  'conmebol.libertadores': 'soccer_conmebol_copa_libertadores',
  'uefa.nations': 'soccer_uefa_nations_league',
};

const PREFERRED_BOOKMAKERS = [
  'pinnacle',
  'bet365',
  'betclic',
  'winamax_fr',
  'unibet_eu',
  'williamhill',
  'betway',
  'onexbet',
  'draftkings',
  'betmgm',
];

const TEAM_ALIASES: Record<string, string[]> = {
  internazionale: ['intermilan', 'inter'],
  bayernmunchen: ['bayernmunich', 'bayern'],
  wolverhamptonwanderers: ['wolves', 'wolverhampton'],
  kobenhavn: ['copenhagen', 'fccopenhagen'],
  athleticclub: ['athleticbilbao'],
  saintetienne: ['stetienne'],
  stadebrestois29: ['brest'],
  staderennais: ['rennes'],
  psveindhoven: ['psv'],
  azalkmaar: ['az'],
  feyenoordrotterdam: ['feyenoord'],
  ajaxamsterdam: ['ajax'],
  manchesterunited: ['manutd'],
  manchestercity: ['mancity'],
  tottenhamhotspur: ['tottenham', 'spurs'],
  nottinghamforest: ['nottmforest'],
  westbromwichalbion: ['westbrom'],
  sportingcp: ['sportinglisbon'],
  vitoriaguimaraes: ['vitoriagimaraes', 'vitoriasc'],
  crvenazvezda: ['redstarbelgrade'],
  olympiacos: ['olympiakos'],
};

let lastOddsSyncAt: string | null = null;
let lastOddsMatchesUpdated = 0;
let lastOddsLeaguesChecked = 0;
let lastOddsRequestsRemaining: number | null = null;

export function getOddsApiTelemetry() {
  return {
    configured: isTheOddsApiConfigured(),
    lastOddsSyncAt,
    lastOddsMatchesUpdated,
    lastOddsLeaguesChecked,
    lastOddsRequestsRemaining,
  };
}

function normalizeTeamName(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(fc|cf|sc|ac|as|rc|cd|ud|sd|ca|club|sv|vfl|vfb|tsv|fsv|rb|afc|fk|sk|nk|bk|de|del|la|le|los|las)\b/g, '')
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

function expandTeamTokens(norm: string): string[] {
  const out = new Set<string>([norm]);
  for (const [canon, alts] of Object.entries(TEAM_ALIASES)) {
    if (norm === canon || alts.includes(norm)) {
      out.add(canon);
      for (const a of alts) out.add(a);
    }
  }
  return Array.from(out);
}

function teamsMatchLoosely(a: string, b: string): boolean {
  const na = normalizeTeamName(a);
  const nb = normalizeTeamName(b);
  if (!na || !nb) return false;
  const tokensA = expandTeamTokens(na);
  const tokensB = expandTeamTokens(nb);
  for (const ta of tokensA) {
    for (const tb of tokensB) {
      if (ta === tb) return true;
      if (ta.length >= 4 && tb.includes(ta)) return true;
      if (tb.length >= 4 && ta.includes(tb)) return true;
    }
  }
  return false;
}

export function isTheOddsApiConfigured(): boolean {
  return Boolean(process.env['THE_ODDS_API_KEY']?.trim());
}

export async function syncSpecializedOddsFromTheOddsApi(): Promise<{
  active: boolean;
  leaguesChecked: number;
  matchesUpdated: number;
  providerNote: string;
}> {
  const apiKey = process.env['THE_ODDS_API_KEY']?.trim();
  if (!apiKey) {
    return {
      active: false,
      leaguesChecked: 0,
      matchesUpdated: 0,
      providerNote: 'THE_ODDS_API_KEY non configurée (cotes réelles ESPN/DraftKings actives).',
    };
  }

  const [allComps, allMatches, allTeams] = await Promise.all([
    db.select().from(competitions),
    db.select().from(matches),
    db.select().from(teams),
  ]);

  const compById = new Map(allComps.map((c) => [c.id, c]));
  const teamById = new Map(allTeams.map((t) => [t.id, t]));

  // Only query sports that actually have upcoming/live matches in DB to preserve quota
  const activeSports = new Set<string>();
  const matchesBySport = new Map<string, typeof allMatches>();

  for (const m of allMatches) {
    if (m.status === 'finished') continue;
    const comp = compById.get(m.competitionId);
    if (!comp) continue;
    const sportKey = COMP_TO_ODDS_API_SPORT[comp.externalCode];
    if (!sportKey) continue;
    activeSports.add(sportKey);
    const list = matchesBySport.get(sportKey) ?? [];
    list.push(m);
    matchesBySport.set(sportKey, list);
  }

  let leaguesChecked = 0;
  let matchesUpdated = 0;
  const now = new Date();

  const sportKeys = Array.from(activeSports);
  for (let i = 0; i < sportKeys.length; i += 4) {
    const batch = sportKeys.slice(i, i + 4);
    await Promise.allSettled(
      batch.map(async (sportKey) => {
        try {
          const url = `https://api.the-odds-api.com/v4/sports/${sportKey}/odds?apiKey=${encodeURIComponent(
            apiKey
          )}&regions=eu,uk,us&markets=h2h,totals,spreads&oddsFormat=decimal`;
          const res = await fetch(url, {
            cache: 'no-store',
            headers: { Accept: 'application/json' },
          });
          const remHeader = res.headers.get('x-requests-remaining');
          if (remHeader && Number.isFinite(Number(remHeader))) {
            lastOddsRequestsRemaining = Number(remHeader);
          }
          if (!res.ok) return;
          leaguesChecked++;

          const events = (await res.json()) as any[];
          if (!Array.isArray(events)) return;

          const dbCandidates = matchesBySport.get(sportKey) ?? [];
          for (const ev of events) {
            const evHome = String(ev.home_team || '');
            const evAway = String(ev.away_team || '');
            if (!evHome || !evAway) continue;

            const matchedDb = dbCandidates.find((m) => {
              const hName = teamById.get(m.homeTeamId)?.name ?? '';
              const aName = teamById.get(m.awayTeamId)?.name ?? '';
              return teamsMatchLoosely(hName, evHome) && teamsMatchLoosely(aName, evAway);
            });
            if (!matchedDb) continue;

            const bookmakers = Array.isArray(ev.bookmakers) ? ev.bookmakers : [];
            if (bookmakers.length === 0) continue;

            // Sort by preferred sharp/major European bookmakers
            const sortedBooks = [...bookmakers].sort((a, b) => {
              const ia = PREFERRED_BOOKMAKERS.indexOf(String(a.key || '').toLowerCase());
              const ib = PREFERRED_BOOKMAKERS.indexOf(String(b.key || '').toLowerCase());
              return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
            });

            let oddsHome: number | null = null;
            let oddsDraw: number | null = null;
            let oddsAway: number | null = null;
            let oddsOver25: number | null = null;
            let oddsUnder25: number | null = null;
            let spreadLine: number | null = null;
            let providerTitle: string | null = null;

            for (const bk of sortedBooks) {
              const mkts = Array.isArray(bk.markets) ? bk.markets : [];
              const h2h = mkts.find((x: any) => x.key === 'h2h');
              if (!oddsHome && h2h && Array.isArray(h2h.outcomes)) {
                const oH = h2h.outcomes.find((o: any) => teamsMatchLoosely(String(o.name || ''), evHome));
                const oA = h2h.outcomes.find((o: any) => teamsMatchLoosely(String(o.name || ''), evAway));
                const oD = h2h.outcomes.find((o: any) => String(o.name || '').toLowerCase() === 'draw');
                if (oH?.price > 1 && oA?.price > 1) {
                  oddsHome = Number(Number(oH.price).toFixed(2));
                  oddsAway = Number(Number(oA.price).toFixed(2));
                  oddsDraw = oD?.price > 1 ? Number(Number(oD.price).toFixed(2)) : null;
                  providerTitle = `${bk.title || bk.key} (The Odds API)`;
                }
              }

              const totals = mkts.find((x: any) => x.key === 'totals');
              if (!oddsOver25 && totals && Array.isArray(totals.outcomes)) {
                const o25 = totals.outcomes.find(
                  (o: any) => String(o.name || '').toLowerCase() === 'over' && Number(o.point) === 2.5
                );
                const u25 = totals.outcomes.find(
                  (o: any) => String(o.name || '').toLowerCase() === 'under' && Number(o.point) === 2.5
                );
                if (o25?.price > 1 && u25?.price > 1) {
                  oddsOver25 = Number(Number(o25.price).toFixed(2));
                  oddsUnder25 = Number(Number(u25.price).toFixed(2));
                  if (!providerTitle) providerTitle = `${bk.title || bk.key} (The Odds API)`;
                }
              }

              const spreads = mkts.find((x: any) => x.key === 'spreads');
              if (spreadLine === null && spreads && Array.isArray(spreads.outcomes)) {
                const sH = spreads.outcomes.find((o: any) => teamsMatchLoosely(String(o.name || ''), evHome));
                if (Number.isFinite(Number(sH?.point))) {
                  spreadLine = Number(sH.point);
                }
              }
            }

            if (oddsHome || oddsOver25) {
              await db
                .update(matches)
                .set({
                  ...(oddsHome ? { oddsHome } : {}),
                  ...(oddsDraw ? { oddsDraw } : {}),
                  ...(oddsAway ? { oddsAway } : {}),
                  ...(oddsOver25 ? { oddsOver25 } : {}),
                  ...(oddsUnder25 ? { oddsUnder25 } : {}),
                  ...(spreadLine !== null ? { spreadLine } : {}),
                  ...(providerTitle ? { oddsProvider: providerTitle } : {}),
                  lastSyncedAt: now,
                })
                .where(eq(matches.id, matchedDb.id));
              matchesUpdated++;
            }
          }
        } catch {
          // Non-fatal per sport key
        }
      })
    );
  }

  lastOddsSyncAt = now.toISOString();
  lastOddsMatchesUpdated = matchesUpdated;
  lastOddsLeaguesChecked = leaguesChecked;

  return {
    active: true,
    leaguesChecked,
    matchesUpdated,
    providerNote: `The Odds API actif (${matchesUpdated} matchs cotés multi-bookmakers).`,
  };
}
