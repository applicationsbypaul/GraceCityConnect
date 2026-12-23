import { randomUUID } from 'node:crypto'
import pg from 'pg'
import { createClient } from '@supabase/supabase-js'
import { loadLocalConfiguration } from './configuration.mjs'

export async function createLocalTestAccounts() {
  const configuration = await loadLocalConfiguration()
  const database = new pg.Client({ connectionString: configuration.databaseUrl })
  await database.connect()
  const administrator = createClient(configuration.apiUrl, configuration.serverKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const emails = []
  return {
    configuration,
    database,
    newEmail() {
      const email = `integration.${randomUUID()}@example.invalid`
      emails.push(email)
      return email
    },
    async createAdministrator() {
      const email = `integration.${randomUUID()}@example.invalid`
      const password = randomUUID() + randomUUID()
      emails.push(email)
      const { data, error } = await administrator.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      })
      if (error || !data.user) {
        throw new Error('Could not create local test administrator.')
      }
      await database.query('insert into grace_private.admin_users(user_id) values($1)', [
        data.user.id,
      ])
      return { email, password, id: data.user.id }
    },
    async dispose() {
      try {
        for (const email of emails) {
          await database.query(
            'delete from public.submissions where id in (select submission_id from public.members where position=0 and email=$1)',
            [email],
          )
          const { rows } = await database.query('select id from auth.users where email=$1', [email])
          for (const { id } of rows) {
            const { error } = await administrator.auth.admin.deleteUser(id)
            if (error) {
              throw new Error('Could not remove a local test Auth account.')
            }
          }
          const listing = await (await fetch('http://127.0.0.1:54324/api/v1/messages')).json()
          for (const message of listing.messages.filter((message) =>
            message.To.some((recipient) => recipient.Address === email),
          )) {
            if (typeof message.ID !== 'string' || !message.ID) {
              throw new Error('Refusing email cleanup without a specific test message ID.')
            }
            const removed = await fetch('http://127.0.0.1:54324/api/v1/messages', {
              method: 'DELETE',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ IDs: [message.ID] }),
            })
            if (!removed.ok) {
              throw new Error('Could not remove a local test email.')
            }
          }
        }
      } finally {
        await database.end()
      }
    },
  }
}

export async function findLocalSignInEmail(email) {
  const listing = await (await fetch('http://127.0.0.1:54324/api/v1/messages')).json()
  const message = listing.messages.find((message) =>
    message.To.some((recipient) => recipient.Address === email),
  )
  if (!message) {
    return undefined
  }
  return (await fetch('http://127.0.0.1:54324/api/v1/message/' + message.ID)).json()
}
