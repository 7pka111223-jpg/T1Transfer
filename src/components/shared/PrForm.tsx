import { useState, useMemo } from 'react'
import { X, Loader2 } from 'lucide-react'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { Label } from '../ui/label'
import { supabase } from '../../lib/supabase'
import { MOVEMENT_FAMILIES, matchCanonicalMovement, type MovementFamilyKey } from '../../lib/leaderboard'

type Movement = {
  id: string
  name: string
  description: string | null
}

type PersonalRecord = {
  id: string
  member_id: string
  movement_id: string
  record_type: 'weighted' | 'max_reps'
  value: number
  weight_used: number | null
  recorded_at: string
  notes: string | null
}

type PrFormProps = {
  memberId: string
  movements: Movement[]
  onSubmit: (pr: PersonalRecord) => void
  onCancel: () => void
}

export function PrForm({ memberId, movements, onSubmit, onCancel }: PrFormProps) {
  const [formData, setFormData] = useState({
    movement_id: '',
    recordType: 'max_reps' as 'weighted' | 'max_reps',
    value: '',
    weightUsed: '',
    notes: ''
  })
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')

  const groupedMovements = useMemo(() => {
    const grouped: Record<MovementFamilyKey, Movement[]> = {
      muscle_up: [],
      pull_up: [],
      dips: [],
      push_up: [],
      squats: [],
      leg_raises: [],
    }
    const other: Movement[] = []
    for (const m of movements) {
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
  }, [movements])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formData.movement_id || !formData.value) {
      setError('Movement and value are required')
      return
    }

    setIsSubmitting(true)
    setError('')

    try {
      const insertData: any = {
        member_id: memberId,
        movement_id: formData.movement_id,
        record_type: formData.recordType,
        value: parseFloat(formData.value),
        notes: formData.notes || null,
        recorded_at: new Date().toISOString()
      }

      if (formData.recordType === 'weighted' && formData.weightUsed) {
        insertData.weight_used = parseFloat(formData.weightUsed)
      }

      const { data, error: insertError } = await supabase
        .from('personal_records')
        .insert(insertData)
        .select('*')
        .single()

      if (insertError) throw insertError
      onSubmit(data)
      setFormData({ movement_id: '', recordType: 'max_reps', value: '', weightUsed: '', notes: '' })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add PR')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="bg-secondary rounded-2xl p-5 border border-t1-red/30 space-y-4">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-cinzel font-semibold">Add Personal Record</h3>
        <button type="button" onClick={onCancel} aria-label="Close" className="p-2 hover:bg-white/10 rounded-lg transition-colors">
          <X className="w-5 h-5" />
        </button>
      </div>

      {error && <div role="alert" className="text-xs text-red-400 bg-red-500/20 border border-red-500/30 rounded-lg p-3">{error}</div>}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="pr-movement" className="text-t1-cream text-sm">Movement *</Label>
          <select id="pr-movement"
            value={formData.movement_id}
            onChange={(e) => setFormData(prev => ({ ...prev, movement_id: e.target.value }))}
            className="w-full h-10 bg-t1-black border border-t1-red/20 text-t1-cream rounded-lg px-3 text-sm"
            required
          >
            <option value="">Select a movement</option>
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
        </div>

        <div className="space-y-2">
          <Label htmlFor="pr-pr-type" className="text-t1-cream text-sm">PR Type *</Label>
          <select id="pr-pr-type"
            value={formData.recordType}
            onChange={(e) => setFormData(prev => ({ ...prev, recordType: e.target.value as 'weighted' | 'max_reps' }))}
            className="w-full h-10 bg-t1-black border border-t1-red/20 text-t1-cream rounded-lg px-3 text-sm"
            required
          >
            <option value="max_reps">Max Reps</option>
            <option value="weighted">Weighted (kg)</option>
          </select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="pr-value" className="text-t1-cream text-sm">
            {formData.recordType === 'weighted' ? 'Weight (kg) *' : 'Reps *'}
          </Label>
          <Input id="pr-value"
            type="number"
            step={formData.recordType === 'weighted' ? '0.5' : '1'}
            value={formData.value}
            onChange={(e) => setFormData(prev => ({ ...prev, value: e.target.value }))}
            placeholder={formData.recordType === 'weighted' ? '0.0' : '0'}
            className="h-10 bg-t1-black border-t1-red/20 text-t1-cream rounded-lg text-sm"
            required
          />
        </div>

        {formData.recordType === 'weighted' && (
          <div className="space-y-2">
            <Label htmlFor="pr-weight-used" className="text-t1-cream text-sm">Weight Used (kg)</Label>
            <Input id="pr-weight-used"
              type="number"
              step="0.5"
              value={formData.weightUsed}
              onChange={(e) => setFormData(prev => ({ ...prev, weightUsed: e.target.value }))}
              placeholder="e.g., 20.5"
              className="h-10 bg-t1-black border-t1-red/20 text-t1-cream rounded-lg text-sm"
            />
          </div>
        )}

        <div className="space-y-2">
          <Label htmlFor="pr-notes" className="text-t1-cream text-sm">Notes (optional)</Label>
          <Input id="pr-notes"
            value={formData.notes}
            onChange={(e) => setFormData(prev => ({ ...prev, notes: e.target.value }))}
            placeholder="e.g., new personal best"
            className="h-10 bg-t1-black border-t1-red/20 text-t1-cream rounded-lg text-sm"
          />
        </div>

        <div className="flex gap-2 pt-2">
          <Button
            type="submit"
            disabled={isSubmitting}
            className="flex-1 bg-gradient-to-r from-t1-red to-t1-dark-red text-white h-10 rounded-lg font-cinzel"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Adding...
              </>
            ) : (
              'Add PR'
            )}
          </Button>
          <Button
            type="button"
            onClick={onCancel}
            variant="outline"
            className="flex-1 bg-transparent border-t1-red/30 text-t1-cream h-10 rounded-lg"
          >
            Cancel
          </Button>
        </div>
      </form>
    </div>
  )
}
