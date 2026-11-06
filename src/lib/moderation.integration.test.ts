import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { describe, it, expect } from "vitest";

const databaseUrl = process.env.SUPABASE_DB_URL;
describe.skipIf(!databaseUrl)("transactional comment moderation", () => {
  it("rejects insults, creates warnings 1/3–3/3 and then rejects even a clean comment", async () => {
    if (!databaseUrl) return;
    const sql = postgres(databaseUrl, { max: 1 });
    const userId = randomUUID();
    const rollback = new Error("test rollback");
    try {
      await expect(sql.begin(async (tx) => {
        const [movie] = await tx`select id from public.movies limit 1`;
        if (!movie) throw new Error("A movie is required for this integration test");
        for (let n = 1; n <= 3; n++) {
          const [row] = await tx`select public.submit_moderated_comment(${userId}::uuid, ${movie.id}::uuid, 'Test', 'ahmoq', 'ahmoq') as result`;
          expect(row.result).toEqual({ ok: false, offense: true, strikes: n, blocked: n === 3 });
        }
        const [blocked] = await tx`select public.submit_moderated_comment(${userId}::uuid, ${movie.id}::uuid, 'Test', 'Yaxshi kino', null) as result`;
        expect(blocked.result).toEqual({ ok: false, blocked: true, strikes: 3 });
        const [counts] = await tx`select (select count(*)::int from public.comments where user_id = ${userId}::uuid) as comments, (select count(*)::int from public.notifications where user_id = ${userId}::uuid) as notifications`;
        expect(counts).toEqual({ comments: 0, notifications: 3 });
        throw rollback;
      })).rejects.toBe(rollback);
    } finally { await sql.end(); }
  });

  it("stores a clean comment without strikes or warnings", async () => {
    if (!databaseUrl) return;
    const sql = postgres(databaseUrl, { max: 1 });
    const userId = randomUUID();
    const rollback = new Error("test rollback");
    try {
      await expect(sql.begin(async (tx) => {
        const [movie] = await tx`select id from public.movies limit 1`;
        if (!movie) throw new Error("A movie is required for this integration test");
        const [row] = await tx`select public.submit_moderated_comment(${userId}::uuid, ${movie.id}::uuid, 'Test', 'Yaxshi kino', null) as result`;
        expect(row.result).toEqual({ ok: true });
        const [counts] = await tx`select (select count(*)::int from public.comments where user_id = ${userId}::uuid and body = 'Yaxshi kino') as comments, (select count(*)::int from public.comment_strikes where user_id = ${userId}::uuid) as strikes`;
        expect(counts).toEqual({ comments: 1, strikes: 0 });
        throw rollback;
      })).rejects.toBe(rollback);
    } finally { await sql.end(); }
  });
});