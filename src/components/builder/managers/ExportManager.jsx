import { useState, useMemo, useCallback, useEffect } from 'react'
import {
  X, Download, Filter, Clock, Loader2,
  Trash2, RefreshCw, ChevronDown, ChevronUp,
  Calendar, BarChart3, Mail, Users,
} from 'lucide-react'
import {
  loadResponses, loadExportHistory, recordExport,
  lastExportTimestamp, applyFilters, deleteResponse, clearResponses,
  newResponseId,
} from '@/utils/data/responseStore'
import { useApi } from '@/config/api'
import {
  fetchAllResponses, fetchResponseStats, fetchResponsesPage,
  deleteResponseApi, clearResponsesApi,
} from '@/api/survey/responses'
import {
  fetchLastExport, recordExportApi, emailSinceLastExport, emailExportResultMessage,
  fetchExportCapabilities,
} from '@/api/survey/exports'
import { fetchUsers } from '@/api/platform/platform'
import { generateCSV, generateCSVFromApiPages, downloadCSV } from '@/utils/csvExport'
import { formatAnswer } from '@shared/csv/formatAnswer.js'
import { normalizeExportCallers } from '@shared/exports/exportCallers.js'
import { normalizeAutoExport } from '@shared/exports/autoExport.js'
import { EXPORT_STATUSES } from '@shared/exports/exportFilters.js'
import { browserExportTimeZone } from '@shared/exports/exportTimeZone.js'
import { csvFilename } from '@shared/csv/csvFilename.js'
import { useToast } from '@/components/ui'
import { canManageUsers } from '@/utils/platform/permissions'

const STATUS_META = {
  complete:   { label: 'Complete',    color: 'text-emerald-700 bg-emerald-100 border-emerald-200' },
  terminated: { label: 'Terminated',  color: 'text-rose-700 bg-rose-100 border-rose-200' },
  partial:    { label: 'Partial',     color: 'text-amber-700 bg-amber-100 border-amber-200' },
  dnc:        { label: 'DNC',         color: 'text-slate-700 bg-slate-100 border-slate-300' },
}

