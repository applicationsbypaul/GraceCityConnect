import type { Address } from '../../supabase/functions/_shared/model'

type GeoapifyResult = {
  place_id: string
  formatted: string
  housenumber?: string
  street?: string
  city?: string
  town?: string
  village?: string
  state_code?: string
  state?: string
  postcode?: string
}

export type AddressSuggestion = { id: string; label: string; address: Address }

export async function searchAddresses(text: string, apiKey: string, signal: AbortSignal) {
  const query = new URLSearchParams({
    text,
    apiKey,
    filter: 'countrycode:us',
    limit: '6',
    format: 'json',
  })
  const response = await fetch('https://api.geoapify.com/v1/geocode/autocomplete?' + query, {
    signal,
    credentials: 'omit',
  })
  if (!response.ok) {
    throw new Error('Address search failed')
  }
  const data = (await response.json()) as { results: GeoapifyResult[] }
  return data.results
    .filter((result) => result.housenumber && result.street && result.place_id && result.formatted)
    .map(
      (result): AddressSuggestion => ({
        id: result.place_id,
        label: result.formatted,
        address: {
          line1: result.housenumber + ' ' + result.street,
          line2: '',
          city: result.city || result.town || result.village || '',
          state: result.state_code || result.state || '',
          zip: result.postcode || '',
        },
      }),
    )
}
