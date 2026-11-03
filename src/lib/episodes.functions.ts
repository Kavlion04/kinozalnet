import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";

export type EpisodeDTO = {
  id: string;
  movie_id: string;
  season: number;
  episode_number: number;
  title: string | null;
  video_url: string | null;
  full_youtube_id: string | null;
  subtitles_url: string | null;
  duration_minutes: number | null;
  has_telegram: boolean;
};

function serverClient() {
  const key = process.env.SUPABASE_PUBLISHABLE_KEY!;
  return createClient<Database>(process.env.SUPABASE_URL!, key, {
    auth: { persistSession: false, autoRefreshToken: false, storage: undefined },
    global: {
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`)
          h.delete("Authorization");
        h.set("apikey", key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
}

const toDto = (r: any): EpisodeDTO => ({
  id: r.id,
  movie_id: r.movie_id,
  season: r.season,
  episode_number: r.episode_number,
  title: r.title ?? null,
  video_url: r.video_url ?? null,
  full_youtube_id: r.full_youtube_id ?? null,
  subtitles_url: r.subtitles_url ?? null,
  duration_minutes: r.duration_minutes ?? null,
  has_telegram: Boolean(r.telegram_file_id),
});

export const listEpisodes = createServerFn({ method: "GET" })
  .validator((input: unknown) => z.object({ movie_id: z.string().uuid() }).parse(input))
  .handler(async ({ data }): Promise<EpisodeDTO[]> => {
    const { data: rows, error } = await serverClient()
      .from("episodes")
      .select("*")
      .eq("movie_id", data.movie_id)
      .order("season")
      .order("episode_number")
      .limit(2000);
    if (error) throw new Error(error.message);
    return (rows ?? []).map(toDto);
  });

async function ensureAdmin(context: { supabase: any; userId: string }) {
  const { data: isAdmin } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "admin",
  });
  if (isAdmin !== true) throw new Error("Faqat adminlar uchun");
}

const fields = {
  movie_id: z.string().uuid(),
  season: z.number().int().min(1).max(100).default(1),
  episode_number: z.number().int().min(1).max(5000),
  title: z.string().max(200).optional().nullable(),
  video_url: z.string().max(600).optional().nullable(),
  full_youtube_id: z.string().max(30).optional().nullable(),
  subtitles_url: z.string().max(600).optional().nullable(),
  duration_minutes: z.number().int().min(1).max(1000).optional().nullable(),
};

export const saveEpisode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) =>
    z.object({ id: z.string().uuid().optional(), ...fields }).parse(input),
  )
  .handler(async ({ data, context }): Promise<{ id: string }> => {
    await ensureAdmin(context as any);
    const { id, ...row } = data;
    const sb = context.supabase as any;
    const res = id
      ? await sb.from("episodes").update(row).eq("id", id).select("id").single()
      : await sb
          .from("episodes")
          .upsert(row, { onConflict: "movie_id,season,episode_number" })
          .select("id")
          .single();
    if (res.error) {
      if (/duplicate|unique/i.test(res.error.message))
        throw new Error("Bu raqamli qism allaqachon bor");
      throw new Error(res.error.message);
    }
    return { id: res.data.id };
  });

export const deleteEpisode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    await ensureAdmin(context as any);
    const { error } = await (context.supabase as any).from("episodes").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
