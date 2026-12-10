import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { beforeEach, describe, it, expect } from "vitest";

const databaseUrl = process.env["SUPABASE_DB_URL"];
describe.skipIf(!databaseUrl)("transactional comment moderation", () => {
  beforeEach(async (context) => {
    if (!databaseUrl) return;
    const sql = postgres(databaseUrl, { max: 1 });
    try {
      const [permission] = await sql`select has_function_privilege(current_user, 'public.submit_moderated_comment(uuid,uuid,text,text,text)', 'EXECUTE') and has_function_privilege(current_user, 'public.unblock_comment_user(uuid)', 'EXECUTE') as allowed`;
      // The sandbox connection intentionally cannot invoke service-only moderation.
      // Exercise those rules through authenticated browser tests in that environment.
      if (!permission?.allowed) context.skip();
    } finally { await sql.end(); }
  });
  it("only an admin can unblock a commenter", async () => {
    if (!databaseUrl) return;
    const sql = postgres(databaseUrl, { max: 1 });
    try {
      await expect(sql.begin(async (tx) => {
        await tx`select set_config('request.jwt.claim.sub', ${randomUUID()}, true)`;
        await tx`select public.unblock_comment_user(${randomUUID()}::uuid)`;
      })).rejects.toThrow("Forbidden");
    } finally { await sql.end(); }
  });

  it("admin unblocking keeps three past strikes, allows a clean comment, and restarts warnings at one", async () => {
    if (!databaseUrl) return;
    const sql = postgres(databaseUrl, { max: 1 });
    const userId = randomUUID();
    const rollback = new Error("test rollback");
    try {
      await expect(sql.begin(async (tx) => {
        const [movie] = await tx`select id from public.movies limit 1`;
        const [admin] = await tx`select user_id from public.user_roles where role = 'admin' limit 1`;
        if (!movie || !admin) throw new Error("A movie and admin are required");
        for (let n = 1; n <= 3; n++) await tx`select public.submit_moderated_comment(${userId}::uuid, ${movie.id}::uuid, 'Test', 'ahmoq', 'ahmoq')`;
        await tx`select set_config('request.jwt.claim.sub', ${admin.user_id}, true)`;
        const [unblocked] = await tx`select public.unblock_comment_user(${userId}::uuid) as result`;
        expect(unblocked?.result).toEqual({ ok: true, strikes: 0, blocked: false });
        const [history] = await tx`select count(*)::int as total, count(*) filter (where forgiven_at is null)::int as active from public.comment_strikes where user_id = ${userId}::uuid`;
        expect(history).toEqual({ total: 3, active: 0 });
        const [clean] = await tx`select public.submit_moderated_comment(${userId}::uuid, ${movie.id}::uuid, 'Test', 'Yaxshi kino', null) as result`;
        expect(clean?.result).toEqual({ ok: true });
        const [warning] = await tx`select public.submit_moderated_comment(${userId}::uuid, ${movie.id}::uuid, 'Test', 'ahmoq', 'ahmoq') as result`;
        expect(warning?.result).toEqual({ ok: false, offense: true, strikes: 1, blocked: false });
        const [notice] = await tx`select count(*)::int as count from public.notifications where user_id = ${userId}::uuid and title = 'Izoh yozish qayta ochildi'`;
        expect(notice?.count).toBe(1);
        throw rollback;
      })).rejects.toBe(rollback);
    } finally { await sql.end(); }
  });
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