# Image manifest Egress optimization

The public `/api/image/replacements` route previously bypassed the existing Next.js Data Cache and read the complete image registry for every request. It now calls an error-propagating cached reader shared with SSR. The existing 60-second revalidation and mutation tag are retained; HTTP responses remain `no-store`. SSR retains its availability fallback, while failed API cache misses remain HTTP 503 so clients retain their last successful registry.

The cached reader coalesces concurrent callers within one process. Invalidation detaches any pre-write pending read, allowing the post-write refresh to start independently. This does not claim to coalesce misses across every Vercel worker or region; shared cache behavior and invalidation propagation still depend on the deployment platform.

The SQL returns historical aliases and current style assignments as separate sets in a single statement. Historical keys are retained, but style URLs are no longer repeated once per historical key. This preserves one-statement snapshot consistency and the existing manifest response shape. The browser also shares the successor request when several forced refreshes were waiting for the same older request. New writes arriving during that successor still schedule another fresh read.

## Reproducible local evidence

`node --test tests/image-manifest-cache.test.cjs` verifies:

- 30 concurrent API requests followed by 10 sequential requests cause one underlying read in an isolated Next Data Cache contract double. Post-write tag invalidation causes a new read; failures return 503, and recovery works without caching a successful empty result.
- Real PostgreSQL-compatible PGlite executes both the original and optimized SQL on the same synthetic fixture: 100 historical keys, one base image and two assigned styles. The resulting alias and style dictionaries are identical.
- That fixture returns 206 rows / 21,580 string bytes before and 104 rows / 7,115 string bytes after: about 67% fewer string bytes per uncached read. These count UTF-8 string values, excluding protocol overhead; they are not measured network Egress.

Existing image replacement tests cover ownership, revision conflicts, lost commit acknowledgement, upload/transaction failures, historical URLs, variant assignments and deletion. Browser-component tests verify style switching, forced refresh ordering, merged forced refreshes and retaining the last successful mapping after a 503.

No hosted database, uploaded files, credentials, UI styling or production configuration is modified by these tests. Document queries, connection initialization, ETags and incremental registry APIs are outside this patch.

## Deployment verification still required

Compare image mapping query call-count deltas and returned-byte estimates under similar visits and assignment activity. Do not reset shared statistics. Observe daily Supabase Egress and Vercel API requests over 12–24 hours, accounting for reporting delay, traffic and uploads. This patch does not establish how much of the reported daily spike came from this query, nor guarantee a daily percentage reduction. Deployment-wide freshness and cold-miss concurrency require observation after deployment.

## CloudFront read-path preview

1. Start an isolated fixture database and Preview deployment with the setting below unset. Seed it with historical image aliases and style variants that point to public managed image URLs. Save the JSON body from its GET /api/image/replacements route. Export only the public aliases and variants maps.
2. Upload the JSON to a unique test object in the existing S3 bucket under images/_preview/. Use Content-Type application/json and a short Cache-Control lifetime such as public, max-age=30. Confirm that the object's CloudFront URL returns 200 and the fixture JSON. A new object key for each snapshot also avoids serving a cached prior fixture during the test.
3. Set IMAGE_MANIFEST_PREVIEW_URL to that HTTPS object URL in Vercel's Preview environment for this branch, then redeploy the Preview. The origin must match NEXT_PUBLIC_CDN_BASE (or the default image CDN) and the path must be /images/_preview/<filename>.json. Use a simple filename with letters, numbers, periods, hyphens or underscores. Vercel must expose its system variables so the app receives VERCEL_ENV=preview. Use an isolated database and bucket for write tests. The flag only changes how the manifest is read. It does not isolate the database or disable existing editing endpoints.
4. Load the page, check old references and each image style, then revisit the route. Confirm that sending its returned ETag in If-None-Match produces 304 on unchanged data. Compare the image-manifest SQL call count with the baseline, including a cold instance. Other page queries are outside this measurement.
5. To test an updated snapshot, publish a new fixture and point the Preview at the new object. Remove the environment variable and redeploy to return to the database path.

The feature is disabled on Vercel Production. The Preview serves a manually published snapshot. Publication on image writes, retries and deletion invalidation are required before a live rollout. If the object is unavailable or invalid, the Preview API returns 503 and an open browser keeps its last valid mapping.

### Verify a protected Preview

Open `/api/image/replacements/check` on the Preview in an authorized browser. Optionally append `#` and the 64-character SHA-256 digest of the normalized API response (compact JSON, no trailing newline). The browser checks the first response body against the ETag, checks the optional digest, then requests the same API with If-None-Match and expects an empty 304. The page makes no external reports. It returns 404 outside Preview and reports a missing variable before calling the API.

The server can reuse a validated copy for 10 seconds on initial renders. After that the layout waits at most 900 ms for revalidation. On a timeout or a transient origin failure it can reuse data validated within 60 seconds for the same URL. If none is available, original images can briefly appear. Both cases omit the initial ETag so the browser retries. The API continues to revalidate with an 8-second timeout. A missing or invalid object clears the server copy. These time limits do not override the CDN's own object lifetime or refresh a manually published file.

### Scope of the pilot

In a read-only comparison on 2026-12-13 KST the database and published snapshot had the same digest over 558 aliases and 379 assignments (298 vanilla, 81 3D). The current SQL returned 246,675 UTF-8 bytes of string values per full registry read. This excludes protocol overhead. The number of SQL calls depends on cache misses and writes. A 304 saves response-body bytes on the browser request but still involves the application and an origin check. Total Supabase and Vercel usage require separate measurements.

### Private publication follow-up

The separate, opt-in [publication runbook](review/publication/README.md) covers automatic updates, staged reads and rollback. The manual CloudFront URL remains a Preview-only check. A configured publisher in publish mode reads the original database path. The Preview check verifies the response source and rejects a database fallback.
