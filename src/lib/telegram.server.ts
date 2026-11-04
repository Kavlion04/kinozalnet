// Server-only Telegram helpers (gateway calls + broadcast to bot subscribers).
export const SITE_URL = "https://kinozalnet.lovable.app";

export async function tgCall(method: string, payload: unknown) {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const tgKey = process.env["TELEGRAM_API_KEY"];
  if (!lovableKey || !tgKey) throw new Error("Telegram credentials are not configured");
  const res = await fetch(`https://connector-gateway.lovable.dev/telegram/${method}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${lovableKey}`,
      "X-Connection-Api-Key": tgKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    console.error(`Telegram ${method} failed [${res.status}]: ${await res.text()}`);
    return false;
  }
  return true;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** "🔥 Premyera!" kartochkasi: rasm + nomi, yil · janrlar, saytga tugma. */
export function premiereCaption(m: { title: string; year: number | null; genre?: string[] | null }) {
  const meta = [m.year ? String(m.year) : null, (m.genre ?? []).slice(0, 3).join(" ") || null]
    .filter(Boolean)
    .join(" · ");
  return `🔥 <b>Premyera!</b>\n\n🎬 <b>${esc(m.title)}</b>${meta ? `\n${esc(meta)}` : ""}\n\n🌐 Saytimizda tomosha qiling!`;
}

export async function notifyNewMovie(movie: {
  id: string;
  title: string;
  year: number | null;
  type: string;
  hasVideo: boolean;
  genre?: string[] | null;
  poster_url?: string | null;
  backdrop_url?: string | null;
}): Promise<number> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: subs } = await (supabaseAdmin.from("telegram_subscribers") as any)
    .select("chat_id")
    .eq("active", true)
    .limit(2000);
  const rows: { chat_id: number }[] = subs ?? [];
  if (rows.length === 0) return 0;

  // Rasm: avval poster, bo'lmasa backdrop. Storage yo'li bo'lsa — imzolangan havola.
  let photo = String(movie.poster_url || movie.backdrop_url || "").trim();
  if (photo && !/^https?:\/\//i.test(photo)) {
    const { data: signed } = await supabaseAdmin.storage
      .from("posters")
      .createSignedUrl(photo.replace(/^posters\/+/, ""), 60 * 60 * 24);
    photo = signed?.signedUrl ?? "";
  }

  const caption = premiereCaption(movie);
  const reply_markup = {
    inline_keyboard: [
      [{ text: "🌐 Saytda tomosha qilish", url: `${SITE_URL}/movie/${movie.id}` }],
      [{ text: "▶️ Botda ko'rish", callback_data: `mv:${movie.id}` }],
    ],
  };

  let sent = 0;
  for (const r of rows) {
    let ok = false;
    if (photo) {
      ok = await tgCall("sendPhoto", {
        chat_id: r.chat_id,
        photo,
        caption,
        parse_mode: "HTML",
        reply_markup,
      });
    }
    if (!ok) {
      ok = await tgCall("sendMessage", {
        chat_id: r.chat_id,
        text: caption,
        parse_mode: "HTML",
        reply_markup,
      });
    }
    if (ok) sent++;
  }
  return sent;
}
