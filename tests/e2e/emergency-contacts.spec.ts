import { test, expect } from './fixtures'
import {
  createLinkedHousehold,
  enterEmergencyContact,
  enterPersonDetails,
  nextStep,
  openHouseholdEmergencyContacts,
} from './helpers'

test('sharing an existing emergency contact prefills it without losing individual entries', async ({
  page,
}) => {
  await createLinkedHousehold(page)
  await openHouseholdEmergencyContacts(page)
  const shareContact = page.getByLabel('Use the same emergency contact for everyone')
  const primaryContact = page.getByRole('group', { name: 'Casey Example', exact: true })
  const adultContact = page.getByRole('group', { name: 'Morgan Example', exact: true })
  await expect(primaryContact.getByLabel('Name', { exact: true })).toHaveValue('Sam Example')
  await enterEmergencyContact(adultContact, 'Alex Example', '5635550101')
  await shareContact.check()
  const sharedContact = page.getByRole('group', { name: 'Everyone in your household' })
  await expect(sharedContact.getByLabel('Name', { exact: true })).toHaveValue('Sam Example')
  await expect(sharedContact.getByLabel('Phone', { exact: true })).toHaveValue('(563) 555-0100')
  await sharedContact.getByLabel('Name', { exact: true }).fill('Shared Contact Draft')
  await shareContact.uncheck()
  await expect(adultContact.getByLabel('Name', { exact: true })).toHaveValue('Alex Example')
  await expect(primaryContact.getByLabel('Name', { exact: true })).toHaveValue('Sam Example')
  await shareContact.check()
  await expect(sharedContact.getByLabel('Name', { exact: true })).toHaveValue(
    'Shared Contact Draft',
  )
})

test('a new household keeps the shared contact when switching to individual contacts', async ({
  page,
}) => {
  await page.goto('/#household')
  await enterPersonDetails(page, 'Casey', 'Example')
  await page.getByLabel('Email', { exact: true }).fill('casey@example.invalid')
  await nextStep(page)
  await nextStep(page)
  await nextStep(page)
  await enterEmergencyContact(
    page.getByRole('group', { name: 'Everyone in your household' }),
    'Sam Example',
  )
  await page.getByLabel('Use the same emergency contact for everyone').uncheck()
  await expect(
    page
      .getByRole('group', { name: 'Casey Example', exact: true })
      .getByLabel('Name', { exact: true }),
  ).toHaveValue('Sam Example')
})
