import { privacyEmail, retentionDays } from './storage'

export function PrivacyNotice({ inline = false }: { inline?: boolean }) {
  return (
    <section className={inline ? 'privacy-block' : 'panel'}>
      <h2>Privacy notice</h2>
      <p>
        Grace City Church uses this information to maintain church contact records and understand
        optional ministry interests. Emergency contact details help us reach someone you designate
        if an emergency happens at church. Please share their details with their permission. Only
        approved church administrators can access submissions.
      </p>
      <p>
        {retentionDays
          ? `Records are kept for up to ${retentionDays} days.`
          : 'Ask the church office about record retention.'}{' '}
        For corrections or removal,{' '}
        {privacyEmail ? (
          <a href={'mailto:' + privacyEmail}>email the church office</a>
        ) : (
          'contact the Grace City Church office'
        )}
        .
      </p>
    </section>
  )
}
