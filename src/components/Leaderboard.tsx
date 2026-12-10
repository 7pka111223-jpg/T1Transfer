import { useState, useEffect, useMemo } from 'react'
import {
  Trophy,
  Crown,
  Weight,
  Repeat,
  Search,
  Swords,
  X,
  ChevronDown,
  ChevronUp,
  ArrowUpDown,
  LayoutList,
  Table as TableIcon,
  Flame,
  Users,
  Sparkles,
  ArrowLeftRight,
  Check,
  Info,
  ShieldCheck,
} from 'lucide-react'
import {
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  Radar,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
} from 'recharts'
import { Button } from './ui/button'
import { supabase } from '../lib/supabase'
import { notify, errorMessage } from '../lib/notify'
import {
  MOVEMENT_FAMILIES,
  MEMBER_LEVELS,
  buildAthleteRows,
  rankAthletes,
  compareAthletes,
  matchCanonicalMovement,
  formatMetricUnit,
  formatScoreNumber,
  type DbMovement,
  type DbMemberSummary,
  type DbPersonalRecord,
  type LeaderboardMetric,
  type MovementFamilyKey,
  type RankedAthlete,
  type AthleteLeaderboardRow,
} from '../lib/leaderboard'
import type { MemberData } from './MemberLogin'

type LeaderboardProps = {
  /** Signed-in member (omitted when previewed inside the Admin Dashboard) */
  currentMember?: MemberData | null
  /** Increment to force a reload (e.g. after an admin logs or deletes a PR) */
  refreshKey?: number
}

const getLevelBadgeClass = (level: string) => {
  switch (level) {
    case 'Warrior': return 'badge-warrior'
    case 'Spartan': return 'badge-spartan'
    case 'Legend': return 'badge-legend'
    case 'Ladies': return 'badge-ladies'
    default: return 'bg-zinc-700 text-zinc-100'
  }
}

const getLevelGradient = (level: string) => {
  switch (level) {
    case 'Warrior': return 'from-[#cd7f32] to-[#8b4513]'
    case 'Spartan': return 'from-[#c0c0c0] to-[#808080]'
    case 'Legend': return 'from-t1-gold to-[#b8860b]'
    case 'Ladies': return 'from-[#ff9ecd] to-[#ff6f9c]'
    default: return 'from-zinc-600 to-zinc-700'
  }
}

const getInitials = (name: string) => {
  const parts = name.trim().split(/\s+/)
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  return name.slice(0, 2).toUpperCase()
}

