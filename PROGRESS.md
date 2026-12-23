# Progress

**Current phase:** 4, pilot ready. The pieces are built and live (21 October); the go-live steps wait for David (accounts, paid plans, privacy notice, roster).
**Last updated:** 23 December 2026.

## Done

- Week-1 decisions recorded in `DECISIONS.md`: sequence of service and timings, card approval, practice time, pilot dates and champion.
- Project folder set up at `5. OPERATIONS/maison-academy`.
- Content check done: `content/CONTENT_CHECK.md` lists what we have, 14 missing files with owners, and 5 points still to confirm.
- Accounts: GitHub organisation `Creneau-Hospitality` with private repository `maison-academy`; Supabase organisation `Creneau Hospitality` with project `maison-academy` in Frankfurt; Netlify team `Creneau Hospitality`. Gerard invited as owner on GitHub and Supabase (withdrawn 24 October).
- Repository set up with LICENSE, README credit, reports and exports folders.
- Hello page live at https://maison-academy.netlify.app (private for now), connected to Supabase in Frankfurt. Checked by David on 16 October.
- Arabian Ranches menus received; allergen flags written for Gerard (`content/MENU_ALLERGEN_FLAGS.md`).
- 152 Level 1 cards drafted, all in review: service 52, SOPs 35, food 65 (27 allergen cards). See `content/drafts/README.md`.
- 37 drinks cards drafted at Level 2 (2 allergen cards).
- David approved all 189 cards: 160 live, 29 allergen cards in review for Gerard.
- Phase-0 report written and release published by David.
- GitHub repository made private on 16 October (it had been public for about two hours after creation; checked private and not viewable signed-out).
- Waiter's sequence of service updated with the allergen question at step 3; `SOS_Waiter.pdf` re-exported from PowerPoint (checked 16 October).
- Network fixed: Claude's workspace reaches npm, Supabase and Netlify (checked 16 October, evening).

## Phase 1 so far (16 October, evening)

- Database set up in Supabase: content tables, row-level security, version history, approvals and an audit log. Tested first on a local copy: 24 checks passed.
- The database refuses to put an allergen card live without a kitchen check, recorded by someone marked as an allergen checker.
- 189 cards loaded with their Phase 0 approvals: 160 live (125 at Level 1), 29 allergen cards in review. Checked field by field against the export: no differences.
- David is the studio admin (his own login, created by him in Supabase).
- Content studio at https://maison-academy.netlify.app/studio: card bank with counts and filters, card editor with a staff preview, approve / approve and next, kitchen check, send back, retire, version history, JSON/CSV import and export, people and roles, learning settings. About line with the copyright and credit.
- Netlify re-linked to the private repository through its GitHub app (David, 16 October); the studio went live at 22:15.
- Supabase Site URL and redirect set, so invite and password-reset emails link to the studio.
- Answer options shuffled (David spotted the right answer was always first): stored order shuffled once on all 182 cards, studio preview shuffles every time, and the staff app must too (Phase 2). Approvals unchanged.
- David tried the studio: edited and re-approved one drinks card (now version 2) and retired one (`drk-beer-0016`, Liefmans Kriek).
- Harder wrong options drafted on a sample of 10 cards (migration 0005), back in review for David. If he likes the level, the rest get the same treatment.
- Voids need manager authorisation (David): the two cards that said otherwise were corrected and sent back to review (migration 0006).
- David approved the 10 harder sample cards unchanged, and the 2 void cards (one with his own edit).
- Harder wrong options drafted on 112 more cards (migrations 0007 to 0010, from `content/harder/`); all back in review. Card bank now: 47 live, 112 in review (harder options), 29 allergen in review, 1 retired.
- 20 Oct: 21 new service cards drafted from the 11-step sequence of service document David shared (unit "Service steps", migration 0011, source saved in `content/sources/`). All in review; one is an allergen card for the kitchen check.
- 20 Oct: David settled the 11-step document's differences (check back 2 min; name the dish, generic also fine; bill 2 to 3 min). Two live cards updated and back in review (migration 0012). The document saved as `2. TRAINING/Sequence of Service/SOS_Service_Steps.docx` and PDF.
- David approved the 112 harder cards.
- 20 Oct: 40 new Level 2 selling cards drafted from David's Server Training Guide: Sales Techniques (migration 0013): Suggestive selling 15, Reading the guest 11 (suggestive track), Upselling 14 (upselling track). Examples use our real Arabian Ranches menu and prices instead of the guide's generic dishes. All in review; one (nut-allergy dessert) is an allergen card for the kitchen check. Card bank: 250 cards, 31 of them allergen cards. The guide PDF is in `content/sources/` on David's computer (PDFs stay out of the repository).
- Screen test (headless browser, sample data): every screen loads, no errors, no sideways scrolling at 360 px.

