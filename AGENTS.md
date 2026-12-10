<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Store private avatar object paths in `profiles.avatar_url` and resolve short-lived signed URLs in authenticated UI, so profile photos remain protected.
- Series episodes live in `public.episodes` (one row per season/episode of a `movies` row); the site, admin panel and Telegram bot all read episodes from there, so a title with episodes is treated as a series everywhere.
- Router uses setupRouterSsrQueryIntegration so loader-fetched query data hydrates on the client (prevents hydration mismatches and duplicate fetches).
- Comments must be submitted through authenticated moderation; a service-only transactional database function serializes each user's strikes, rejects violations, and writes notifications atomically to prevent bypasses and concurrent strike races.
- Notification surfaces share a user-scoped query and foreground-only polling, so menu counts and alerts stay consistent without duplicating requests.
- Comment unblocking forgives strikes without deleting history and shares the submission transaction lock; this prevents concurrent resets from bypassing moderation.
- Video playback uses native byte-range loading, resolves storage references only when needed, and exposes retryable failures instead of endless buffering; source MP4s should be fast-start H.264/AAC for prompt playback.
