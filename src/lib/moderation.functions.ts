import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { findBannedWord, STRIKE_LIMIT } from "./profanity";

async function assertAdmin(context: any) {
  const { data } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "admin",
  });
  if (data !== true) throw new Error("Forbidden");
}

export type PostCommentResult =
  | { ok: true }
  | { ok: false; offense: true; strikes: number; blocked: boolean }
  | { ok: false; blocked: true; strikes: number };

/** Signed-in comment posting with profanity filter and 3-strike block. */
export const postComment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z
      .object({
        movie_id: z.string().uuid(),
        nickname: z.string().trim().min(1).max(40),
        body: z.string().trim().min(1).max(2000),
      })
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<PostCommentResult> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const sb = supabaseAdmin as any;
    const { count } = await sb
      .from("comment_strikes")
      .select("id", { count: "exact", head: true })
      .eq("user_id", context.userId);
    const strikes = count ?? 0;
    if (strikes >= STRIKE_LIMIT) return { ok: false, blocked: true, strikes };

    const { data: words } = await sb.from("banned_words").select("word");
    const hit = findBannedWord(
      `${data.nickname} ${data.body}`,
      (words ?? []).map((w: any) => w.word),
    );
    if (hit) {
      const n = strikes + 1;
      const blocked = n >= STRIKE_LIMIT;
      await sb.from("comment_strikes").insert({
        user_id: context.userId,
        movie_id: data.movie_id,
        body: data.body,
        matched_word: hit,
      });
      const notes: any[] = [
        {
          user_id: context.userId,
          title: blocked ? "Izoh yozish bloklandi" : "Haqoratli so'z aniqlandi",
          body: blocked
            ? `Siz ${STRIKE_LIMIT} marta haqoratli so'z ishlatdingiz. Endi izoh yoza olmaysiz.`
            : `Izohingiz yuborilmadi. Ogohlantirish ${n}/${STRIKE_LIMIT}. ${STRIKE_LIMIT} martadan keyin izoh yozish yopiladi.`,
        },
      ];
      const { data: admins } = await sb.from("user_roles").select("user_id").eq("role", "admin");
      for (const a of admins ?? []) {
        notes.push({
          user_id: a.user_id,
          title: "Haqoratli izoh urinishi",
          body: `"${data.nickname}" «${hit}» so'zini ishlatdi (${n}/${STRIKE_LIMIT})${blocked ? " — bloklandi" : ""}.`,
        });
      }
      await sb.from("notifications").insert(notes);
      return { ok: false, offense: true, strikes: n, blocked };
    }

    const { error } = await sb
      .from("comments")
      .insert({ ...data, user_id: context.userId });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const getMyCommentStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { count } = await (context.supabase as any)
      .from("comment_strikes")
      .select("id", { count: "exact", head: true })
      .eq("user_id", context.userId);
    const strikes = count ?? 0;
    return { strikes, blocked: strikes >= STRIKE_LIMIT };
  });

export type NotificationDTO = {
  id: string;
  title: string;
  body: string | null;
  read: boolean;
  created_at: string;
};

export const listMyNotifications = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<NotificationDTO[]> => {
    const { data } = await (context.supabase as any)
      .from("notifications")
      .select("id, title, body, read, created_at")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(50);
    return data ?? [];
  });

export const markNotificationsRead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await (context.supabase as any)
      .from("notifications")
      .update({ read: true })
      .eq("user_id", context.userId)
      .eq("read", false);
    return { ok: true as const };
  });

export const listBannedWords = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { data } = await (context.supabase as any)
      .from("banned_words")
      .select("id, word")
      .order("word");
    return (data ?? []) as { id: string; word: string }[];
  });

export const addBannedWords = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ words: z.array(z.string().trim().min(2).max(60)).min(1).max(200) }).parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const rows = Array.from(new Set(data.words.map((w) => w.toLowerCase()))).map((word) => ({ word }));
    const { error } = await (context.supabase as any)
      .from("banned_words")
      .upsert(rows, { onConflict: "word", ignoreDuplicates: true });
    if (error) throw new Error(error.message);
    return { ok: true as const };
  });

export const removeBannedWord = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    await (context.supabase as any).from("banned_words").delete().eq("id", data.id);
    return { ok: true as const };
  });

export type OffenderDTO = { user_id: string; name: string | null; strikes: number; last: string };

export const listOffenders = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<OffenderDTO[]> => {
    await assertAdmin(context);
    const sb = context.supabase as any;
    const { data } = await sb
      .from("comment_strikes")
      .select("user_id, created_at")
      .order("created_at", { ascending: false })
      .limit(1000);
    const map = new Map<string, OffenderDTO>();
    for (const r of data ?? []) {
      const cur = map.get(r.user_id);
      if (cur) cur.strikes++;
      else map.set(r.user_id, { user_id: r.user_id, name: null, strikes: 1, last: r.created_at });
    }
    const ids = [...map.keys()];
    if (ids.length) {
      const { data: profs } = await sb.from("profiles").select("id, display_name, tag").in("id", ids);
      for (const p of profs ?? []) {
        const o = map.get(p.id);
        if (o) o.name = p.tag ? `@${p.tag}` : p.display_name;
      }
    }
    return [...map.values()];
  });

/** Admin: forgive a user (clear strikes, unblock). */
export const resetStrikes = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((i: unknown) => z.object({ user_id: z.string().uuid() }).parse(i))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    await (context.supabase as any).from("comment_strikes").delete().eq("user_id", data.user_id);
    return { ok: true as const };
  });
