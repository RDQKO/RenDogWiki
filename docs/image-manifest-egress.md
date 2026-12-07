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
