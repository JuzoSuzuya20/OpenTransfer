# Changelog

Every notable change to OpenTransfer. Versions follow [Semantic Versioning](https://semver.org/):
a major version for a change that needs action on an existing instance (data, configuration), a minor
version for a large update, a patch version for fixes. Each version is a `vX.Y.Z` tag, and the image is
published as `ghcr.io/juzosuzuya20/opentransfer:X.Y.Z` and `:X.Y`; `:latest` follows `main`.

## [1.6.6] — unreleased

### Security

- twig/twig 3.32.1, against 4 advisories, one high: ways out of the sandbox of Twig. The email
  templates an admin edits are rendered in that sandbox, which keeps them from running code on the
  server; the bypasses reopened that door to an admin account
- phpseclib/phpseclib 3.0.60, against 14 advisories (one critical, about certificates fetched
  through AIA, and 4 high). OpenTransfer only uses it to check the RSA keys of OpenID Connect,
  which come from the identity provider an admin configured: the oversized keys and the deeply
  nested ASN.1 that exhaust the server would have to come from there. The others are in X.509
  chains, SSH and SFTP, which it does not use
- spomky-labs/pki-framework 1.7.0 (a name constraint of the certificates of a passkey
  attestation not counted), with web-auth/webauthn-lib 5.4.2; nesbot/carbon 3.17.0 and
  league/commonmark 2.11.5 (CPU time on crafted input, in parts OpenTransfer does not call)
- The image, built again, carries glib 2.88.4-r1 (1 critical vulnerability, in the parsing of
  D-Bus introspection XML; pulled in by harfbuzz). Trivy: 1 critical on the 1.6.5 image, 0 on
  this one
- The other dependencies at their latest fixes within their current versions (Laravel 13.49.0,
  Guzzle 7.19.2…); laravel/socialite stays on 5.30, as 5.33 needs phpseclib 4 and the OpenID
  Connect library still needs 3. composer audit and npm audit: 0

## [1.6.5] — 2026-12-19

### Security

- Symfony 8.2.2 (was 8.2.1), against 34 advisories published this week. Those that can reach
  OpenTransfer: the serializer the passkeys read their requests with (memory and CPU exhausted by a
  crafted payload, where passkeys are on); mime and mailer, which write the emails of a share
  (memory or seconds spent on a crafted header or name, a message line read as an SMTP command, an
  address with angle brackets sent to another domain); the files of a multipart request, which
  could point to a file of the server (the forms that take one, backgrounds and logo, are for
  admins); the client address read from trusted forwarded headers sent on several lines. The
  others are in parts Laravel does not use (HttpCache, UriSigner, the Symfony session handlers and
  access_control)
- guzzlehttp/guzzle 7.19.1: a request header used as the proxy of outgoing requests on CLI
  application servers; OpenTransfer runs PHP-FPM, which it did not reach
- tusd is now built from the source of its 2.10.4 release with the latest Go 1.27 and
  golang.org/x/net 0.65.0: the published binary came with Go 1.27.4 and x/net 0.62.0, which have 8
  high vulnerabilities in the parsing of Content-Type and Content-Disposition headers and of host
  names, on the endpoint that receives the uploads. The clone is checked against the commit of the
  tag, as the archive was against its digest
- The image, built again, carries busybox 1.37.0-r35 and sqlite-libs 3.54.1-r1 (7 high
  vulnerabilities in the image of 1.6.4)
- The other dependencies at their latest fixes within their current versions (Laravel 13.48.0,
  Vue 3.5.48…); composer audit and npm audit: 0

## [1.6.4] — 2026-12-14

### Security

- laravel/framework 13.46.0 (was 13.45.0), against 6 advisories. The one that reached OpenTransfer:
  memory exhausted while formatting validation messages through placeholders in the keys of an
  array, which the recipients of a share are validated as. The 3 about X-Forwarded-Prefix did not
  apply (the instance only trusts X-Forwarded-For from its proxies), nor the operator injection
  in whereRelation(), wherePivot() and whereNot(), nor the redirect of enforceSameOrigin(), which
  it does not call
- phpseclib/phpseclib 3.0.59, lcobucci/jwt 5.7.0 and guzzlehttp/guzzle 7.18.0, against 5 more
  advisories (one high in phpseclib, on ChaCha20-Poly1305). None reached OpenTransfer: phpseclib
  only checks the RSA keys of OpenID Connect, and the session tokens are signed with HS256, not ECDSA
- The other PHP and JavaScript dependencies at their latest fixes within their current versions
  (Symfony 8.2.1, Sanctum 4.5.0, Vue 3.5.47, Sass 1.109.0…); composer audit and npm audit: 0
- The image, built again, carries sqlite-libs 3.54.1 (3 high vulnerabilities in 3.53.4; SQLite is
  the default database of an instance) and dbus-libs 1.16.6 (1 high vulnerability, pulled in by
  libpulse). Trivy: 4 high on the 1.6.3 image, 0 on this one

## [1.6.3] — 2026-12-07

### Security

- The passkeys: web-auth/webauthn-lib 5.3.18, spomky-labs/cbor-php 3.5.0 and
  spomky-labs/pki-framework 1.6.4, against 14 advisories published on 2026-12-04 and 05 (an
  attestation chain whose validation an x5c sent as a CBOR map bypassed, memory and CPU exhausted by
  a few kilobytes, certificate checks evaded). They only matter where passkeys are on
- tusd 2.10.4 (was 2.10.1): the path traversal through upload IDs in its filestore (GHSA-4jc4-7xx3-gfcv,
  fixed in 2.10.3) and 8 high vulnerabilities of its Go dependencies and standard library
- The image upgrades the packages of its base before adding its own: busybox and openssl (libssl3,
  libcrypto3) had fixes for 3 high vulnerabilities in the Alpine repositories that alpine:3.24 did not
  carry yet
- The CI now refuses an image with a high vulnerability that has a fix, not only a critical one: these
  went through in 1.6.2

### Fixed

- The page a recipient meets while the archive of a share is prepared, and the one when it could not
  be, wear the brand of the application: its logo in the main colour of the instance (or the logo an
  admin uploaded) and its name as typed, instead of an arrow drawn for them and the name in capitals;
  they also take the main colour and the light or dark choice of the browser
- Once the archive is ready its download starts, and the page now says so ("Download started", with
  "Download again") instead of turning on: the archive comes as a download, which left the page as it
  was. Without JavaScript, the page still reloads by itself

## [1.6.2] — 2026-12-05

### Fixed

- Administration > Users > Edit: the box of the guided tour no longer goes away when "Admin" is
  ticked. It now works for an admin too: ticked, the tour opens at their next sign-in. The admins
  already there start as having seen it (a migration), so nothing changes for them until their box
  is ticked; an admin account created from now on is offered the tour once, as a member is
- Saving the edit window of a user no longer offers the tour again by itself: its box goes to the
  server only when it was changed (filled from the list loaded with the page, it could be out of
  date when the person saw the tour since)
- The box reads "Tour at the next sign-in", without a description under it

## [1.6.1] — 2026-12-03

### Added

- Administration > Users > Edit: "Offer the guided tour at the next sign-in". Ticked while the
  member has not seen the tour; ticked again, the tour opens at their next sign-in as at the first
  one; unticked, it does not. It unticks itself once the tour is finished or skipped. Not shown for
  an admin, to whom the tour never opens by itself

### Changed

- The edit window of a user no longer explains the Admin box under it

## [1.6.0] — 2026-12-03

### Added

- A guided tour for members. On their first sign-in (accounts that already exist included), the
  application offers a few minutes over its real pages, one element at a time: where to drop the
  files, how long the link works, a limit of downloads, a password, who receives it by e-mail, how to
  create the link; how to request files from someone without an account, the requests waiting and the
  files received; how to sort and manage every share; the quick send, the search and the account
  menu of the header. It is skipped in one click (or Escape), never comes back by itself, and
  starts again from My profile. Its file requests step leaves when file requests are off; admins are
  not offered it but may start it from their profile; the guests of a file request never see it.
  The server keeps when it was seen (`users.tour_seen_at`, a new column filled by a migration)
- A notification may carry an action button: after the tour, "Restart"

### Security

- The PHP dependencies are brought up to date against 23 advisories published from 2026-11-17 to
  2026-12-03: laravel/framework 13.45 (validation bypassed with an empty array key), Symfony 8.2
  (http-kernel: forwarded headers that change the URLs it builds; mailer: `require_tls` bypassed and
  replies injected after STARTTLS by a man in the middle; routing; serializer), twig/twig 3.31 and
  web-auth/webauthn-lib 5.3.17 (the passkeys). `composer audit` finds none left

### Fixed

- The smoke test of the CI now and then refused a second factor code: it waits for a fresh TOTP
  period before signing in again

## [1.5.9] — 2026-11-18

### Fixed

- The published image held the vulnerability database of Trivy, 1.6 GB of its 2.1 GB, in
  `/var/www/html/.cache/trivy`: the CI scans an image with Trivy, which keeps its database in the
  folder of the project, then builds the image it publishes from that folder. `.dockerignore` leaves
  `.cache` out: the image weighs about 400 MB again. A server that pulled the versions before keeps
  each of them on its disk until `docker image prune` removes them

## [1.5.8] — 2026-11-18

### Added

- Administration > SSO > Accounts of the users: whether members change their email address, their
  password, and unlink an identity provider in My profile. On by default; admins keep all three,
  and a password an admin asks to change can always be changed

### Changed

- An account that signs in through the identity provider alone (a forced provider, a domain that
  requires it) changes neither its address, nor its password, nor its link, whatever those settings:
  they are those of the provider. Its password and its link could still be changed or undone before.
  My profile shows them as managed by the organisation

### Fixed

- With a forced provider, the sign-in page showed for an instant before leading to it: nothing shows
  meanwhile, and a word comes only if the provider is slow to answer

## [1.5.7] — 2026-11-18

### Changed

- With a forced identity provider (Administration > SSO), the sign-in page shows its button alone,
  without the usual form, also where it does not lead on (after a sign-out made on purpose, with a
  message). The form of local accounts stays at `/?noAUTO`, for admins only, with a second factor:
  everyone else signs in through the provider, whatever their address, as the members of a domain
  that requires SSO (no password, no reset link, no sign-up, no passkey alone). A disabled provider
  forces nothing, so that nobody is locked out

### Fixed

- The sign-in page did not lead to the forced provider: it decided as soon as the session had its
  chance, before the page rendered for it, and still read it as not shown
- An identity provider that cannot be reached (Keycloak stopped, its address wrong) sent to a page
  500, which a forced provider would have shown to every visitor: the sign-in page comes back with a
  message instead

## [1.5.6] — 2026-11-18

### Changed

- The emails stay dark, and say so: Thunderbird shows them as written, and forces its own colours
  on an email that does not. They get a light version, for a web browser in a dark mode that is not
  Firefox: BlueMind in its dark theme takes the dark version of an email, then turns over the
  lightness of all of it, so the dark emails read light there; given the light version, in Edge or
  Chrome, it shows them dark. Each fixed colour of an email belongs to a role named by a class,
  which the light version recolours. A template an admin rewrote before goes without it
- The colours of that light version are those BlueMind turns into the dark design, the main colour
  included: its turning over, fitted on screenshots (CIELAB L* ← 100.17 − 0.883 × L*, hue kept), is
  worked back for each (`App\Support\BlueMindDarkTheme`). The deep blue of the light theme came back
  pink there; indigo now comes back indigo, emerald and orange a little softer, out of reach in sRGB

### Fixed

- The logo at the head of every email travels with it, as an inline image, instead of a link to the
  instance: webmails that hold back remote images until the reader allows them (BlueMind) showed a
  broken image. A logo of an admin over 200 KB, or not a PNG, JPEG, GIF or WebP, stays a link
- The test of a Keycloak provider said the client ID or the secret was wrong for a right one:
  Keycloak answers 401 unauthorized_client both to a wrong secret and, once it checked the secret,
  to a client without a service account, which the test took for a wrong secret. Only the
  description tells them apart. The test also sends the client as the sign-in does, in the body
- The name of the mail server in the test email read white on light grey in BlueMind, which makes a
  link of a name of domain in the text: it sits in a box of its own, as the code of the
  verification emails, and the links in the text of an email take the accent. No colour is set on a
  piece of a sentence any more, and the bold of a template rewritten by an admin keeps the colour of
  the text around it

### Security

- The audit of the JS dependencies in the CI accepts GHSA-fc5q-39xc-vjpf (picomatch, ReDoS, no
  version patched yet) until 2026-12-18: picomatch only runs at build time, on the globs of the
  project, and the image does not hold it. Any other high or critical advisory still fails the CI,
  and so does this one past its date (`.github/npm-audit-exceptions.json`)

## [1.5.5] — 2026-11-17

### Added

- Administration > Mail server has a button that sends a test email to the admin with the values of
  the form, saved or not, at once, and shows what the server answered when it fails (the password
  taken out). The password left empty is the one saved, as on save. Six tests a minute at most

### Changed

- A secret already saved (the SMTP password, the client secret of an identity provider) shows as
  dots in its field, and the help under it says that, left empty, it is kept

### Fixed

- The value shown in every dropdown list (the language, the frequency of backups, the encryption of
  the mail server…) had the tails of its letters cut: g, j, p, q, y ("English", "Chaque jour")

## [1.5.4] — 2026-11-17

### Changed

- The notifications are the application's own, instead of a library held in check by overrides:
  at the bottom right (the whole width on a phone), a card of the app with the icon and the line of
  their state. An error stays longer than a confirmation (8 s against 4); the pointer or the focus
  on them holds their countdown; the same message again counts on the one shown (×2) instead of
  stacking; three at most, the oldest making room; the whole message, never cut; a button and
  Escape close them. Coming and going, each opens or closes its own room, so the others slide
  instead of jumping. Screen readers read each message, an error at once

### Fixed

- The warning before a share is deleted told the time since it expired ("in 3 weeks" for a deletion
  in 7 days): it tells the time until it is deleted. It and the warning before expiry round to the
  nearest day, as they leave once a day a few hours under the days they announce
- The size of a share in an email reads in the language of its reader, as on the pages ("46,3 Mo",
  no more "46.25 MB")
- The emails about an account greeted by the whole name ("Hello Quentin BAUDRY") and those about
  shares by the first name: every email greets by the first name

## [1.5.3] — 2026-11-17

### Fixed

- In a file request, the password field stood 10 pixels above the fields and the button of its
  line; the field to name a passkey (profile) stood as much above its button. Every other screen
  with fields side by side was checked: they line up

## [1.5.2] — 2026-11-17

### Added

- The automatic backups follow the schedule an admin sets in Administration > Backups: off, every
  day, one day of the week or of the month, at the time chosen (in the time zone of the instance,
  UTC unless APP_TIMEZONE says otherwise), kept for the days chosen. The page tells when the next
  one runs. Nothing changes until an admin sets it: every night at midnight, kept 7 days
- The list tells an automatic backup from one made by hand. A backup made by hand is kept until
  someone deletes it: only the automatic ones go after the days chosen. The ones made with the
  button before this version carry the name of the automatic ones, and go with them

### Fixed

- A backup the list showed but not named as the automatic ones (a copy made by hand in the folder,
  before an update for instance) could be neither downloaded nor deleted. Every backup the list
  shows can be, and still nothing but a .sqlite file of the backups folder

## [1.5.1] — 2026-11-17

### Security

- The SMTP password and the client secrets of identity providers are stored encrypted with the key
  of the instance, and never sent back to a browser, not even an admin's: the screen says one is
  saved, and a field left empty keeps it. They were stored in clear and sent back to admins; saving
  the SMTP settings returned the new password and the former one, which stayed in the database
- The code a self-registered account confirms its address with is stored hashed, as the code of an
  email change already was
- An existing instance gets them encrypted and hashed at its next start (a code sent before keeps
  working). They depend on the key of the instance (storage/app.key), as the 2FA secrets do: with
  another key, enter them again

### Added

- The main colour of the instance is chosen in Appearance, among seven (the blue violet of
  OpenTransfer by default, blue, emerald, orange, raspberry, violet, slate): buttons, links and the
  mark take it, in the light theme as in the dark one, and so do the emails. Each colour keeps
  coloured text and the white of buttons readable (4.5:1 at least); a colour tried and not saved
  goes when leaving the page. The page arrives in the saved colour, without a flash of the default
- Everyone chooses their theme in the account menu, on one line with three icons: the system's (by
  default), light or dark. The choice is kept by the browser and set before the page shows; every
  colour changes at once, in one crossfade of the page (at once without it when less motion is
  asked for), and so when the system turns dark or light

