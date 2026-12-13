# Connect Guestpaper to PostHog

The app is ready for a PostHog Cloud project. Events are off until you enable the integration and someone selects **Share usage events with PostHog**. Use fictional wedding content for the first run.

## Turn on staging

1. Create a **Guestpaper staging** project in PostHog. Copy its project token from Project settings. For US Cloud use `https://us.i.posthog.com`. For EU Cloud use `https://eu.i.posthog.com`. [PostHog project settings](https://posthog.com/docs/settings/projects)
2. Apply the [analytics migration](../supabase/migrations/20261213160000_guestpaper_analytics.sql) to the staging Supabase database. Use the same migration order as the [main setup instructions](../README.md#configure-a-new-supabase-project).
3. Add these values to `.env.local` or the Vercel **Preview** environment, then restart or redeploy.

   ```dotenv
   NEXT_PUBLIC_GUESTPAPER_ANALYTICS=1
   POSTHOG_PROJECT_TOKEN=phc_your_staging_project_token
   POSTHOG_HOST=https://us.i.posthog.com
   GUESTPAPER_ANALYTICS_ENVIRONMENT=preview
   GUESTPAPER_ANALYTICS_TRAFFIC=internal
   ```

4. Open the homepage and enable **Usage analytics** near the bottom. Open **Try the live demo**, send a photo for review and show it on screen. Open **Activity → Live** in the staging project. Search for `home_viewed`, `solo_demo_started`, `demo_story_sent` and `demo_story_published`. Repeat on a phone with a two-device sample to check room IDs. [PostHog Activity](https://posthog.com/docs/activity)
5. Repeat in a separate production project when ready. Set `GUESTPAPER_ANALYTICS_ENVIRONMENT=production` and set `GUESTPAPER_ANALYTICS_TRAFFIC=public` on the public deployment. Keep Stripe's test transactions filtered as `payment_mode=test`, including transactions from the public deployment. [Next.js environment variables](https://nextjs.org/docs/app/guides/environment-variables)

## How it works

Guestpaper sends manual browser events to `/api/analytics` on its own domain. The handler checks the user's choice, validates event names and property values, then sends them to the [PostHog Capture API](https://posthog.com/docs/api/capture-v1). The browser loads no PostHog script. Session replay, heatmaps, automatic clicks and raw URL collection stay off. The host has a separate browser identity from the guest and the display. Successful sign-in can link the host's browser identity to the verified Supabase user UUID. Disable stored IP and review data retention in the PostHog project settings. [PostHog data storage controls](https://posthog.com/docs/privacy/data-storage)

Table cards, projector QR codes, copied invitations and reminder links carry an optional placement label. Reports use the label to show where the link came from. An invitation forwarded from a table card still has the table-card label. Older or unlabelled links report `unknown`.

Guestpaper includes an analytics preference on each page when the integration is enabled. Turning it off stops new browser events and clears that browser's analytics IDs. Guest submission and checkout requests check the user's preference before attaching their IDs. An event already recorded for delivery may finish processing after the preference changes. Wedding editing, submissions, downloads and payments still use their usual providers and continue without analytics.

Story acceptance, Stripe session creation and the paid unlock each write an outbox row with an opaque event ID and the original timestamp. The request schedules delivery after responding. If PostHog is unavailable, the rows remain eligible for retry with increasing delays. If PostHog acknowledges a row, the app removes it. A permanent event rejection keeps a marked row for inspection. Host saves and moderation currently report the browser's confirmed response. Use Supabase as the source for totals across all weddings and to reconcile missing browser events.

You can set `CRON_SECRET` on the server and schedule an authenticated `GET /api/analytics/drain` to recover eligible rows during quiet periods. Send `Authorization: Bearer <CRON_SECRET>`. Use the environment that queued the events. The route claims up to 20 at a time and returns counts for claimed, sent and rejected rows. It can run repeatedly without exposing event details. Project dashboards can lag behind capture, so compare totals after delivery has settled.

```sql
select environment, event, rejected, count(*) as queued, min(occurred_at) as oldest
from public.guestpaper_analytics_outbox
group by environment, event, rejected
order by oldest;
```

## Build the first dashboard

Create **Guestpaper launch** in PostHog. To learn the tools on a small example, create an ordered two-step funnel with `solo_demo_started` and `demo_story_published`. Filter both steps to `mode=solo_demo` and `onboarding_version=live_wall_v1` and use a one-minute conversion window. Break it down by `device_class`. In production filter to `environment=production` and `traffic_type=public`. [PostHog funnels](https://posthog.com/docs/product-analytics/funnels)

Add the queries below as separate SQL Insights to count attempts, drafts and weddings directly. The queries start with real production traffic. Change the two filters to `environment='preview'` and `traffic_type='internal'` when testing in staging. [PostHog SQL](https://posthog.com/docs/sql)

### First demo photo on screen within one minute

```sql
WITH attempts AS (
    SELECT
        toString(properties.attempt_id) AS attempt_id,
        countIf(event = 'solo_demo_started') AS starts,
        countIf(event = 'demo_story_published' AND toFloat(properties.duration_ms) <= 60000) AS photos_in_minute
    FROM events
    WHERE timestamp >= now() - INTERVAL 30 DAY
      AND properties.environment = 'production' AND properties.traffic_type = 'public'
      AND properties.mode = 'solo_demo' AND properties.attempt_id IS NOT NULL
      AND properties.onboarding_version = 'live_wall_v1'
      AND event IN ('solo_demo_started', 'demo_story_published')
    GROUP BY attempt_id
)
SELECT
    countIf(starts > 0) AS started_attempts,
    countIf(starts > 0 AND photos_in_minute > 0) AS photos_within_one_minute,
    round(100.0 * photos_within_one_minute / nullIf(started_attempts, 0), 1) AS conversion_pct
FROM attempts
```

### First wedding saved within seven days

```sql
WITH drafts AS (
    SELECT
        toString(properties.draft_key) AS draft_id,
        countIf(event = 'host_draft_started') AS starts,
        countIf(event = 'host_wedding_saved') AS saves,
        minIf(timestamp, event = 'host_draft_started') AS started_at,
        minIf(timestamp, event = 'host_wedding_saved') AS saved_at
    FROM events
    WHERE timestamp >= now() - INTERVAL 30 DAY
      AND properties.environment = 'production' AND properties.traffic_type = 'public'
      AND properties.draft_key IS NOT NULL
      AND event IN ('host_draft_started', 'host_wedding_saved')
    GROUP BY draft_id
)
SELECT
    count() AS eligible_drafts,
    countIf(saves > 0 AND saved_at >= started_at AND saved_at <= started_at + INTERVAL 7 DAY) AS saved_in_seven_days,
    round(100.0 * saved_in_seven_days / nullIf(eligible_drafts, 0), 1) AS conversion_pct
FROM drafts
WHERE starts > 0 AND started_at <= now() - INTERVAL 7 DAY
```

### Guest joins and participation by room

```sql
WITH room_visitors AS (
    SELECT
        toString(properties.room_id) AS room_id,
        distinct_id,
        countIf(event = 'guest_join_viewed' AND properties.join_state = 'open') AS eligible_joins,
        countIf(event = 'guest_story_submitted') AS submissions,
        minIf(timestamp, event = 'guest_join_viewed' AND properties.join_state = 'open') AS joined_at,
        minIf(timestamp, event = 'guest_story_submitted') AS submitted_at
    FROM events
    WHERE timestamp >= now() - INTERVAL 30 DAY
      AND properties.environment = 'production' AND properties.traffic_type = 'public'
      AND properties.mode = 'live' AND properties.room_id IS NOT NULL
      AND event IN ('guest_join_viewed', 'guest_story_submitted')
    GROUP BY room_id, distinct_id
)
SELECT room_id,
    count() AS eligible_guest_browsers,
    countIf(submissions > 0 AND submitted_at >= joined_at AND submitted_at <= joined_at + INTERVAL 30 MINUTE) AS guest_browsers_with_submission,
    round(100.0 * guest_browsers_with_submission / nullIf(eligible_guest_browsers, 0), 1) AS conversion_pct
FROM room_visitors
WHERE eligible_joins > 0 AND joined_at <= now() - INTERVAL 30 MINUTE
GROUP BY room_id
ORDER BY eligible_guest_browsers DESC
```

### Test checkout by wedding

```sql
WITH weddings AS (
    SELECT
        toString(properties.wedding_id) AS wedding_id,
        countIf(event = 'edition_offer_viewed') AS offer_views,
        countIf(event = 'checkout_started') AS checkout_sessions,
        countIf(event = 'wedding_edition_unlocked') AS unlocks
    FROM events
    WHERE timestamp >= now() - INTERVAL 30 DAY
      AND properties.environment = 'production' AND properties.traffic_type = 'public'
      AND properties.payment_mode = 'test' AND properties.wedding_id IS NOT NULL
      AND event IN ('edition_offer_viewed', 'checkout_started', 'wedding_edition_unlocked')
    GROUP BY wedding_id
)
SELECT
    countIf(offer_views > 0) AS weddings_with_offer_view,
    countIf(checkout_sessions > 0) AS weddings_with_checkout_session,
    countIf(unlocks > 0) AS weddings_unlocked_in_test_mode
FROM weddings
```

For reception monitoring, add Trends cards for `guest_story_submitted`, `story_moderation_applied` filtered to `action=approve`, and `screen_first_story_rendered` filtered to `iframe_preview=false`. For keepsakes, add an ordered funnel with `pdf_generation_requested`, `pdf_preview_ready` and `pdf_download_started`, filtered to `edition_type=full`. Keep the `export_id` constant across its steps. Add a separate `pdf_export_failed` trend by `stage`. Check Supabase for weddings with zero activity and Stripe for payment reconciliation.

## Run the local checks

```powershell
npm run typecheck
npm test
$env:TEST_ANALYTICS = '1'
npm run test:e2e -- e2e/analytics.spec.ts --workers=1
```

Set `$env:TEST_BROWSER = 'chrome'` first if you are using an installed copy of Chrome.

The analytics Playwright test uses a local PostHog receiver and Supabase stubs. PGlite tests run the actual database triggers and check that a story retry and a repeat Stripe fulfillment queue one event per result. Once you connect a real project, repeat the staged Activity check to verify ingestion, profile linking and the saved SQL insights against that project.
