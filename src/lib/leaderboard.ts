// Leaderboard domain logic, movement family catalog, scoring engine, and
// head-to-head athlete comparison helpers for the Triple One member app.

export type RecordType = 'weighted' | 'max_reps'

export type LeaderboardMetric = 'overall' | 'max_weight' | 'max_reps'

export type MemberLevel = 'Legend' | 'Spartan' | 'Warrior' | 'Ladies'

export const MEMBER_LEVELS: readonly MemberLevel[] = ['Legend', 'Spartan', 'Warrior', 'Ladies'] as const

export type MovementFamilyKey =
  | 'muscle_up'
  | 'pull_up'
  | 'dips'
  | 'push_up'
  | 'squats'
  | 'leg_raises'

export type CanonicalMovement = {
  /** Exact name stored in public.movements */
  name: string
  /** Short pill label */
  shortLabel: string
  family: MovementFamilyKey
  description: string
  /** Multiplier for max reps in Overall Score */
  repMultiplier: number
  /** Multiplier for max added weight (kg) in Overall Score */
  weightMultiplier: number
  /** Aliases matched case-insensitively against DB movement names */
  aliases: string[]
}

export type MovementFamilyDef = {
  key: MovementFamilyKey
  label: string
  shortLabel: string
  accent: 'gold' | 'red'
  movements: CanonicalMovement[]
}

export const MOVEMENT_FAMILIES: MovementFamilyDef[] = [
  {
    key: 'muscle_up',
    label: 'Muscle-ups',
    shortLabel: 'Muscle-ups',
    accent: 'gold',
    movements: [
      {
        name: 'Muscle-ups',
        shortLabel: 'Muscle-ups',
        family: 'muscle_up',
        description: 'Bar or ring muscle-up',
        repMultiplier: 5.0,
        weightMultiplier: 3.0,
        aliases: ['muscle-ups', 'muscle ups', 'muscle up', 'muscle-up'],
      },
    ],
  },
  {
    key: 'pull_up',
    label: 'Pull-ups',
    shortLabel: 'Pull-ups',
    accent: 'red',
    movements: [
      {
        name: 'Pull-ups',
        shortLabel: 'Pull-ups',
        family: 'pull_up',
        description: 'Standard bar pull-up',
        repMultiplier: 2.5,
        weightMultiplier: 2.0,
        aliases: ['pull-ups', 'pull ups', 'pull up', 'pull-up'],
      },
      {
        name: 'Band Pull-ups',
        shortLabel: 'Band',
        family: 'pull_up',
        description: 'Resistance-band assisted pull-up',
        repMultiplier: 1.2,
        weightMultiplier: 0.5,
        aliases: ['band pull-ups', 'band pull ups', 'band pull-up', 'band pull up', 'banded pull-ups', 'banded pull ups'],
      },
      {
        name: 'Australian Pull-ups',
        shortLabel: 'Australian',
        family: 'pull_up',
        description: 'Bodyweight inverted row / Australian pull-up',
        repMultiplier: 1.0,
        weightMultiplier: 0.8,
        aliases: ['australian pull-ups', 'australian pull ups', 'australian pull-up', 'australian pull up', 'australian'],
      },
    ],
  },
  {
    key: 'dips',
    label: 'Dips',
    shortLabel: 'Dips',
    accent: 'red',
    movements: [
      {
        name: 'Dips',
        shortLabel: 'Dips',
        family: 'dips',
        description: 'Parallel bar dips or ring dips',
        repMultiplier: 2.0,
        weightMultiplier: 1.5,
        aliases: ['dips', 'dip', 'parallel bar dips', 'bar dips'],
      },
      {
        name: 'Bench Dips',
        shortLabel: 'Bench Dips',
        family: 'dips',
        description: 'Triceps bench dips',
        repMultiplier: 1.0,
        weightMultiplier: 0.6,
        aliases: ['bench dips', 'bench dip'],
      },
    ],
  },
  {
    key: 'push_up',
    label: 'Push-ups',
    shortLabel: 'Push-ups',
    accent: 'red',
    movements: [
      {
        name: 'Push-ups',
        shortLabel: 'Push-ups',
        family: 'push_up',
        description: 'Standard floor push-up',
        repMultiplier: 1.0,
        weightMultiplier: 1.2,
        aliases: ['push-ups', 'push ups', 'push up', 'push-up'],
      },
      {
        name: 'Incline Push-ups',
        shortLabel: 'Incline',
        family: 'push_up',
        description: 'Elevated hands incline push-up',
        repMultiplier: 0.7,
        weightMultiplier: 0.5,
        aliases: ['incline push-ups', 'incline push ups', 'incline push-up', 'incline push up'],
      },
      {
        name: 'Knee Push-ups',
        shortLabel: 'Knee',
        family: 'push_up',
        description: 'Knee-supported push-up',
        repMultiplier: 0.6,
        weightMultiplier: 0.4,
        aliases: ['knee push-ups', 'knee push ups', 'knee push-up', 'knee push up'],
      },
    ],
  },
  {
    key: 'squats',
    label: 'Squats',
    shortLabel: 'Squats',
    accent: 'red',
    movements: [
      {
        name: 'Squats',
        shortLabel: 'Squats',
        family: 'squats',
        description: 'Bodyweight or weighted squats',
        repMultiplier: 1.0,
        weightMultiplier: 1.0,
        aliases: ['squats', 'squat'],
      },
    ],
  },
  {
    key: 'leg_raises',
    label: 'Leg Raises',
    shortLabel: 'Leg Raises',
    accent: 'red',
    movements: [
      {
        name: 'Leg Raises',
        shortLabel: 'Leg Raises',
        family: 'leg_raises',
        description: 'Hanging or floor straight leg raises',
        repMultiplier: 1.5,
        weightMultiplier: 1.2,
        aliases: ['leg raises', 'leg raise', 'hanging leg raises'],
      },
      {
        name: 'Knee Raises',
        shortLabel: 'Knee Raises',
        family: 'leg_raises',
        description: 'Hanging or floor knee raises',
        repMultiplier: 1.0,
        weightMultiplier: 0.7,
        aliases: ['knee raises', 'knee raise', 'hanging knee raises'],
      },
    ],
  },
]