### Changed

- The logo is a square, without text, and the name next to it is the one the admin chose (General >
  Application name), as typed: in the header, on the sign-in page and in the emails. "OpenTransfer"
  was written next to the mark whatever the name, and an uploaded logo showed without the name
- The logo shipped is the new logo of OpenTransfer, square and without text (512 × 512), instead of
  a banner with "OpenTransfer" written on it. While it is in place, it takes the main colour of the
  instance: in the header, on the sign-in page, in the tab of the browser and in the emails. An
  instance that kept a shipped logo (the banner of OpenTransfer or of Erugo) gets the new one at its
  next start; a logo or a favicon an admin uploaded stays, held in the square without being stretched
- The width of the logo is no longer set: the logo is square
- The name of the default logo is no longer "erugo-logo.png"
- What opens or closes on a page grows and shrinks instead of appearing at once: the options and
  the name and message of a share in Send, the settings that depend on another one (link pattern,
  self-registration, anti-robot check), the edition of an identity provider, the link of a file
  request, the table of the statistics. Opening decelerates, closing goes sooner and accelerates;
  with less motion asked for, it only fades
- What loads shows its shape meanwhile (skeletons) instead of an empty page or a "Loading" line:
  shares, file requests, users, identity providers, backups, statistics, email templates, the
  profile, About, the settings of System and Appearance (their fields no longer change under the
  eyes), and the page of a share

