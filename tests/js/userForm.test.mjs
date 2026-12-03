// The edit window of a user (components/settings/users.vue): its box "tour at the next sign-in"
// goes to the server only when the admin changed it. Filled from the list loaded with the page, the
// box may be out of date (the person saw the tour since): sent as it was, it would offer the tour
// again by itself.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { userUpdate } from '../../resources/js/lib/userForm.js'

const user = { id: 7, name: 'Camille', admin: false, offer_tour: true }

test('a box left as it opened is not sent', () => {
  const sent = userUpdate(user, true)
  assert.equal('offer_tour' in sent, false)
  assert.equal(sent.name, 'Camille')
})

test('a box the admin changed is sent', () => {
  assert.equal(userUpdate({ ...user, offer_tour: false }, true).offer_tour, false)
  assert.equal(userUpdate({ ...user, offer_tour: true }, false).offer_tour, true)
})

test('the user being edited is not changed', () => {
  const edited = { ...user }
  userUpdate(edited, true)
  assert.equal(edited.offer_tour, true)
})
