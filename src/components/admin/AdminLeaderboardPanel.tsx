import { useState, useMemo } from 'react'
import { Plus, Trophy, Repeat, Weight, Trash2, Search, Loader2, ChevronDown, ChevronUp, ShieldCheck } from 'lucide-react'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { Label } from '../ui/label'
import { supabase } from '../../lib/supabase'
import { notify, errorMessage } from '../../lib/notify'
import { Leaderboard } from '../Leaderboard'
import { MOVEMENT_FAMILIES, matchCanonicalMovement, type MovementFamilyKey } from '../../lib/leaderboard'

type AdminMember = {
  id: string
  member_id: string
  full_name: string
  level: string
  status: string
}

type AdminMovement = {
  id: string
  name: string
  description: string | null
  is_active: boolean
}

type AdminPersonalRecord = {
  id: string
  member_id: string
  movement_id: string
  record_type: 'weighted' | 'max_reps' | string
  value: number
  weight_used: number | null
  notes: string | null
  recorded_at: string
  member?: { full_name: string; member_id: string } | null
  movement?: { name: string } | null
}

type AdminLeaderboardPanelProps = {
  members: AdminMember[]
  movements: AdminMovement[]
  records: AdminPersonalRecord[]
  onBack: () => void
  onRecordsChanged: () => Promise<void> | void
  onDeleteRecord: (id: string) => Promise<void> | void
}

