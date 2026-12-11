export function EntitlementCheckbox({
  label,
  checked,
  disabled = false,
  onChange,
  hint,
  mutedWhenDisabled = true,
}) {
  return (
    <div className="flex flex-col gap-1">
      <label className={`inline-flex items-center gap-2 text-sm ${
        !mutedWhenDisabled || !disabled ? 'text-ink-600' : 'text-ink-400'
      }`}>
        <input
          type="checkbox"
          className="rounded border-ink-300"
          checked={Boolean(checked)}
          disabled={disabled}
          onChange={(e) => onChange?.(e.target.checked)}
        />
        {label}
      </label>
      {hint && <p className="text-[11px] text-ink-400 pl-6">{hint}</p>}
    </div>
  )
}