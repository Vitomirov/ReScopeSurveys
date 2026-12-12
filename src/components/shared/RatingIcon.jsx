import { Heart, Star, ThumbsUp } from 'lucide-react'

export const RATING_ICON_TYPES = {
  star:  { Icon: Star,      label: 'Stars' },
  heart: { Icon: Heart,     label: 'Hearts' },
  thumb: { Icon: ThumbsUp,  label: 'Thumbs' },
}

/** Outline when unfilled; solid fill when filled (no glyph swap — avoids heart flicker). */
export function RatingIcon({ type = 'star', filled, size = 32, className = '' }) {
  const { Icon } = RATING_ICON_TYPES[type] || RATING_ICON_TYPES.star
  return (
    <Icon
      size={size}
      aria-hidden
      className={className}
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={1.75}
    />
  )
}