### Fixed

- Refreshing the backups no longer makes its button flicker: it kept no icon, took a spinner and
  the colour of a disabled button for an instant. Its icon now turns, one turn at least, and the
  button keeps its size and colour

- About showed as "largest upload" the limit PHP sets on a single request (4 GB), which uploads
  never meet since they go through tusd in pieces: it shows the largest share the instance accepts,
  its setting
- About wrote the size of the shares over a bar of the whole disk (the system and other data
  included): the bar now tells the shares, what else the disk holds ("Used outside the shares": the
  system and other software, and the database, backups and logs of OpenTransfer) and what is free
  apart

## [1.5.0] — 2026-11-16

### Security

- A new password ends the sessions opened before it: a session left on another computer, or a
  cookie someone took, kept working until the end of its week, even after a reset by link. The
  session that changes its password goes on
- An upload left unfinished is offered again to the account that started it only, and sign-out
  clears it: on a shared computer, the next account saw its file names and message
- The routes of the themes are gone (the page no longer reads themes; one of them installed an
  uploaded file), and the download of a share answers GET and POST only

### Changed

- The names of Erugo give way to OpenTransfer where they were only names: the user of the image
  (`opentransfer`, uid 1000 as before, so existing volumes keep their owner), `OPENTRANSFER_PORT`
  (`ERUGO_PORT` is still read), the log (`storage/logs/opentransfer-*.log`), the files of the image
  and of the development setup. Erugo is still named where OpenTransfer says it is its fork, and
  where an instance moved from Erugo needs it
