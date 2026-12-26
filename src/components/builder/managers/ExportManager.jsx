import { useState, useMemo, useCallback, useEffect } from 'react'
import {
  X, Download, Clock, Loader2,
  Trash2, RefreshCw, ChevronDown, ChevronUp,
  Calendar, BarChart3, Mail,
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
  fetchExportCapabilities, fetchPanelExportPanels, downloadCombinedExportCsv,
} from '@/api/survey/exports'
import { EXPORT_COPY } from '@/constants/export/exportCopy.js'
import { MAX_COMBINED_EXPORT_ROWS } from '@shared/exports/combinedExport.js'
import { generateCSV, generateCSVFromApiPages, downloadCSV } from '@/utils/csvExport'
import { formatAnswer } from '@shared/csv/formatAnswer.js'
import {
  normalizeAutoExport,
  resolveAutoExportRecipientUserIds,
  sanitizeAutoExportForEntitlements,
  toStoredAutoExport,
  userHasExportEmail,
} from '@shared/exports/autoExport.js'
import { EXPORT_STATUSES } from '@shared/exports/exportFilters.js'
import { browserExportTimeZone } from '@shared/exports/exportTimeZone.js'
import { csvFilename } from '@shared/csv/csvFilename.js'
import { InlineLoader, useToast } from '@/components/ui'
import { UserAvatar } from '@/components/dashboard/primitives/UserAvatar.jsx'
import { roleLabel } from '@/utils/platform/permissions'

const EMPTY_EXPORT_FILTERS = Object.freeze({
  statuses: [],
  dateFrom: '',
  dateTo: '',
  sinceLastExport: null,
})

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
          'Use manual export when you want a one-off CSV or email without waiting for automation.',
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
  const sinceOnly = filters.sinceLastExport && !filters.dateFrom && !filters.dateTo
  if (sinceOnly) {
    return { button: 'Email new responses', hint: 'Since last export · status filters apply' }
  }
  if (isAllTimeDateFilter(filters) || datePart || filters.statuses.length) {
    let hint = `Same filters as preview${datePart ? ` · ${datePart}` : ''}`
    if (isAllTimeDateFilter(filters)) {
      hint = filters.statuses.length
        ? 'All time · same status filters as preview'
        : 'All responses (all time)'
    }
    return { button: 'Email filtered responses', hint }
  }
  return { button: 'Email new responses', hint: 'Responses since last export' }
}

function buildFilterSummary(filters) {
  const parts = []
  if (filters.statuses.length) parts.push(filters.statuses.join(', '))
  const datePart = describeDateFilter(filters)
  if (datePart) parts.push(datePart)
  return parts.length ? parts.join(' · ') : 'All responses'
}

function manualEmailPayload(filters) {
  return {
    statuses: filters.statuses,
    dateFrom: filters.dateFrom || undefined,
    dateTo: filters.dateTo || undefined,
    sinceLastExport: filters.sinceLastExport || undefined,
    allTime: isAllTimeDateFilter(filters) || undefined,
  }
}

function deliveryFiltersFromAuto(autoExport) {
  return {
    statuses: autoExport.statuses || [],
    dateFrom: autoExport.dateFrom || '',
    dateTo: autoExport.dateTo || '',
    sinceLastExport: null,
  }
}

const AUTO_DATE_PRESETS = DATE_PRESETS.filter(p => p.id !== 'since-export')

function ExportSectionCard({
  icon: Icon,
  title,
  description,
  action = null,
  children,
}) {
  return (
    <section className="rounded-2xl border border-ink-200 bg-white shadow-sm overflow-hidden">
      <div className="flex flex-wrap items-start gap-3 px-4 py-3.5 border-b border-ink-100 bg-gradient-to-r from-ink-50/90 to-white">
        <div className="w-9 h-9 rounded-xl bg-brand-600/10 text-brand-700 flex items-center justify-center shrink-0">
          <Icon size={17} strokeWidth={2.25} />
        </div>
        <div className="flex-1 min-w-[12rem]">
          <h3 className="text-sm font-bold text-ink-800">{title}</h3>
          {description ? (
            <p className="text-xs text-ink-500 mt-0.5 leading-relaxed max-w-prose">{description}</p>
          ) : null}
        </div>
        {action ? <div className="shrink-0 ml-auto">{action}</div> : null}
      </div>
      <div className="p-4 space-y-4">{children}</div>
    </section>
  )
}

