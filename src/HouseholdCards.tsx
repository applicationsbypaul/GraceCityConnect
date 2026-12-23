import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { nameOf } from '../supabase/functions/_shared/model'
import type { RecordEntry } from './storage'
import type { Person } from '../supabase/functions/_shared/model'
import { InterestChips } from './InterestChips'

export function HouseholdCards({
  row,
  disabled,
  onUpdateMember,
  onUpdateAll,
  onAddHouseholdMembers,
}: {
  row: RecordEntry
  disabled: boolean
  onUpdateMember: (index: number) => void
  onUpdateAll: () => void
  onAddHouseholdMembers: () => void
}) {
  const trackRef = useRef<HTMLUListElement>(null)
  const [paging, setPaging] = useState({ active: 0, count: 1 })
  const cardGap = 16 // Keep aligned with .household-carousel gap.
  const people = [row.registration.primary, ...row.registration.members]
  function measureCarousel() {
    const node = trackRef.current
    if (!node) {
      return
    }
    const { visibleCardCount } = getCarouselLayout(node, cardGap)
    const count = Math.max(1, Math.ceil(people.length / visibleCardCount))
    const maxScrollLeft = node.scrollWidth - node.clientWidth
    setPaging({
      count,
      active: maxScrollLeft > 4 ? Math.round((node.scrollLeft / maxScrollLeft) * (count - 1)) : 0,
    })
  }
  useEffect(() => {
    measureCarousel()
    const observer = new ResizeObserver(measureCarousel)
    if (trackRef.current) {
      observer.observe(trackRef.current)
    }
    return () => observer.disconnect()
  }, [people.length])
  function showPage(page: number) {
    const node = trackRef.current
    if (!node) {
      return
    }
    const { cardWidth, visibleCardCount } = getCarouselLayout(node, cardGap)
    node.scrollTo({
      left: Math.min(
        page * visibleCardCount * (cardWidth + cardGap),
        node.scrollWidth - node.clientWidth,
      ),
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    })
  }
  function move(direction: number) {
    showPage(Math.max(0, Math.min(paging.count - 1, paging.active + direction)))
  }
  function handleKeyDown(event: KeyboardEvent<HTMLUListElement>) {
    if (event.target !== event.currentTarget) {
      return
    }
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault()
      move(event.key === 'ArrowRight' ? 1 : -1)
    }
  }

  const title = row.registration.label || nameOf(row.registration.primary)
  return (
    <section className="household-section" aria-label={title}>
      <div className="household-heading">
        <div>
          <h2>{title}</h2>
          <p className="hint">
            {people.length} {people.length === 1 ? 'person' : 'people'} · Select a person to update
            their information.
          </p>
        </div>
        <button className="primary" disabled={disabled} onClick={onUpdateAll}>
          Update all
        </button>
      </div>
      {row.registration.type === 'individual' && (
        <button
          type="button"
          className="outline"
          disabled={disabled}
          onClick={onAddHouseholdMembers}
        >
          Add household members
        </button>
      )}
      <p className="carousel-hint hint">Swipe or use the arrows to browse your household.</p>
      <div className="carousel-shell">
        <button
          type="button"
          className="carousel-arrow"
          aria-label={'Previous members in ' + title}
          disabled={paging.active === 0}
          onClick={() => move(-1)}
        >
          <span aria-hidden="true">‹</span>
        </button>
        <ul
          ref={trackRef}
          className="household-carousel"
          onScroll={measureCarousel}
          tabIndex={0}
          aria-label={title + ' member cards'}
          onKeyDown={handleKeyDown}
        >
          {people.map((person, index) => (
            <PersonPreviewCard
              key={index}
              person={person}
              isPrimary={index === 0}
              disabled={disabled}
              onUpdate={() => onUpdateMember(index)}
            />
          ))}
        </ul>
        <button
          type="button"
          className="carousel-arrow"
          aria-label={'Next members in ' + title}
          disabled={paging.active >= paging.count - 1}
          onClick={() => move(1)}
        >
          <span aria-hidden="true">›</span>
        </button>
      </div>
      <div className="carousel-dots" role="group" aria-label={title + ' card pages'}>
        {Array.from({ length: paging.count }, (_, page) => (
          <button
            key={page}
            type="button"
            aria-label={'Show page ' + (page + 1) + ' of ' + paging.count}
            aria-current={page === paging.active ? 'true' : undefined}
            onClick={() => showPage(page)}
          >
            <span />
          </button>
        ))}
      </div>
    </section>
  )
}

type PersonPreviewCardProps = {
  person: Person
  isPrimary: boolean
  disabled: boolean
  onUpdate: () => void
}

function PersonPreviewCard({ person, isPrimary, disabled, onUpdate }: PersonPreviewCardProps) {
  return (
    <li className="person-preview">
      <div className="person-card-top">
        <div className="person-avatar" aria-hidden="true">
          {person.first.slice(0, 1)}
          {person.last.slice(0, 1)}
        </div>
      </div>
      <div className="person-card-body">
        <h3>{nameOf(person)}</h3>
        <span className="person-role">{isPrimary ? 'Primary contact' : person.relationship}</span>
        <p className="hint">{person.age === 'minor' ? 'Under 18' : 'Adult'}</p>
        <dl>
          <dt>Email</dt>
          <dd>
            {person.email || (person.age === 'minor' ? 'Via primary contact' : 'Not provided')}
          </dd>
          <dt>Phone</dt>
          <dd>
            {person.phone || (person.age === 'minor' ? 'Via primary contact' : 'Not provided')}
          </dd>
        </dl>
        <div className="person-interests">
          <strong>Ministry interests</strong>
          <InterestChips items={person.interests} />
        </div>
        <button
          type="button"
          className="outline"
          disabled={disabled}
          onClick={onUpdate}
          aria-label={'Update ' + nameOf(person)}
        >
          Update {person.first}
        </button>
      </div>
    </li>
  )
}

function getCarouselLayout(track: HTMLUListElement, gap: number) {
  const cardWidth =
    (track.firstElementChild as HTMLElement | null)?.offsetWidth ?? track.clientWidth
  const visibleCardCount = Math.max(1, Math.round((track.clientWidth + gap) / (cardWidth + gap)))
  return { cardWidth, visibleCardCount }
}