export const ALL_CANONICAL_MOVEMENTS: CanonicalMovement[] = MOVEMENT_FAMILIES.flatMap(f => f.movements)

const normalizeName = (name: string) =>
  name.trim().toLowerCase().replace(/\s+/g, ' ')

export function matchCanonicalMovement(dbName: string): CanonicalMovement | null {
  const norm = normalizeName(dbName)
  for (const m of ALL_CANONICAL_MOVEMENTS) {
    if (normalizeName(m.name) === norm || m.aliases.includes(norm)) {
      return m
    }
  }
  return null
}

export type DbMovement = {
  id: string
  name: string
  description: string | null
  is_active?: boolean
}

export type DbMemberSummary = {
  id: string
  member_id: string
  full_name: string
  level: string
  status: string
  profile_image_url: string | null
}

export type DbPersonalRecord = {
  id: string
  member_id: string
  movement_id: string
  record_type: RecordType
  value: number
  weight_used: number | null
  notes: string | null
  recorded_at: string
}

export type MovementBest = {
  movementId: string
  movementName: string
  family: MovementFamilyKey | null
  maxReps: number
  maxWeight: number
  maxRepsAt: string | null
  maxWeightAt: string | null
  points: number
}

export type FamilyBest = {
  family: MovementFamilyKey
  /** Highest reps across variations in this family */
  bestReps: number
  bestRepsMovement: string | null
  /** Highest weight (kg) across variations in this family */
  bestWeight: number
  bestWeightMovement: string | null
  /** Best weighted score among variations in this family (avoids double-counting variations) */
  bestPoints: number
  bestRepPoints: number
  bestWeightPoints: number
}

export type AthleteLeaderboardRow = {
  memberId: string
  memberCode: string
  fullName: string
  level: string
  profileImageUrl: string | null
  /** Best score per DB movement ID */
  byMovementId: Record<string, MovementBest>
  /** Best score per movement family (takes the athlete's strongest variation per family) */
  byFamily: Record<MovementFamilyKey, FamilyBest>
  /** Sum of best points across the 6 movement families (+ any extra admin movements) */
  overallScore: number
  /** Sum of best reps across the 6 movement families (+ any extra admin movements) */
  totalMaxReps: number
  /** Sum of best added weight (kg) across the 6 movement families (+ any extra admin movements) */
  totalMaxWeight: number
  /** Number of PR entries recorded */
  prCount: number
  /** Latest PR timestamp ISO string */
  lastRecordedAt: string | null
}

export type RankedAthlete = AthleteLeaderboardRow & {
  /** Active ranking value for the selected metric + movement/variation */
  displayValue: number
  /** Rank in the currently visible filtered list (1-indexed) */
  rank: number
  /** Overall gym rank across ALL levels for the active metric + movement/variation */
  overallRank: number
  /** Rank within the athlete's own level for the active metric + movement/variation */
  levelRank: number
  /** Total athletes in this athlete's level with a score > 0 (or in leaderboard) */
  levelTotal: number
}