export function AdminLeaderboardPanel({
  members,
  movements,
  records,
  onBack,
  onRecordsChanged,
  onDeleteRecord,
}: AdminLeaderboardPanelProps) {
  const [showLogForm, setShowLogForm] = useState(true)
  const [showRecentLogs, setShowRecentLogs] = useState(false)
  const [memberSearch, setMemberSearch] = useState('')
  const [selectedMemberId, setSelectedMemberId] = useState('')
  const [selectedMovementId, setSelectedMovementId] = useState('')
  const [recordType, setRecordType] = useState<'max_reps' | 'weighted'>('max_reps')
  const [value, setValue] = useState('')
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)

  const activeMovements = useMemo(
    () => movements.filter(m => m.is_active),
    [movements],
  )

  const groupedMovements = useMemo(() => {
    const grouped: Record<MovementFamilyKey, AdminMovement[]> = {
      muscle_up: [],
      pull_up: [],
      dips: [],
      push_up: [],
      squats: [],
      leg_raises: [],
    }
    const other: AdminMovement[] = []
    for (const m of activeMovements) {
      const canonical = matchCanonicalMovement(m.name)
      if (canonical) grouped[canonical.family].push(m)
      else other.push(m)
    }
    for (const fam of MOVEMENT_FAMILIES) {
      const order = fam.movements.map(cm => cm.name.toLowerCase())
      grouped[fam.key].sort((a, b) => {
        const ia = order.indexOf(a.name.trim().toLowerCase())
        const ib = order.indexOf(b.name.trim().toLowerCase())
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib)
      })
    }
    return { grouped, other }
  }, [activeMovements])

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase()
    const list = members
      .filter(m => m.status !== 'pending')
      .sort((a, b) => a.full_name.localeCompare(b.full_name))
    if (!q) return list
    return list.filter(
      m =>
        m.full_name.toLowerCase().includes(q) ||
        m.member_id.toLowerCase().includes(q) ||
        (m.level || '').toLowerCase().includes(q),
    )
  }, [members, memberSearch])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const numVal = parseFloat(value)
    if (!selectedMemberId || !selectedMovementId || !Number.isFinite(numVal) || numVal <= 0) {
      notify.error('Select a member, movement, and enter a valid positive number.')
      return
    }

    setSaving(true)
    try {
      const { error } = await supabase.from('personal_records').insert({
        member_id: selectedMemberId,
        movement_id: selectedMovementId,
        record_type: recordType,
        value: numVal,
        notes: notes.trim() || null,
        recorded_at: new Date().toISOString(),
      })
      if (error) throw error

      const memberName = members.find(m => m.id === selectedMemberId)?.full_name || 'Member'
      const movName = movements.find(m => m.id === selectedMovementId)?.name || 'movement'
      notify.success(
        `Logged ${numVal} ${recordType === 'weighted' ? 'kg' : 'reps'} ${movName} for ${memberName}`,
      )
      setValue('')
      setNotes('')
      setRefreshKey(k => k + 1)
      await onRecordsChanged()
    } catch (err) {
      notify.error(errorMessage(err, 'Failed to log PR.'))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: string) => {
    setDeletingId(id)
    try {
      await onDeleteRecord(id)
      setRefreshKey(k => k + 1)
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="px-3 py-2 rounded-xl bg-secondary border border-t1-red/20 text-xs font-semibold text-t1-cream hover:border-t1-red/50 transition"
          >
            ← Back
          </button>
          <div>
            <h2 className="text-xl font-cinzel font-bold flex items-center gap-2">
              <Trophy className="w-5 h-5 text-t1-gold" />
              Leaderboard &amp; PR Logging
            </h2>
            <p className="text-xs text-muted-foreground">
              Admin-only verified PR logging — updates the member leaderboard immediately
            </p>
          </div>
        </div>

        <Button
          onClick={() => setShowLogForm(v => !v)}
          className="bg-gradient-t1 text-white rounded-xl font-cinzel text-sm h-10 px-4 glow-t1"
        >
          <Plus className="w-4 h-4 mr-1" />
          {showLogForm ? 'Hide Log Form' : 'Log Member PR'}
        </Button>
      </div>

      {/* Admin PR Logging Form */}
      {showLogForm && (
        <div className="bg-secondary rounded-2xl p-5 border border-t1-red/30 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-t1-gold" />
              <h3 className="font-cinzel font-semibold text-base text-t1-cream">Log Verified Athlete PR</h3>
            </div>
            <span className="text-[11px] text-t1-gold font-semibold">Admin Only</span>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Member Search + Picker */}
              <div className="space-y-2">
                <Label htmlFor="admin-pr-member-search" className="text-t1-cream text-xs">
                  Athlete *
                </Label>
                <div className="relative">
                  <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    id="admin-pr-member-search"
                    value={memberSearch}
                    onChange={e => setMemberSearch(e.target.value)}
                    placeholder="Filter by name, ID, or level..."
                    className="h-10 pl-9 bg-t1-black border-t1-red/20 text-t1-cream rounded-xl text-xs"
                  />
                </div>
                <select
                  id="admin-pr-member"
                  aria-label="Select athlete"
                  value={selectedMemberId}
                  onChange={e => setSelectedMemberId(e.target.value)}
                  required
                  className="w-full h-11 bg-t1-black border border-t1-red/25 text-t1-cream rounded-xl px-3 text-sm focus:outline-none focus:border-t1-red"
                >
                  <option value="">
                    Select athlete ({filteredMembers.length})
                  </option>
                  {filteredMembers.map(m => (
                    <option key={m.id} value={m.id}>
                      {m.full_name} — {m.member_id} ({m.level})
                    </option>
                  ))}
                </select>
              </div>

              {/* Movement / Variation Picker */}
              <div className="space-y-2">
                <Label htmlFor="admin-pr-movement" className="text-t1-cream text-xs">
                  Movement / Variation *
                </Label>
                <select
                  id="admin-pr-movement"
                  value={selectedMovementId}
                  onChange={e => setSelectedMovementId(e.target.value)}
                  required
                  className="w-full h-11 bg-t1-black border border-t1-red/25 text-t1-cream rounded-xl px-3 text-sm focus:outline-none focus:border-t1-red"
                >
                  <option value="">Select movement</option>
                  {MOVEMENT_FAMILIES.map(fam => {
                    const list = groupedMovements.grouped[fam.key]
                    if (!list || list.length === 0) return null
                    return (
                      <optgroup key={fam.key} label={fam.label}>
                        {list.map(m => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </optgroup>
                    )
                  })}
                  {groupedMovements.other.length > 0 && (
                    <optgroup label="Other Movements">
                      {groupedMovements.other.map(m => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>

                {/* Record Type Toggle */}
                <div className="grid grid-cols-2 gap-2 pt-0.5">
                  <button
                    type="button"
                    aria-pressed={recordType === 'max_reps'}
                    onClick={() => setRecordType('max_reps')}
                    className={`h-10 rounded-xl border text-xs font-cinzel font-bold transition flex items-center justify-center gap-1.5 ${
                      recordType === 'max_reps'
                        ? 'bg-t1-red/20 border-t1-red text-red-400'
                        : 'bg-t1-black border-zinc-800 text-muted-foreground hover:border-t1-red/40'
                    }`}
                  >
                    <Repeat className="w-3.5 h-3.5" /> Max Reps
                  </button>
                  <button
                    type="button"
                    aria-pressed={recordType === 'weighted'}
                    onClick={() => setRecordType('weighted')}
                    className={`h-10 rounded-xl border text-xs font-cinzel font-bold transition flex items-center justify-center gap-1.5 ${
                      recordType === 'weighted'
                        ? 'bg-t1-gold/20 border-t1-gold text-t1-gold'
                        : 'bg-t1-black border-zinc-800 text-muted-foreground hover:border-t1-gold/40'
                    }`}
                  >
                    <Weight className="w-3.5 h-3.5" /> Max Weight (kg)
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="admin-pr-value" className="text-t1-cream text-xs">
                  {recordType === 'weighted' ? 'Added Weight (kg) *' : 'Max Reps *'}
                </Label>
                <Input
                  id="admin-pr-value"
                  type="number"
                  step={recordType === 'weighted' ? '0.5' : '1'}
                  min="0.5"
                  inputMode="decimal"
                  required
                  value={value}
                  onChange={e => setValue(e.target.value)}
                  placeholder={recordType === 'weighted' ? 'e.g. 25' : 'e.g. 18'}
                  className="h-11 bg-t1-black border-t1-red/25 text-t1-cream rounded-xl"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="admin-pr-notes" className="text-t1-cream text-xs">
                  Notes (optional)
                </Label>
                <Input
                  id="admin-pr-notes"
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  placeholder="e.g. strict form, competition standard"
                  className="h-11 bg-t1-black border-t1-red/25 text-t1-cream rounded-xl"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <Button
                type="submit"
                disabled={saving || !selectedMemberId || !selectedMovementId || !value}
                className="h-11 px-6 bg-gradient-t1 text-white rounded-xl font-cinzel font-bold disabled:opacity-50"
              >
                {saving ? (
                  <span className="flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" /> Saving...
                  </span>
                ) : (
                  'Save Verified PR'
                )}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* Recent PR Logs (collapsible, with admin Delete) */}
      <div className="bg-secondary rounded-2xl border border-t1-red/15 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowRecentLogs(v => !v)}
          className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-white/[0.02] transition"
        >
          <div>
            <h3 className="font-cinzel font-semibold text-sm text-t1-cream">
              Recent Logged PRs ({records.length})
            </h3>
            <p className="text-xs text-muted-foreground">Review or remove logged athlete records</p>
          </div>
          {showRecentLogs ? (
            <ChevronUp className="w-4 h-4 text-zinc-400" />
          ) : (
            <ChevronDown className="w-4 h-4 text-zinc-400" />
          )}
        </button>

        {showRecentLogs && (
          <div className="px-5 pb-4 space-y-2 border-t border-t1-red/10 pt-3 max-h-80 overflow-y-auto">
            {records.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-4">No PRs logged yet.</p>
            ) : (
              records.slice(0, 30).map(r => (
                <div
                  key={r.id}
                  className="flex items-center justify-between gap-3 bg-t1-black/70 border border-zinc-800/80 rounded-xl px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-t1-cream truncate">
                      {r.member?.full_name || 'Member'}{' '}
                      <span className="text-zinc-500 font-normal">({r.member?.member_id || '—'})</span>
                    </p>
                    <p className="text-zinc-400 mt-0.5">
                      <span className="text-t1-gold font-semibold">{r.movement?.name || 'Movement'}</span>
                      {' · '}
                      {new Date(r.recorded_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                      {r.notes ? ` · ${r.notes}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className={`font-cinzel font-bold text-sm tabular-nums ${r.record_type === 'weighted' ? 'text-t1-gold' : 'text-red-400'}`}>
                      {r.value} {r.record_type === 'weighted' ? 'kg' : 'reps'}
                    </span>
                    <button
                      type="button"
                      disabled={deletingId === r.id}
                      onClick={() => handleDelete(r.id)}
                      aria-label={`Delete PR for ${r.member?.full_name || 'member'}`}
                      className="p-1.5 rounded-lg text-zinc-500 hover:text-red-400 hover:bg-red-500/10 transition disabled:opacity-40"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Live Leaderboard Preview */}
      <div className="pt-2">
        <Leaderboard refreshKey={refreshKey} />
      </div>
    </div>
  )
}
