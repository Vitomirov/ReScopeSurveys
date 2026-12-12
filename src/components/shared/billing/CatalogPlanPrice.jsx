/** Renders `planPriceDisplay()` objects — shared by signup and dashboard billing. */

const VARIANT_CLASSES = {
  signupLg: {
    label: 'text-2xl font-semibold text-white',
    amount: 'text-4xl font-bold tracking-tight text-white tabular-nums',
    suffix: 'text-lg font-medium text-brand-100/90',
  },
  signupMd: {
    label: 'text-sm font-semibold text-brand-800',
    amount: 'text-lg font-bold text-brand-800 tabular-nums',
    suffix: 'text-sm font-medium text-brand-700/80',
  },
  billing: {
    label: 'text-sm font-semibold text-ink-700',
    amount: 'text-sm font-semibold text-brand-700 tabular-nums',
    suffix: 'text-sm font-medium text-brand-700/80',
  },
  billingLg: {
    label: 'text-base font-semibold text-ink-700',
    amount: 'text-lg font-bold text-brand-700 tabular-nums',
    suffix: 'text-sm font-medium text-brand-700/80',
  },
}

export function formatCatalogPriceLine(price) {
  if (!price) return '—'
  if (price.type === 'label') return price.label
  if (price.type === 'price' && price.amount === 'Free') return 'Free'
  return `${price.amount}${price.suffix ? ` ${price.suffix}` : ''}`
}

export function CatalogPlanPrice({ price, variant = 'billing' }) {
  const styles = VARIANT_CLASSES[variant] ?? VARIANT_CLASSES.billing
  if (!price) return null
  if (price.type === 'label') {
    return <p className={styles.label}>{price.label}</p>
  }
  return (
    <p className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0">
      <span className={styles.amount}>{price.amount}</span>
      {price.suffix ? <span className={styles.suffix}>{price.suffix}</span> : null}
    </p>
  )
}