const round1 = (n: number) => Math.round(n * 10) / 10

export function buildAthleteRows(
  members: DbMemberSummary[],
  movements: DbMovement[],
  records: DbPersonalRecord[],
): AthleteLeaderboardRow[] {
  const movementMap = new Map<string, { db: DbMovement; canonical: CanonicalMovement | null }>()
  for (const m of movements) {
    movementMap.set(m.id, { db: m, canonical: matchCanonicalMovement(m.name) })
  }

  const memberMap = new Map<string, DbMemberSummary>()
  for (const m of members) {
    memberMap.set(m.id, m)
  }

  const recordsByMember = new Map<string, DbPersonalRecord[]>()
  for (const r of records) {
    if (!memberMap.has(r.member_id)) continue
    if (!movementMap.has(r.movement_id)) continue
    const list = recordsByMember.get(r.member_id)
    if (list) list.push(r)
    else recordsByMember.set(r.member_id, [r])
  }

  const rows: AthleteLeaderboardRow[] = []

  for (const [memberId, memberRecords] of recordsByMember.entries()) {
    const member = memberMap.get(memberId)!
    const byMovementId: Record<string, MovementBest> = {}
    let lastRecordedAt: string | null = null

    for (const r of memberRecords) {
      const mInfo = movementMap.get(r.movement_id)
      if (!mInfo) continue
      const val = Number(r.value) || 0
      if (val <= 0) continue

      if (!lastRecordedAt || r.recorded_at > lastRecordedAt) {
        lastRecordedAt = r.recorded_at
      }

      let best = byMovementId[r.movement_id]
      if (!best) {
        best = {
          movementId: r.movement_id,
          movementName: mInfo.db.name,
          family: mInfo.canonical?.family ?? null,
          maxReps: 0,
          maxWeight: 0,
          maxRepsAt: null,
          maxWeightAt: null,
          points: 0,
        }
        byMovementId[r.movement_id] = best
      }

      if (r.record_type === 'max_reps' && val > best.maxReps) {
        best.maxReps = val
        best.maxRepsAt = r.recorded_at
      } else if (r.record_type === 'weighted' && val > best.maxWeight) {
        best.maxWeight = val
        best.maxWeightAt = r.recorded_at
      }
    }

    // Compute per-movement points
    for (const best of Object.values(byMovementId)) {
      const canonical = movementMap.get(best.movementId)?.canonical
      const repMult = canonical?.repMultiplier ?? 1.0
      const weightMult = canonical?.weightMultiplier ?? 1.0
      best.points = round1(best.maxReps * repMult + best.maxWeight * weightMult)
    }

    // Roll up into the 6 canonical movement families.
    // Within a family (e.g. Pull-ups / Band / Australian), we take the strongest
    // weighted score so doing easier variations doesn't inflate score above strict reps.
    const byFamily = {} as Record<MovementFamilyKey, FamilyBest>
    for (const fam of MOVEMENT_FAMILIES) {
      byFamily[fam.key] = {
        family: fam.key,
        bestReps: 0,
        bestRepsMovement: null,
        bestWeight: 0,
        bestWeightMovement: null,
        bestPoints: 0,
        bestRepPoints: 0,
        bestWeightPoints: 0,
      }
    }

    let extraPoints = 0
    let extraReps = 0
    let extraWeight = 0

    for (const best of Object.values(byMovementId)) {
      const canonical = movementMap.get(best.movementId)?.canonical
      const repMult = canonical?.repMultiplier ?? 1.0
      const weightMult = canonical?.weightMultiplier ?? 1.0
      const repPts = round1(best.maxReps * repMult)
      const weightPts = round1(best.maxWeight * weightMult)

      if (best.family) {
        const fb = byFamily[best.family]
        if (repPts > fb.bestRepPoints || (repPts === fb.bestRepPoints && best.maxReps > fb.bestReps)) {
          fb.bestRepPoints = repPts
          fb.bestReps = best.maxReps
          fb.bestRepsMovement = best.movementName
        }
        if (weightPts > fb.bestWeightPoints || (weightPts === fb.bestWeightPoints && best.maxWeight > fb.bestWeight)) {
          fb.bestWeightPoints = weightPts
          fb.bestWeight = best.maxWeight
          fb.bestWeightMovement = best.movementName
        }
        fb.bestPoints = round1(fb.bestRepPoints + fb.bestWeightPoints)
      } else {
        extraPoints += best.points
        extraReps += best.maxReps
        extraWeight += best.maxWeight
      }
    }

    let overallScore = extraPoints
    let totalMaxReps = extraReps
    let totalMaxWeight = extraWeight

    for (const fb of Object.values(byFamily)) {
      overallScore += fb.bestPoints
      totalMaxReps += fb.bestReps
      totalMaxWeight += fb.bestWeight
    }

    overallScore = round1(overallScore)
    totalMaxReps = round1(totalMaxReps)
    totalMaxWeight = round1(totalMaxWeight)

    if (overallScore <= 0 && totalMaxReps <= 0 && totalMaxWeight <= 0) continue

    rows.push({
      memberId: member.id,
      memberCode: member.member_id,
      fullName: member.full_name,
      level: member.level || 'Warrior',
      profileImageUrl: member.profile_image_url,
      byMovementId,
      byFamily,
      overallScore,
      totalMaxReps,
      totalMaxWeight,
      prCount: memberRecords.length,
      lastRecordedAt,
    })
  }

  return rows
}