function StatusBadge({ status }) {
  const m = STATUS_META[status] || { label: status, color: 'text-ink-600 bg-ink-100 border-ink-200' }
  return (
    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${m.color}`}>
      {m.label}
    </span>
  )
}

function fmtDate(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  return d.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' }) +
    ' ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
}

function fmtDateShort(iso) {
  if (!iso) return ''
  const d = new Date(iso.includes('T') ? iso : `${iso}T12:00:00`)
  return d.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' })
}

function todayISO() {
  return new Date().toISOString().split('T')[0]
}

function daysAgoISO(days) {
  const from = new Date()
  from.setDate(from.getDate() - days)
  return from.toISOString().split('T')[0]
}

function getDatePreset(filters) {
  if (filters.sinceLastExport) return 'since-export'
  if (!filters.dateFrom && !filters.dateTo) return 'all'
  if (filters.dateFrom === todayISO() && !filters.dateTo) return 'today'
  if (filters.dateFrom === daysAgoISO(7) && !filters.dateTo) return '7d'
  if (filters.dateFrom === daysAgoISO(30) && !filters.dateTo) return '30d'
  return 'custom'
}

function hasActiveFilters(filters) {
  return filters.statuses.length > 0
    || filters.dateFrom
    || filters.dateTo
    || filters.sinceLastExport
}

const AUTO_EXPORT_PRESET_OPTIONS = [
  { id: 'smart', label: 'Smart Delivery', hint: '15 min quiet · 60 min max' },
  { id: 'quiet', label: 'Quiet Digest', hint: '30 min · 3 hr' },
  { id: 'instant', label: 'Instant', hint: 'Each response' },
  { id: 'custom', label: 'Custom', hint: 'Set quiet & max-wait' },
]

function formatMinutesShort(minutes) {
  const m = Number(minutes)
  if (!Number.isFinite(m) || m <= 0) return '0 min'
  if (m < 60) return `${m} min`
  const h = Math.floor(m / 60)
  const r = m % 60
  if (r === 0) return `${h} hr`
  return `${h} hr ${r} min`
}

/** Preset-specific “how it works” + when to choose it (matches shared/exports/autoExport presets). */
function getAutoExportPresetGuide(preset, { quietMinutes, maxWaitMinutes }) {
  const quiet = formatMinutesShort(quietMinutes)
  const maxWait = formatMinutesShort(maxWaitMinutes)

  switch (preset) {
    case 'instant':
      return {
        bestFor:
          'Soft launches, tracker waves with few completes per day, or when you need to act on each submission immediately.',
        howItWorks: [
          'Every new response sends one email to the survey creator with a CSV download link.',
          'There is no quiet window — bursts produce one email per response.',
          'Use manual “Email new responses” below when you want a one-off send without waiting for automation.',
        ],
      }
    case 'quiet':
      return {
        bestFor:
          'Steady fieldwork with predictable traffic — you want fewer emails and can wait longer between digests.',
        howItWorks: [
          `After activity stops for ${quiet}, one email goes out with every response from that wave.`,
          `If responses keep arriving, you still get at most one email every ${maxWait}.`,
          'Overlapping bursts merge into a single delivery once things settle.',
        ],
      }
    case 'custom':
      return {
        bestFor:
          'Unusual field schedules (night shifts, multi-wave panels) where the built-in presets do not match your cadence.',
        howItWorks: [
          `Quiet window (${quiet}): wait this long after the latest response before sending.`,
          `Max wait (${maxWait}): while responses keep coming, never wait longer than this from the start of the current batch.`,
          'Whichever comes first triggers one email with all responses collected in that cycle.',
        ],
      }
    case 'smart':
    default:
      return {
        bestFor:
          'Most live surveys — balances timely updates with fewer emails during traffic spikes or list drops.',
        howItWorks: [
          `Sparse traffic: one email after things stay quiet for ${quiet}.`,
          `Bursts (many completes in a short window): one email after the wave ends, not one per response.`,
          `Continuous traffic: at most one email every ${maxWait} even if responses never stop.`,
        ],
      }
  }
}

const DATE_PRESETS = [
  { id: 'all', label: 'All time' },
  { id: 'today', label: 'Today' },
  { id: '7d', label: 'Last 7 days' },
  { id: '30d', label: 'Last 30 days' },
  { id: 'since-export', label: 'Since last export' },
  { id: 'custom', label: 'Custom range' },
]

function applyDatePreset(presetId, lastExport) {
  switch (presetId) {
    case 'all':
      return { dateFrom: '', dateTo: '', sinceLastExport: null }
    case 'today':
      return { dateFrom: todayISO(), dateTo: '', sinceLastExport: null }
    case '7d':
      return { dateFrom: daysAgoISO(7), dateTo: '', sinceLastExport: null }
    case '30d':
      return { dateFrom: daysAgoISO(30), dateTo: '', sinceLastExport: null }
    case 'since-export':
      return lastExport
        ? { dateFrom: '', dateTo: '', sinceLastExport: lastExport }
        : { dateFrom: '', dateTo: '', sinceLastExport: null }
    case 'custom':
      return { dateFrom: daysAgoISO(30), dateTo: todayISO(), sinceLastExport: null }
    default:
      return {}
  }
}

function describeDateFilter(filters) {
  if (filters.sinceLastExport) return `After last export (${fmtDate(filters.sinceLastExport)})`
  if (!filters.dateFrom && !filters.dateTo) return null
  if (filters.dateFrom && filters.dateTo) {
    return `${fmtDateShort(filters.dateFrom)} – ${fmtDateShort(filters.dateTo)}`
  }
  if (filters.dateFrom) return `From ${fmtDateShort(filters.dateFrom)}`
  return `Until ${fmtDateShort(filters.dateTo)}`
}

function isAllTimeDateFilter(filters) {
  return !filters.sinceLastExport && !filters.dateFrom && !filters.dateTo
}

function describeEmailExportAction(filters) {
  const datePart = describeDateFilter(filters)
  if (filters.sinceLastExport && !filters.dateFrom && !filters.dateTo) {
    return { button: 'Email new responses', hint: 'Since last export · uses status filters above' }
  }
  if (isAllTimeDateFilter(filters)) {
    return {
      button: 'Email filtered responses',
      hint: filters.statuses.length
        ? 'All time · same status filters as preview'
        : 'All responses (all time)',
    }
  }
  if (datePart || filters.statuses.length) {
    return {
      button: 'Email filtered responses',
      hint: `Same filters as preview${datePart ? ` · ${datePart}` : ''}`,
    }
  }
  return { button: 'Email new responses', hint: 'Responses since last export' }
}

const AUTO_DATE_PRESETS = DATE_PRESETS.filter(p => p.id !== 'since-export')

// ─── Filters panel ─────────────────────────────────────────────────────────
function ExportStatusAndDateFilters({
  filters,
  setFilters,
  lastExport = null,
  datePresets = DATE_PRESETS,
  showActiveChips = false,
  onClearAll,
}) {
  const datePreset = getDatePreset(filters)
  const dateSummary = describeDateFilter(filters)

  const toggleStatus = (s) =>
    setFilters(f => ({
      ...f,
      statuses: f.statuses.includes(s) ? f.statuses.filter(x => x !== s) : [...f.statuses, s],
    }))

  const selectDatePreset = (presetId) => {
    if (presetId === 'since-export' && !lastExport) return
    setFilters(f => ({ ...f, ...applyDatePreset(presetId, lastExport) }))
  }

  const clearDateFilter = () =>
    setFilters(f => ({ ...f, dateFrom: '', dateTo: '', sinceLastExport: null }))

  const clearAll = onClearAll || (() =>
    setFilters({ statuses: [], dateFrom: '', dateTo: '', sinceLastExport: null }))

  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs font-semibold text-ink-500 mb-2">Response status</p>
        <div className="flex gap-2 flex-wrap">
          {EXPORT_STATUSES.map(s => {
            const m = STATUS_META[s]
            const sel = filters.statuses.includes(s)
            return (
              <button
                key={s}
                type="button"
                onClick={() => toggleStatus(s)}
                className={`text-xs font-semibold px-3 py-1.5 rounded-lg border-2 transition-all ${
                  sel ? `${m.color} border-current` : 'border-ink-200 text-ink-500 hover:border-ink-300 bg-white'
                }`}
              >
                {m.label}
              </button>
            )
          })}
        </div>
      </div>

      <div className="rounded-xl border border-ink-200 bg-white p-3.5 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Calendar size={15} className="text-brand-600 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-ink-800">Date range</p>
              <p className="text-xs text-ink-400">
                {dateSummary || 'All response dates included'}
              </p>
            </div>
          </div>
          {(filters.dateFrom || filters.dateTo || filters.sinceLastExport) && (
            <button
              type="button"
              onClick={clearDateFilter}
              className="text-xs font-medium text-ink-500 hover:text-ink-700 px-2 py-1 rounded-lg hover:bg-ink-50 transition-colors shrink-0"
            >
              Clear dates
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {datePresets.map(({ id, label }) => {
            const selected = datePreset === id
            const disabled = id === 'since-export' && !lastExport
            return (
              <button
                key={id}
                type="button"
                onClick={() => selectDatePreset(id)}
                disabled={disabled}
                title={disabled ? 'No export recorded yet' : undefined}
                className={`text-xs font-semibold px-3 py-1.5 rounded-lg border transition-all ${
                  selected
                    ? 'border-brand-500 bg-brand-50 text-brand-800 shadow-sm'
                    : 'border-ink-200 bg-white text-ink-600 hover:border-ink-300 hover:bg-ink-50'
                } disabled:opacity-40 disabled:cursor-not-allowed`}
              >
                {label}
              </button>
            )
          })}
        </div>

        {filters.sinceLastExport ? (
          <div className="flex items-start gap-2 rounded-lg border border-brand-200 bg-brand-50/70 px-3 py-2.5">
            <RefreshCw size={14} className="text-brand-600 shrink-0 mt-0.5" />
            <p className="text-xs text-brand-800">
              Showing responses submitted after{' '}
              <span className="font-semibold">{fmtDate(lastExport)}</span>
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <label className="block">
              <span className="text-xs font-semibold text-ink-600 mb-1.5 block">From</span>
              <input
                type="date"
                value={filters.dateFrom}
                max={filters.dateTo || undefined}
                onChange={e => setFilters(f => ({
                  ...f,
                  dateFrom: e.target.value,
                  sinceLastExport: null,
                }))}
                className="input-base py-2 text-sm w-full"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-ink-600 mb-1.5 block">To</span>
              <input
                type="date"
                value={filters.dateTo}
                min={filters.dateFrom || undefined}
                onChange={e => setFilters(f => ({
                  ...f,
                  dateTo: e.target.value,
                  sinceLastExport: null,
                }))}
                className="input-base py-2 text-sm w-full"
              />
            </label>
          </div>
        )}
      </div>

      {showActiveChips && hasActiveFilters(filters) && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-ink-500">Active:</span>
          {filters.statuses.map(s => (
            <FilterChip
              key={s}
              label={STATUS_META[s]?.label || s}
              onRemove={() => toggleStatus(s)}
            />
          ))}
          {dateSummary && (
            <FilterChip label={dateSummary} onRemove={clearDateFilter} />
          )}
          <button
            type="button"
            onClick={clearAll}
            className="text-xs text-rose-600 hover:text-rose-700 font-medium ml-1"
          >
            Clear all
          </button>
        </div>
      )}
    </div>
  )
}

function AutomatedExportPanel({
  autoExport,
  onAutoExportChange,
  exportTimeZone,
}) {
  const [showAdvanced, setShowAdvanced] = useState(false)
  const preset = autoExport.preset || 'smart'
  const presetGuide = getAutoExportPresetGuide(preset, {
    quietMinutes: autoExport.quietMinutes,
    maxWaitMinutes: autoExport.maxWaitMinutes,
  })

  const applyPatch = (patch) => {
    const merged = normalizeAutoExport({
      enabled: autoExport.enabled,
      preset: autoExport.preset,
      quietMinutes: autoExport.quietMinutes,
      maxWaitMinutes: autoExport.maxWaitMinutes,
      statuses: autoExport.statuses,
      dateFrom: autoExport.dateFrom,
      dateTo: autoExport.dateTo,
      ...patch,
    })
    const stored = {
      enabled: merged.enabled,
      preset: merged.preset,
      statuses: merged.statuses,
      dateFrom: merged.dateFrom,
      dateTo: merged.dateTo,
    }
    if (merged.preset === 'custom') {
      stored.quietMinutes = merged.quietMinutes
      stored.maxWaitMinutes = merged.maxWaitMinutes
    }
    onAutoExportChange(stored)
  }

  const deliveryFilters = useMemo(() => ({
    statuses: autoExport.statuses || [],
    dateFrom: autoExport.dateFrom || '',
    dateTo: autoExport.dateTo || '',
    sinceLastExport: null,
  }), [autoExport.statuses, autoExport.dateFrom, autoExport.dateTo])

  const setDeliveryFilters = (updater) => {
    const base = {
      statuses: autoExport.statuses || [],
      dateFrom: autoExport.dateFrom || '',
      dateTo: autoExport.dateTo || '',
      sinceLastExport: null,
    }
    const next = typeof updater === 'function' ? updater(base) : { ...base, ...updater }
    applyPatch({
      statuses: next.statuses,
      dateFrom: next.dateFrom,
      dateTo: next.dateTo,
    })
  }

  return (
    <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Mail size={15} className="text-emerald-700 shrink-0" />
          <div>
            <p className="text-sm font-semibold text-ink-800">Automated delivery</p>
            <p className="text-xs text-ink-500">
              Email the survey creator when new responses arrive — bursts coalesce into one link.
              {exportTimeZone
                ? ` Collection times use your timezone (${exportTimeZone}).`
                : ''}
            </p>
          </div>
        </div>
        <label className="inline-flex items-center gap-2 cursor-pointer shrink-0">
          <span className="text-xs font-semibold text-ink-600">On</span>
          <input
            type="checkbox"
            checked={Boolean(autoExport.enabled)}
            onChange={e => applyPatch({ enabled: e.target.checked })}
            className="rounded border-ink-300 text-emerald-600 focus:ring-emerald-500"
          />
        </label>
      </div>

      {autoExport.enabled && (
        <>
          <div className="flex flex-wrap gap-1.5">
            {AUTO_EXPORT_PRESET_OPTIONS.map(({ id, label, hint }) => {
              const selected = preset === id
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => applyPatch({ preset: id })}
                  title={hint}
                  className={`text-left text-xs font-semibold px-3 py-2 rounded-lg border transition-all ${
                    selected
                      ? 'border-emerald-600 bg-white text-emerald-900 shadow-sm'
                      : 'border-ink-200 bg-white text-ink-600 hover:border-ink-300'
                  }`}
                >
                  <span className="block">{label}</span>
                  <span className="block font-normal text-ink-400 text-[10px] mt-0.5">{hint}</span>
                </button>
              )
            })}
          </div>

          <p className="text-xs text-ink-600 leading-relaxed">
            <span className="font-semibold text-emerald-800">Best for: </span>
            {presetGuide.bestFor}
          </p>

          {preset === 'custom' && (
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs font-semibold text-ink-600 mb-1 block">Quiet window (minutes)</span>
                <input
                  type="number"
                  min={0}
                  max={1440}
                  value={autoExport.quietMinutes}
                  onChange={e => applyPatch({ preset: 'custom', quietMinutes: e.target.value })}
                  className="input-base py-2 text-sm w-full"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-ink-600 mb-1 block">Max wait (minutes)</span>
                <input
                  type="number"
                  min={0}
                  max={1440}
                  value={autoExport.maxWaitMinutes}
                  onChange={e => applyPatch({ preset: 'custom', maxWaitMinutes: e.target.value })}
                  className="input-base py-2 text-sm w-full"
                />
              </label>
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowAdvanced(v => !v)}
            className="text-xs font-medium text-ink-500 hover:text-ink-700"
          >
            {showAdvanced ? 'Hide' : 'How it works'}
          </button>
          {showAdvanced && (
            <div className="rounded-lg border border-emerald-200/80 bg-white/80 px-3 py-2.5">
              <p className="text-xs font-semibold text-ink-600 mb-1">How this mode works</p>
              <ul className="text-xs text-ink-500 space-y-1 list-disc pl-4">
                {presetGuide.howItWorks.map(line => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="rounded-xl border border-emerald-200 bg-white p-3.5 space-y-3">
            <p className="text-xs font-semibold text-ink-600">Delivery filters</p>
            <p className="text-xs text-ink-500 leading-relaxed">
              Limit which responses appear in each automated CSV. Digests still use your
              quiet / max-wait preset; only terminal responses start a delivery cycle
              (complete, terminated, DNC).
            </p>
            <ExportStatusAndDateFilters
              filters={deliveryFilters}
              setFilters={setDeliveryFilters}
              datePresets={AUTO_DATE_PRESETS}
            />
          </div>
        </>
      )}
    </div>
  )
}

function ExportFiltersBar({
  filters,
  setFilters,
  lastExport,
  exportCallers,
  onExportCallersChange,
  orgUsers,
  showExportCallers,
  showAutoExport,
  autoExport,
  onAutoExportChange,
  exportTimeZone,
}) {
  const toggleCaller = (userId) => {
    if (!onExportCallersChange) return
    const next = exportCallers.includes(userId)
      ? exportCallers.filter(id => id !== userId)
      : [...exportCallers, userId]
    onExportCallersChange(normalizeExportCallers(next))
  }

  return (
    <div className="px-5 py-4 bg-ink-50/80 border-b border-ink-100 space-y-4">
      <div className="flex items-center gap-2">
        <Filter size={14} className="text-ink-500 shrink-0" />
        <div>
          <p className="text-sm font-bold text-ink-700">Manual export filters</p>
          <p className="text-xs text-ink-400">Preview, download CSV, and email</p>
        </div>
      </div>

      <ExportStatusAndDateFilters
        filters={filters}
        setFilters={setFilters}
        lastExport={lastExport}
        showActiveChips
      />

      {showAutoExport && (
        <AutomatedExportPanel
          autoExport={autoExport}
          onAutoExportChange={onAutoExportChange}
          exportTimeZone={exportTimeZone}
        />
      )}

      {showExportCallers && (
        <div className="rounded-xl border border-ink-200 bg-white p-3.5 space-y-2">
          <div className="flex items-center gap-2">
            <Users size={14} className="text-ink-500 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-ink-800">Email export callers</p>
              <p className="text-xs text-ink-400">
                Admins and the survey creator can always email exports. Add employees who may use the list CTA.
              </p>
            </div>
          </div>
          {!orgUsers.length ? (
            <p className="text-xs text-ink-400">Loading team…</p>
          ) : (
            <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
              {orgUsers.map(u => {
                const sel = exportCallers.includes(u.id)
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => toggleCaller(u.id)}
                    className={`text-xs font-semibold px-2.5 py-1 rounded-lg border transition-all ${
                      sel
                        ? 'border-brand-500 bg-brand-50 text-brand-800'
                        : 'border-ink-200 bg-white text-ink-600 hover:border-ink-300'
                    }`}
                  >
                    {u.name || u.email}
                  </button>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function FilterChip({ label, onRemove }) {
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-ink-700 bg-white border border-ink-200 rounded-full pl-2.5 pr-1 py-1">
      {label}
      <button
        type="button"
        onClick={onRemove}
        className="p-0.5 rounded-full hover:bg-ink-100 text-ink-400 hover:text-ink-700 transition-colors"
        aria-label={`Remove ${label} filter`}
      >
        <X size={12} />
      </button>
    </span>
  )
}

// ─── Response table ─────────────────────────────────────────────────────────
function ResponseTable({ responses, items, surveyId, onDeleted, onDeleteResponse }) {
  const [expanded, setExpanded] = useState(null)
  const questions = useMemo(
    () => (items || []).filter(item => item.itemType === 'question'),
    [items]
  )

  const del = async (id) => {
    if (!window.confirm('Delete this response? This cannot be undone.')) return
    await onDeleteResponse(id)
    onDeleted()
  }

  if (!responses.length) {
    return (
      <div className="text-center py-8 text-ink-400">
        <BarChart3 size={28} className="mx-auto mb-2 text-ink-200" />
        <p className="text-sm">No responses match the current filters.</p>
      </div>
    )
  }

  return (
    <div className="space-y-1.5">
      {responses.map((r) => (
        <div key={r.id} className="border border-ink-200 rounded-xl overflow-hidden bg-white">
          {/* Row summary */}
          <div className="flex items-center gap-3 px-3 py-2.5 hover:bg-ink-50 transition-colors">
            <button
              onClick={() => setExpanded(expanded === r.id ? null : r.id)}
              className="p-0.5 text-ink-400 hover:text-ink-600 transition-colors"
            >
              {expanded === r.id ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>
            <span className="text-xs font-mono text-ink-400 shrink-0">{r.id.slice(0, 14)}</span>
            <StatusBadge status={r.status} />
            <span className="text-xs text-ink-500 flex-1">{fmtDate(r.timestamp)}</span>
            <span className="text-xs text-ink-400 shrink-0">
              Page {(r.pageReached ?? 0) + 1}
            </span>
            <button
              onClick={() => del(r.id)}
              className="p-1 text-ink-300 hover:text-rose-500 transition-colors shrink-0"
              title="Delete response"
            >
              <Trash2 size={12} />
            </button>
          </div>

          {/* Expanded detail */}
          {expanded === r.id && (
            <div className="border-t border-ink-100 px-3 py-2.5 bg-ink-50 space-y-2 max-h-64 overflow-y-auto">
              {questions.length === 0 ? (
                <p className="text-xs text-ink-400">No questions in this survey.</p>
              ) : questions.map((q, index) => {
                const answer = formatAnswer(q, r.responses || {}, r.companions)
                return (
                  <div key={q.id} className="bg-white rounded-lg border border-ink-100 px-2.5 py-2">
                    <p className="text-xs font-medium text-ink-700">
                      {index + 1}. {q.text || 'Untitled question'}
                    </p>
                    <p className="text-xs text-ink-600 mt-0.5 whitespace-pre-wrap break-words">
                      {answer || '—'}
                    </p>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

// ─── Export history ─────────────────────────────────────────────────────────
function ExportHistory({ history }) {
  if (!history.length) return (
    <p className="text-xs text-ink-400 italic">No exports recorded yet.</p>
  )
  return (
    <div className="space-y-1.5">
      {history.map(h => (
        <div key={h.id} className="flex items-center gap-3 text-xs px-3 py-2 bg-ink-50 rounded-lg border border-ink-100">
          <Clock size={12} className="text-ink-400 shrink-0" />
          <span className="text-ink-600 flex-1">{fmtDate(h.timestamp)}</span>
          <span className="text-ink-500">{h.rowCount} row{h.rowCount !== 1 ? 's' : ''}</span>
          <span className="text-ink-400 text-xs">{h.filterDescription}</span>
        </div>
      ))}
    </div>
  )
}

// ─── Main ExportManager ─────────────────────────────────────────────────────
export function ExportManager({ survey, items, onClose, onSetSurveySetting, session = null }) {
  const surveyId = survey?.id
  const { toast } = useToast()
  const canEditCallers = useApi && canManageUsers(session)

  const [filters, setFilters] = useState({
    statuses: [],
    dateFrom: '',
    dateTo: '',
    sinceLastExport: null,
  })
  const [tick, setTick] = useState(0)
  const [apiResponses, setApiResponses] = useState([])
  const [apiStats, setApiStats] = useState(null)
  const [apiLastExport, setApiLastExport] = useState(null)
  const [responsesLoading, setResponsesLoading] = useState(useApi)
  const [showHistory, setShowHistory] = useState(false)
  const [isExporting, setIsExporting] = useState(false)
  const [isEmailing, setIsEmailing] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)
  const [orgUsers, setOrgUsers] = useState([])
  const [defaultedSinceExport, setDefaultedSinceExport] = useState(false)
  const [planEmailExport, setPlanEmailExport] = useState(false)

  const exportCallers = useMemo(
    () => normalizeExportCallers(survey?.settings?.exportCallers),
    [survey?.settings?.exportCallers],
  )

  const autoExport = useMemo(
    () => normalizeAutoExport(survey?.settings?.autoExport),
    [survey?.settings?.autoExport],
  )

  const refresh = () => setTick(t => t + 1)

  const loadApiResponses = useCallback(async () => {
    if (!useApi || !surveyId) return
    setResponsesLoading(true)
    try {
      const [stats, responses, last] = await Promise.all([
        fetchResponseStats(surveyId),
        fetchAllResponses(surveyId),
        fetchLastExport(surveyId),
      ])
      setApiStats(stats)
      setApiResponses(responses)
      setApiLastExport(last?.timestamp ?? null)
    } catch (err) {
      console.error('Failed to load responses', err)
    } finally {
      setResponsesLoading(false)
    }
  }, [surveyId])

  useEffect(() => {
    if (useApi) loadApiResponses()
  }, [useApi, loadApiResponses, tick])

  useEffect(() => {
    if (!useApi) return
    fetchExportCapabilities()
      .then(data => setPlanEmailExport(Boolean(data?.emailExport)))
      .catch(() => setPlanEmailExport(false))
  }, [])

  const showExportCallers = canEditCallers && planEmailExport

  useEffect(() => {
    if (!showExportCallers) return
    let alive = true
    fetchUsers()
      .then(users => { if (alive) setOrgUsers(users || []) })
      .catch(() => { if (alive) setOrgUsers([]) })
    return () => { alive = false }
  }, [showExportCallers])

  const localResponses = useMemo(() => loadResponses(surveyId), [surveyId, tick])
  const allResponses   = useApi ? apiResponses : localResponses
  const exportHistory = useMemo(() => loadExportHistory(surveyId),         [surveyId, tick])
  const localLastExport = useMemo(() => lastExportTimestamp(surveyId),     [surveyId, tick])
  const lastExport    = useApi ? apiLastExport : localLastExport
  const filtered      = useMemo(() => applyFilters(allResponses, filters), [allResponses, filters])

  useEffect(() => {
    if (defaultedSinceExport || !lastExport) return
    setFilters(f => ({ ...f, ...applyDatePreset('since-export', lastExport) }))
    setDefaultedSinceExport(true)
  }, [lastExport, defaultedSinceExport])

  const handleExportCallersChange = useCallback((next) => {
    onSetSurveySetting?.('exportCallers', next)
  }, [onSetSurveySetting])

  const exportTimeZone = survey?.settings?.exportTimeZone || null

  const syncExportTimeZone = useCallback(() => {
    onSetSurveySetting?.('exportTimeZone', browserExportTimeZone())
  }, [onSetSurveySetting])

  useEffect(() => {
    if (!useApi || !planEmailExport || exportTimeZone) return
    syncExportTimeZone()
  }, [useApi, planEmailExport, exportTimeZone, syncExportTimeZone])

  const handleAutoExportChange = useCallback((next) => {
    onSetSurveySetting?.('autoExport', next)
    syncExportTimeZone()
  }, [onSetSurveySetting, syncExportTimeZone])

  const filterDescription = () => {
    const parts = []
    if (filters.statuses.length) parts.push(filters.statuses.join(', '))
    const datePart = describeDateFilter(filters)
    if (datePart) parts.push(datePart)
    return parts.length ? parts.join(' · ') : 'All responses'
  }

  const handleExport = useCallback(async () => {
    if (!filtered.length) return
    setIsExporting(true)
    try {
      const csv = useApi
        ? await generateCSVFromApiPages(
            items,
            survey,
            filters,
            (page) => fetchResponsesPage(surveyId, page, 200),
          )
        : generateCSV(items, filtered, survey)
      const ts  = new Date().toISOString()
      const filename = csvFilename(survey?.title, ts)
      downloadCSV(csv, filename)

      recordExport(surveyId, {
        id:                newResponseId(),
        timestamp:         ts,
        rowCount:          filtered.length,
        filterDescription: filterDescription(),
      })
      if (useApi) {
        try {
          await recordExportApi(surveyId, {
            rowCount: filtered.length,
            filters: {
              statuses: filters.statuses,
              dateFrom: filters.dateFrom || null,
              dateTo: filters.dateTo || null,
              sinceLastExport: filters.sinceLastExport || null,
              filterDescription: filterDescription(),
            },
          })
        } catch (err) {
          console.error('Failed to record export on server', err)
        }
      }
      refresh()
    } finally {
      setIsExporting(false)
    }
  }, [filtered, items, survey, surveyId, filters, useApi])

  const emailExportAction = useMemo(
    () => describeEmailExportAction(filters),
    [filters],
  )

  const handleEmailExport = useCallback(async () => {
    if (!useApi || !surveyId) return
    setIsEmailing(true)
    try {
      const result = await emailSinceLastExport(surveyId, {
        statuses: filters.statuses,
        dateFrom: filters.dateFrom || undefined,
        dateTo: filters.dateTo || undefined,
        sinceLastExport: filters.sinceLastExport || undefined,
        allTime: isAllTimeDateFilter(filters) || undefined,
      })
      toast({ message: emailExportResultMessage(result), type: 'success' })
      refresh()
    } catch (err) {
      toast({ message: err.message || 'Could not email export', type: 'error' })
    } finally {
      setIsEmailing(false)
    }
  }, [useApi, surveyId, filters, toast])

  const handleClearAll = async () => {
    if (useApi) {
      try {
        await clearResponsesApi(surveyId)
      } catch (err) {
        console.error('Failed to clear responses', err)
        return
      }
    } else {
      clearResponses(surveyId)
    }
    setConfirmClear(false)
    refresh()
  }

  const handleDeleteResponse = async (responseId) => {
    if (useApi) {
      await deleteResponseApi(surveyId, responseId)
      return
    }
    deleteResponse(surveyId, responseId)
  }

  const counts = useMemo(() => {
    if (useApi && apiStats) {
      return {
        complete:   apiStats.complete ?? 0,
        terminated: apiStats.terminated ?? 0,
        partial:    apiStats.partial ?? 0,
        dnc:        apiStats.dnc ?? 0,
      }
    }
    const c = { complete: 0, terminated: 0, partial: 0, dnc: 0 }
    allResponses.forEach(r => { if (c[r.status] !== undefined) c[r.status]++ })
    return c
  }, [useApi, apiStats, allResponses])

  const totalResponses = useApi && apiStats ? apiStats.total : allResponses.length

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">

        {/* Header */}
        <div className="flex items-center gap-3 px-5 py-4 border-b border-ink-100 shrink-0">
          <div className="w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center">
            <Download size={16} className="text-white" />
          </div>
          <div className="flex-1">
            <h2 className="text-base font-bold text-ink-800">Response Export Manager</h2>
            <p className="text-xs text-ink-400">
              {totalResponses} total response{totalResponses !== 1 ? 's' : ''} ·{' '}
              <span className="text-emerald-600">{counts.complete} complete</span> ·{' '}
              <span className="text-rose-500">{counts.terminated} terminated</span> ·{' '}
              <span className="text-amber-500">{counts.partial} partial</span>
            </p>
          </div>
          <button onClick={onClose} className="p-2 text-ink-400 hover:text-ink-700 hover:bg-ink-100 rounded-lg transition-all">
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain">
          <ExportFiltersBar
            filters={filters}
            setFilters={setFilters}
            lastExport={lastExport}
            exportCallers={exportCallers}
            onExportCallersChange={handleExportCallersChange}
            orgUsers={orgUsers}
            showExportCallers={showExportCallers}
            showAutoExport={useApi && planEmailExport}
            autoExport={autoExport}
            onAutoExportChange={handleAutoExportChange}
            exportTimeZone={exportTimeZone || browserExportTimeZone()}
          />

          {/* Response table */}
          <div className="p-4">
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-bold text-ink-500 uppercase tracking-wider">
                {hasActiveFilters(filters)
                  ? `Filtered: ${filtered.length} of ${allResponses.length}`
                  : `All responses (${allResponses.length})`
                }
              </p>
              <div className="flex items-center gap-2">
                <button onClick={refresh} className="p-1.5 text-ink-400 hover:text-ink-600 hover:bg-ink-100 rounded-lg transition-all" title="Refresh">
                  <RefreshCw size={13} />
                </button>
                {allResponses.length > 0 && (
                  confirmClear ? (
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs text-rose-600">Delete all?</span>
                      <button onClick={handleClearAll} className="text-xs font-bold text-white bg-rose-600 px-2 py-1 rounded-lg">Yes</button>
                      <button onClick={() => setConfirmClear(false)} className="text-xs text-ink-500 px-2 py-1 hover:bg-ink-100 rounded-lg">No</button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setConfirmClear(true)}
                      className="text-xs text-rose-500 hover:text-rose-700 flex items-center gap-1 px-2 py-1 hover:bg-rose-50 rounded-lg transition-all"
                    >
                      <Trash2 size={11} /> Clear all
                    </button>
                  )
                )}
              </div>
            </div>

            {responsesLoading ? (
              <div className="text-center py-16 text-ink-400 text-sm">Loading responses…</div>
            ) : allResponses.length === 0 ? (
              <div className="text-center py-16 text-ink-300">
                <Download size={36} className="mx-auto mb-3 text-ink-200" />
                <p className="text-sm font-semibold text-ink-400">No responses yet</p>
                <p className="text-xs mt-1">Run the survey in Preview mode to collect responses.</p>
              </div>
            ) : (
              <ResponseTable
                responses={filtered}
                items={items}
                surveyId={surveyId}
                onDeleted={refresh}
                onDeleteResponse={handleDeleteResponse}
              />
            )}
          </div>

          {/* Export history */}
          <div className="border-t border-ink-100 px-4 pb-4 pt-3 shrink-0">
            <button
              onClick={() => setShowHistory(h => !h)}
              className="flex items-center gap-2 text-xs font-semibold text-ink-500 hover:text-ink-700 transition-colors mb-2"
            >
              <Clock size={12} />
              Export history ({exportHistory.length})
              {showHistory ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
            </button>
            {showHistory && <ExportHistory history={exportHistory} />}
          </div>
        </div>

        {/* Export footer */}
        <div className="px-5 py-4 border-t border-ink-100 bg-white shrink-0">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex-1 min-w-0">
              <p className={`text-sm font-semibold ${
                filtered.length > 0 ? 'text-emerald-700' : 'text-ink-400'
              }`}>
                {filtered.length} response{filtered.length !== 1 ? 's' : ''} will export
              </p>
              <p className="text-xs text-ink-400 truncate mt-0.5">
                {filterDescription()}
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto shrink-0">
              {useApi && planEmailExport && (
                <button
                  type="button"
                  onClick={handleEmailExport}
                  disabled={isEmailing || isExporting}
                  title={emailExportAction.hint}
                  className="w-full sm:w-auto flex items-center justify-center gap-2 border border-emerald-600 text-emerald-700 hover:bg-emerald-50 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-semibold px-4 py-2.5 rounded-xl transition-all"
                >
                  {isEmailing
                    ? <><Loader2 size={15} className="animate-spin" /> Emailing…</>
                    : <><Mail size={15} /> {emailExportAction.button}</>
                  }
                </button>
              )}
              <button
                type="button"
                onClick={handleExport}
                disabled={!filtered.length || isExporting || isEmailing}
                className="w-full sm:w-auto flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold px-5 py-2.5 rounded-xl transition-all"
              >
                {isExporting
                  ? <><Loader2 size={15} className="animate-spin" /> Generating…</>
                  : <><Download size={15} /> Download CSV</>
                }
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default ExportManager
