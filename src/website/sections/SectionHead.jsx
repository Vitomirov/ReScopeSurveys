/** Shared section title block — keeps typography and spacing consistent. */
export function SectionHead({
  eyebrow,
  title,
  subtitle,
  align = 'start',
  className = '',
  titleId,
}) {
  const alignClass = align === 'center' ? ' section-head--center' : ''
  const classes = `section-head${alignClass}${className ? ` ${className}` : ''}`.trim()

  return (
    <div className={classes}>
      {eyebrow ? <div className="eyebrow">{eyebrow}</div> : null}
      <h2 id={titleId}>{title}</h2>
      {subtitle ? <p className="section-head__lede">{subtitle}</p> : null}
    </div>
  )
}