export type LeaderboardQuery = {
  metric: LeaderboardMetric
  /** 'all' or a specific MemberLevel */
  levelFilter: 'all' | string
  /** 'all' or a MovementFamilyKey */
  familyFilter: 'all' | MovementFamilyKey
  /** 'all' or a specific DB movement ID (within the selected family) */
  movementIdFilter: 'all' | string
  /** Search query matching athlete name or member code */
  search: string
  sortDirection: 'desc' | 'asc'
}

export function getAthleteMetricValue(
  row: AthleteLeaderboardRow,
  metric: LeaderboardMetric,
  familyFilter: 'all' | MovementFamilyKey,
  movementIdFilter: 'all' | string,
): number {
  if (movementIdFilter !== 'all') {
    const m = row.byMovementId[movementIdFilter]
    if (!m) return 0
    if (metric === 'max_weight') return m.maxWeight
    if (metric === 'max_reps') return m.maxReps
    return m.points
  }

  if (familyFilter !== 'all') {
    const fb = row.byFamily[familyFilter]
    if (!fb) return 0
    if (metric === 'max_weight') return fb.bestWeight
    if (metric === 'max_reps') return fb.bestReps
    return fb.bestPoints
  }

  if (metric === 'max_weight') return row.totalMaxWeight
  if (metric === 'max_reps') return row.totalMaxReps
  return row.overallScore
}

export function rankAthletes(
  rows: AthleteLeaderboardRow[],
  query: LeaderboardQuery,
): {
  rankedAll: RankedAthlete[]
  visible: RankedAthlete[]
} {
  // Compute value for everyone and filter out athletes with 0 for specific metric/movement
  // (e.g. when viewing Max Weight or a specific movement, don't clutter with 0s).
  const scored = rows
    .map(row => ({
      row,
      val: getAthleteMetricValue(row, query.metric, query.familyFilter, query.movementIdFilter),
    }))
    .filter(item => item.val > 0)

  // Always compute canonical descending rankings for overall & level ranks
  const canonicalDesc = [...scored].sort((a, b) => {
    if (b.val !== a.val) return b.val - a.val
    if (b.row.overallScore !== a.row.overallScore) return b.row.overallScore - a.row.overallScore
    return a.row.fullName.localeCompare(b.row.fullName)
  })

  const overallRankById = new Map<string, number>()
  const levelRankById = new Map<string, number>()
  const levelTotals = new Map<string, number>()
  const levelRunning = new Map<string, number>()

  for (const item of canonicalDesc) {
    levelTotals.set(item.row.level, (levelTotals.get(item.row.level) ?? 0) + 1)
  }

  canonicalDesc.forEach((item, idx) => {
    overallRankById.set(item.row.memberId, idx + 1)
    const nextLvl = (levelRunning.get(item.row.level) ?? 0) + 1
    levelRunning.set(item.row.level, nextLvl)
    levelRankById.set(item.row.memberId, nextLvl)
  })

  const rankedAll: RankedAthlete[] = canonicalDesc.map((item, idx) => ({
    ...item.row,
    displayValue: item.val,
    rank: idx + 1,
    overallRank: overallRankById.get(item.row.memberId) ?? idx + 1,
    levelRank: levelRankById.get(item.row.memberId) ?? 1,
    levelTotal: levelTotals.get(item.row.level) ?? 1,
  }))

  // Apply level filter + search filter + sort direction
  const q = query.search.trim().toLowerCase()
  const filtered = rankedAll.filter(a => {
    if (query.levelFilter !== 'all' && a.level !== query.levelFilter) return false
    if (q) {
      const matchName = a.fullName.toLowerCase().includes(q)
      const matchCode = a.memberCode.toLowerCase().includes(q)
      if (!matchName && !matchCode) return false
    }
    return true
  })

  if (query.sortDirection === 'asc') {
    filtered.sort((a, b) => {
      if (a.displayValue !== b.displayValue) return a.displayValue - b.displayValue
      return a.overallScore - b.overallScore
    })
  }

  const visible = filtered.map((a, idx) => ({
    ...a,
    rank: query.levelFilter === 'all' && !q && query.sortDirection === 'desc'
      ? a.overallRank
      : query.sortDirection === 'desc'
        ? idx + 1
        : filtered.length - idx,
  }))

  return { rankedAll, visible }
}