const formatShortDate = (iso: string | null) => {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

export function Leaderboard({ currentMember = null, refreshKey = 0 }: LeaderboardProps) {
  const [members, setMembers] = useState<DbMemberSummary[]>([])
  const [movements, setMovements] = useState<DbMovement[]>([])
  const [records, setRecords] = useState<DbPersonalRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  // Filter & ranking controls
  const [metric, setMetric] = useState<LeaderboardMetric>('overall')
  const [levelFilter, setLevelFilter] = useState<'all' | string>('all')
  const [familyFilter, setFamilyFilter] = useState<'all' | MovementFamilyKey>('all')
  const [movementIdFilter, setMovementIdFilter] = useState<'all' | string>('all')
  const [search, setSearch] = useState('')
  const [sortDirection, setSortDirection] = useState<'desc' | 'asc'>('desc')
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards')
  const [showScoringInfo, setShowScoringInfo] = useState(false)
  const [expandedAthleteId, setExpandedAthleteId] = useState<string | null>(null)

  // Head-to-head comparison modal
  const [showCompareModal, setShowCompareModal] = useState(false)
  const [compareAthleteAId, setCompareAthleteAId] = useState<string>('')
  const [compareAthleteBId, setCompareAthleteBId] = useState<string>('')
  const [compareMetric, setCompareMetric] = useState<LeaderboardMetric>('max_reps')
  const [compareDetailMode, setCompareDetailMode] = useState<'families' | 'variations'>('families')

  const loadLeaderboardData = async () => {
    setLoadError(null)
    try {
      const [membersRes, movementsRes, recordsRes] = await Promise.all([
        supabase
          .from('members')
          .select('id, member_id, full_name, level, status, profile_image_url')
          .neq('status', 'pending'),
        supabase
          .from('movements')
          .select('id, name, description, is_active')
          .eq('is_active', true)
          .order('name'),
        supabase
          .from('personal_records')
          .select('id, member_id, movement_id, record_type, value, weight_used, notes, recorded_at'),
      ])

      if (membersRes.error) throw membersRes.error
      if (movementsRes.error) throw movementsRes.error
      if (recordsRes.error) throw recordsRes.error

      setMembers((membersRes.data as DbMemberSummary[]) || [])
      setMovements((movementsRes.data as DbMovement[]) || [])
      setRecords((recordsRes.data as DbPersonalRecord[]) || [])
    } catch (err) {
      setLoadError(errorMessage(err, 'Could not load leaderboard right now.'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadLeaderboardData()
  }, [refreshKey])

  // Group active DB movements by family for variation pills and the Log PR dropdown
  const movementsByFamily = useMemo(() => {
    const grouped: Record<MovementFamilyKey, DbMovement[]> = {
      muscle_up: [],
      pull_up: [],
      dips: [],
      push_up: [],
      squats: [],
      leg_raises: [],
    }
    const other: DbMovement[] = []

    for (const m of movements) {
      const canonical = matchCanonicalMovement(m.name)
      if (canonical) {
        grouped[canonical.family].push(m)
      } else {
        other.push(m)
      }
    }

    // Order each family's variations in canonical difficulty order (primary first)
    for (const fam of MOVEMENT_FAMILIES) {
      const order = fam.movements.map(cm => cm.name.toLowerCase())
      grouped[fam.key].sort((a, b) => {
        const ia = order.indexOf(a.name.trim().toLowerCase())
        const ib = order.indexOf(b.name.trim().toLowerCase())
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib)
      })
    }

    return { grouped, other }
  }, [movements])

  const allAthleteRows = useMemo(
    () => buildAthleteRows(members, movements, records),
    [members, movements, records],
  )

  const { rankedAll, visible } = useMemo(
    () =>
      rankAthletes(allAthleteRows, {
        metric,
        levelFilter,
        familyFilter,
        movementIdFilter,
        search,
        sortDirection,
      }),
    [allAthleteRows, metric, levelFilter, familyFilter, movementIdFilter, search, sortDirection],
  )

  // Current logged-in member's standing in the active category
  const myRanking = useMemo(
    () => (currentMember ? rankedAll.find(a => a.memberId === currentMember.id) ?? null : null),
    [rankedAll, currentMember],
  )

  const nextAboveMe = useMemo(() => {
    if (!myRanking || myRanking.overallRank <= 1) return null
    return rankedAll[myRanking.overallRank - 2] ?? null
  }, [rankedAll, myRanking])

  // Arena summary stats based on the currently visible scope (level + search)
  const arenaStats = useMemo(() => {
    const scopeList = levelFilter === 'all' ? rankedAll : rankedAll.filter(a => a.level === levelFilter)
    const totalReps = scopeList.reduce((sum, a) => sum + a.totalMaxReps, 0)
    const totalWeight = Math.round(scopeList.reduce((sum, a) => sum + a.totalMaxWeight, 0) * 10) / 10
    const bestMuscleUpReps = scopeList.reduce((best, a) => Math.max(best, a.byFamily.muscle_up.bestReps), 0)
    const bestMuscleUpWeight = scopeList.reduce((best, a) => Math.max(best, a.byFamily.muscle_up.bestWeight), 0)
    return {
      athletes: scopeList.length,
      totalReps,
      totalWeight,
      bestMuscleUpReps,
      bestMuscleUpWeight,
    }
  }, [rankedAll, levelFilter])

  // Active variation chips when a family with >1 DB movement is selected
  const activeVariations = useMemo(() => {
    if (familyFilter === 'all') return []
    return movementsByFamily.grouped[familyFilter] || []
  }, [familyFilter, movementsByFamily])

  const activeCategoryTitle = useMemo(() => {
    const unitLabel =
      metric === 'max_weight' ? 'Max Weight' : metric === 'max_reps' ? 'Max Reps' : 'Overall Score'
    if (movementIdFilter !== 'all') {
      const m = movements.find(x => x.id === movementIdFilter)
      return m ? `${m.name} · ${unitLabel}` : unitLabel
    }
    if (familyFilter !== 'all') {
      const f = MOVEMENT_FAMILIES.find(x => x.key === familyFilter)
      return f ? `${f.label} · ${unitLabel}` : unitLabel
    }
    return unitLabel
  }, [metric, familyFilter, movementIdFilter, movements])

  const activeUnit = formatMetricUnit(metric)

  // Open head-to-head comparison modal, defaulting A to current member (if ranked) or #1
  const openCompareWith = (targetAthleteId?: string) => {
    const pool = rankedAll.length > 0 ? rankedAll : allAthleteRows
    if (pool.length < 2) {
      notify.info('At least two athletes with logged PRs are needed to compare.')
      return
    }

    const meExists = currentMember ? allAthleteRows.some(a => a.memberId === currentMember.id) : false
    let firstId = meExists && currentMember ? currentMember.id : pool[0].memberId
    let secondId = targetAthleteId || ''

    if (!secondId || secondId === firstId) {
      const fallback = pool.find(a => a.memberId !== firstId)
      secondId = fallback ? fallback.memberId : pool[0].memberId
    }

    setCompareAthleteAId(firstId)
    setCompareAthleteBId(secondId)
    setCompareMetric(metric === 'overall' ? 'max_reps' : metric)
    setShowCompareModal(true)
  }

  const athleteA: AthleteLeaderboardRow | null = useMemo(
    () => allAthleteRows.find(a => a.memberId === compareAthleteAId) ?? null,
    [allAthleteRows, compareAthleteAId],
  )
  const athleteB: AthleteLeaderboardRow | null = useMemo(
    () => allAthleteRows.find(a => a.memberId === compareAthleteBId) ?? null,
    [allAthleteRows, compareAthleteBId],
  )

  // Lookup ranks for A & B for display in the comparison modal
  const rankLookup = useMemo(() => {
    const map = new Map<string, RankedAthlete>()
    for (const r of rankedAll) map.set(r.memberId, r)
    return map
  }, [rankedAll])

  const comparison = useMemo(() => {
    if (!athleteA || !athleteB) return null
    return compareAthletes(athleteA, athleteB, compareMetric, movements)
  }, [athleteA, athleteB, compareMetric, movements])

  const handleSelectFamily = (fam: 'all' | MovementFamilyKey) => {
    setFamilyFilter(fam)
    setMovementIdFilter('all')
    setSortDirection('desc')
  }

  const handleTableHeaderSort = (col: 'overall' | 'max_weight' | 'max_reps' | MovementFamilyKey) => {
    if (col === 'overall' || col === 'max_weight' || col === 'max_reps') {
      if (metric === col && familyFilter === 'all') {
        setSortDirection(d => (d === 'desc' ? 'asc' : 'desc'))
      } else {
        setMetric(col)
        setFamilyFilter('all')
        setMovementIdFilter('all')
        setSortDirection('desc')
      }
      return
    }
    if (familyFilter === col && movementIdFilter === 'all') {
      setSortDirection(d => (d === 'desc' ? 'asc' : 'desc'))
    } else {
      setFamilyFilter(col)
      setMovementIdFilter('all')
      setSortDirection('desc')
    }
  }

  // Top 3 podium ordering: on sm+ screens show 2nd (left), 1st (center elevated), 3rd (right);
  // on narrow mobile show 1st, 2nd, 3rd naturally via CSS order classes.
  const top3 = useMemo(() => {
    if (sortDirection === 'asc') return []
    return visible.slice(0, 3)
  }, [visible, sortDirection])

  const hasActiveFilters =
    levelFilter !== 'all' || familyFilter !== 'all' || movementIdFilter !== 'all' || search.trim() !== ''

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-16 gap-3" role="status" aria-label="Loading leaderboard">
        <div className="w-10 h-10 border-2 border-t1-red border-t-transparent rounded-full animate-spin" />
        <p className="text-xs text-muted-foreground">Loading arena rankings…</p>
      </div>
    )
  }

  if (loadError) {
    return (
      <div className="bg-secondary rounded-2xl p-6 border border-t1-red/30 text-center space-y-3">
        <Trophy className="w-10 h-10 mx-auto text-t1-red/70" />
        <p className="font-cinzel font-bold text-t1-cream">Leaderboard Unavailable</p>
        <p className="text-xs text-muted-foreground">{loadError}</p>
        <Button
          onClick={() => {
            setLoading(true)
            loadLeaderboardData()
          }}
          className="bg-gradient-t1 text-white rounded-xl font-cinzel text-xs h-10 px-5"
        >
          Retry
        </Button>
      </div>
    )
  }

  return (
    <section className="flex flex-col gap-5">
      {/* Header & Top Action Bar */}
      <header className="flex items-start justify-between gap-3 border-b border-t1-red/20 pb-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-2xl sm:text-3xl font-cinzel font-black text-gradient-t1 tracking-tight">
              Leaderboard
            </h2>
            <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-full bg-t1-red/15 text-red-400 border border-t1-red/30">
              Live
            </span>
          </div>
          <p className="text-t1-gold text-xs sm:text-sm font-semibold mt-0.5">
            {levelFilter === 'all' ? 'Overall Arena Rankings' : `${levelFilter} Division Rankings`}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => openCompareWith()}
            disabled={allAthleteRows.length < 2}
            className="h-9 px-3.5 rounded-xl bg-gradient-t1 text-white border border-t1-gold/40 text-xs font-cinzel font-bold flex items-center gap-1.5 shadow-md shadow-t1-red/25 active:scale-95 transition disabled:opacity-40"
            title="Compare two athletes"
          >
            <Swords className="w-3.5 h-3.5" />
            <span>Compare</span>
          </button>
        </div>
      </header>

      {/* Personal Standing Banner (member app only) */}
      {currentMember && (
      <div className="rounded-2xl p-4 bg-gradient-to-br from-t1-red/20 via-zinc-900/90 to-t1-black border border-t1-red/30 shadow-lg">
        {myRanking ? (
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[10px] uppercase tracking-widest text-t1-gold font-bold">Your Standing</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${getLevelBadgeClass(myRanking.level)}`}>
                  {myRanking.level}
                </span>
              </div>
              <div className="flex items-baseline gap-3 mt-1.5 flex-wrap">
                <div>
                  <span className="font-cinzel font-black text-2xl text-t1-cream tabular-nums">
                    #{myRanking.overallRank}
                  </span>
                  <span className="text-[11px] text-zinc-400 ml-1">Overall</span>
                </div>
                <span className="text-zinc-600">·</span>
                <div>
                  <span className="font-cinzel font-black text-lg text-t1-gold tabular-nums">
                    #{myRanking.levelRank}
                  </span>
                  <span className="text-[11px] text-zinc-400 ml-1">
                    in {myRanking.level} ({myRanking.levelTotal})
                  </span>
                </div>
              </div>
              {nextAboveMe ? (
                <p className="text-[11px] text-zinc-400 mt-1 truncate">
                  {formatScoreNumber(Math.max(0.1, Math.round((nextAboveMe.displayValue - myRanking.displayValue) * 10) / 10))}{' '}
                  {activeUnit} behind <span className="text-t1-cream font-medium">{nextAboveMe.fullName}</span> (#{nextAboveMe.overallRank})
                </p>
              ) : (
                <p className="text-[11px] text-t1-gold font-semibold mt-1 flex items-center gap-1">
                  <Crown className="w-3.5 h-3.5" /> Holding #1 in {activeCategoryTitle}!
                </p>
              )}
            </div>
            <div className="text-right shrink-0">
              <p className="font-cinzel font-black text-2xl text-t1-gold tabular-nums">
                {formatScoreNumber(myRanking.displayValue)}
              </p>
              <p className="text-[10px] uppercase tracking-wider text-zinc-400 font-semibold">{activeUnit}</p>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-widest text-t1-gold font-bold">Your Standing</p>
              <p className="font-cinzel font-bold text-sm text-t1-cream mt-0.5">Not ranked in this category yet</p>
              <p className="text-xs text-zinc-400 mt-0.5">
                Ask your coach to verify &amp; log your PR to claim your Overall &amp; {currentMember.level} rank.
              </p>
            </div>
            <div className="shrink-0 w-10 h-10 rounded-xl bg-t1-gold/10 border border-t1-gold/30 flex items-center justify-center text-t1-gold" title="Admin-verified PRs">
              <ShieldCheck className="w-5 h-5" />
            </div>
          </div>
        )}
      </div>
      )}

      {/* Ranking Engine Card (Metric Switcher + Multipliers + Arena Stats) */}
      <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-4 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-widest text-t1-gold">Ranking Engine</span>
            <h3 className="text-sm font-cinzel font-bold text-t1-cream">Active Metric</h3>
          </div>
          <button
            type="button"
            onClick={() => setShowScoringInfo(v => !v)}
            className="text-[11px] text-zinc-400 hover:text-t1-gold flex items-center gap-1 transition"
          >
            <Info className="w-3.5 h-3.5" />
            <span>{showScoringInfo ? 'Hide points' : 'How points work'}</span>
          </button>
        </div>

        {/* 3-Way Metric Toggle: Overall Score / Max Weight / Max Reps */}
        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-t1-black border border-t1-red/20" role="tablist" aria-label="Leaderboard metric">
          <button
            type="button"
            role="tab"
            aria-selected={metric === 'overall'}
            onClick={() => { setMetric('overall'); setSortDirection('desc') }}
            className={`py-2 px-2 rounded-lg text-xs font-cinzel font-bold flex items-center justify-center gap-1.5 transition ${
              metric === 'overall'
                ? 'bg-gradient-t1 text-white shadow-md shadow-t1-red/30'
                : 'text-zinc-400 hover:text-t1-cream'
            }`}
          >
            <Trophy className="w-3.5 h-3.5" />
            <span>Overall</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={metric === 'max_weight'}
            onClick={() => { setMetric('max_weight'); setSortDirection('desc') }}
            className={`py-2 px-2 rounded-lg text-xs font-cinzel font-bold flex items-center justify-center gap-1.5 transition ${
              metric === 'max_weight'
                ? 'bg-t1-gold text-t1-black shadow-md shadow-t1-gold/25'
                : 'text-zinc-400 hover:text-t1-cream'
            }`}
          >
            <Weight className="w-3.5 h-3.5" />
            <span>Max Weight</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={metric === 'max_reps'}
            onClick={() => { setMetric('max_reps'); setSortDirection('desc') }}
            className={`py-2 px-2 rounded-lg text-xs font-cinzel font-bold flex items-center justify-center gap-1.5 transition ${
              metric === 'max_reps'
                ? 'bg-gradient-t1 text-white shadow-md shadow-t1-red/30'
                : 'text-zinc-400 hover:text-t1-cream'
            }`}
          >
            <Repeat className="w-3.5 h-3.5" />
            <span>Max Reps</span>
          </button>
        </div>

        {/* Scoring Multipliers Legend (collapsible) */}
        {showScoringInfo && (
          <div className="rounded-xl bg-t1-black/70 border border-t1-gold/20 p-3 space-y-2 text-[11px] text-zinc-400">
            <p className="text-t1-cream font-semibold">
              Overall Score blends your best Max Reps &amp; Max Weight (kg) from each of the 6 movement families:
            </p>
            <div className="flex flex-wrap gap-1.5 font-mono">
              <span className="px-2 py-0.5 rounded-md bg-t1-gold/15 text-t1-gold border border-t1-gold/30">Muscle-up ×5 / ×3kg</span>
              <span className="px-2 py-0.5 rounded-md bg-t1-red/15 text-red-300 border border-t1-red/30">Pull-up ×2.5 / ×2kg</span>
              <span className="px-2 py-0.5 rounded-md bg-zinc-800 text-zinc-300">Dips ×2 / ×1.5kg</span>
              <span className="px-2 py-0.5 rounded-md bg-zinc-800 text-zinc-300">Leg Raises ×1.5</span>
              <span className="px-2 py-0.5 rounded-md bg-zinc-800 text-zinc-300">Push-up ×1</span>
              <span className="px-2 py-0.5 rounded-md bg-zinc-800 text-zinc-300">Squats ×1</span>
            </div>
            <p className="text-[10px] text-zinc-500">
              Assisted/scaled variations (Band, Australian, Bench Dips, Incline, Knee) carry proportional multipliers so every athlete can compete fairly.
            </p>
          </div>
        )}

        {/* Arena Summary 3-Card Strip */}
        <div className="grid grid-cols-3 gap-2.5 pt-1">
          <div className="bg-t1-black/60 border border-zinc-800/80 rounded-xl p-3">
            <span className="text-[10px] uppercase tracking-wider text-zinc-400 font-semibold flex items-center gap-1">
              <Users className="w-3 h-3 text-t1-red" /> Athletes
            </span>
            <p className="text-xl font-cinzel font-black text-t1-cream mt-1 tabular-nums">{arenaStats.athletes}</p>
            <span className="text-[10px] text-zinc-500">Ranked</span>
          </div>
          <div className="bg-t1-black/60 border border-zinc-800/80 rounded-xl p-3">
            <span className="text-[10px] uppercase tracking-wider text-zinc-400 font-semibold flex items-center gap-1">
              <Flame className="w-3 h-3 text-t1-gold" />
              {metric === 'max_weight' ? 'Total Load' : 'Total Reps'}
            </span>
            <p className="text-xl font-cinzel font-black text-t1-cream mt-1 tabular-nums">
              {metric === 'max_weight'
                ? `${formatScoreNumber(arenaStats.totalWeight)}`
                : arenaStats.totalReps.toLocaleString()}
            </p>
            <span className="text-[10px] text-zinc-500">{metric === 'max_weight' ? 'Combined kg' : 'Best PR sum'}</span>
          </div>
          <div className="bg-t1-black/60 border border-t1-gold/25 rounded-xl p-3">
            <span className="text-[10px] uppercase tracking-wider text-t1-gold font-semibold flex items-center gap-1">
              <Sparkles className="w-3 h-3" /> Muscle-Up
            </span>
            <p className="text-xl font-cinzel font-black text-t1-gold mt-1 tabular-nums">
              {metric === 'max_weight'
                ? `${formatScoreNumber(arenaStats.bestMuscleUpWeight)}kg`
                : `${arenaStats.bestMuscleUpReps}`}
            </p>
            <span className="text-[10px] text-zinc-500">
              {metric === 'max_weight' ? 'Top weight' : 'Top reps'}
            </span>
          </div>
        </div>
      </div>

      {/* Level Filter (Overall vs Level Athletes) + Movement & Variation Filters */}
      <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-2xl p-4 space-y-3.5">
        {/* Level Ranking Pills */}
        <div>
          <span className="text-[10px] uppercase tracking-widest text-zinc-400 font-bold block mb-2">
            Ranking Division
          </span>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setLevelFilter('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition border ${
                levelFilter === 'all'
                  ? 'bg-t1-cream text-t1-black border-t1-cream font-bold'
                  : 'bg-t1-black/60 text-zinc-300 border-zinc-800 hover:border-zinc-600'
              }`}
            >
              Overall (All)
            </button>
            {MEMBER_LEVELS.map(lvl => {
              const isMine = currentMember?.level === lvl
              const active = levelFilter === lvl
              return (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setLevelFilter(lvl)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition border flex items-center gap-1.5 ${
                    active
                      ? `${getLevelBadgeClass(lvl)} border-white/30 font-bold shadow`
                      : 'bg-t1-black/60 text-zinc-300 border-zinc-800 hover:border-zinc-600'
                  }`}
                >
                  <span>{lvl}</span>
                  {isMine && (
                    <span className={`w-1.5 h-1.5 rounded-full ${active ? 'bg-current' : 'bg-t1-gold'}`} title="Your level" />
                  )}
                </button>
              )
            })}
          </div>
        </div>

        {/* Movement Family Pills */}
        <div>
          <span className="text-[10px] uppercase tracking-widest text-zinc-400 font-bold block mb-2">
            Movement
          </span>
          <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
            <button
              type="button"
              onClick={() => handleSelectFamily('all')}
              className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-semibold transition border ${
                familyFilter === 'all'
                  ? 'bg-gradient-t1 text-white border-t1-red font-bold'
                  : 'bg-t1-black/60 text-zinc-300 border-zinc-800 hover:border-t1-red/40'
              }`}
            >
              All Movements
            </button>
            {MOVEMENT_FAMILIES.map(fam => {
              const active = familyFilter === fam.key
              return (
                <button
                  key={fam.key}
                  type="button"
                  onClick={() => handleSelectFamily(fam.key)}
                  className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-semibold transition border ${
                    active
                      ? fam.accent === 'gold'
                        ? 'bg-t1-gold text-t1-black border-t1-gold font-bold'
                        : 'bg-gradient-t1 text-white border-t1-red font-bold'
                      : 'bg-t1-black/60 text-zinc-300 border-zinc-800 hover:border-t1-red/40'
                  }`}
                >
                  {fam.shortLabel}
                </button>
              )
            })}
          </div>
        </div>

        {/* Variation Sub-Pills when selected family has multiple variations */}
        {activeVariations.length > 1 && (
          <div className="pt-1 border-t border-zinc-800/80">
            <span className="text-[10px] uppercase tracking-widest text-t1-gold font-bold block mb-1.5">
              Variation
            </span>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setMovementIdFilter('all')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition border ${
                  movementIdFilter === 'all'
                    ? 'bg-t1-gold/20 text-t1-gold border-t1-gold/50'
                    : 'bg-t1-black/50 text-zinc-400 border-zinc-800 hover:text-t1-cream'
                }`}
              >
                All {MOVEMENT_FAMILIES.find(f => f.key === familyFilter)?.shortLabel}
              </button>
              {activeVariations.map(m => {
                const canonical = matchCanonicalMovement(m.name)
                const active = movementIdFilter === m.id
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMovementIdFilter(m.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition border ${
                      active
                        ? 'bg-t1-gold text-t1-black border-t1-gold font-bold'
                        : 'bg-t1-black/50 text-zinc-300 border-zinc-800 hover:border-t1-gold/40'
                    }`}
                  >
                    {canonical?.shortLabel || m.name}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {/* Search + Sort Direction + View Mode */}
        <div className="flex items-center gap-2 pt-1">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search athlete or ID…"
              aria-label="Search athlete"
              className="w-full h-9 pl-9 pr-3 rounded-xl bg-t1-black border border-zinc-800 focus:border-t1-red/60 focus:outline-none text-xs text-t1-cream placeholder:text-zinc-500"
            />
          </div>
          <button
            type="button"
            onClick={() => setSortDirection(d => (d === 'desc' ? 'asc' : 'desc'))}
            className="h-9 px-2.5 rounded-xl bg-t1-black border border-zinc-800 hover:border-zinc-600 text-zinc-300 text-xs flex items-center gap-1 shrink-0"
            title={sortDirection === 'desc' ? 'Highest first' : 'Lowest first'}
            aria-label="Toggle sort order"
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-t1-gold" />
          </button>
          <div className="inline-flex p-0.5 rounded-xl bg-t1-black border border-zinc-800 shrink-0" role="group" aria-label="View mode">
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              aria-pressed={viewMode === 'cards'}
              className={`p-1.5 rounded-lg transition ${viewMode === 'cards' ? 'bg-t1-red text-white' : 'text-zinc-400 hover:text-t1-cream'}`}
              title="Card view"
              aria-label="Card view"
            >
              <LayoutList className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              aria-pressed={viewMode === 'table'}
              className={`p-1.5 rounded-lg transition ${viewMode === 'table' ? 'bg-t1-red text-white' : 'text-zinc-400 hover:text-t1-cream'}`}
              title="Table matrix view"
              aria-label="Table matrix view"
            >
              <TableIcon className="w-4 h-4" />
            </button>
          </div>
        </div>

        {hasActiveFilters && (
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-zinc-400">
              Showing <span className="text-t1-cream font-semibold">{visible.length}</span> athlete{visible.length === 1 ? '' : 's'}
            </span>
            <button
              type="button"
              onClick={() => {
                setLevelFilter('all')
                setFamilyFilter('all')
                setMovementIdFilter('all')
                setSearch('')
                setSortDirection('desc')
              }}
              className="text-red-400 hover:text-t1-cream font-semibold transition"
            >
              Reset filters
            </button>
          </div>
        )}
      </div>

      {/* Top 3 Podium Showcase */}
      {top3.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-cinzel font-bold uppercase tracking-widest text-zinc-400 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-t1-gold" />
              Podium Leaders — <span className="text-t1-gold">{activeCategoryTitle}</span>
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            {top3.map((athlete, idx) => {
              const place = (idx + 1) as 1 | 2 | 3
              const isMe = currentMember?.id === athlete.memberId
              const orderClass =
                place === 1 ? 'sm:order-2 sm:-translate-y-1.5' : place === 2 ? 'sm:order-1' : 'sm:order-3'
              const cardClass =
                place === 1
                  ? 'bg-gradient-to-b from-t1-gold/20 via-zinc-900/90 to-t1-black border-t1-gold/60 shadow-xl shadow-t1-gold/10'
                  : place === 2
                    ? 'bg-gradient-to-b from-zinc-400/15 via-zinc-900/80 to-t1-black border-zinc-500/45'
                    : 'bg-gradient-to-b from-amber-700/20 via-zinc-900/80 to-t1-black border-amber-600/40'
              const pillClass =
                place === 1
                  ? 'bg-t1-gold text-t1-black'
                  : place === 2
                    ? 'bg-zinc-300 text-zinc-950'
                    : 'bg-amber-600 text-white'
              const accentText =
                place === 1 ? 'text-t1-gold' : place === 2 ? 'text-zinc-200' : 'text-amber-400'
              const placeLabel =
                place === 1 ? '1ST · CHAMPION' : place === 2 ? '2ND · SILVER' : '3RD · BRONZE'

              const muVal =
                metric === 'max_weight'
                  ? `${formatScoreNumber(athlete.byFamily.muscle_up.bestWeight)}kg`
                  : `${athlete.byFamily.muscle_up.bestReps}`
              const puVal =
                metric === 'max_weight'
                  ? `${formatScoreNumber(athlete.byFamily.pull_up.bestWeight)}kg`
                  : `${athlete.byFamily.pull_up.bestReps}`
              const dipVal =
                metric === 'max_weight'
                  ? `${formatScoreNumber(athlete.byFamily.dips.bestWeight)}kg`
                  : `${athlete.byFamily.dips.bestReps}`

              return (
                <div
                  key={athlete.memberId}
                  className={`rounded-2xl border p-4 transition-all ${orderClass} ${cardClass}`}
                >
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black tracking-wider ${pillClass}`}>
                      {placeLabel}
                    </span>
                    {place === 1 ? (
                      <Crown className="w-4 h-4 text-t1-gold" />
                    ) : (
                      <span className={`font-mono text-xs font-black ${accentText}`}>#0{place}</span>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${getLevelGradient(athlete.level)} flex items-center justify-center text-xs font-cinzel font-black text-t1-black shrink-0 overflow-hidden border border-white/15`}>
                        {athlete.profileImageUrl ? (
                          <img src={athlete.profileImageUrl} alt="" className="w-full h-full object-cover" />
                        ) : (
                          getInitials(athlete.fullName)
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h4 className="font-cinzel font-bold text-sm text-t1-cream truncate">{athlete.fullName}</h4>
                          {isMe && (
                            <span className="px-1.5 py-0.5 rounded-full bg-t1-gold/20 text-t1-gold text-[9px] font-bold shrink-0">
                              YOU
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold ${getLevelBadgeClass(athlete.level)}`}>
                            {athlete.level}
                          </span>
                          <span className="text-[10px] text-zinc-500">{formatShortDate(athlete.lastRecordedAt)}</span>
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p className={`font-cinzel font-black text-xl tabular-nums ${accentText}`}>
                        {formatScoreNumber(athlete.displayValue)}
                      </p>
                      <p className="text-[9px] uppercase tracking-wider text-zinc-400 font-bold">{activeUnit}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 mt-3 pt-2.5 border-t border-white/10 text-center">
                    <div className="bg-t1-black/60 rounded-lg py-1 px-1">
                      <span className="block text-[9px] text-zinc-400">Muscle-up</span>
                      <span className="text-xs font-bold text-t1-gold tabular-nums">{muVal}</span>
                    </div>
                    <div className="bg-t1-black/60 rounded-lg py-1 px-1">
                      <span className="block text-[9px] text-zinc-400">Pull-up</span>
                      <span className="text-xs font-bold text-t1-cream tabular-nums">{puVal}</span>
                    </div>
                    <div className="bg-t1-black/60 rounded-lg py-1 px-1">
                      <span className="block text-[9px] text-zinc-400">Dips</span>
                      <span className="text-xs font-bold text-red-400 tabular-nums">{dipVal}</span>
                    </div>
                  </div>

                  {!isMe && allAthleteRows.length >= 2 && (
                    <button
                      type="button"
                      onClick={() => openCompareWith(athlete.memberId)}
                      className="mt-2.5 w-full py-1.5 rounded-lg bg-white/5 hover:bg-t1-red/20 border border-white/10 hover:border-t1-red/40 text-[11px] font-semibold text-t1-cream flex items-center justify-center gap-1.5 transition"
                    >
                      <Swords className="w-3 h-3 text-t1-gold" />
                      <span>Compare</span>
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Full Leaderboard: Cards View or Sortable Matrix Table View */}
      {visible.length === 0 ? (
        <div className="bg-zinc-900/60 border border-t1-red/20 rounded-2xl p-8 text-center space-y-3">
          <Trophy className="w-12 h-12 mx-auto text-zinc-600" />
          <h3 className="font-cinzel font-bold text-t1-cream">No Ranked Athletes Yet</h3>
          <p className="text-xs text-muted-foreground max-w-xs mx-auto">
            No verified PR records match this division, movement, or search filter yet.
          </p>
          {hasActiveFilters && (
            <div className="flex items-center justify-center gap-2 pt-1">
              <Button
                variant="outline"
                onClick={() => {
                  setLevelFilter('all')
                  setFamilyFilter('all')
                  setMovementIdFilter('all')
                  setSearch('')
                }}
                className="h-9 px-4 text-xs bg-transparent border-zinc-700 text-t1-cream rounded-xl"
              >
                Clear Filters
              </Button>
            </div>
          )}
        </div>
      ) : viewMode === 'cards' ? (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-xs font-cinzel font-bold uppercase tracking-widest text-zinc-400">
              All Rankings ({visible.length})
            </h3>
            <span className="text-[11px] text-zinc-500">Tap an athlete for full PRs</span>
          </div>

          {visible.map(athlete => {
            const isMe = currentMember?.id === athlete.memberId
            const expanded = expandedAthleteId === athlete.memberId
            const rankBadge =
              athlete.rank === 1
                ? 'bg-t1-gold/20 text-t1-gold border-t1-gold/50'
                : athlete.rank === 2
                  ? 'bg-zinc-300/15 text-zinc-200 border-zinc-400/40'
                  : athlete.rank === 3
                    ? 'bg-amber-600/20 text-amber-400 border-amber-500/40'
                    : 'bg-t1-black text-zinc-400 border-zinc-800'

            return (
              <div
                key={athlete.memberId}
                className={`rounded-2xl border transition-colors overflow-hidden ${
                  isMe
                    ? 'bg-gradient-to-r from-t1-gold/10 via-zinc-900/90 to-zinc-900/70 border-t1-gold/45 shadow-md shadow-t1-gold/5'
                    : 'bg-zinc-900/60 border-zinc-800/80 hover:border-t1-red/30'
                }`}
              >
                <div className="p-3.5 flex items-center gap-3">
                  {/* Rank Badge */}
                  <button
                    type="button"
                    onClick={() => setExpandedAthleteId(expanded ? null : athlete.memberId)}
                    className={`w-9 h-9 rounded-xl border font-mono font-black text-xs flex items-center justify-center shrink-0 ${rankBadge}`}
                    aria-label={`Toggle details for ${athlete.fullName}`}
                  >
                    {athlete.rank === 1 ? '1st' : athlete.rank === 2 ? '2nd' : athlete.rank === 3 ? '3rd' : `#${athlete.rank}`}
                  </button>

                  {/* Athlete Info */}
                  <button
                    type="button"
                    onClick={() => setExpandedAthleteId(expanded ? null : athlete.memberId)}
                    className="flex items-center gap-2.5 flex-1 min-w-0 text-left"
                  >
                    <div className={`w-9 h-9 rounded-xl bg-gradient-to-br ${getLevelGradient(athlete.level)} flex items-center justify-center text-xs font-cinzel font-black text-t1-black shrink-0 overflow-hidden`}>
                      {athlete.profileImageUrl ? (
                        <img src={athlete.profileImageUrl} alt="" className="w-full h-full object-cover" />
                      ) : (
                        getInitials(athlete.fullName)
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-cinzel font-bold text-sm text-t1-cream truncate">{athlete.fullName}</span>
                        {isMe && (
                          <span className="px-1.5 py-0.5 rounded-full bg-t1-gold/20 text-t1-gold text-[9px] font-bold shrink-0">
                            YOU
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                        <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold ${getLevelBadgeClass(athlete.level)}`}>
                          {athlete.level} #{athlete.levelRank}
                        </span>
                        <span className="text-[10px] text-zinc-500">
                          Overall #{athlete.overallRank}
                        </span>
                      </div>
                    </div>
                  </button>

                  {/* Metric + Compare + Expand */}
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right">
                      <p className={`font-cinzel font-black text-base tabular-nums ${metric === 'max_weight' ? 'text-t1-gold' : 'text-t1-cream'}`}>
                        {formatScoreNumber(athlete.displayValue)}
                      </p>
                      <p className="text-[9px] uppercase text-zinc-400 font-semibold">{activeUnit}</p>
                    </div>
                    {allAthleteRows.length >= 2 && (
                      <button
                        type="button"
                        onClick={() => openCompareWith(athlete.memberId)}
                        className="p-2 rounded-xl bg-t1-black/80 hover:bg-t1-red/20 border border-zinc-800 hover:border-t1-red/40 text-zinc-300 hover:text-t1-gold transition"
                        title={`Compare with ${athlete.fullName}`}
                        aria-label={`Compare with ${athlete.fullName}`}
                      >
                        <Swords className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setExpandedAthleteId(expanded ? null : athlete.memberId)}
                      className="p-1 text-zinc-500 hover:text-t1-cream transition"
                      aria-expanded={expanded}
                      aria-label={expanded ? 'Collapse breakdown' : 'Expand breakdown'}
                    >
                      {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Expanded Movement Breakdown */}
                {expanded && (
                  <div className="px-3.5 pb-3.5 pt-2 border-t border-zinc-800/80 bg-t1-black/45 space-y-3">
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="bg-zinc-900/80 rounded-xl p-2 border border-zinc-800/70">
                        <span className="text-[10px] text-zinc-400 block">Overall Pts</span>
                        <span className="font-cinzel font-bold text-sm text-t1-cream tabular-nums">
                          {formatScoreNumber(athlete.overallScore)}
                        </span>
                      </div>
                      <div className="bg-zinc-900/80 rounded-xl p-2 border border-zinc-800/70">
                        <span className="text-[10px] text-zinc-400 block">Total Weight</span>
                        <span className="font-cinzel font-bold text-sm text-t1-gold tabular-nums">
                          {formatScoreNumber(athlete.totalMaxWeight)} kg
                        </span>
                      </div>
                      <div className="bg-zinc-900/80 rounded-xl p-2 border border-zinc-800/70">
                        <span className="text-[10px] text-zinc-400 block">Total Reps</span>
                        <span className="font-cinzel font-bold text-sm text-red-400 tabular-nums">
                          {formatScoreNumber(athlete.totalMaxReps)}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {MOVEMENT_FAMILIES.map(fam => {
                        const fb = athlete.byFamily[fam.key]
                        const hasAny = fb.bestWeight > 0 || fb.bestReps > 0
                        return (
                          <div
                            key={fam.key}
                            className={`rounded-xl p-2.5 border ${
                              hasAny ? 'bg-zinc-900/70 border-zinc-800' : 'bg-t1-black/40 border-zinc-900 opacity-55'
                            }`}
                          >
                            <p className="text-[11px] font-cinzel font-bold text-t1-cream">{fam.shortLabel}</p>
                            <div className="flex items-center justify-between gap-1 mt-1 text-xs tabular-nums">
                              <span className="text-t1-gold font-semibold">
                                {fb.bestWeight > 0 ? `${formatScoreNumber(fb.bestWeight)} kg` : '—'}
                              </span>
                              <span className="text-zinc-600">·</span>
                              <span className="text-red-400 font-semibold">
                                {fb.bestReps > 0 ? `${formatScoreNumber(fb.bestReps)} reps` : '—'}
                              </span>
                            </div>
                            {(fb.bestRepsMovement && fb.bestRepsMovement !== fam.label) ||
                            (fb.bestWeightMovement && fb.bestWeightMovement !== fam.label) ? (
                              <p className="text-[10px] text-zinc-500 mt-0.5 truncate">
                                {fb.bestWeightMovement || fb.bestRepsMovement}
                              </p>
                            ) : null}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      ) : (
        /* Full Sortable Matrix Table View (IRONBAR PRO style in Triple One tokens) */
        <div className="bg-zinc-900/60 border border-zinc-800/90 rounded-2xl overflow-hidden shadow-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse whitespace-nowrap text-xs">
              <thead>
                <tr className="bg-t1-black/90 border-b border-t1-red/20 text-[10px] font-cinzel font-bold uppercase tracking-wider text-zinc-400 select-none">
                  <th className="py-3 px-3 text-center">Rank</th>
                  <th className="py-3 px-3">Athlete</th>
                  <th className="py-3 px-3">Level</th>
                  <th
                    onClick={() => handleTableHeaderSort('overall')}
                    className="py-3 px-3 text-right cursor-pointer hover:text-t1-gold transition"
                  >
                    Pts {metric === 'overall' && familyFilter === 'all' ? (sortDirection === 'desc' ? '▼' : '▲') : ''}
                  </th>
                  <th
                    onClick={() => handleTableHeaderSort('max_weight')}
                    className="py-3 px-3 text-right cursor-pointer hover:text-t1-gold transition"
                  >
                    Max kg {metric === 'max_weight' && familyFilter === 'all' ? (sortDirection === 'desc' ? '▼' : '▲') : ''}
                  </th>
                  <th
                    onClick={() => handleTableHeaderSort('max_reps')}
                    className="py-3 px-3 text-right cursor-pointer hover:text-red-400 transition"
                  >
                    Reps {metric === 'max_reps' && familyFilter === 'all' ? (sortDirection === 'desc' ? '▼' : '▲') : ''}
                  </th>
                  {MOVEMENT_FAMILIES.map(fam => (
                    <th
                      key={fam.key}
                      onClick={() => handleTableHeaderSort(fam.key)}
                      className={`py-3 px-3 text-right cursor-pointer transition ${
                        fam.accent === 'gold' ? 'text-t1-gold/90 hover:text-t1-gold' : 'hover:text-t1-cream'
                      }`}
                    >
                      {fam.shortLabel}{' '}
                      {familyFilter === fam.key ? (sortDirection === 'desc' ? '▼' : '▲') : ''}
                    </th>
                  ))}
                  <th className="py-3 px-3 text-center">Vs</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/70 tabular-nums">
                {visible.map(athlete => {
                  const isMe = currentMember?.id === athlete.memberId
                  return (
                    <tr
                      key={athlete.memberId}
                      className={`transition-colors ${
                        isMe
                          ? 'bg-t1-gold/10'
                          : athlete.rank === 1
                            ? 'bg-t1-gold/[0.04]'
                            : 'hover:bg-zinc-800/40'
                      }`}
                    >
                      <td className="py-3 px-3 text-center font-mono font-bold">
                        <span
                          className={`inline-flex items-center justify-center w-7 h-7 rounded-lg text-[11px] ${
                            athlete.rank === 1
                              ? 'bg-t1-gold/20 text-t1-gold border border-t1-gold/50'
                              : athlete.rank === 2
                                ? 'bg-zinc-300/15 text-zinc-200 border border-zinc-400/40'
                                : athlete.rank === 3
                                  ? 'bg-amber-600/20 text-amber-400 border border-amber-500/40'
                                  : 'text-zinc-400'
                          }`}
                        >
                          {athlete.rank}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-t1-cream">{athlete.fullName}</span>
                          {isMe && (
                            <span className="px-1.5 py-0.5 rounded-full bg-t1-gold/20 text-t1-gold text-[9px] font-bold">
                              YOU
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${getLevelBadgeClass(athlete.level)}`}>
                          {athlete.level} #{athlete.levelRank}
                        </span>
                      </td>
                      <td className={`py-3 px-3 text-right font-bold ${metric === 'overall' && familyFilter === 'all' ? 'text-t1-gold' : 'text-t1-cream'}`}>
                        {formatScoreNumber(athlete.overallScore)}
                      </td>
                      <td className={`py-3 px-3 text-right font-bold ${metric === 'max_weight' && familyFilter === 'all' ? 'text-t1-gold' : 'text-zinc-300'}`}>
                        {formatScoreNumber(athlete.totalMaxWeight)}
                      </td>
                      <td className={`py-3 px-3 text-right font-bold ${metric === 'max_reps' && familyFilter === 'all' ? 'text-red-400' : 'text-zinc-300'}`}>
                        {formatScoreNumber(athlete.totalMaxReps)}
                      </td>
                      {MOVEMENT_FAMILIES.map(fam => {
                        const fb = athlete.byFamily[fam.key]
                        const val =
                          metric === 'max_weight'
                            ? fb.bestWeight
                            : metric === 'max_reps'
                              ? fb.bestReps
                              : fb.bestPoints
                        const isColActive = familyFilter === fam.key
                        return (
                          <td
                            key={fam.key}
                            className={`py-3 px-3 text-right ${
                              isColActive
                                ? 'text-t1-gold font-extrabold bg-t1-gold/[0.06]'
                                : val > 0
                                  ? 'text-zinc-200'
                                  : 'text-zinc-600'
                            }`}
                          >
                            {val > 0 ? formatScoreNumber(val) : '—'}
                          </td>
                        )
                      })}
                      <td className="py-3 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => openCompareWith(athlete.memberId)}
                          className="p-1.5 rounded-lg text-zinc-400 hover:text-t1-gold hover:bg-t1-red/15 transition"
                          title={`Compare with ${athlete.fullName}`}
                          aria-label={`Compare with ${athlete.fullName}`}
                        >
                          <Swords className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Head-to-Head Athlete Comparison Modal */}
      {showCompareModal && athleteA && athleteB && comparison && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="compare-modal-title"
          onClick={e => {
            if (e.target === e.currentTarget) setShowCompareModal(false)
          }}
          onKeyDown={e => {
            if (e.key === 'Escape') setShowCompareModal(false)
          }}
        >
          <div className="bg-t1-black border border-t1-red/30 rounded-t-3xl sm:rounded-2xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-t1-red/20 flex items-center justify-between shrink-0 bg-zinc-900/60">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-gradient-t1 flex items-center justify-center text-white">
                  <Swords className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-[10px] uppercase tracking-widest text-t1-gold font-bold">Head-to-Head</span>
                  <h3 id="compare-modal-title" className="font-cinzel font-bold text-base text-t1-cream">
                    Athlete Comparison
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCompareModal(false)}
                aria-label="Close comparison"
                className="p-2 rounded-xl text-zinc-400 hover:text-t1-cream hover:bg-white/5 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="p-4 sm:p-5 space-y-5 overflow-y-auto">
              {/* Athlete Pickers + Swap */}
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                <div className="space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-t1-gold block">Athlete A</span>
                  <select
                    value={compareAthleteAId}
                    onChange={e => setCompareAthleteAId(e.target.value)}
                    aria-label="Select first athlete"
                    className="w-full h-10 px-2.5 rounded-xl bg-secondary border border-t1-gold/40 text-xs font-semibold text-t1-cream focus:outline-none focus:border-t1-gold"
                  >
                    {allAthleteRows
                      .slice()
                      .sort((a, b) => b.overallScore - a.overallScore)
                      .map(a => (
                        <option key={a.memberId} value={a.memberId}>
                          {a.fullName}{currentMember?.id === a.memberId ? ' (You)' : ''} · {a.level}
                        </option>
                      ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setCompareAthleteAId(compareAthleteBId)
                    setCompareAthleteBId(compareAthleteAId)
                  }}
                  className="mt-5 p-2 rounded-xl bg-zinc-900 border border-zinc-700 hover:border-t1-gold/50 text-t1-gold transition"
                  title="Swap athletes"
                  aria-label="Swap athletes"
                >
                  <ArrowLeftRight className="w-4 h-4" />
                </button>

                <div className="space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-red-400 block">Athlete B</span>
                  <select
                    value={compareAthleteBId}
                    onChange={e => setCompareAthleteBId(e.target.value)}
                    aria-label="Select second athlete"
                    className="w-full h-10 px-2.5 rounded-xl bg-secondary border border-t1-red/40 text-xs font-semibold text-t1-cream focus:outline-none focus:border-t1-red"
                  >
                    {allAthleteRows
                      .slice()
                      .sort((a, b) => b.overallScore - a.overallScore)
                      .map(a => (
                        <option key={a.memberId} value={a.memberId}>
                          {a.fullName}{currentMember?.id === a.memberId ? ' (You)' : ''} · {a.level}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              {/* Comparison Metric Switcher */}
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-secondary border border-zinc-800">
                {([
                  { id: 'max_weight', label: 'Max Weight' },
                  { id: 'max_reps', label: 'Max Reps' },
                  { id: 'overall', label: 'Overall Pts' },
                ] as const).map(tab => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCompareMetric(tab.id)}
                    className={`py-1.5 rounded-lg text-xs font-cinzel font-bold transition ${
                      compareMetric === tab.id
                        ? 'bg-gradient-t1 text-white shadow'
                        : 'text-zinc-400 hover:text-t1-cream'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Scoreboard Tale of the Tape */}
              {(() => {
                const aTotal =
                  compareMetric === 'max_weight'
                    ? athleteA.totalMaxWeight
                    : compareMetric === 'max_reps'
                      ? athleteA.totalMaxReps
                      : athleteA.overallScore
                const bTotal =
                  compareMetric === 'max_weight'
                    ? athleteB.totalMaxWeight
                    : compareMetric === 'max_reps'
                      ? athleteB.totalMaxReps
                      : athleteB.overallScore
                const unit = formatMetricUnit(compareMetric)
                const rA = rankLookup.get(athleteA.memberId)
                const rB = rankLookup.get(athleteB.memberId)

                return (
                  <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded-2xl bg-zinc-900/70 border border-zinc-800 p-3.5">
                    <div className="min-w-0">
                      <p className="font-cinzel font-bold text-sm text-t1-gold truncate">{athleteA.fullName}</p>
                      <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                        <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold ${getLevelBadgeClass(athleteA.level)}`}>
                          {athleteA.level}
                        </span>
                        {rA && <span className="text-[10px] text-zinc-400">#{rA.overallRank}</span>}
                      </div>
                      <p className="font-cinzel font-black text-xl text-t1-cream mt-2 tabular-nums">
                        {formatScoreNumber(aTotal)} <span className="text-[10px] font-sans text-zinc-400">{unit}</span>
                      </p>
                    </div>

                    <div className="text-center px-2">
                      <span className="text-[10px] uppercase tracking-widest text-zinc-500 block">Wins</span>
                      <div className="font-cinzel font-black text-base mt-0.5 tabular-nums">
                        <span className="text-t1-gold">{comparison.winsA}</span>
                        <span className="text-zinc-600 mx-1">-</span>
                        <span className="text-red-400">{comparison.winsB}</span>
                      </div>
                      {comparison.ties > 0 && (
                        <span className="text-[9px] text-zinc-500 block">{comparison.ties} tied</span>
                      )}
                    </div>

                    <div className="min-w-0 text-right">
                      <p className="font-cinzel font-bold text-sm text-red-400 truncate">{athleteB.fullName}</p>
                      <div className="flex items-center justify-end gap-1.5 mt-1 flex-wrap">
                        {rB && <span className="text-[10px] text-zinc-400">#{rB.overallRank}</span>}
                        <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold ${getLevelBadgeClass(athleteB.level)}`}>
                          {athleteB.level}
                        </span>
                      </div>
                      <p className="font-cinzel font-black text-xl text-t1-cream mt-2 tabular-nums">
                        {formatScoreNumber(bTotal)} <span className="text-[10px] font-sans text-zinc-400">{unit}</span>
                      </p>
                    </div>
                  </div>
                )
              })()}

              {/* Radar Chart Across the 6 Movement Families */}
              <div className="rounded-2xl bg-zinc-900/50 border border-zinc-800/80 p-3">
                <div className="flex items-center justify-between mb-1 px-1">
                  <span className="text-[10px] uppercase tracking-widest text-zinc-400 font-bold">
                    6-Movement Profile
                  </span>
                  <div className="flex items-center gap-3 text-[10px]">
                    <span className="flex items-center gap-1 text-t1-gold font-semibold">
                      <span className="w-2 h-2 rounded-full bg-t1-gold" /> {athleteA.fullName.split(' ')[0]}
                    </span>
                    <span className="flex items-center gap-1 text-red-400 font-semibold">
                      <span className="w-2 h-2 rounded-full bg-t1-red" /> {athleteB.fullName.split(' ')[0]}
                    </span>
                  </div>
                </div>
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart data={comparison.radarData} outerRadius="72%">
                      <PolarGrid stroke="rgba(255,255,255,0.12)" />
                      <PolarAngleAxis
                        dataKey="subject"
                        tick={{ fill: '#d4d4d8', fontSize: 10, fontWeight: 600 }}
                      />
                      <Radar
                        name={athleteA.fullName}
                        dataKey="a"
                        stroke="#d4af37"
                        fill="#d4af37"
                        fillOpacity={0.28}
                        strokeWidth={2}
                      />
                      <Radar
                        name={athleteB.fullName}
                        dataKey="b"
                        stroke="#ba181c"
                        fill="#ba181c"
                        fillOpacity={0.28}
                        strokeWidth={2}
                      />
                      <RechartsTooltip
                        content={({ active, payload }) => {
                          if (!active || !payload || !payload.length) return null
                          const d = payload[0].payload
                          const unit = formatMetricUnit(compareMetric)
                          return (
                            <div className="bg-zinc-950/95 border border-t1-gold/30 rounded-xl px-3 py-2 text-xs shadow-xl space-y-1">
                              <p className="font-cinzel font-bold text-t1-cream">{d.subject}</p>
                              <p className="text-t1-gold tabular-nums">
                                {athleteA.fullName.split(' ')[0]}: <strong>{formatScoreNumber(d.aRaw)} {unit}</strong>
                              </p>
                              <p className="text-red-400 tabular-nums">
                                {athleteB.fullName.split(' ')[0]}: <strong>{formatScoreNumber(d.bRaw)} {unit}</strong>
                              </p>
                            </div>
                          )
                        }}
                      />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Movement-by-Movement Head-to-Head Bars */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] uppercase tracking-widest text-zinc-400 font-bold">
                    Movement Breakdown
                  </span>
                  <div className="inline-flex p-0.5 rounded-lg bg-secondary border border-zinc-800 text-[10px]">
                    <button
                      type="button"
                      onClick={() => setCompareDetailMode('families')}
                      className={`px-2 py-1 rounded-md font-semibold transition ${
                        compareDetailMode === 'families' ? 'bg-t1-gold text-t1-black' : 'text-zinc-400'
                      }`}
                    >
                      6 Families
                    </button>
                    <button
                      type="button"
                      onClick={() => setCompareDetailMode('variations')}
                      className={`px-2 py-1 rounded-md font-semibold transition ${
                        compareDetailMode === 'variations' ? 'bg-t1-gold text-t1-black' : 'text-zinc-400'
                      }`}
                    >
                      Variations ({comparison.movementComparisons.length})
                    </button>
                  </div>
                </div>

                {(compareDetailMode === 'families'
                  ? comparison.familyComparisons
                  : comparison.movementComparisons
                ).map(item => {
                  const maxVal = Math.max(item.aValue, item.bValue, 1)
                  const aPct = Math.round((item.aValue / maxVal) * 100)
                  const bPct = Math.round((item.bValue / maxVal) * 100)
                  const unit = formatMetricUnit(compareMetric)
                  return (
                    <div key={item.key} className="rounded-xl bg-zinc-900/60 border border-zinc-800/80 p-3 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className={`font-bold tabular-nums ${item.winner === 'a' ? 'text-t1-gold' : 'text-zinc-300'}`}>
                          {item.aValue > 0 ? `${formatScoreNumber(item.aValue)} ${unit}` : '—'}
                          {item.winner === 'a' && <Check className="w-3 h-3 inline ml-1" />}
                        </span>
                        <div className="text-center px-2">
                          <span className="font-cinzel font-bold text-t1-cream text-xs">{item.label}</span>
                          {item.delta !== 0 && (
                            <span className={`block text-[9px] font-mono ${item.delta > 0 ? 'text-t1-gold' : 'text-red-400'}`}>
                              {item.delta > 0 ? `+${formatScoreNumber(item.delta)}` : formatScoreNumber(item.delta)} {unit}
                            </span>
                          )}
                        </div>
                        <span className={`font-bold tabular-nums ${item.winner === 'b' ? 'text-red-400' : 'text-zinc-300'}`}>
                          {item.winner === 'b' && <Check className="w-3 h-3 inline mr-1" />}
                          {item.bValue > 0 ? `${formatScoreNumber(item.bValue)} ${unit}` : '—'}
                        </span>
                      </div>

                      {/* Opposing Horizontal Bars */}
                      <div className="grid grid-cols-2 gap-1.5">
                        <div className="h-2 bg-t1-black rounded-full overflow-hidden flex justify-end">
                          <div
                            className="h-full bg-gradient-to-l from-t1-gold to-amber-600 rounded-full transition-all duration-500"
                            style={{ width: `${aPct}%` }}
                          />
                        </div>
                        <div className="h-2 bg-t1-black rounded-full overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-t1-red to-red-500 rounded-full transition-all duration-500"
                            style={{ width: `${bPct}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  )
                })}

                {compareDetailMode === 'variations' && comparison.movementComparisons.length === 0 && (
                  <p className="text-center text-xs text-zinc-500 py-4">
                    Neither athlete has logged PRs for this metric yet.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