- The themes of Erugo are no longer seeded at each start: no page reads them, and their file only
  worked on SQLite. Those an instance holds stay in its database

### Removed

- Files that did nothing in the repository: a copy of `artisan` named `erugo`, the donation button
  and the screenshots of Erugo, an ignored `.dockerignore`, an unused help page, dead front-end
  modules, debug traces, 171 unused translation keys; the files of local tools (assistants, design
  tools) are ignored

## [1.4.0] — 2026-11-16

### Added

- A file request can be cancelled from the list of waiting requests ("Remove" for an expired one):
  its link stops working at once, even for a guest who already opened it. A request that came back
  stays, its files being a share
- A link of a file request that no longer opens leads to a page of its own, laid out like the
  download page, instead of a sign-in form and a short message: already used, expired (until when
  it was valid) or no longer valid (cancelled, or not copied in full), each time with whom to ask
  for a new link
- Like the "force" option of ITSM-NG, the sign-in page can lead straight to one identity provider
  (Administration > SSO > Sign-in page). Local accounts (admins) keep the form at `/?noAUTO=1`; the
  form also shows once after signing out on purpose, with a message of the server, for a guest link
  and for a password reset
- The anti-robot check (ALTCHA) shows on the sign-in, forgotten password and sign-up forms when it
  is turned on: it was working, but nothing said so. The proof is solved as the form shows