export function formatMetricUnit(metric: LeaderboardMetric): string {
  if (metric === 'max_weight') return 'kg'
  if (metric === 'max_reps') return 'reps'
  return 'pts'
}

export function formatScoreNumber(value: number): string {
  if (!Number.isFinite(value)) return '0'
  return Number.isInteger(value) ? value.toLocaleString() : value.toFixed(1)
}

export type ComparisonItem = {
  key: string
  label: string
  subLabel?: string
  aValue: number
  bValue: number
  delta: number // a - b
  winner: 'a' | 'b' | 'tie' | 'none'
}

export function compareAthletes(
  athleteA: AthleteLeaderboardRow,
  athleteB: AthleteLeaderboardRow,
  metric: LeaderboardMetric,
  movements: DbMovement[],
): {
  familyComparisons: ComparisonItem[]
  movementComparisons: ComparisonItem[]
  radarData: { subject: string; a: number; b: number; aRaw: number; bRaw: number }[]
  winsA: number
  winsB: number
  ties: number
} {
  const familyComparisons: ComparisonItem[] = []
  const radarData: { subject: string; a: number; b: number; aRaw: number; bRaw: number }[] = []

  let winsA = 0
  let winsB = 0
  let ties = 0

  for (const fam of MOVEMENT_FAMILIES) {
    const aFam = athleteA.byFamily[fam.key]
    const bFam = athleteB.byFamily[fam.key]
    const aValue =
      metric === 'max_weight' ? aFam.bestWeight : metric === 'max_reps' ? aFam.bestReps : aFam.bestPoints
    const bValue =
      metric === 'max_weight' ? bFam.bestWeight : metric === 'max_reps' ? bFam.bestReps : bFam.bestPoints

    const delta = round1(aValue - bValue)
    let winner: ComparisonItem['winner'] = 'none'
    if (aValue === 0 && bValue === 0) {
      winner = 'none'
    } else if (aValue > bValue) {
      winner = 'a'
      winsA++
    } else if (bValue > aValue) {
      winner = 'b'
      winsB++
    } else {
      winner = 'tie'
      ties++
    }

    familyComparisons.push({
      key: fam.key,
      label: fam.label,
      aValue,
      bValue,
      delta,
      winner,
    })

    // Normalize each axis to 0-100 relative to the pair's max so the RadarChart is readable
    const axisMax = Math.max(aValue, bValue, 1)
    radarData.push({
      subject: fam.shortLabel,
      a: Math.round((aValue / axisMax) * 100),
      b: Math.round((bValue / axisMax) * 100),
      aRaw: aValue,
      bRaw: bValue,
    })
  }

  // Detailed per-movement/variation comparisons (only include movements where at least one athlete has a score)
  const movementComparisons: ComparisonItem[] = []
  for (const m of movements) {
    const aMov = athleteA.byMovementId[m.id]
    const bMov = athleteB.byMovementId[m.id]
    const aValue =
      metric === 'max_weight'
        ? (aMov?.maxWeight ?? 0)
        : metric === 'max_reps'
          ? (aMov?.maxReps ?? 0)
          : (aMov?.points ?? 0)
    const bValue =
      metric === 'max_weight'
        ? (bMov?.maxWeight ?? 0)
        : metric === 'max_reps'
          ? (bMov?.maxReps ?? 0)
          : (bMov?.points ?? 0)

    if (aValue === 0 && bValue === 0) continue

    const canonical = matchCanonicalMovement(m.name)
    const familyLabel = canonical
      ? MOVEMENT_FAMILIES.find(f => f.key === canonical.family)?.label
      : undefined

    const delta = round1(aValue - bValue)
    const winner: ComparisonItem['winner'] =
      aValue > bValue ? 'a' : bValue > aValue ? 'b' : 'tie'

    movementComparisons.push({
      key: m.id,
      label: m.name,
      subLabel: familyLabel && familyLabel !== m.name ? familyLabel : undefined,
      aValue,
      bValue,
      delta,
      winner,
    })
  }

  return { familyComparisons, movementComparisons, radarData, winsA, winsB, ties }
}