// ─── Filters panel ─────────────────────────────────────────────────────────
function ExportStatusAndDateFilters({
  filters,
  setFilters,
  lastExport = null,
  datePresets = DATE_PRESETS,
  showActiveChips = false,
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

  const clearAll = () => setFilters({ ...EMPTY_EXPORT_FILTERS })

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

function AutoExportToggle({ enabled, onChange }) {
  return (
    <label className="inline-flex items-center gap-2 cursor-pointer select-none">
      <span className="text-xs font-semibold text-ink-600">{enabled ? 'On' : 'Off'}</span>
      <input
        type="checkbox"
        checked={Boolean(enabled)}
        onChange={e => onChange(e.target.checked)}
        className="sr-only"
      />
      <span
        className={`relative inline-flex h-6 w-10 items-center rounded-full transition-colors ${
          enabled ? 'bg-emerald-600' : 'bg-ink-200'
        }`}
        aria-hidden
      >
        <span
          className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
            enabled ? 'translate-x-5' : 'translate-x-1'
          }`}
        />
      </span>
    </label>
  )
}

function AutoExportRecipients({
  autoExport,
  members,
  membersLoading,
  creatorUserId,
  onRecipientsChange,
}) {
  const selected = useMemo(
    () => new Set(resolveAutoExportRecipientUserIds(autoExport, { creatorUserId })),
    [autoExport, creatorUserId],
  )

  const emailableMembers = useMemo(
    () => members.filter(userHasExportEmail),
    [members],
  )

  const setRecipientIds = (ids) => {
    onRecipientsChange(ids)
  }

  const toggleMember = (memberId, hasEmail) => {
    if (!hasEmail) return
    const next = new Set(resolveAutoExportRecipientUserIds(autoExport, { creatorUserId }))
    if (next.has(memberId)) next.delete(memberId)
    else next.add(memberId)
    setRecipientIds([...next])
  }

  const selectAllWithEmail = () => {
    setRecipientIds(emailableMembers.map(m => m.id))
  }

  const clearAll = () => {
    setRecipientIds([])
  }

  if (membersLoading) {
    return (
      <div className="pt-1">
        <InlineLoader label={EXPORT_COPY.autoExportRecipientsLoading} />
      </div>
    )
  }

  if (!members.length) {
    return (
      <p className="text-xs text-ink-500">No team members found in this organization.</p>
    )
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <button
          type="button"
          onClick={selectAllWithEmail}
          disabled={!emailableMembers.length}
          className="text-xs font-medium text-brand-600 hover:text-brand-800 disabled:text-ink-300"
        >
          Select all with email
        </button>
        <button
          type="button"
          onClick={clearAll}
          className="text-xs font-medium text-ink-500 hover:text-ink-700"
        >
          Clear
        </button>
      </div>
      <ul
        className="max-h-48 sm:max-h-56 overflow-y-auto overscroll-y-contain rounded-lg border border-ink-100 divide-y divide-ink-100 bg-white"
        role="group"
        aria-label="Email recipients"
      >
        {members.map((member) => {
          const hasEmail = userHasExportEmail(member)
          const checked = selected.has(member.id)
          const displayName = member.name || member.username || member.email || 'Team member'
          const inputId = `auto-export-recipient-${member.id}`
          return (
            <li key={member.id}>
              <label
                htmlFor={inputId}
                className={`flex items-center gap-3 px-3 py-2.5 cursor-pointer transition-colors ${
                  hasEmail ? 'hover:bg-ink-50/80' : 'opacity-60 cursor-not-allowed'
                }`}
              >
                <input
                  id={inputId}
                  type="checkbox"
                  className="h-4 w-4 rounded border-ink-300 text-emerald-600 focus:ring-brand-500 shrink-0"
                  checked={checked && hasEmail}
                  disabled={!hasEmail}
                  onChange={() => toggleMember(member.id, hasEmail)}
                />
                <UserAvatar user={member} size="xs" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-ink-800 truncate">{displayName}</span>
                  <span className="block text-[11px] text-ink-400 truncate">
                    {hasEmail ? member.email : EXPORT_COPY.autoExportNoEmail}
                    {member.role ? ` · ${roleLabel(member.role)}` : ''}
                  </span>
                </span>
              </label>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function AutomatedExportPanel({
  autoExport,
  onAutoExportChange,
  exportTimeZone,
  customAutoExport = false,
  members = [],
  membersLoading = false,
  creatorUserId = null,
}) {
  const [showAdvanced, setShowAdvanced] = useState(false)
  const preset = autoExport.preset || 'smart'
  const presetGuide = getAutoExportPresetGuide(preset, {
    quietMinutes: autoExport.quietMinutes,
    maxWaitMinutes: autoExport.maxWaitMinutes,
  })
  const enabled = Boolean(autoExport.enabled)
  const presetOptions = useMemo(
    () => AUTO_EXPORT_PRESET_OPTIONS.filter(opt => opt.id !== 'custom' || customAutoExport),
    [customAutoExport],
  )

  const applyPatch = (patch) => {
    onAutoExportChange(toStoredAutoExport(normalizeAutoExport({ ...autoExport, ...patch })))
  }

  const deliveryFilters = useMemo(
    () => deliveryFiltersFromAuto(autoExport),
    [autoExport],
  )

  const setDeliveryFilters = (updater) => {
    const base = deliveryFiltersFromAuto(autoExport)
    const next = typeof updater === 'function' ? updater(base) : { ...base, ...updater }
    applyPatch({
      statuses: next.statuses,
      dateFrom: next.dateFrom,
      dateTo: next.dateTo,
    })
  }

  const tzNote = exportTimeZone
    ? ` Times in emails use ${exportTimeZone}.`
    : ''

  const body = !enabled ? (
    <p className="text-xs text-ink-500 leading-relaxed">
      Turn on automatic export to email selected team members CSV download links when new
      responses arrive. By default, only the survey creator is notified.{tzNote}
    </p>
  ) : (
    <>
      <div>
        <p className="text-xs font-semibold text-ink-600 mb-2">Delivery schedule</p>
        <div className="flex flex-wrap gap-1.5">
          {presetOptions.map(({ id, label, hint }) => {
            const selected = preset === id
            return (
              <button
                key={id}
                type="button"
                onClick={() => applyPatch({ preset: id })}
                title={hint}
                className={`text-left text-xs font-semibold px-3 py-2 rounded-lg border transition-all ${
                  selected
                    ? 'border-emerald-600 bg-emerald-50/80 text-emerald-900 shadow-sm'
                    : 'border-ink-200 bg-white text-ink-600 hover:border-ink-300'
                }`}
              >
                <span className="block">{label}</span>
                <span className="block font-normal text-ink-400 text-[10px] mt-0.5">{hint}</span>
              </button>
            )
          })}
        </div>
        {!customAutoExport && (
          <p className="text-[11px] text-ink-500 mt-2 leading-relaxed">
            {EXPORT_COPY.customAutoExportUpsell}
          </p>
        )}
      </div>

      <p className="text-xs text-ink-600 leading-relaxed">
        <span className="font-semibold text-ink-700">Best for: </span>
        {presetGuide.bestFor}
      </p>

      {preset === 'custom' && customAutoExport && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
        className="text-xs font-medium text-brand-600 hover:text-brand-800"
      >
        {showAdvanced ? 'Hide details' : 'How automatic delivery works'}
      </button>
      {showAdvanced && (
        <ul className="text-xs text-ink-500 space-y-1.5 list-disc pl-4 rounded-lg border border-ink-100 bg-ink-50/50 px-3 py-2.5">
          {presetGuide.howItWorks.map(line => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}

      <div className="border-t border-ink-100 pt-4 space-y-3">
        <div>
          <p className="text-xs font-semibold text-ink-700">Email recipients</p>
          <p className="text-xs text-ink-500 mt-0.5 leading-relaxed">
            {EXPORT_COPY.autoExportRecipientsHint}
          </p>
        </div>
        <AutoExportRecipients
          autoExport={autoExport}
          members={members}
          membersLoading={membersLoading}
          creatorUserId={creatorUserId}
          onRecipientsChange={(recipientUserIds) => applyPatch({ recipientUserIds })}
        />
      </div>

      <div className="border-t border-ink-100 pt-4 space-y-3">
        <div>
          <p className="text-xs font-semibold text-ink-700">Which responses to include</p>
          <p className="text-xs text-ink-500 mt-0.5 leading-relaxed">
            Filters apply to each automated CSV. Only terminal responses start a delivery
            cycle (complete, terminated, DNC).
          </p>
        </div>
        <ExportStatusAndDateFilters
          filters={deliveryFilters}
          setFilters={setDeliveryFilters}
          datePresets={AUTO_DATE_PRESETS}
        />
      </div>
    </>
  )

  return (
    <ExportSectionCard
      icon={Mail}
      title="Automatic export"
      description={`Scheduled email delivery to selected team members.${tzNote}`}
      action={(
        <AutoExportToggle
          enabled={enabled}
          onChange={v => applyPatch({ enabled: v })}
        />
      )}
    >
      {body}
    </ExportSectionCard>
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
function ResponseTable({ responses, items, onDeleted, onDeleteResponse }) {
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
export function ExportManager({
  survey,
  items,
  creatorUserId = null,
  onClose,
  onSetSurveySetting,
}) {
  const surveyId = survey?.id
  const { toast } = useToast()

  const [filters, setFilters] = useState(() => ({ ...EMPTY_EXPORT_FILTERS }))
  const [tick, setTick] = useState(0)
  const [apiResponses, setApiResponses] = useState([])
  const [apiStats, setApiStats] = useState(null)
  const [apiLastExport, setApiLastExport] = useState(null)
  const [responsesLoading, setResponsesLoading] = useState(useApi)
  const [showHistory, setShowHistory] = useState(false)
  const [isExporting, setIsExporting] = useState(false)
  const [isEmailing, setIsEmailing] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)
  const [defaultedSinceExport, setDefaultedSinceExport] = useState(false)
  const [planEmailExport, setPlanEmailExport] = useState(false)
  const [planCustomAutoExport, setPlanCustomAutoExport] = useState(false)
  const [exportMembers, setExportMembers] = useState([])
  const [exportMembersLoading, setExportMembersLoading] = useState(useApi)
  const [panelCombinedExport, setPanelCombinedExport] = useState(false)
  const [includePanelData, setIncludePanelData] = useState(false)
  const [includePassThroughUrlParams, setIncludePassThroughUrlParams] = useState(false)
  const [panelOptions, setPanelOptions] = useState([])
  const [selectedPanelId, setSelectedPanelId] = useState('')
  const [panelsLoading, setPanelsLoading] = useState(false)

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
    setExportMembersLoading(true)
    fetchExportCapabilities()
      .then((data) => {
        setPlanEmailExport(Boolean(data?.emailExport))
        setPlanCustomAutoExport(Boolean(data?.customAutoExport))
        setExportMembers(Array.isArray(data?.members) ? data.members : [])
        setPanelCombinedExport(Boolean(data?.panelCombinedExport))
      })
      .catch(() => {
        setPlanEmailExport(false)
        setPlanCustomAutoExport(false)
        setExportMembers([])
        setPanelCombinedExport(false)
      })
      .finally(() => setExportMembersLoading(false))
  }, [])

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

  useEffect(() => {
    if (!useApi || !planEmailExport || planCustomAutoExport) return
    if ((autoExport.preset || 'smart') !== 'custom') return
    const stored = sanitizeAutoExportForEntitlements(autoExport, { allowCustom: false })
    handleAutoExportChange(stored)
  }, [useApi, planEmailExport, planCustomAutoExport, autoExport, handleAutoExportChange])

  const emailExportEnabled = useApi && planEmailExport
  const panelCombinedEnabled = useApi && panelCombinedExport
  const filterSummary = useMemo(() => buildFilterSummary(filters), [filters])

  const combinedExportBlocked = includePanelData && filtered.length > MAX_COMBINED_EXPORT_ROWS

  useEffect(() => {
    if (!panelCombinedEnabled || !includePanelData || !surveyId) return
    setPanelsLoading(true)
    fetchPanelExportPanels(surveyId)
      .then((data) => {
        const panels = Array.isArray(data?.panels) ? data.panels : []
        setPanelOptions(panels)
        setSelectedPanelId((prev) => (prev && panels.some((p) => p.id === prev) ? prev : panels[0]?.id || ''))
      })
      .catch(() => {
        setPanelOptions([])
        setSelectedPanelId('')
        toast({ message: 'Could not load panels for combined export.', type: 'error' })
      })
      .finally(() => setPanelsLoading(false))
  }, [panelCombinedEnabled, includePanelData, surveyId, toast])

  const handleExport = useCallback(async () => {
    if (!filtered.length) return
    if (includePanelData && panelCombinedEnabled) {
      if (combinedExportBlocked) {
        toast({ message: EXPORT_COPY.panelCombinedCap(MAX_COMBINED_EXPORT_ROWS), type: 'error' })
        return
      }
      if (!selectedPanelId) {
        toast({ message: EXPORT_COPY.panelCombinedNeedPanel, type: 'error' })
        return
      }
    }
    setIsExporting(true)
    try {
      const manualFilters = {
        statuses: filters.statuses,
        dateFrom: filters.dateFrom || null,
        dateTo: filters.dateTo || null,
        sinceLastExport: filters.sinceLastExport || null,
        filterDescription: filterSummary,
      }
      if (useApi && includePanelData && panelCombinedEnabled) {
        const responseIds = filtered.map((r) => r.id).filter(Boolean)
        const { blob, filename } = await downloadCombinedExportCsv(surveyId, {
          panelId: selectedPanelId,
          responseIds,
          includePassThrough: includePassThroughUrlParams,
          filters: {
            statuses: filters.statuses,
            dateFrom: filters.dateFrom || null,
            dateTo: filters.dateTo || null,
            sinceLastExport: filters.sinceLastExport || null,
          },
        })
        downloadCSV(blob, filename)
        const ts = new Date().toISOString()
        recordExport(surveyId, {
          id: newResponseId(),
          timestamp: ts,
          rowCount: filtered.length,
          filterDescription: `${filterSummary} · Panel combined`,
        })
        refresh()
        return
      }

      const csvOptions = { includePassThrough: includePassThroughUrlParams }
      const csv = useApi
        ? await generateCSVFromApiPages(
            items,
            survey,
            filters,
            (page) => fetchResponsesPage(surveyId, page, 200),
            csvOptions,
          )
        : generateCSV(items, filtered, survey, csvOptions)
      const ts  = new Date().toISOString()
      const filename = csvFilename(survey?.title, ts)
      downloadCSV(csv, filename)

      recordExport(surveyId, {
        id:                newResponseId(),
        timestamp:         ts,
        rowCount:          filtered.length,
        filterDescription: filterSummary,
      })
      if (useApi) {
        try {
          await recordExportApi(surveyId, {
            rowCount: filtered.length,
            filters: manualFilters,
          })
        } catch (err) {
          console.error('Failed to record export on server', err)
        }
      }
      refresh()
    } catch (err) {
      toast({ message: err.message || 'Export failed', type: 'error' })
    } finally {
      setIsExporting(false)
    }
  }, [
    filtered, items, survey, surveyId, filters, filterSummary, useApi,
    includePanelData, includePassThroughUrlParams, panelCombinedEnabled, combinedExportBlocked,
    selectedPanelId, toast,
  ])

  const emailExportAction = useMemo(
    () => describeEmailExportAction(filters),
    [filters],
  )

  const handleEmailExport = useCallback(async () => {
    if (!useApi || !surveyId) return
    setIsEmailing(true)
    try {
      const result = await emailSinceLastExport(surveyId, manualEmailPayload(filters))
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
      <div className="bg-white rounded-2xl w-full max-w-4xl max-h-[90vh] min-h-0 flex flex-col shadow-2xl overflow-hidden">

        {/* Header */}
        <div className="flex items-center gap-3 px-5 py-4 border-b border-ink-100 shrink-0">
          <div className="w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center">
            <Download size={16} className="text-white" />
          </div>
          <div className="flex-1">
            <h2 className="text-base font-bold text-ink-800">Export responses</h2>
            <p className="text-xs text-ink-500">
              {totalResponses} response{totalResponses !== 1 ? 's' : ''}
              {totalResponses > 0 && (
                <>
                  {' · '}
                  <span className="text-emerald-700">{counts.complete} complete</span>
                  {' · '}
                  <span className="text-rose-600">{counts.terminated} terminated</span>
                  {' · '}
                  <span className="text-amber-700">{counts.partial} partial</span>
                  {counts.dnc > 0 && (
                    <>
                      {' · '}
                      <span className="text-ink-600">{counts.dnc} DNC</span>
                    </>
                  )}
                </>
              )}
            </p>
          </div>
          <button onClick={onClose} className="p-2 text-ink-400 hover:text-ink-700 hover:bg-ink-100 rounded-lg transition-all">
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain bg-ink-50/40">
          <div className="px-5 py-4 space-y-4">
            <ExportSectionCard
              icon={Download}
              title="Manual export"
              description={emailExportEnabled
                ? 'Choose status and date range, preview below, then download or email a CSV link.'
                : 'Choose status and date range, preview below, then download your CSV.'}
            >
              <ExportStatusAndDateFilters
                filters={filters}
                setFilters={setFilters}
                lastExport={lastExport}
                showActiveChips
              />
              <label className="mt-4 flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={includePassThroughUrlParams}
                  onChange={(e) => setIncludePassThroughUrlParams(e.target.checked)}
                />
                <span className="text-xs text-ink-600">{EXPORT_COPY.includePassThroughUrlParams}</span>
              </label>
              {panelCombinedEnabled && (
                <div className="mt-4 space-y-3 rounded-xl border border-ink-100 bg-ink-50/60 px-3 py-3">
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      className="mt-0.5"
                      checked={includePanelData}
                      onChange={(e) => setIncludePanelData(e.target.checked)}
                    />
                    <span>
                      <span className="text-sm font-semibold text-ink-800">Include Panel data</span>
                      <p className="text-xs text-ink-500 mt-0.5">{EXPORT_COPY.panelCombinedIntro}</p>
                    </span>
                  </label>
                  {includePanelData && (
                    <>
                      <p className="text-xs text-amber-800 bg-amber-50 border border-amber-100 rounded-lg px-2.5 py-2">
                        {EXPORT_COPY.panelCombinedPersonalData}
                      </p>
                      <div>
                        <label className="text-xs font-semibold text-ink-600" htmlFor="combined-export-panel">
                          {EXPORT_COPY.panelCombinedSelectPanel}
                        </label>
                        {panelsLoading ? (
                          <p className="text-xs text-ink-400 mt-1">{EXPORT_COPY.panelCombinedLoadingPanels}</p>
                        ) : (
                          <select
                            id="combined-export-panel"
                            className="mt-1 w-full text-sm border border-ink-200 rounded-lg px-2.5 py-2 bg-white"
                            value={selectedPanelId}
                            onChange={(e) => setSelectedPanelId(e.target.value)}
                            disabled={!panelOptions.length}
                          >
                            {panelOptions.length === 0 ? (
                              <option value="">No panels available</option>
                            ) : (
                              panelOptions.map((p) => (
                                <option key={p.id} value={p.id}>{p.name}</option>
                              ))
                            )}
                          </select>
                        )}
                      </div>
                      {combinedExportBlocked && (
                        <p className="text-xs text-rose-700 font-medium">
                          {EXPORT_COPY.panelCombinedCap(MAX_COMBINED_EXPORT_ROWS)}
                        </p>
                      )}
                    </>
                  )}
                </div>
              )}
            </ExportSectionCard>

            {emailExportEnabled && (
              <AutomatedExportPanel
                autoExport={autoExport}
                onAutoExportChange={handleAutoExportChange}
                exportTimeZone={exportTimeZone || browserExportTimeZone()}
                customAutoExport={planCustomAutoExport}
                members={exportMembers}
                membersLoading={exportMembersLoading}
                creatorUserId={creatorUserId}
              />
            )}

            <section className="rounded-2xl border border-ink-200 bg-white shadow-sm overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-ink-100">
                <div className="flex items-center gap-2">
                  <BarChart3 size={16} className="text-ink-400 shrink-0" />
                  <div>
                    <h3 className="text-sm font-bold text-ink-800">Preview</h3>
                    <p className="text-xs text-ink-500">
                      {hasActiveFilters(filters)
                        ? `${filtered.length} of ${allResponses.length} responses match manual filters`
                        : `${allResponses.length} response${allResponses.length !== 1 ? 's' : ''} in this survey`
                      }
                    </p>
                  </div>
                </div>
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

              <div className="p-4 max-h-[min(22rem,40vh)] overflow-y-auto">
                {responsesLoading ? (
                  <div className="text-center py-12 text-ink-400 text-sm">Loading responses…</div>
                ) : allResponses.length === 0 ? (
                  <div className="text-center py-12 text-ink-300">
                    <Download size={32} className="mx-auto mb-2 text-ink-200" />
                    <p className="text-sm font-semibold text-ink-400">No responses yet</p>
                    <p className="text-xs mt-1 text-ink-400">Collect responses in preview or from a live link.</p>
                  </div>
                ) : (
                  <ResponseTable
                    responses={filtered}
                    items={items}
                    onDeleted={refresh}
                    onDeleteResponse={handleDeleteResponse}
                  />
                )}
              </div>
            </section>

            <div className="rounded-xl border border-ink-200/80 bg-white px-4 py-3">
              <button
                type="button"
                onClick={() => setShowHistory(h => !h)}
                className="flex w-full items-center gap-2 text-xs font-semibold text-ink-600 hover:text-ink-800 transition-colors"
              >
                <Clock size={12} />
                <span className="flex-1 text-left">Export history ({exportHistory.length})</span>
                {showHistory ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
              </button>
              {showHistory && (
                <div className="mt-3 pt-3 border-t border-ink-100">
                  <ExportHistory history={exportHistory} />
                </div>
              )}
            </div>
          </div>
        </div>

        <footer className="relative z-10 shrink-0 border-t border-ink-200 bg-white px-5 py-4 shadow-[0_-4px_24px_rgba(0,0,0,0.06)]">
          {emailExportEnabled ? (
            <p className="text-[10px] font-bold uppercase tracking-wider text-ink-400 mb-2">
              Manual export actions
            </p>
          ) : null}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 sm:max-w-[55%]">
              <p className={`text-sm font-semibold ${
                filtered.length > 0 ? 'text-ink-800' : 'text-ink-400'
              }`}>
                {filtered.length > 0
                  ? `${filtered.length} row${filtered.length !== 1 ? 's' : ''} ready`
                  : 'No rows match your filters'}
              </p>
              <p className="text-xs text-ink-500 mt-0.5 line-clamp-2 sm:truncate" title={filterSummary}>
                {filterSummary}
              </p>
            </div>
            <div className="flex w-full flex-col items-end gap-2 sm:w-auto sm:flex-row sm:items-center sm:justify-end">
              {emailExportEnabled && (
                <button
                  type="button"
                  onClick={handleEmailExport}
                  disabled={isEmailing || isExporting}
                  title={emailExportAction.hint}
                  className="flex w-full max-w-xs items-center justify-center gap-2 border border-ink-200 text-ink-700 hover:bg-ink-50 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-semibold px-4 py-2.5 rounded-xl transition-all sm:w-auto"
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
                disabled={
                  !filtered.length
                  || isExporting
                  || isEmailing
                  || (includePanelData && panelCombinedEnabled && combinedExportBlocked)
                }
                className="flex w-full max-w-xs items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold px-5 py-2.5 rounded-xl transition-all sm:w-auto"
              >
                {isExporting
                  ? <><Loader2 size={15} className="animate-spin" /> Generating…</>
                  : (
                    <>
                      <Download size={15} />
                      {includePanelData && panelCombinedEnabled
                        ? EXPORT_COPY.panelCombinedDownload
                        : 'Download CSV'}
                    </>
                  )
                }
              </button>
            </div>
          </div>
        </footer>
      </div>
    </div>
  )
}

export default ExportManager