### Changed

- A password is tried four times, then waits: the sign-in (one minute), the password of a share and
  the password of a file request (five minutes). The first refusal says the usual sentence ("Wrong
  email or password", "Wrong password"), the next ones how many tries remain, the last one how long
  to wait

### Fixed

- A wrong share password showed no message to a visitor (the page took it for a session that ran
  out), and was sent, and counted, twice for a signed-in member
- The daily maintenance failed every day once a file request had gone unanswered for a week: it
  deleted the guest account behind the link while the request still pointed at it (a foreign key),
  and stopped before clearing the expired cache entries. The request now lets go of its guest
  account first, and that account stays while the request is open: deleted after a week as before,
  a request of 14 or 30 days would have stopped opening on its eighth day
- Signing out leads to the sign-in page itself, not back to the page that was open
- The text of the search field is no longer cut at the bottom

### Security

- The hooks tusd calls answered from any private address, and `/api/tusd-hooks/` (a trailing slash)
  went past the block of Caddy: behind a reverse proxy, anyone could reach them. Only the loopback
  of the container may now, whatever the spelling of the path
- OpenID Connect and Keycloak sign-ins use PKCE (S256): a caught authorisation code cannot be
  exchanged elsewhere, and a Keycloak client that requires PKCE accepts the sign-in
- The files tusd kept for uploads nobody finished (never encrypted) are deleted after a week, like
  their sessions
- Minor updates of PHP and front-end dependencies (jwt-auth 2.10.0, Sanctum 4.4.0, Vue 3.5.45,
  Vite 6.4.6…); no advisory was open

## [1.3.0] — 2026-11-16

### Changed

- The guest of a file request gets a page like the download page: who asks, how many files, the
  largest size, the time left, the message, then the drop zone. No menu and no access options: the
  guest only drops files
- The member who asks sets the rules: how long the files received stay online (within the
  administration's limit; the default lifetime of a share otherwise), and an optional password.
  A guest can no longer set a lifetime or a password on the files they drop

### Added

- A file request can be protected by a password, passed on apart from the link. The link alone no
  longer opens it, a wrong password does not use it up, and guesses are slowed down (ten every five
  minutes). The password is kept hashed: asking once more for a protected request brings it back to
  the form, to type the password again

### Security

- Laravel 13.42.0: the output of Concurrency tasks could be forged (GHSA-63hm-g96r-2m2q, low;
  OpenTransfer does not use Concurrency)

## [1.2.0] — 2026-11-13

### Added

- A file request can be a link instead of an e-mail: on the requests page, name the request, choose
  how long it lasts (1 to 30 days), copy the link and pass it on yourself. Nothing is e-mailed, the
  link opens once, like an e-mailed request
- E-mailed requests can now last 1 to 30 days as well, instead of always 7
- The guest who opens a request sees, above the drop zone, who asks for the files, their message and
  the date to drop them by
- The list of waiting requests tells which went by link, and gives a new link for one

## [1.1.6] — 2026-11-13

### Added

- "Delete expired shares" is followed by a progress bar: the shares deleted so far, the rows being
  deleted, then how many were deleted, instead of a message saying it was done before it was

### Fixed

- "Delete expired shares" also deletes the files guests dropped for the member: they were announced
  as deleted and stayed

## [1.1.5] — 2026-11-13

### Added

- A burst of confetti of every colour when files are dropped on the send area, and when a share or
  one of its files is downloaded; nothing when the system asks for less motion

### Fixed

- In the quick send window, the sides of the drop zone were cut off while a file was dragged over it

## [1.1.4] — 2026-11-13

### Fixed

- The tabs of the administration no longer move the window: a tab with an anchor scrolled down to its
  part and the next one scrolled back to the top. A tab now shows its part in place

## [1.1.3] — 2026-11-13

### Fixed

- The administration page saves again after a first save: an emptied text field (the SSO domains,
  the IP allowlist) came back as the text "null" and refused every later save ("Not a domain
  name: null"); instances already in that state save again without any action

## [1.1.2] — 2026-11-13

### Fixed

- Reloading a page no longer shows the sign-in screen for an instant before the page
- An emptied number field of the administration no longer breaks anything: an empty longest time
  online (« Empty: no limit ») refused every share, and an empty warning delay or file deletion delay
  crashed the hourly jobs
- Folders sent with their subfolders, and files dropped by the guest of a file request, are cleaned
  away when they expire: they used to stay on the disk, and the member who asked for the files is
  now told
- A share whose files were cleaned away can no longer be extended back to an empty active share
- Until a mail server is set up, an e-mail is set aside with one line saying why, instead of failing
  three times with an error
- Eight administration messages showed their raw key; sign-in, registration and the new password
  are real forms, which password managers save and fill
- DiceBear avatars without a deprecated call, faces unchanged

## [1.1.1] — 2026-11-13

### Fixed

- The link of a file request works for the seven days of the request: it stopped working an hour
  after it was sent
- The messages shown after a round trip to the identity provider are in the language of the screen
- "Extend" keeps a share within the longest time the administrator allows

### Security

- A session lasts seven days from its sign-in, renewals included (it lasted 60 days, renewed at every
  use); sessions open today get their week at their next renewal
- An address the identity provider has not verified no longer opens or creates an account by e-mail
  matching (`trust_email`, `allow_registration`); accounts already linked are unchanged. Make sure
  your provider marks the addresses of its accounts as verified (Keycloak: "Email verified", or
  "Trust Email" on an LDAP federation)
- The guest account of a file request only drops files: it no longer sends requests, changes its
  account or sets up a second factor
- A disabled account loses the API, its file requests and uploads at once
- An upload must declare its size, so the largest share size can no longer be bypassed
- Forms that send e-mails are paced: one password reset or code a minute per address, ten requests a
  minute per network address, twenty file requests a minute per account, fifty recipients per share
- Keys, database and backups are readable by the application only; secrets passed in addresses
  (share passwords, tokens) are masked in the web server log

## [1.1.0] — 2026-11-12

### Added

- "New share" opens a quick send window; "More options" carries the files over to the Send page
- A sign-in background image, under Administration → Customisation
- A 404 page, and error pages in the design and the language of the instance
- An eye button on every password field
- My shares updates by itself, without reloading the page
- Changing the address of an account now asks for a code sent to the new address

### Changed

- The Send, File requests and Administration pages are redesigned; the administration has a sidebar
  grouped by Instance, Access and Data, with shorter help texts in every language
- Statistics: the four figures share one band; sizes everywhere are in the units of the language (Mo, Go)
- The language menu of the sign-in screens sits in the top right corner; toasts close again
- The first page loads about a third of what it did (138 kB instead of 394 kB compressed): languages,
  pages, avatars, the zip library and the QR code arrive when they are needed, and only Bootstrap's
  base is kept
- In the "pattern" mode of share links, the presets and the default are longer, and the screen shows
  how much chance a pattern carries

### Security

- A share behind a password shows nothing of its name, message, size or files before the password;
  the password travels in the body of the request, never in an address
- Signing out ends both the access token and the refresh cookie on the server; the cookie is
  `Secure` when the instance is served over HTTPS
- A pattern of share links under 45 bits of chance is refused (one saved before falls back to
  `********`), and looking up shares that do not exist is rate limited
- Uploaded backgrounds keep the extension of their content, and the files the web server serves from
  uploads carry a sandboxing Content-Security-Policy
- phpseclib 3.0.58 (GHSA-w3p9-g4p2-h3rr)

## [1.0.0] — 2026-11-12

The first version of OpenTransfer, the maintained fork of [Erugo](https://github.com/ErugoOSS/Erugo).
An existing Erugo instance keeps its storage and database as they are.

### Added

- Mandatory SSO for the organisation's e-mail domains, with password sign-in kept for administrators
  (two-factor required); Keycloak provider with a setup wizard, a connection test and single logout
- Two-factor authentication for password sign-in (authenticator app, recovery codes, passkeys), which
  administrators can make mandatory; optional passwordless sign-in with a passkey
- Allowlist of the networks members may sign in from, and `TRUSTED_PROXIES` for reverse proxies
- Optional encryption at rest of shared files, with a key kept outside the storage volume
- Optional self-hosted anti-robot check on sign-in, password reset and registration
- E-mails in the design of the app and in seven languages, rewritable by the administrator language by
  language; each account keeps its language
- Spanish interface, and seven complete languages (English, French, German, Spanish, Italian, Dutch,
  Portuguese)
- DiceBear "Line Face" avatars

### Changed

- A new interface: one identity, dark or light after the system; a page for every section; selects,
  number fields and dialogs drawn by the app instead of the browser's; motion that decelerates in,
  accelerates out and answers with a small spring, reduced when the system asks for less motion
- The About page points to OpenTransfer, and shows the version the image was built from
- Laravel 13 and PHP 8.5; Alpine 3.24 image without development dependencies, with no process running
  as root, scanned with Trivy, signed with cosign, for `amd64` and `arm64`
- No third-party requests; Content-Security-Policy and strict security headers

### Security

- E-mail templates rendered in a Twig sandbox (code execution by an administrator)
- SMTP credentials no longer readable by every signed-in account
- Share identifiers no longer guessable (they had about 26 bits of randomness)
- Rate limits on sign-in, codes and passwords; inactive or unverified accounts refused
- Folder archives protected against zip bombs, ZIP archives built without following symbolic links
- Privilege flags no longer mass-assignable; exception details no longer returned to clients
- tusd hooks reachable only from inside the container
- All known vulnerabilities in the PHP and JavaScript dependencies fixed

[1.0.0]: https://github.com/JuzoSuzuya20/OpenTransfer/releases/tag/v1.0.0
