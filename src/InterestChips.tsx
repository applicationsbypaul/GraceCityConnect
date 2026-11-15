import { categoryName } from '../supabase/functions/_shared/model'
import type { Interest } from '../supabase/functions/_shared/model'

export function InterestChips({ items }: { items: Interest[] }) {
  return items.length ? (
    <span className="chips">
      {items.map((i) => (
        <span key={i.slug}>
          {categoryName(i.slug)}
          {i.text && ' · ' + i.text}
        </span>
      ))}
    </span>
  ) : (
    <span className="hint">None selected</span>
  )
}
