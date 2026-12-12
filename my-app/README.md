## Deployment targets

The project supports Vercel and Cloudflare Workers from one codebase.
See [DEPLOYMENT.md](./DEPLOYMENT.md) for the commands, shared Neon/R2 behavior,
Cloudflare runtime secrets, mail setup, analytics and rollback instructions.

This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Contact form email

The contact form sends enquiries to `mokina.viktoria.photo@gmail.com` through
`POST /api/contact`. The visitor's email is used as Reply-To, so replying to
an enquiry addresses the visitor.

Configure these server-only values in `.env.local` (and in the hosting
environment when deploying):

```dotenv
SMTP_USER=mokina.viktoria.photo@gmail.com
SMTP_APP_PASSWORD=
CONTACT_EMAIL_TO=mokina.viktoria.photo@gmail.com
```

For a test with your own Gmail account, set `SMTP_USER` to that account,
`SMTP_APP_PASSWORD` to an app password created in the same Google account,
and `CONTACT_EMAIL_TO` to your own address. `CONTACT_EMAIL_TO` controls where
enquiries are delivered; when omitted, it defaults to the photographer's address.
Restart the server after changing these values. Before deploying, configure
the intended sender and recipient in the hosting environment too.

Enable Google 2-Step Verification, then create a Google App Password:
https://support.google.com/accounts/answer/185833
Paste that app password into `SMTP_APP_PASSWORD` locally and restart
`npm run dev`. Keep this value out of Git and client-side environment variables.

The form reports success only after Gmail accepts the email. If configuration
is missing or sending fails, the form keeps the entered details and displays
an error. For an end-to-end check, submit a test enquiry and check the receiving
inbox and spam folder.

## Albums and photo storage

Albums use `galleries` and `photos`; home page Intro photos use `intro`.
There are no tags, categories, or gallery filters.

The initial migration is
`src/database/migration/001_create_gallery_tables.sql`.
Run its SQL in the Neon SQL editor (or with your PostgreSQL client) to create
the tables and photo ordering index. It uses `CREATE ... IF NOT EXISTS`, contains
no DROP/DELETE/TRUNCATE statements, and preserves existing records on reruns.
It is not executed automatically by the app or build.

This migration describes the current two-version photo schema. `IF NOT EXISTS`
does not upgrade an older table definition; future schema changes should use
new numbered migrations. The destructive reset file and npm command have been
removed. Existing R2 files are not changed by this migration.

Requires Node.js 24+ for scripts and tests.

Apply `src/database/migration/002_add_photo_alt.sql` after the initial migration
to add the optional photo descriptions. It adds `photos.alt` with an empty
default and preserves all existing records. In the album editor, use each
photo's **Alt text** field and the shared **Save changes** button. Descriptions are used on
both the public grid and lightbox images; empty descriptions use the album
title and photo number. `PATCH /api/photos/<id>` accepts `{ "alt": "..." }`,
requires admin authentication, and limits text to 1000 characters.

Each new album photo creates exactly two proportional WebP files in R2:

- `galleries/<slug>/preview/<photo-id>.webp`: longest edge up to 800px, quality 82.
- `galleries/<slug>/display/<photo-id>.webp`: longest edge up to 2600px, quality 85.

The saved gallery slug determines the folder name. Unique photo filenames prevent
uploads from overwriting one another. Existing saved keys keep working if a slug
is edited; newly uploaded files use the new slug.

For existing photos, `npm run photos:organize` previews how many need new paths.
`npm run photos:organize -- --apply` copies each pair to the current gallery slug,
verifies both copies, updates the saved keys, then removes the old copies.
It only processes photos referenced by the database; it never resets tables.

Both versions are made directly from the uploaded source. The original is
never stored in R2 or SQL. EXIF rotation is applied; small photos are never
enlarged. Input images are limited to 50 MB and 100 megapixels. The admin
and public grids use previews; the lightbox and adjacent-image preloads
use display versions. Store camera originals separately if needed.

