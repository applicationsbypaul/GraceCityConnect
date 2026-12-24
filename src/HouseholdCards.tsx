import { useRef, useState } from 'react'
import type { CSSProperties, KeyboardEvent, TouchEvent } from 'react'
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
  const [selectedIndex, setSelectedIndex] = useState(0)
  const touchStartRef = useRef<{ x: number; y: number } | null>(null)
  const people = [row.registration.primary, ...row.registration.members]
  const activeIndex = ((selectedIndex % people.length) + people.length) % people.length
  const hasMultiplePeople = people.length > 1
  const visibleDotCount = Math.min(people.length, 5)
  const firstDotIndex = Math.max(0, Math.min(activeIndex - 2, people.length - visibleDotCount))
  const visiblePeople = people.slice(firstDotIndex, firstDotIndex + visibleDotCount)

  function selectMember(index: number) {
    const forwardDistance = (index - activeIndex + people.length) % people.length
    const distance =
      forwardDistance > people.length / 2 ? forwardDistance - people.length : forwardDistance
    moveMember(distance)
  }

  function moveMember(direction: number) {
    setSelectedIndex((previous) => previous + direction)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLUListElement>) {
    if (event.target !== event.currentTarget) {
      return
    }
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault()
      moveMember(event.key === 'ArrowRight' ? 1 : -1)
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      const targetIndex = event.key === 'Home' ? 0 : people.length - 1
      setSelectedIndex((previous) => previous + targetIndex - activeIndex)
    }
  }

  function handleTouchStart(event: TouchEvent<HTMLUListElement>) {
    const touch = event.touches[0]
    touchStartRef.current = { x: touch.clientX, y: touch.clientY }
  }

  function handleTouchEnd(event: TouchEvent<HTMLUListElement>) {
    const start = touchStartRef.current
    touchStartRef.current = null
    const touch = event.changedTouches[0]
    if (!start || !touch || !hasMultiplePeople) {
      return
    }
    const horizontalDistance = touch.clientX - start.x
    const verticalDistance = touch.clientY - start.y
    if (
      Math.abs(horizontalDistance) > 50 &&
      Math.abs(horizontalDistance) > Math.abs(verticalDistance)
    ) {
      moveMember(horizontalDistance < 0 ? 1 : -1)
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
      <div className="household-deck" data-depth={Math.min(people.length, 3)}>
        <p className="deck-eyebrow">YOUR HOUSEHOLD</p>
        <div className="deck-stage">
          <ul
            className="household-carousel"
            tabIndex={hasMultiplePeople ? 0 : undefined}
            aria-label={title + ' member cards'}
            onKeyDown={handleKeyDown}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            onTouchCancel={() => {
              touchStartRef.current = null
            }}
          >
            {people.map((person, index) => (
              <PersonPreviewCard
                key={index}
                person={person}
                isPrimary={index === 0}
                isPair={people.length === 2}
                onSelect={() => selectMember(index)}
                position={getCardPosition(index, activeIndex, people.length)}
                orbitAngle={
                  people.length > 2
                    ? ((index - selectedIndex) * 360) / people.length
                    : index === activeIndex
                      ? 0
                      : 120
                }
                disabled={disabled}
                onUpdate={() => onUpdateMember(index)}
              />
            ))}
          </ul>
        </div>
        <div className="deck-navigation">
          {hasMultiplePeople && (
            <button
              type="button"
              className="deck-arrow"
              aria-label={'Previous members in ' + title}
              onClick={() => moveMember(-1)}
            >
              <span aria-hidden="true">←</span>
            </button>
          )}
          {hasMultiplePeople && (
            <div className="deck-dots" role="group" aria-label="Choose a household member">
              {visiblePeople.map((person, offset) => {
                const index = firstDotIndex + offset
                return (
                  <button
                    key={index}
                    type="button"
                    className="deck-dot"
                    aria-label={'Show ' + nameOf(person)}
                    aria-current={index === activeIndex ? 'true' : undefined}
                    onClick={() => selectMember(index)}
                  >
                    <span />
                  </button>
                )
              })}
            </div>
          )}
          <p
            className={people.length > 5 ? 'deck-position' : 'deck-position sr-only'}
            role="status"
            aria-live="polite"
            aria-atomic="true"
          >
            <strong>{activeIndex + 1}</strong>
            <span> / {people.length}</span>
            <span className="sr-only"> — {nameOf(people[activeIndex])}</span>
          </p>
          {hasMultiplePeople && (
            <button
              type="button"
              className="deck-arrow"
              aria-label={'Next members in ' + title}
              onClick={() => moveMember(1)}
            >
              <span aria-hidden="true">→</span>
            </button>
          )}
        </div>
        {hasMultiplePeople && (
          <p className="carousel-hint hint">Swipe or choose a dot to browse your household.</p>
        )}
      </div>
    </section>
  )
}

type PersonPreviewCardProps = {
  person: Person
  isPrimary: boolean
  isPair: boolean
  onSelect: () => void
  position: 'active' | 'previous' | 'next' | 'hidden'
  orbitAngle: number
  disabled: boolean
  onUpdate: () => void
}

function PersonPreviewCard({
  person,
  isPrimary,
  isPair,
  onSelect,
  position,
  orbitAngle,
  disabled,
  onUpdate,
}: PersonPreviewCardProps) {
  return (
    <li
      className="person-preview"
      data-position={position}
      style={{ '--orbit-angle': `${orbitAngle}deg` } as CSSProperties}
      aria-hidden={!isPair && position !== 'active' ? true : undefined}
      inert={!isPair && position !== 'active' ? true : undefined}
    >
      <div className="person-card-top">
        <span className="person-card-brand">
          GRACE CITY <span>CONNECT</span>
        </span>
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
          onClick={isPair && position !== 'active' ? onSelect : onUpdate}
          aria-label={(isPair && position !== 'active' ? 'Select ' : 'Update ') + nameOf(person)}
        >
          {isPair && position !== 'active' ? 'Select ' : 'Update '}
          {person.first}
        </button>
      </div>
    </li>
  )
}

function getCardPosition(index: number, activeIndex: number, count: number) {
  if (index === activeIndex) {
    return 'active'
  }
  if (index === (activeIndex + 1) % count) {
    return 'next'
  }
  if (count > 2 && index === (activeIndex - 1 + count) % count) {
    return 'previous'
  }
  return 'hidden'
}
