import { useState, useEffect, useCallback } from 'react'
import { Key, Plus, Trash2 } from 'lucide-react'
import {
  listIntegrationKeys,
  createIntegrationKey,
  revokeIntegrationKey,
} from '@/api/survey/import'
import { CopyButton, InlineLoader } from '@/components/ui'
import { planDisplayName } from '@shared/billing/planCatalog.js'

const AGENCY_KEYS_HINT = `Integration keys are available on ${planDisplayName('enterprise')} plans.`

export function IntegrationKeysPanel({ embedded = false }) {
  const [keys, setKeys] = useState([])
  const [allowed, setAllowed] = useState(true)
  const [blockedReason, setBlockedReason] = useState('')
  const [loading, setLoading] = useState(true)
  const [newKey, setNewKey] = useState(null)
  const [name, setName] = useState('Claude MCP')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = await listIntegrationKeys()
      const ok = data.allowed !== false
      setAllowed(ok)
      setBlockedReason(ok ? '' : (data.error || AGENCY_KEYS_HINT))
      setKeys(data.keys || [])
    } catch (err) {
      setAllowed(false)
      setBlockedReason(err.message || 'Could not load integration keys.')
      setKeys([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  async function handleCreate(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const data = await createIntegrationKey(name)
      setNewKey(data.apiKey)
      setName('Claude MCP')
      await load()
    } catch (err) {
      setError(err.message || 'Could not create key')
    } finally {
      setBusy(false)
    }
  }

  async function handleRevoke(id) {
    await revokeIntegrationKey(id)
    await load()
  }

  if (loading) return <InlineLoader label="Loading integration keys…" />

  if (!allowed) {
    return (
      <div className={embedded ? '' : 'p-6'}>
        {!embedded && <h2 className="text-lg font-bold text-ink-800 mb-2">Integration keys</h2>}
        <p className="text-sm text-ink-500">
          {blockedReason || AGENCY_KEYS_HINT}
        </p>
      </div>
    )
  }

  const mcpUrl = typeof window !== 'undefined'
    ? `${window.location.origin}/api/integrations/v1/mcp`
    : '/api/integrations/v1/mcp'
  const bearerValue = newKey ? `Bearer ${newKey}` : ''

  return (
    <div className={`space-y-4 ${embedded ? '' : 'p-6'}`}>
      {!embedded && (
        <h2 className="text-lg font-bold text-ink-800">Integration keys</h2>
      )}
      <p className="text-sm text-ink-500">
        Keys authenticate the Claude MCP connector. Store each key securely — it is shown only once.
      </p>

      <div className="rounded-xl border border-ink-200 bg-ink-50/60 p-3 text-sm space-y-3">
        <p className="font-medium text-ink-800">Connect Claude</p>
        <ol className="list-decimal list-inside space-y-2 text-ink-600 leading-relaxed">
          <li>
            In Claude (Web or Desktop), open <span className="font-medium text-ink-800">Plugins → Connectors</span>.
          </li>
          <li>
            Choose <span className="font-medium text-ink-800">Add custom connector</span>.
          </li>
          <li>
            Paste this as the MCP server URL:
            <div className="mt-1.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <code className="flex-1 text-xs break-all bg-white border border-ink-100 rounded px-1.5 py-0.5 font-mono min-w-0">{mcpUrl}</code>
              <CopyButton text={mcpUrl} label="Copy URL" />
            </div>
          </li>
          <li>
            Create a key below, then copy the <span className="font-medium text-ink-800">Bearer</span> value
            (shown once).
          </li>

          <li>
            Under Authentication, select <span className="font-medium text-ink-800">API Key</span>
            {' '}(do not use OAuth).
          </li>
          <li>
            Create a new API key with the <code className="text-xs font-mono">authorization</code> header value
            {' '}and the space before the key.
          </li>
          <li>Copy the API key and paste it in Claude's API key input.</li>
          <li>Sand as <code className="text-xs font-mono">authorization</code> header value.</li>
          <li>Save the connector, then enable it in a Claude chat. You can now use the connector in a Claude chat.</li>
        </ol>
      </div>

      {newKey && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm space-y-2">
          <p className="font-semibold text-amber-900">Copy this API key now</p>
          <p className="text-xs text-amber-800">
            Paste the full <code className="font-mono">API key …</code> string as the header value in Claude.
          </p>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-start gap-2">
            <code className="flex-1 break-all text-xs bg-white border border-amber-100 rounded p-2 font-mono min-w-0">{bearerValue}</code>
            <CopyButton text={bearerValue} label="Copy Bearer" />
          </div>
        </div>
      )}

      <form onSubmit={handleCreate} className="flex flex-wrap gap-2 items-end">
        <label className="flex-1 min-w-[12rem] text-sm">
          Label
          <input
            value={name}
            onChange={e => setName(e.target.value)}
            className="input-base mt-1 w-full py-2 text-sm"
          />
        </label>
        <button type="submit" disabled={busy} className="btn-primary h-10 px-4 inline-flex items-center gap-1.5">
          <Plus size={15} /> Create key
        </button>
      </form>
      {error && <p className="text-sm text-rose-600">{error}</p>}

      <div className="border border-ink-200 rounded-xl overflow-hidden">
        {keys.length === 0 ? (
          <p className="p-4 text-sm text-ink-400 flex items-center gap-2">
            <Key size={16} /> No active keys
          </p>
        ) : (
          <ul>
            {keys.map(k => (
              <li key={k.id} className="flex items-center justify-between gap-3 px-4 py-3 border-b border-ink-100 last:border-0 text-sm">
                <div>
                  <p className="font-medium text-ink-800">{k.name}</p>
                  <p className="text-xs text-ink-400 font-mono">{k.keyPrefix}…</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleRevoke(k.id)}
                  className="p-2 text-rose-600 hover:bg-rose-50 rounded-lg"
                  aria-label="Revoke key"
                >
                  <Trash2 size={16} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
