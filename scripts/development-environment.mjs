export function developmentEnvironment(mode, values = {}) {
  if (mode === 'demo') {
    return {
      VITE_DEMO_MODE: 'true',
      VITE_MEMBER_ACCOUNTS: 'true',
      VITE_SUPABASE_URL: '',
      VITE_SUPABASE_PUBLISHABLE_KEY: '',
      VITE_TURNSTILE_SITE_KEY: '',
      VITE_GEOAPIFY_API_KEY: '',
      VITE_PRIVACY_EMAIL: 'privacy@example.invalid',
      VITE_RETENTION_DAYS: '90',
    }
  }
  if (mode !== 'production') {
    throw new Error('Choose demo or production development mode.')
  }
  const url = new URL(values.VITE_SUPABASE_URL || '')
  if (
    url.protocol !== 'https:' ||
    ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
    !values.VITE_SUPABASE_PUBLISHABLE_KEY
  ) {
    throw new Error('Production preview requires a hosted HTTPS Supabase URL and public key.')
  }
  return { ...values, VITE_DEMO_MODE: 'false' }
}
