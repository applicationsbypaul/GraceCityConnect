# One registration per account

## Resulting behavior

Each verified member account can own one registration, either an individual or a household.
A signed-in member creating a new registration has it created and linked in one transaction.
If the account already owns one, the app directs the member to My household and Update all.
The database enforces the same rule, including simultaneous requests and manual owner inserts.
Retrying an unchanged successful request does not create another registration.

An individual can choose Add household members from My household to expand the existing record.
The submission ID and ownership stay the same, along with the primary person's details,
interests, emergency contact, and mailing address. Household-to-individual conversion is not offered.
As before, child rows are rebuilt on updates; permanent person IDs remain future event work.

Anonymous registration stays available. A repeated primary email is flagged as a possible duplicate
in the authorized administrator dashboard, including when search filters hide the other record.
Case and surrounding whitespace are ignored for these flags; aliases are not collapsed. Blank emails
are not flagged. These flags do not prove that records represent the same person or household.

Existing anonymous records are never linked or overwritten by email matching. They still require
the original receipt plus verified matching email, or the church's manual verification process.
An account with an existing registration cannot claim a second receipt. A signed-in request that
collides with a preexisting anonymous submission is rejected without changing or linking that record.

## Review existing ownership before hosted rollout

This branch includes `supabase/migrations/202612220001_single_registration.sql` and an updated
`submit-registration` function. The migration has been applied only to the disposable local stack.
The hosted database and function have not been changed by this implementation.

The migration stops and rolls back if an account already owns multiple registrations. It never
chooses which record to keep, deletes records, merges households, or removes owner links automatically.
The duplicate individual and household test registrations from manual testing may need review.

In the hosted project's SQL Editor, a trusted operator can inspect duplicate owner groups with:

```sql
select user_id, count(*) as linked_registrations,
  array_agg(submission_id order by linked_at) as submission_ids
from grace_private.registration_owners
group by user_id
having count(*) > 1;
```

For each group, verify which record is correct and whether any information needs preserving.
Use the church's approved review and backup process. For disposable test data, Paul can authorize
deleting the redundant test registration through the administrator dashboard. For real records,
resolve the information and authority first; do not treat this query as permission to delete data.
Removing an owner link alone leaves the registration visible to administrators but uneditable by
that member. No bulk cleanup SQL is supplied because the retained record must be chosen deliberately.

## Deployment order

After owner review and explicit deployment approval:

1. Apply the migration to the intended hosted project. It contains a transaction and an owner-duplicate
   preflight check. A failure leaves the existing data and rules unchanged.
2. Deploy the updated `submit-registration` Edge Function.
3. Deploy the matching frontend. The new signed-in creation path requires the new database function.
4. Verify existing members can edit, an individual can expand into a household, a second creation is
   rejected, anonymous intake still works, and duplicate-email flags appear only in admin views.

Do not roll out the new frontend or handler ahead of the database migration. Do not remove the unique
ownership constraint to force a second link. Account transfers remain a separately verified operation.

## Testing

Run `npm test`, `npm run build`, `npm run test:e2e:types`, `npm run test:e2e`, and
`npm run test:integration`. Before integration tests on a fresh local stack, apply all migrations
using the local Supabase CLI (`npx supabase migration up --local`) or local SQL Editor.
The integration runner does not apply migrations automatically.

Regression coverage includes signed-in creation and conversion in desktop and mobile browsers,
anonymous duplicate flags, verified user forwarding, concurrent creations, safe retries,
second-receipt denial, unique owner enforcement, anonymous request-ID collision protection,
unauthorized RPC denial, and the migration's legacy-duplicate preflight with transaction rollback.