`POST /api/upload` with `type=photo`, `galleryId`, and `file` creates both
versions and saves the photo record in one request. It attempts to remove
both files if an upload or database insert fails. Covers remain separate
proportional WebP images with a longest edge up to 1200px, uploaded with
`type=cover` and `slug`. Public Intro photos, testimonials and portfolio covers
fit fully inside their existing frames without cropping, except landscape photos,
which fill the same frames with cropping. Older covers that were
saved as cropped squares need to be uploaded again from the uncropped source.
In the album editor, **Remove cover** stages removal; **Undo removal** restores
it before saving. **Save changes** publishes the removal and then deletes the old
cover file. Selecting a replacement previews it before saving. Album photos are
preserved when removing or replacing a cover.

Photo records contain `preview_key`, `display_key`, dimensions, and sort order;
there is no original `key` column. Deleting a photo or album removes the
referenced files from R2. Stored objects use
`Cache-Control: public, max-age=31536000, immutable`.

Configure `R2_PUBLIC_URL` (or `NEXT_PUBLIC_R2_PUBLIC_URL`) for public image
access. Use an R2 custom domain and suitable CDN configuration in production.

Run `npm run test:photos` for image processing, upload failure/cleanup, photo
and album deletion, and gallery layout checks.

## Album order

Apply `src/database/migration/005_add_gallery_order.sql` before deploying this
version. It adds `galleries.sort_order`, initializes the current newest-first
sequence and preserves saved positions on reruns. It changes no photos, covers,
album addresses or existing content. New albums initially appear first.

In **Admin → Galleries**, drag the existing cards to rearrange albums. Movement
buttons appear on hover or keyboard focus; on touch screens, tap a cover to show
them. A focused card also supports Alt+Up/Down. **Save order** publishes the same
sequence in the admin and public portfolio; **Cancel** discards the draft.
Card sizes and the normal grid layout remain unchanged.

The authenticated, same-origin `PATCH /api/admin/galleries/reorder` accepts
`{ ids, previousIds }` with the full gallery list. One transaction serializes
ordering with album creation/deletion and rejects stale lists with HTTP 409.
It updates only positions. Run `node --test tests/gallery-order.test.cjs` or
`npm test` for validation, ordering, conflict and rollback checks.

## Intro photos

Apply `src/database/migration/003_create_intro.sql` with your PostgreSQL client
(or Neon SQL editor) before running the updated home page or `/admin/intro`.
Like the other migrations, it is not run automatically. It creates a separate
`intro` table and preserves album records and files.

Use **Manage Intro** on the dashboard to upload up to 12 images, delete them,
and arrange them by dragging or using the arrow buttons. **Save changes**
publishes the order and alt text. Uploads and deletions take effect immediately. The home
page reads the saved order on every request and keeps the existing Intro grid.
An empty table produces no photo tiles, rather than repeated sample photos.

The complete `003_create_intro.sql` migration includes `intro.alt`. Rerunning
it on the earlier Intro schema adds this field while preserving existing photos.
Each photo has one editable
**Alt text** field containing its saved value; **Save changes** saves all alt
texts and ordering together. Text is limited to 1000 characters and repeated
whitespace is collapsed on save. Empty alt text is allowed. The public Intro
images use the saved text as their HTML `alt` attribute.

Each upload stores exactly one `intro/<photo-id>.webp` object in R2 at quality
85, with a longest edge of up to 2600 px. Proportions and EXIF rotation are
preserved; small images are not enlarged. There are no original or preview
objects. Limits are 50 MB and 100 megapixels per input image. Deleting a photo
removes its stored WebP as well as its database row. Intro uses the same R2
credentials, bucket, and public URL as albums.

The 12 positions are constrained in the database; a shared transaction lock
serializes uploads, ordering, and deletion. Reordering checks the complete
photo set so a stale tab cannot silently overwrite a different set. All three
mutation endpoints require admin authentication and same-origin requests:
`POST /api/admin/intro` (multipart `file`), `PATCH /api/admin/intro`
(`{ "photos": [{ "id": "photo-id", "alt": "Description" }] }`; the legacy
`ids` list still supports order-only saves), and `DELETE /api/admin/intro/<id>`.

