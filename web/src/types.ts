export type RoleKey = "TOP" | "JGL" | "MID" | "BOT" | "SUP";
export const ROLES: RoleKey[] = ["TOP", "JGL", "MID", "BOT", "SUP"];

export interface WalkforwardLoLReport {
  methodology: string;
  trainGames: number;
  unseenFutureGames: number;
  pickTop5Accuracy: number;
  pickBaselineTop5Accuracy: number;
  pickSlotsEvaluated: number;
  banTop5Accuracy: number;
  banBaselineTop5Accuracy: number;
  bansEvaluated: number;
  draftWinBrier: number;
  naiveSidePriorBrier: number;
  brierSkillScorePct: number;
  expectedCalibrationError: number;
}

export interface ChampionMeta {
  name: string;
  picks: number;
  bans: number;
  presence: number;
  winRate: number;
  shrunkWinRate: number;
  primaryRole: RoleKey;
  roles: Partial<Record<RoleKey, number>>;
  flexEntropy: number;
  g35Picks: number;
  g35WinRate: number;
}

export interface PairStat {
  a: string;
  b: string;
  n: number;
  wr: number;
  shrunkWr: number;
}

export interface TeamIndexItem {
  teamId: string;
  name: string;
  isCloud9: boolean;
  games: number;
  winRate: number;
  g35Games: number;
}

export interface PlayerPoolEntry {
  champion: string;
  games: number;
  wins: number;
  winRate: number;
  shrunkWinRate: number;
}

export interface RosterPlayerProfile {
  playerId: string;
  name: string;
  role: RoleKey;
  games: number;
  winRate: number;
  uniqueChamps: number;
  poolEntropy: number;
  poolCliffTop2: number;
  pool: PlayerPoolEntry[];
}

export interface TeamLoLDossier {
  teamId: string;
  name: string;
  isCloud9: boolean;
  games: number;
  wins: number;
  winRate: number;
  winCI: [number, number];
  blueWinRate: number;
  redWinRate: number;
  g35Games: number;
  g35WinRate: number;
  patches: string[];
  roster: Partial<Record<RoleKey, RosterPlayerProfile>>;
  topBansByTeam: Array<{ champion: string; count: number; rate: number }>;
  topBansAgainstTeam: Array<{ champion: string; count: number; rate: number }>;
  macro: {
    topPathShare: number;
    botPathShare: number;
    firstBloodRate: number;
    firstTowerRate: number;
    avgGrubsPerGame: number;
    grubWinRate: number;
    avgDragonsPerGame: number;
    heraldRate: number;
    earlyKills: Array<[number, number, number, number]>; // [x, y, sideIdx(0=blue,1=red), min]
    vision?: {
      controlWardsPerGame: number;
      oracleLensPerGame: number;
      farsightPerGame: number;
    };
    scuttler?: {
      topShare: number;
      botShare: number;
      avgPerGame: number;
      totalCrabs: number;
    };
    plates?: {
      topPerGame: number;
      midPerGame: number;
      botPerGame: number;
      totalPerGame: number;
    };
  };
  patchSummary?: {
    recentLabel: string;
    recentGames: number;
    recentWinRate: number;
    recentTopChamps: Array<{ champion: string; games: number; wins: number; winRate: number }>;
  };
  banCliffs?: Array<{
    champion: string;
    gamesWith: number;
    winRateWith: number;
    gamesDeniedG25: number;
    winRateDeniedG25: number;
    wrDropPct: number;
  }>;
  objectiveWindows?: Record<
    string,
    {
      contests: number;
      takes: number;
      secureRate: number;
      avgPit60s: number;
      avgPit30s: number;
      avgPit15s: number;
      firstArrivalRate30s: number;
      firstArrivalSecureRate: number | null;
      deficitTakeRate: number;
      contestedTakeRate: number;
      avgGoldDiffAtTake30s: number;
    }
  >;
  objectiveTradeDna?: {
    totalConceded: number;
    overallTradeRate: number;
    onEnemyDragon: {
      conceded: number;
      tradeAnyRate: number;
      tradeGrubHeraldRate: number;
      tradeTowerRate: number;
    };
    onEnemyGrubHerald: {
      conceded: number;
      tradeAnyRate: number;
      tradeDragonRate: number;
      tradeTowerRate: number;
    };
    tradedEventWinRate: number;
    unansweredEventWinRate: number;
  };
}

export interface ChronoDraftIndex {
  version: string;
  generatedAt: string;
  corpus: {
    seriesCount: number;
    gamesCount: number;
    teamsInCatalog: number;
    championsCount: number;
    synergyPairsCount: number;
    counterPairsCount: number;
  };
  walkforward: WalkforwardLoLReport;
  teams: TeamIndexItem[];
  champions: Record<string, ChampionMeta>;
  synergies: PairStat[];
  counters: PairStat[];
}
