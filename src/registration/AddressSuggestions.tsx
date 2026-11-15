import { useEffect, useState } from 'react'
import type { Address } from '../../supabase/functions/_shared/model'
import { searchAddresses } from './geoapifyAddress'
import type { AddressSuggestion } from './geoapifyAddress'

const apiKey = import.meta.env.VITE_GEOAPIFY_API_KEY?.trim()
const minimumCharacters = 5

export function AddressSuggestions({ onSelect }: { onSelect: (address: Address) => void }) {
  const [open, setOpen] = useState(false)
  if (!apiKey) return null

  return open ? (
    <AddressSearch apiKey={apiKey} onSelect={onSelect} />
  ) : (
    <button className="outline compact" type="button" onClick={() => setOpen(true)}>
      Search for an address
    </button>
  )
}

function AddressSearch({
  apiKey,
  onSelect,
}: {
  apiKey: string
  onSelect: (address: Address) => void
}) {
  const [text, setText] = useState('')
  const [suggestions, setSuggestions] = useState<AddressSuggestion[]>([])
  const [status, setStatus] = useState('')
  const query = text.trim()

  useEffect(() => {
    if (query.length < minimumCharacters) return
    const request = new AbortController()
    const delay = window.setTimeout(async () => {
      setStatus('Searching…')
      try {
        const matches = await searchAddresses(query, apiKey, request.signal)
        if (request.signal.aborted) return
        setSuggestions(matches)
        setStatus(
          matches.length
            ? `${matches.length} address suggestions available.`
            : 'No matching street addresses. Try a house number and ZIP code or enter the address below.',
        )
      } catch {
        if (!request.signal.aborted) {
          setStatus('Address lookup is unavailable. Enter your address below.')
        }
      }
    }, 350)
    return () => {
      window.clearTimeout(delay)
      request.abort()
    }
  }, [apiKey, query])

  return (
    <div className="address-search">
      <label className="field">
        Search for a US street address
        <input
          type="search"
          value={text}
          autoComplete="off"
          placeholder="Start with the house number"
          onChange={(event) => {
            const next = event.target.value
            setText(next)
            if (next.trim() !== query) {
              setSuggestions([])
              setStatus('')
            }
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.preventDefault()
          }}
        />
      </label>
      <p className="hint">
        Geoapify processes what you type in this field. You can also enter your address below.
      </p>
      <p className="hint" role="status">
        {status}
      </p>
      {suggestions.length > 0 && (
        <ul className="address-results" aria-label="Address suggestions">
          {suggestions.map((suggestion) => (
            <li key={suggestion.id}>
              <button
                className="outline compact"
                type="button"
                onClick={() => {
                  onSelect(suggestion.address)
                  setText('')
                  setSuggestions([])
                  setStatus(
                    'Address filled. Check the fields below and add an apartment or suite if needed.',
                  )
                }}
              >
                {suggestion.label}
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="hint">
        Powered by <a href="https://www.geoapify.com/">Geoapify</a> ·{' '}
        <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>
      </p>
    </div>
  )
}