Run `npm run test:intro` for Intro image processing, upload cleanup, limits,
ordering, and deletion. Authentication checks are included in `npm run test:auth`.

## Testimonials

`src/database/migration/004_create_testimonials.sql` creates the independent
`testimonials` table. Apply it with your PostgreSQL client before using the
updated home page or `/admin/testimonials`. It preserves existing data and
is safe to rerun.

The Testimonials section in the admin sidebar provides one form for creation
and editing, with four required fields: name, review text, photo, and location.
Editing can keep the existing photo or upload a replacement. Saving publishes
the review to the existing home page slider; deleting removes the record and
its photo. Newest reviews appear first. No sample testimonials are displayed
when the table is empty.

Names and locations allow up to 200 characters, review text up to 10,000.
Photos are limited to 50 MB and 100 megapixels. Each is auto-oriented and saved
as one proportional WebP up to 2600 px at quality 85 under
`testimonials/<unique-id>.webp`. Originals are never stored. Replacement files
are uploaded and the row committed before the previous file is removed;
failed saves attempt to clean up the new upload.

All endpoints require an admin session and same-origin requests:
`POST /api/admin/testimonials` and `PATCH /api/admin/testimonials/<id>` accept
multipart fields `name`, `text`, `location`, and `image` (the image is optional
on update). `DELETE /api/admin/testimonials/<id>` removes a review.

Run `npm run test:testimonials` for validation, photo processing, creation,
editing, replacement cleanup, and deletion, and `npm run test:auth` for access
and origin checks.

## Website analytics

The public site layout includes `@vercel/analytics/next` only when
`VERCEL_ENV=production`. The collector rejects admin/API routes and strips URL
query strings and fragments. No custom events, paid add-ons, or Speed Insights
are enabled. In the Vercel project, enable **Analytics** and redeploy to begin
collecting page views. Existing visits are not backfilled.

The authenticated `/admin/analytics` page reads the official Web Analytics
Visits API entirely on the server. Add these server-only settings to
`.env.local` and Vercel project environment variables, then restart locally
and redeploy:

```dotenv
VERCEL_TOKEN=
VERCEL_PROJECT_ID=
VERCEL_TEAM_ID=
```

Create the token at https://vercel.com/account/tokens with access to the project
owner/team. Find Project ID in **Project → Settings → General**. If the project
belongs to a team, find Team ID in **Team → Settings → General**; otherwise
leave `VERCEL_TEAM_ID` empty. Never use `NEXT_PUBLIC_` for these settings and
never commit the token. This repository ignores `.env.local`.

The page reports visitors, views, views per visitor, daily traffic, top pages,
framework routes, sources, countries, devices, browsers, and operating systems.
Periods are limited to 7, 14, and 30 days, including today. Daily bins use UTC.
Period visitors come from the API count endpoint rather than adding daily
unique visitors. Count requests use the following UTC midnight as the upper
bound because Vercel floors that endpoint’s end date to midnight; this keeps
today’s visits in the totals. Requests are cached in five-minute buckets. Missing credentials
show setup instructions; permission failures, rate limits, unavailable reports,
and empty data have separate states. Successfully loaded reports can be exported
as CSV; text values are neutralized against spreadsheet formula injection.

The free Hobby plan currently includes 50,000 collected events per month across
the team and a one-month reporting window. These are Vercel's plan allowances,
not a usage meter implemented by the app. No billing settings are modified.

Official references:
- https://vercel.com/docs/analytics/quickstart
- https://vercel.com/docs/analytics/web-analytics-api
- https://vercel.com/docs/analytics/limits-and-pricing

Run `npm run test:analytics` for API requests, date ranges, partial failures,
missing credentials, visitor totals, page-view filtering, and CSV escaping.

## Admin authentication

The existing password login now issues a randomised, HMAC-signed session valid
for eight hours. Configure both server-only environment variables locally and
on the hosting platform:

```dotenv
ADMIN_PASSWORD=<a-long-unique-admin-password>
ADMIN_SESSION_SECRET=<at-least-32-random-characters>
```

