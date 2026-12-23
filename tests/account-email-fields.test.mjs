import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import ts from 'typescript'

let source = await readFile(new URL('../src/registration/fields.tsx', import.meta.url), 'utf8')
source = source.replace(
  '../../supabase/functions/_shared/model',
  new URL('../supabase/functions/_shared/model.ts', import.meta.url).href,
)
const compiled = ts
  .transpileModule(source, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      jsx: ts.JsxEmit.ReactJSX,
    },
  })
  .outputText.replace(
    '"react/jsx-runtime"',
    JSON.stringify(import.meta.resolve('react/jsx-runtime')),
  )
const { PersonFields, formatPhoneNumber, sanitizePhoneInput } = await import(
  'data:text/javascript;base64,' + Buffer.from(compiled).toString('base64')
)

test('phone entry removes letters and keeps phone punctuation', () => {
  assert.equal(sanitizePhoneInput('abc(563) 555-0100xyz'), '(563) 555-0100')
  assert.equal(sanitizePhoneInput('+1 563 555 0100 ext 22'), '+1 563 555 0100  22')
})

test('completed US phone numbers use parentheses and a dash', () => {
  assert.equal(formatPhoneNumber('5635550100'), '(563) 555-0100')
  assert.equal(formatPhoneNumber('15635550100'), '+1 (563) 555-0100')
  assert.equal(formatPhoneNumber('(563) 555-0100'), '(563) 555-0100')
})

test('formatting preserves empty, incomplete, invalid, and international numbers', () => {
  for (const value of ['', '56355', '+44 20 7946 0958', '+1234567890', '5635550100abc']) {
    assert.equal(formatPhoneNumber(value), value)
  }
})

function emailInput(primary, accountEmail) {
  const markup = renderToStaticMarkup(
    createElement(PersonFields, {
      person: {
        first: 'Casey',
        last: 'Example',
        age: 'adult',
        email: 'other@example.invalid',
        phone: '',
        relationship: 'Other',
        preference: '',
        interests: [],
      },
      set: () => {},
      primary,
      accountEmail,
    }),
  )
  return markup.match(/<input[^>]*type="email"[^>]*>/)[0]
}

test('signed-in primary contact displays the verified email and cannot edit it', () => {
  const input = emailInput(true, 'verified@example.invalid')
  assert.match(input, /value="verified@example.invalid"/)
  assert.match(input, /readonly/i)
})

test('other adult emails remain editable even when an account email is available', () => {
  const input = emailInput(false, 'verified@example.invalid')
  assert.match(input, /value="other@example.invalid"/)
  assert.doesNotMatch(input, /readonly/i)
})

test('anonymous primary contacts can still enter their own email', () => {
  assert.doesNotMatch(emailInput(true), /readonly/i)
})