## Phase 2 so far (20 October)

- David moved on to Phase 2, leaving the remaining review cards and the allergen kitchen check for later. Phase 1's report, export and release are still to do.
- Card bank on 20 October, afternoon: 201 live (136 Level 1, 65 Level 2), 6 in review, 31 allergen cards waiting for the kitchen check, 12 retired.
- Staff database and learning engine (migration 0014, applied 20 October): venues, staff, PIN records, activation codes, card states, sets, answers, coaching prompts, sign-offs, levels, rhythm pauses. The database grades every answer and moves cards between spacing boxes, so the phone can't change the rules.
- Login function `staff-auth` on Supabase Edge Functions (activation with code, PIN login, lockout after 5 tries, obvious PINs refused, never says whether a staff number exists). Deployed 20 October with "Verify JWT" off.
- Staff app at the site's front page: activate (code, privacy notice, PIN), log in, home, daily set with all five card types, "How sure were you?", feedback, set done, review my misses, my progress, readiness check, install help, privacy page. Installable, works on low signal (today's set kept on the phone, answers queued and sent when back online), test bar for test accounts (next day, reset).
- Studio > Staff: add test accounts and print activation codes with a QR code. Real staff come in Phase 4 from the roster.
- David tested on iPhone and Android: works well. He found the "How sure were you?" step confusing, so answers are now one tap (Check button only for pick-all and put-in-order cards), and My progress shows just level steps, tracks and next focus (migration 0015, applied 20 October).
- Extra checks for the sign-off list: a venue manager sees only their own venue (local test, 7 checks passed).
- Tests: local copy, three test accounts over two simulated weeks plus privacy checks (55 checks passed); phone-width screen test (no sideways scrolling, buttons at least 44 px, no banned words); live database test of three days in a throwaway account, undone afterwards (misses came back next set, spacing right, other people's records and PIN hashes blocked).

## Phase 3 so far (20 October)

- `phase-1` and `phase-2` releases published by David.
- Dashboard database (migration 0016, applied 20 October): Overview, Team, Person and Questions figures; practical sign-offs; leave weeks (one a month); "new on the menu" sets that come first in staff's next sets; venue-manager logins; the studio now shows each person only what their role allows.
- Studio: Dashboard (Overview, Team, Person, Questions, CSV downloads), New on the menu, and People can add a venue manager for a venue.
- Demo venue loaded (12 sample people, test accounts, 5 weeks of practice). It never mixes with real figures: the dashboard leaves test and sample accounts out unless "Include test and sample accounts" is ticked (ticked by default while there are no real staff). Remove it in the SQL editor with `select demo_remove();`.
- Tests: local copy, 19 dashboard checks (figures match a manual count; a venue manager sees only their venue; staff can't open the dashboard; menu-set cards come first) plus the earlier staff-app checks again; desktop and phone-width screen test; live check of the figures as David.
- David reviewed the dashboard on 21 October and moved on. Phase-3 report written (`reports/2026-10-21-phase-3.md`); release `phase-3` for David to publish.

## Phase 4 so far (21 October)

- Pilot-ready database (migration 0017, applied 21 October):
  - **Go-live switch** (`real_staff_allowed`, now off): until it's on, the studio can only make test accounts.
  - **Roster import** (Studio > Staff > Import roster): reads a CSV on David's computer, finds the columns itself, maps job titles to app roles, and sends only staff number, first name, first letter of the last name, role and start month. Updates people already there, can mark people missing from the file as left, and lists rows it skipped with the reason. Until go-live it imports as test accounts only.
  - **Activation sheet:** codes for everyone not yet activated, or for the ones ticked, printed as cut-out slips with a QR code.
  - **Reminders:** one phone notification a day at the set time (default 10:00, [TO CONFIRM]), only if today's set isn't done and the weekly target isn't met. Staff turn them on from Home. Mode "test" (test accounts only) for now.
  - **Location check, built and switched OFF** (David): when turned on, a set starts only within 500 m of the venue. Only "on site: yes/no" is kept, never the position. Needs the venue's map point (Settings) first.
  - **Error log:** app errors are kept for 90 days without names, PINs or page addresses' query parts; the admin sees the latest in Settings.
- Reminders function `reminders` deployed on Supabase (21 October, Verify JWT off); its push keys were made on the first call and are kept in the database. Migration 0018 schedules it every 15 minutes (pg_cron). First check: nobody due, nothing sent, as expected.
- Tests: local copy (roster import, go-live switch, reminders due list, location check, error log, privacy checks), phone-width screen test of the new screens with no banned words, and the reminder's encryption and signature checked with the reference web-push library (it decrypts to the same message).

- 21 Oct: costs. Supabase and Netlify stay on free plans (David). Nightly encrypted backup set up on GitHub Actions instead of Supabase Pro, with a restore test; David added the two secrets; first backup and restore test passed on 21 October (all 24 tables restored with matching row counts, loaded as the postgres user, the way a real restore would be).
- 21 Oct: the GitHub repository was found public and made private again (David approved and confirmed with his code). Nothing secret was ever in it.

- 21 Oct: roster import checked against David's Bayzat export (headings only): now reads the Excel file directly, picks "Employee Id" as the staff number, ignores leave-cycle dates, sets one role for everyone, and lets first names be edited. Tested with a made-up file of the same layout.
- 22 Oct: David's Bayzat attendance export (46 FOH staff, one row per person per day, Employee Id) is the reference list for FOH staff numbers. The import now merges repeated rows for the same staff number, so it can be used as is. Nothing imported yet (real staff wait for go-live).
- 23 Oct: **Exams** (David). Managers schedule an exam in Studio > Dashboard > Exams: topic (or one part of it), roles, venue, cards each (default 20), one date or every week. That day it replaces the person's 5 cards; each person gets their own cards (missed first, then not yet known). Scored separately, not part of the weekly target; results per person and per part of the topic, with CSV. Exam-day reminders name the exam. Migration 0019 applied 23 October; reminders function redeployed. Tests: 38 database checks on a local copy (plus the earlier ones again), a live check rolled back, and screen tests on phone and desktop.

- 24 Oct: Gerard taken out of the app credits and the accounts (David). Footer, README and studio wording updated; card notes now say the kitchen checks (migration 0020, applied 24 October; no card changed status). His GitHub and Supabase owner invitations had expired unaccepted; the Supabase one was cancelled. He never had a studio login.

- 29 Oct: David is now an allergen checker in the studio, so he can record the kitchen check and put allergen cards live (31 waiting).

- 29 Oct: **New-joiner programme and ranking** (David). Programme: 18 default steps from the basics up (house standards, safety, allergen protocol, your role's sequence, service steps, timing, menus, allergens, guest recovery, opening and closing, controls); each person sees the steps for their role (14 for a server or host). Per step: study the cards, pass the step exam (10 cards, 80%), manager signs off on the floor, next step opens. Managers add people and sign off in Dashboard > Programme; the admin edits the steps there. Ranking: points for programme steps (20), finishing the programme (100), levels (100 each), practical sign-offs (20), exams (up to 10), weeks on target (10) and cards known (1); tiers Bronze 0, Silver 250, Gold 600, Platinum 1200 [TO CONFIRM]. Staff see only their own tier and points (home and My progress); managers see the full ranking in Dashboard > Ranking with CSV. Migration 0021 applied 29 October. Tests: 41 database checks on a local copy plus all earlier checks, a live check rolled back, screen tests on phone and desktop.

- 29 Oct: step exams limited to 3 tries (David). After 3, the exam stays closed (studying stays open) until a manager clicks "Allow 3 more tries" in Dashboard > Programme. Migration 0022 applied 29 October; 16 new database checks, screen test.

- 29 Oct (afternoon): change of plan, step exams are **one try** (David). If not passed, a manager clicks "Allow a retry" (one more try each time). Migration 0023 applied 29 October.

- 5 Nov: **254 new food cards** from David's October 2026 menu file (Full Menu Descriptions MM-AR), all in review: 48 lunch and dinner and 18 breakfast dish-knowledge cards, 25 "Menu words" cards, 11 allergen cards (+1 menu-words allergen card; kitchen check needed), and 152 photo cards ("Which dish is this?", wrong options from the same menu section) in two new units, Dish photos: breakfast / lunch and dinner. Photos served from `/menu/2026-10/` (metadata stripped) and kept on the phone for low signal. The live Tuna Tartare nut card was corrected (pine nuts) and is back in review. Points the file contradicts are in `content/MENU_OCT26_FLAGS.md`; no card uses them. Migration 0024 applied 5 November; local checks, answer-vs-file cross-check, phone screen test.

- 11 Nov: David couldn't get into the studio. Checked: the site, sign-in service and database all answer, and a made-up login gets the normal "didn't match" reply. The studio used to sit on "Loading…" if the saved sign-in couldn't be checked (no connection to the server), and showed "didn't match" for every kind of problem. Now: after 8 seconds it shows the sign-in page with a note, and messages say which it is (no connection, too many tries, email not confirmed, password doesn't match). Screen tests for each case.

- 22 Dec: **Knowledge centre** (David). Staff: Home > Knowledge centre, with six categories (the card tracks); each holds guides (pages or files: PDF, photos, short MP4 videos) and the live cards by topic as study pages with answers, plus "Cover the answers" to test yourself. Search across guides and cards. Opened items stay on the phone for low signal. Studio: Knowledge centre to write pages (with a live preview), upload files, publish and order; the admin also manages categories. Files in a private bucket. Migration 0025, applied live on 23 December (fingerprint checked; live check as David rolled back: 6 categories, 6 Food card topics, search finds cards, a page saves and publishes). Tests: database rebuilt locally from all 25 migrations, 66 new checks; 46 screen checks on phone and desktop against the local database (staff, David, a venue manager), no banned words, no sideways scrolling.
- 22 Dec: the site address https://maison-academy.netlify.app answers "Not Found" from Netlify (no site at that address). Database, sign-in and nightly backups are fine. Needs David's Netlify login to restore.
- 23 Dec: the site is back (David) and serves the build with the knowledge centre. The studio sign-in page shows within seconds (the 11 November fix works live).
- 23 Dec: **Knowledge centre now holds the training material** (David): the card study pages are gone from it, and 57 readable pages written from the training documents are in the studio as drafts, by category (service 7, food 15, drinks 11, upselling 2, suggestive selling 9, SOPs 13). Each category has "Publish all drafts" in the studio. Migration 0026, applied live (fingerprint checked). Pages loaded through a private loading table in 16 pieces, each checked by fingerprint; the loader confirmed the whole set before saving, and the table is empty again. Tests: 19 database checks, 44 screen checks, and all 57 pages opened on an iPhone-size screen (no sideways scrolling, no raw marks showing, search finds "negroni").
- 23 Dec: **Menu item templates** (David): Food and Drinks in the knowledge centre now hold one template per item (photo, description, key selling points, what's in it, good to know, pairings, upsell, allergens after the kitchen check), grouped by menu section with photos. Studio: write or edit a template with a live preview, upload a photo, record the kitchen check, and Import menu items from a file. Migration 0027, applied live (fingerprint checked; live check as David rolled back). 233 drafts prepared (161 food, 72 drinks; 210 with photos) in the import file on David's Desktop, waiting for David to import and review. Tests: 26 database checks; 36 screen checks importing the real file (phone and desktop), plus the earlier 66, 19 and 44.
- 23 Dec: **Wines**: 15 wine templates from David's tasting notes, live as drafts with 14 bottle photos from African + Eastern; G&T templates and page now say Fever-Tree (David).
- 23 Dec: **Maison Training Files** on David's Desktop: the training files used, by category, with Word versions of the pages, photos, templates and an index.
- 23 Dec: **Rest of the drinks menu**: 114 more drink templates (28 wines, 23 beers and ciders, 63 spirits and aperitifs) live as drafts, with 105 bottle photos and descriptions from the African + Eastern website (David). Live check: 114 drafts, 105 photos, 17 groups; photos load from the live site. Drinks now has 201 templates. Training Files updated (Drink item templates, import file, wine and beer/spirit photos, index).
- 23 Dec: **Folders** (David): Food menu and Drinks now open on folders (7 food, 5 drinks), with the menu sections inside. Migration 0028, applied live (fingerprint checked): 362 templates in folders, none left out; studio check as David rolled back. Tests: 18 database checks, 30 screen checks (phone and desktop), earlier 66, 19, 26 and 44 still pass. Word copies and import file rearranged by folder.

## Next

1. Staff log in with their Bayzat Employee Id (confirmed 22 October); reminder time 16:00 (22 October); David to send the venue's map point only if the location check will ever be used.
2. `phase-3` release: published by David on 21 October.
3. Watch the nightly backup for its first few nights (GitHub > Actions > Database backup).
4. Go-live checklist (see `reports/2026-10-21-pilot-checklist.md`): shared mailbox as owner (Netlify: the account's email); no paid plans; final privacy notice from counsel; Netlify protection off; remove the demo venue; turn on go-live; reminders "all"; soft test with 3 to 5 staff in mid-December.
5. Still open: kitchen check of the 31 allergen cards; cards in review; David to read the 57 knowledge-centre drafts and publish them by category; David to review the 362 menu item templates (161 food, 201 drinks) and publish them; kitchen check of item allergens; bar lead to answer the To confirm notes on the wine, beer and spirit templates.
6. Decisions still to confirm (defaults in use): weekly target 4 sets, level targets, what Level 3 earns, English only for version 1, the app's name.

## Known issues

- Netlify skipped one deploy on 20 October morning ("account credit usage exceeded"). Later deploys went through. Watch it; the paid plan is planned for Phase 4 anyway.
- The site is behind Netlify team protection, so only signed-in Netlify team members can open it. On an iPhone, the app added to the home screen keeps its own cookies and may ask for the Netlify login again. Staff can only use it once protection is off (Phase 4).



- No allergen matrix yet. Allergen cards are drafted from menu ingredients only and wait for a kitchen check.
- Netlify stays on Free with one owner (decision 21 October).
- Accounts use David's email for now. The shared Creneau mailbox must be added as owner on all three before Phase 4.
