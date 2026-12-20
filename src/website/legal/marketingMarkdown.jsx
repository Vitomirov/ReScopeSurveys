import { Fragment, useMemo } from 'react'
function headingSlug(text) {
  return text
    .trim()
    .toLowerCase()
    .replace(/&/g, '')
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
}

const INLINE_RE = /(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g

function parseInline(text) {
  const parts = String(text).split(INLINE_RE).filter(Boolean)
  return parts.map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={index}>{part.slice(2, -2)}</strong>
    }
    const linkMatch = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/)
    if (linkMatch) {
      const [, label, href] = linkMatch
      const isExternal = /^https?:/i.test(href) || href.startsWith('mailto:')
      return (
        <a
          key={index}
          href={href}
          rel={isExternal ? 'noopener noreferrer' : undefined}
          target={isExternal ? '_blank' : undefined}
        >
          {label}
        </a>
      )
    }
    return <Fragment key={index}>{part}</Fragment>
  })
}

function parseTableRow(line) {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map(cell => cell.trim())
}

function isEmptyTableRow(row) {
  return row.every(cell => !cell)
}

const BOLD_ONLY_PARA = /^\*\*([^*]+)\*\*$/

function sectionTitleVariant(text) {
  const match = String(text).trim().match(BOLD_ONLY_PARA)
  if (!match) return null
  const inner = match[1]
  if (/^\d+\.\d+/.test(inner)) return 'subsection'
  if (/^\d+\.\s/.test(inner)) return 'section'
  return 'callout'
}

function isTableSeparator(line) {
  return /^\|?[\s:-]+\|[\s|:-]+\|?$/.test(line.trim())
}

function parseBlocks(source) {
  const lines = source.replace(/\r\n/g, '\n').split('\n')
  const blocks = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i]
    if (!line.trim()) {
      i += 1
      continue
    }

    const heading = line.match(/^(#{1,4})\s+(.+)$/)
    if (heading) {
      blocks.push({ type: 'heading', level: heading[1].length, text: heading[2] })
      i += 1
      continue
    }

    if (line.trim() === '---') {
      blocks.push({ type: 'hr' })
      i += 1
      continue
    }

    if (line.startsWith('|')) {
      const rows = []
      while (i < lines.length && lines[i].startsWith('|')) {
        if (!isTableSeparator(lines[i])) {
          const row = parseTableRow(lines[i])
          if (!isEmptyTableRow(row)) rows.push(row)
        }
        i += 1
      }
      if (rows.length) blocks.push({ type: 'table', rows })
      continue
    }

    if (line.startsWith('> ')) {
      const quoteLines = []
      while (i < lines.length && lines[i].startsWith('> ')) {
        quoteLines.push(lines[i].slice(2))
        i += 1
      }
      blocks.push({ type: 'blockquote', lines: quoteLines })
      continue
    }

    if (line.startsWith('- ')) {
      const items = []
      while (i < lines.length && lines[i].startsWith('- ')) {
        items.push(lines[i].slice(2))
        i += 1
      }
      blocks.push({ type: 'ul', items })
      continue
    }

    if (/^\d+\.\s/.test(line)) {
      const items = []
      while (i < lines.length && /^\d+\.\s/.test(lines[i])) {
        items.push(lines[i].replace(/^\d+\.\s/, ''))
        i += 1
      }
      blocks.push({ type: 'ol', items })
      continue
    }

    const paraLines = []
    while (i < lines.length && lines[i].trim() && !lines[i].startsWith('#')
      && !lines[i].startsWith('|') && !lines[i].startsWith('> ')
      && !lines[i].startsWith('- ') && !/^\d+\.\s/.test(lines[i])
      && lines[i].trim() !== '---') {
      paraLines.push(lines[i])
      i += 1
    }
    if (paraLines.length) {
      const text = paraLines.join(' ')
      blocks.push({ type: 'p', text, sectionVariant: sectionTitleVariant(text) })
    }
  }

  return blocks
}

function renderBlock(block, index) {
  switch (block.type) {
    case 'heading': {
      const Tag = `h${block.level}`
      const id = headingSlug(block.text)
      return (
        <Tag key={index} id={id} className={block.level === 1 ? 'mkt-legal__title' : undefined}>
          {parseInline(block.text)}
        </Tag>
      )
    }
    case 'hr':
      return <hr key={index} className="mkt-legal__hr" />
    case 'table':
      return (
        <div key={index} className="mkt-legal__table-wrap">
          <table className="mkt-legal__table">
            <tbody>
              {block.rows.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {row.map((cell, cellIndex) => (
                    <td key={cellIndex}>{parseInline(cell)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )
    case 'blockquote': {
      const isDisclaimer = block.lines.some(line => /disclaimer/i.test(line))
      return (
        <blockquote
          key={index}
          className={isDisclaimer ? 'mkt-legal__quote mkt-legal__disclaimer' : 'mkt-legal__quote'}
        >
          {block.lines.map((line, lineIndex) => (
            <p key={lineIndex}>{parseInline(line)}</p>
          ))}
        </blockquote>
      )
    }
    case 'ul':
      return (
        <ul key={index}>
          {block.items.map((item, itemIndex) => (
            <li key={itemIndex}>{parseInline(item)}</li>
          ))}
        </ul>
      )
    case 'ol':
      return (
        <ol key={index}>
          {block.items.map((item, itemIndex) => (
            <li key={itemIndex}>{parseInline(item)}</li>
          ))}
        </ol>
      )
    case 'p': {
      const sectionClass = block.sectionVariant === 'section'
        ? 'mkt-legal__section-title'
        : block.sectionVariant === 'subsection'
          ? 'mkt-legal__section-title mkt-legal__section-title--sub'
          : block.sectionVariant === 'callout'
            ? 'mkt-legal__section-title mkt-legal__section-title--minor'
            : undefined
      return (
        <p key={index} className={sectionClass}>
          {parseInline(block.text)}
        </p>
      )
    }
    default:
      return null
  }
}

/** Subset markdown renderer for marketing legal pages (headings, tables, lists, links). */
export function MarketingMarkdown({ source }) {
  const blocks = useMemo(() => parseBlocks(source), [source])
  return <div className="mkt-legal__markdown">{blocks.map(renderBlock)}</div>
}