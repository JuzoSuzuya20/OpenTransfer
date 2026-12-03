// The edit window of a user (components/settings/users.vue). Its box "tour at the next sign-in" is
// sent only when the admin changed it: filled from the list loaded with the page, it may be out of
// date (the person saw the tour since), and sent as it was it would offer the tour again by itself.
export const userUpdate = (user, offeredAtOpening) => {
  if (user.offer_tour !== offeredAtOpening) return { ...user }
  const { offer_tour: untouched, ...rest } = user
  return rest
}
