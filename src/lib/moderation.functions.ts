import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { findBannedWord, isCommentBlocked } from "./profanity";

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
        body: z.string().trim().min(1).max(2000),
      })
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<PostCommentResult> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: profile, error: profileError } = await context.supabase
      .from("profiles").select("display_name, tag").eq("id", context.userId).maybeSingle();
    if (profileError) throw new Error("Profilni tekshirib bo‘lmadi. Qayta urinib ko‘ring.");
    const nickname = (profile?.tag ? `@${profile.tag}` : profile?.display_name || "Foydalanuvchi").slice(0, 40);
    const { data: words, error: wordsError } = await supabaseAdmin.from("banned_words").select("word");
    if (wordsError) throw new Error("Izohni tekshirib bo‘lmadi. Qayta urinib ko‘ring.");
    const hit = findBannedWord(data.body, (words ?? []).map((w) => w.word));
    const { data: result, error } = await supabaseAdmin.rpc("submit_moderated_comment", {
      p_user_id: context.userId, p_movie_id: data.movie_id,
      p_nickname: nickname, p_body: data.body, p_matched_word: hit ?? undefined,
    });
    if (error) throw new Error("Izoh yuborilmadi. Qayta urinib ko‘ring.");
    return result as PostCommentResult;
  });

export const getMyCommentStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { count, error } = await (context.supabase as any)
      .from("comment_strikes")
      .select("id", { count: "exact", head: true })
      .is("forgiven_at", null)
      .eq("user_id", context.userId);
    if (error) throw new Error("Ogohlantirishlarni yuklab bo‘lmadi.");
    const strikes = count ?? 0;
    return { strikes, blocked: isCommentBlocked(strikes) };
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
    const { data, error } = await (context.supabase as any)
      .from("notifications")
      .select("id, title, body, read, created_at")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw new Error("Bildirishnomalarni yuklab bo‘lmadi.");
    return data ?? [];
  });

export const markNotificationsRead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { error } = await (context.supabase as any)
      .from("notifications")
      .update({ read: true })
      .eq("user_id", context.userId)
      .eq("read", false);
    if (error) throw new Error("Bildirishnomalarni yangilab bo‘lmadi.");
    return { ok: true as const };
  });

export const listBannedWords = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { data, error } = await (context.supabase as any)
      .from("banned_words")
      .select("id, word")
      .order("word");
    if (error) throw new Error("So‘zlarni yuklab bo‘lmadi.");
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
    const { error } = await (context.supabase as any).from("banned_words").delete().eq("id", data.id);
    if (error) throw new Error("So‘zni o‘chirib bo‘lmadi.");
    return { ok: true as const };
  });

export type OffenderDTO = { user_id: string; name: string | null; strikes: number; last: string };

export const listOffenders = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<OffenderDTO[]> => {
    await assertAdmin(context);
    const sb = context.supabase as any;
    const { data, error } = await sb
      .from("comment_strikes")
      .select("user_id, created_at")
      .is("forgiven_at", null)
      .order("created_at", { ascending: false })
      .limit(1000);
    if (error) throw new Error("Ogohlantirishlarni yuklab bo‘lmadi.");
    const map = new Map<string, OffenderDTO>();
    for (const r of data ?? []) {
      const cur = map.get(r.user_id);
      if (cur) cur.strikes++;
      else map.set(r.user_id, { user_id: r.user_id, name: null, strikes: 1, last: r.created_at });
    }
    const ids = [...map.keys()];
    if (ids.length) {
      const { data: profs, error: profileError } = await sb.from("profiles").select("id, display_name, tag").in("id", ids);
      if (profileError) throw new Error("Foydalanuvchilarni yuklab bo‘lmadi.");
      for (const p of profs ?? []) {
        const o = map.get(p.id);
        if (o) o.name = p.tag ? `@${p.tag}` : p.display_name;
      }
    }
    return [...map.values()];
  });

export const unblockCommentUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => z.object({ user_id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { error } = await context.supabase.rpc("unblock_comment_user", { p_user_id: data.user_id });
    if (error) throw new Error("Blokdan chiqarib bo‘lmadi. Qayta urinib ko‘ring.");
    return { ok: true as const };
  });