Generate a signing secret with `openssl rand -hex 32`. Store it in the ignored
`.env.local` file or the hosting secret settings, never in Git or a
`NEXT_PUBLIC_*` variable. Restart the development server after configuration
changes. Missing credentials or a signing secret shorter than 32 characters
prevent login; there is no fallback to the old `admin_auth=true` cookie.

Cookies are HttpOnly, SameSite=Strict, and Secure in production (use HTTPS).
Changing either the password or signing secret invalidates all existing
sessions. Logout clears the browser cookie; a previously copied session token
remains valid until expiry or credential rotation because sessions are stateless.

Admin pages and all album/photo mutation handlers independently verify the
session. Admin gallery details and the R2 diagnostic endpoint are also protected;
public portfolio reads remain public. Mutation handlers, login, and logout
reject cross-origin browser requests. The diagnostic endpoint is intended only
for administration, not public health checks.

Login accepts at most 20 attempts per five minutes per server process. This
is a basic local safeguard, not a distributed limiter. For multi-instance or
serverless production hosting, also configure a shared limiter or a hosting/WAF
rule on `/api/login` to enforce one limit across instances.

Run `npm run test:auth` for session tampering/expiry, credential rotation,
API access, origin checks, login throttling, logout, and admin proxy checks.

## Home page metadata example

`src/app/(site)/page.tsx` exports the home page's `metadata`: its browser/search
title, description, and Open Graph/Twitter share information. The share image
uses the existing hero photograph. These values apply to the home page only.

Once the public domain is known, set the server-side variable `SITE_URL` to
its full origin, for example `https://your-domain.ie`, then rebuild/redeploy.
Until it is configured, the page emits its title, description, and social text,
but omits the canonical URL, Open Graph URL, and share image rather than
publishing a made-up domain or localhost address. With `SITE_URL`, relative
image URLs resolve against that origin and the large-image card is enabled.

## Launch readiness improvements

Gallery slugs must be 1–120 characters using lowercase ASCII letters, numbers,
and single hyphens between words (for example `anna-john`). Creation, editing,
and cover uploads enforce the same rule. Existing albums and stored keys are
not rewritten. Editing preserves an unchanged existing mixed-case album slug;
new or changed slugs must be lowercase. Replacement cover uploads use a lowercase
storage folder while preserving the album's existing public address.

Contact emails use a shared PostgreSQL quota: up to 3 attempts per normalized
email address and 30 total attempts per 15-minute window. Reservations are atomic
across server instances; rejected requests return HTTP 429 with `Retry-After`.
The limiter stores SHA-256 email hashes, counters and expiry times, and removes
expired buckets on successful reservations. It does not store raw addresses or IPs.
The small `contact_rate_limits` table is created automatically on first use;
the application database role needs CREATE permission in its schema. If the quota
store is unavailable, the form preserves entered details and returns HTTP 503
without attempting email delivery. Failed SMTP attempts still consume quota.

Intro and testimonial images now use responsive Next.js image optimization with
the configured R2 public origin. Set `R2_PUBLIC_URL` or
`NEXT_PUBLIC_R2_PUBLIC_URL` before building and redeploy after changing it.
Existing R2 images work without reuploading. The hero uses a 264 KB WebP asset.

The mobile menu confines focus, makes background content inert while open,
restores focus on close and releases the background on desktop resize.
Testimonials rotate every seven seconds and restart that interval after manual
navigation. Mouse hover and keyboard focus pause rotation; touch interaction does
not leave the carousel paused. Reduced motion disables automatic rotation.
Desktop arrows and mobile swipe
provide manual navigation, including with reduced motion enabled. There is no
visible play/pause button; arrows are hidden on mobile.

The legacy photo reorder endpoint now validates its input, locks photo rows,
rejects missing photos or mixed albums, and commits or rolls back using one
checked-out PostgreSQL connection.

Run `node --test tests/launch-readiness.test.cjs` for slug validation, shared
contact quotas, throttling responses, and reorder commit/rollback regressions.
