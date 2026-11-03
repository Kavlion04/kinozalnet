import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { createHash, timingSafeEqual } from "crypto";

const SITE_URL = "https://kinozalnet.lovable.app";

function deriveSecret(key: string) {
  return createHash("sha256").update(`telegram-webhook:${key}`).digest("base64url");
}

function safeEqual(a: string, b: string) {
  const l = Buffer.from(a);
  const r = Buffer.from(b);
  return l.length === r.length && timingSafeEqual(l, r);
}

function publicClient() {
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
  return createClient(process.env["SUPABASE_URL"]!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input: any, init: any) => {
        const h = new Headers(init?.headers);
        if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`)
          h.delete("Authorization");
        h.set("apikey", key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
}

type InlineKeyboard = { text: string; url?: string; callback_data?: string }[][];

/** Tugmalarni o'zgarishsiz qoldiradi — kino chatning o'ziga yuboriladi, alohida sahifa ochilmaydi. */
function toWebApp(keyboard: any[][]): any[][] {
  return keyboard;
}

async function sendMessage(chatId: number, text: string, rawKeyboard?: InlineKeyboard) {
  const keyboard = rawKeyboard ? toWebApp(rawKeyboard) : undefined;
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const tgKey = process.env["TELEGRAM_API_KEY"];
  if (!lovableKey || !tgKey) throw new Error("Telegram credentials are not configured");
  const res = await fetch("https://connector-gateway.lovable.dev/telegram/sendMessage", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${lovableKey}`,
      "X-Connection-Api-Key": tgKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: "HTML",
      disable_web_page_preview: false,
      ...(keyboard ? { reply_markup: { inline_keyboard: keyboard } } : {}),
    }),
  });
  if (!res.ok) {
    const body = await res.text();
    console.error(`Telegram sendMessage failed [${res.status}]: ${body}`);
  }
}

async function tg(method: string, payload: any) {
  if (method === "editMessageText" && payload?.reply_markup?.inline_keyboard) {
    payload = {
      ...payload,
      reply_markup: { inline_keyboard: toWebApp(payload.reply_markup.inline_keyboard) },
    };
  }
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
  if (!res.ok) console.error(`Telegram ${method} failed [${res.status}]: ${await res.text()}`);
}

async function searchMovies(q: string) {
  const sb = publicClient();
  return await sb
    .from("movies")
    .select("id, title, year, type, rating, duration_minutes, poster_url, video_url, full_youtube_id, telegram_file_id")
    .ilike("title", `%${q}%`)
    .limit(10);
}

const hasVideo = (m: any) => Boolean(m.video_url || m.full_youtube_id || m.telegram_file_id);
const esc = (v: unknown) =>
  String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const TYPE_ICON: Record<string, string> = {
  Film: "🎬", Serial: "📺", Anime: "🌸", "K-Drama": "💜", Multfilm: "🧸", Hujjatli: "🌍",
};
const icon = (t: string) => TYPE_ICON[t] ?? "🎬";
const dur = (min: number | null | undefined) => {
  if (!min) return "";
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? (m ? `${h} soat ${m} daq` : `${h} soat`) : `${m} daq`;
};
const stars = (r: number | null | undefined) => {
  if (r == null) return "";
  const n = Math.round(Number(r) / 2);
  return `${"★".repeat(n)}${"☆".repeat(5 - n)} <b>${Number(r).toFixed(1)}</b>`;
};
const metaLine = (m: any) =>
  [m.year ? `📅 ${m.year}` : null, m.rating != null ? `⭐ ${Number(m.rating).toFixed(1)}` : null,
    m.duration_minutes ? `⏱ ${dur(m.duration_minutes)}` : null]
    .filter(Boolean)
    .join("  ·  ");

/** Kino kartochkasi matni — chiroyli, bir xil ko'rinishda. */
function movieCaption(m: any, maxDesc = 600) {
  const lines = [`${icon(m.type)} <b>${esc(m.title).toUpperCase()}</b>`];
  if (m.original_title && m.original_title !== m.title) lines.push(`<i>${esc(m.original_title)}</i>`);
  lines.push("");
  if (m.rating != null) lines.push(stars(m.rating));
  const info = [m.year ? `📅 ${m.year}` : null, m.type ? `🎞 ${esc(m.type)}` : null,
    m.duration_minutes ? `⏱ ${dur(m.duration_minutes)}` : null].filter(Boolean);
  if (info.length) lines.push(info.join("   "));
  const g = (m.genre ?? []) as string[];
  if (g.length) lines.push(`🏷 ${g.slice(0, 4).map((x) => `#${esc(x).replace(/[\s-]+/g, "_")}`).join(" ")}`);
  if (m.description) {
    const d = String(m.description);
    lines.push("", `<blockquote expandable>${esc(d.length > maxDesc ? d.slice(0, maxDesc) + "…" : d)}</blockquote>`);
  }
  lines.push("", "🍿 <b>Kinozal</b> · @KinozalX_bot");
  return lines.join("\n");
}

const PAGE_SIZE = 6;

/** Bir sahifa kinolar: janr bo'yicha (bo'sh bo'lsa hammasi), video borlari birinchi. */
async function browsePage(page: number, genre: string) {
  const sb = publicClient();
  let q = sb
    .from("movies")
    .select("id, title, year, type, rating, duration_minutes, video_url, full_youtube_id, telegram_file_id", { count: "exact" })
    .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);
  if (genre === "top") q = q.order("rating", { ascending: false, nullsFirst: false });
  else if (genre === "new") q = q.order("year", { ascending: false, nullsFirst: false });
  else if (genre.startsWith("t=")) q = q.eq("type", genre.slice(2));
  else if (genre) q = q.contains("genre", [genre]);
  const { data, count, error } = await q.order("created_at", { ascending: false });
  return { rows: (data ?? []) as any[], total: count ?? 0, error };
}

function browseView(rows: any[], total: number, page: number, genre: string) {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const head =
    genre === "top" ? "⭐ <b>Top kinolar</b>"
    : genre === "new" ? "🆕 <b>Premyeralar</b>"
    : genre.startsWith("t=") ? `${icon(genre.slice(2))} <b>${esc(genre.slice(2))}</b>`
    : genre ? `🏷 <b>${esc(genre)}</b>` : "🍿 <b>Barcha kinolar</b>";
  const text =
    rows.length === 0
      ? `${head}\n\n😕 Bu bo'limda hozircha kino yo'q.`
      : `${head}\n<i>${total} ta kino · ${page + 1}/${pages}-sahifa</i>\n━━━━━━━━━━━━━━━\n\n${rows
          .map((m, i) => {
            const meta = metaLine(m);
            return `<b>${page * PAGE_SIZE + i + 1}.</b> ${icon(m.type)} <b>${esc(m.title)}</b>${meta ? `\n      <i>${meta}</i>` : ""}`;
          })
          .join("\n\n")}\n\n👇 <i>Kinoni tanlang — video shu chatga keladi</i>`;
  const keyboard: any[][] = [];
  for (let i = 0; i < rows.length; i += 2) {
    keyboard.push(
      rows.slice(i, i + 2).map((m, j) => ({
        text: `${page * PAGE_SIZE + i + j + 1}. ${String(m.title).slice(0, 22)}`,
        callback_data: `mv:${m.id}`,
      })),
    );
  }
  const nav: any[] = [];
  if (page > 0) nav.push({ text: "◀️ Oldingi", callback_data: `br:${page - 1}:${genre}` });
  if (page + 1 < pages) nav.push({ text: "Keyingi ▶️", callback_data: `br:${page + 1}:${genre}` });
  if (nav.length) keyboard.push(nav);
  keyboard.push([
    { text: "🏷 Janrlar", callback_data: "genres" },
    { text: "⭐ Top", callback_data: "br:0:top" },
    { text: "🆕 Yangi", callback_data: "br:0:new" },
  ]);
  return { text, keyboard };
}

async function genresKeyboard() {
  const sb = publicClient();
  const { data } = await sb.from("genres").select("name").order("name").limit(40);
  const names = (data ?? []).map((g: any) => String(g.name));
  const rows: any[][] = [];
  for (let i = 0; i < names.length; i += 2) {
    rows.push(
      names.slice(i, i + 2).map((n) => ({ text: n, callback_data: `br:0:${n.slice(0, 40)}` })),
    );
  }
  rows.push([{ text: "🎬 Hammasi", callback_data: "br:0:" }]);
  return rows;
}

/** Telegram API chaqiruvi — javob JSON'ini qaytaradi (yoki null). */
async function tgJson(method: string, payload: any): Promise<any | null> {
  const res = await fetch(`https://connector-gateway.lovable.dev/telegram/${method}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env["LOVABLE_API_KEY"]}`,
      "X-Connection-Api-Key": process.env["TELEGRAM_API_KEY"]!,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    console.error(`Telegram ${method} failed [${res.status}]: ${await res.text()}`);
    return null;
  }
  return await res.json().catch(() => null);
}

/** Yuborilgan videoning file_id sini saqlaydi — keyingi safar bir zumda yuboriladi. */
async function rememberFileId(supabaseAdmin: any, movieId: string, result: any) {
  const fid = result?.result?.video?.file_id ?? result?.result?.document?.file_id;
  if (fid) {
    await (supabaseAdmin.from("movies") as any).update({ telegram_file_id: fid }).eq("id", movieId);
  }
}

/** Chat admin sifatida ulanganmi va hali ham admin rolidami — tekshiradi. */
async function getTelegramAdmin(supabaseAdmin: any, chatId: number) {
  const { data: row } = await (supabaseAdmin.from("telegram_admins") as any)
    .select("chat_id, user_id, pending_file_id")
    .eq("chat_id", chatId)
    .maybeSingle();
  if (!row) return null;
  const { data: isAdmin } = await (supabaseAdmin.rpc as any)("has_role", {
    _user_id: row.user_id,
    _role: "admin",
  });
  return isAdmin === true ? row : null;
}

const MOVIE_COLS =
  "id, title, original_title, year, type, rating, genre, duration_minutes, description, poster_url, video_url, full_youtube_id, telegram_file_id";

const movieKeyboard = (m: any) => ({
  inline_keyboard: [
    [
      { text: "➕ To'plamga", url: `${SITE_URL}/movie/${m.id}?add=1` },
      { text: "📤 Ulashish", url: `https://t.me/share/url?url=${encodeURIComponent(`https://t.me/KinozalX_bot?start=movie_${m.id}`)}&text=${encodeURIComponent(`🎬 ${m.title} — Kinozal'da tomosha qiling`)}` },
    ],
    [{ text: "🎬 Boshqa kinolar", callback_data: "br:0:" }],
  ],
});

/** Botga yuklangan videoni (file_id) chatga yuboradi. */
async function sendByFileId(chatId: number, m: any) {
  const caption = movieCaption(m, 500);
  await tg("sendChatAction", { chat_id: chatId, action: "upload_video" });
  const r = await tgJson("sendVideo", {
    chat_id: chatId, video: m.telegram_file_id, caption, parse_mode: "HTML",
    supports_streaming: true, reply_markup: movieKeyboard(m),
  });
  if (r?.ok) return true;
  const d = await tgJson("sendDocument", {
    chat_id: chatId, document: m.telegram_file_id, caption, parse_mode: "HTML", reply_markup: movieKeyboard(m),
  });
  return Boolean(d?.ok);
}

/** Kutilayotgan videoni tanlangan kinoga biriktiradi va so'raganlarga darhol yuboradi. */
async function attachVideo(supabaseAdmin: any, chatId: number, movieId: string) {
  const row = await getTelegramAdmin(supabaseAdmin, chatId);
  if (!row?.pending_file_id) {
    await sendMessage(chatId, "❌ Avval video faylni yuboring.");
    return;
  }
  const { data: mv, error } = await (supabaseAdmin.from("movies") as any)
    .update({ telegram_file_id: row.pending_file_id })
    .eq("id", movieId)
    .select(MOVIE_COLS)
    .maybeSingle();
  await (supabaseAdmin.from("telegram_admins") as any).update({ pending_file_id: null }).eq("chat_id", chatId);
  if (error || !mv) {
    await sendMessage(chatId, "❌ Biriktirib bo'lmadi. Qayta urinib ko'ring.");
    return;
  }
  const { data: reqs } = await (supabaseAdmin.from("telegram_movie_requests") as any)
    .select("chat_id")
    .eq("movie_id", movieId)
    .limit(200);
  let sent = 0;
  for (const r of reqs ?? []) {
    const cid = Number(r.chat_id);
    await tg("sendMessage", {
      chat_id: cid, parse_mode: "HTML",
      text: `🎉 <b>Siz kutgan kino keldi!</b>\n${icon(mv.type)} ${esc(mv.title)}`,
    });
    if (await sendByFileId(cid, mv)) sent++;
  }
  await (supabaseAdmin.from("telegram_movie_requests") as any).delete().eq("movie_id", movieId);
  await sendMessage(
    chatId,
    `✅ <b>Video biriktirildi</b>\n${icon(mv.type)} ${esc(mv.title)}\n\n${
      sent ? `📨 Kutayotgan ${sent} ta foydalanuvchiga yuborildi.\n` : ""
    }Endi har kim bosganda video darhol keladi.`,
  );
}

// ===================== Seriallar: qismlar =====================

const EP_PAGE = 30;
const EP_COLS = "id, movie_id, season, episode_number, title, video_url, full_youtube_id, telegram_file_id";
const epLabel = (e: any, multiSeason: boolean) =>
  multiSeason ? `${e.season}-fasl ${e.episode_number}-qism` : `${e.episode_number}-qism`;

async function loadEpisodes(supabaseAdmin: any, movieId: string) {
  const { data } = await (supabaseAdmin.from("episodes") as any)
    .select(EP_COLS)
    .eq("movie_id", movieId)
    .order("season")
    .order("episode_number")
    .limit(2000);
  return (data ?? []) as any[];
}

function episodesKeyboard(m: any, eps: any[], page: number) {
  const multi = new Set(eps.map((e) => e.season)).size > 1;
  const pages = Math.max(1, Math.ceil(eps.length / EP_PAGE));
  const p = Math.min(Math.max(0, page), pages - 1);
  const slice = eps.slice(p * EP_PAGE, p * EP_PAGE + EP_PAGE);
  const rows: any[][] = [];
  const perRow = multi ? 2 : 4;
  for (let i = 0; i < slice.length; i += perRow) {
    rows.push(
      slice.slice(i, i + perRow).map((e) => ({
        text: `${e.telegram_file_id || e.video_url || e.full_youtube_id ? "▶️" : "⏳"} ${epLabel(e, multi)}`,
        callback_data: `ep:${e.id}`,
      })),
    );
  }
  const nav: any[] = [];
  if (p > 0) nav.push({ text: "◀️ Oldingi", callback_data: `eps:${m.id}:${p - 1}` });
  if (pages > 1) nav.push({ text: `${p + 1}/${pages}`, callback_data: `eps:${m.id}:${p}` });
  if (p + 1 < pages) nav.push({ text: "Keyingi ▶️", callback_data: `eps:${m.id}:${p + 1}` });
  if (nav.length) rows.push(nav);
  rows.push([
    { text: "📤 Ulashish", url: `https://t.me/share/url?url=${encodeURIComponent(`https://t.me/KinozalX_bot?start=movie_${m.id}`)}&text=${encodeURIComponent(`📺 ${m.title} — Kinozal'da tomosha qiling`)}` },
    { text: "🎬 Boshqa kinolar", callback_data: "br:0:" },
  ]);
  return { inline_keyboard: rows };
}

/** Serial kartochkasi: poster + qismlar tugmalari. */
async function sendSeriesMenu(supabaseAdmin: any, chatId: number, m: any, eps: any[]) {
  const text = `${movieCaption(m, 300)}\n\n📺 <b>${eps.length} ta qism</b> — ko'rmoqchi bo'lgan qismni tanlang 👇`;
  await sendMoviePoster(supabaseAdmin, chatId, m.poster_url, text, episodesKeyboard(m, eps, 0));
}

function episodeKeyboard(m: any, eps: any[], idx: number) {
  const multi = new Set(eps.map((e) => e.season)).size > 1;
  const nav: any[] = [];
  const prev = eps[idx - 1];
  const next = eps[idx + 1];
  if (prev) nav.push({ text: `⏮ ${epLabel(prev, multi)}`, callback_data: `ep:${prev.id}` });
  if (next) nav.push({ text: `${epLabel(next, multi)} ⏭`, callback_data: `ep:${next.id}` });
  const rows: any[][] = [];
  if (nav.length) rows.push(nav);
  rows.push([{ text: "📋 Barcha qismlar", callback_data: `eps:${m.id}:${Math.floor(idx / EP_PAGE)}:new` }]);
  return { inline_keyboard: rows };
}

async function deliverFileId(chatId: number, fileId: string, caption: string, kb: any) {
  await tg("sendChatAction", { chat_id: chatId, action: "upload_video" });
  const r = await tgJson("sendVideo", {
    chat_id: chatId, video: fileId, caption, parse_mode: "HTML", supports_streaming: true, reply_markup: kb,
  });
  if (r?.ok) return true;
  const d = await tgJson("sendDocument", {
    chat_id: chatId, document: fileId, caption, parse_mode: "HTML", reply_markup: kb,
  });
  return Boolean(d?.ok);
}

/** Bitta qismni chatga yuboradi. */
async function sendEpisode(chatId: number, episodeId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: ep } = await (supabaseAdmin.from("episodes") as any)
    .select(EP_COLS)
    .eq("id", episodeId)
    .maybeSingle();
  if (!ep) return sendMessage(chatId, "😕 Bu qism topilmadi.");
  const { data: m } = await (supabaseAdmin.from("movies") as any)
    .select(MOVIE_COLS)
    .eq("id", ep.movie_id)
    .maybeSingle();
  if (!m) return sendMessage(chatId, "😕 Serial topilmadi.");
  const eps = await loadEpisodes(supabaseAdmin, m.id);
  const idx = Math.max(0, eps.findIndex((e) => e.id === ep.id));
  const multi = new Set(eps.map((e) => e.season)).size > 1;
  const label = epLabel(ep, multi);
  const caption = `${icon(m.type)} <b>${esc(m.title)}</b> — ${label}${ep.title ? `\n<i>${esc(ep.title)}</i>` : ""}\n\n🍿 <b>Kinozal</b> · @KinozalX_bot`;
  const kb = episodeKeyboard(m, eps, idx);

  if (ep.telegram_file_id && (await deliverFileId(chatId, ep.telegram_file_id, caption, kb))) return;

  let size = 0;
  if (ep.video_url) {
    let url = String(ep.video_url).trim();
    if (!/^https?:\/\//i.test(url)) {
      const { data: signed } = await supabaseAdmin.storage
        .from("media")
        .createSignedUrl(url.replace(/^\/+/, ""), 60 * 60 * 6);
      url = signed?.signedUrl ?? "";
    }
    if (url) {
      try {
        const head = await fetch(url, { method: "HEAD" });
        size = Number(head.headers.get("content-length") ?? "0");
      } catch {
        size = 0;
      }
      const MB = 1024 * 1024;
      if (size > 0 && size <= 45 * MB) {
        await tg("sendChatAction", { chat_id: chatId, action: "upload_video" });
        let r: any = null;
        if (size <= 20 * MB) {
          r = await tgJson("sendVideo", {
            chat_id: chatId, video: url, caption, parse_mode: "HTML", supports_streaming: true, reply_markup: kb,
          });
        }
        if (!r?.ok) r = await sendVideoFile(chatId, url, caption);
        const fid = r?.result?.video?.file_id ?? r?.result?.document?.file_id;
        if (r?.ok) {
          if (fid) await (supabaseAdmin.from("episodes") as any).update({ telegram_file_id: fid }).eq("id", ep.id);
          return;
        }
      }
    }
  }

  if (ep.full_youtube_id && !ep.video_url) {
    await tg("sendMessage", {
      chat_id: chatId, parse_mode: "HTML",
      text: `${caption}\n\n▶️ <a href="https://youtu.be/${ep.full_youtube_id}">YouTube'da tomosha qilish</a>`,
      reply_markup: kb,
    });
    return;
  }

  await (supabaseAdmin.from("telegram_episode_requests") as any).upsert(
    { chat_id: chatId, episode_id: ep.id },
    { onConflict: "chat_id,episode_id" },
  );
  const hint = `${m.title} ${ep.season > 1 ? `S${ep.season}E${ep.episode_number}` : ep.episode_number}`;
  const isAdmin = Boolean(await getTelegramAdmin(supabaseAdmin, chatId));
  await tg("sendMessage", {
    chat_id: chatId, parse_mode: "HTML", reply_markup: kb,
    text: isAdmin
      ? `${caption}\n\n🛠 <b>Admin uchun:</b> bu qism videosini shu chatga tashlang va izohiga <code>${esc(hint)}</code> deb yozing.`
      : `${caption}\n\n⏳ <b>Bu qism tayyorlanmoqda.</b>\nTayyor bo'lishi bilan shu chatga o'zim yuboraman. 🔔`,
  });
  if (isAdmin) return;
  try {
    const { data: admins } = await (supabaseAdmin.from("telegram_admins") as any).select("chat_id").limit(20);
    for (const a of admins ?? []) {
      await tg("sendMessage", {
        chat_id: a.chat_id, parse_mode: "HTML",
        text: `🔔 <b>Yangi so'rov</b>\n📺 <b>${esc(m.title)}</b> — ${label} kutilmoqda.\n\nVideoni menga yuboring, izohiga <code>${esc(hint)}</code> deb yozing.`,
      });
    }
  } catch {
    /* ixtiyoriy */
  }
}

/** Admin izohi "Nomi 2" yoki "Nomi S2E3" bo'lsa — videoni o'sha qismga biriktiradi (qism bo'lmasa yaratadi). */
async function attachEpisodeFromCaption(supabaseAdmin: any, chatId: number, fileId: string, cap: string) {
  let name = "";
  let season = 1;
  let num = 0;
  const se = /^(.+?)[\s,.\-]+s(\d{1,3})\s*e(\d{1,4})$/i.exec(cap);
  const plain = /^(.+?)[\s,.\-]+(\d{1,4})(?:\s*-?\s*(?:qism|qisim|seriya|seria|qsm|ep|episode))?$/i.exec(cap);
  if (se) {
    name = se[1]!.trim();
    season = Number(se[2]);
    num = Number(se[3]);
  } else if (plain) {
    name = plain[1]!.trim();
    num = Number(plain[2]);
  } else return false;
  if (!name || num < 1) return false;

  // Agar butun izoh bilan kino bor bo'lsa (masalan "Rambo 2" filmi) — bu qism emas
  const { data: whole } = await (supabaseAdmin.from("movies") as any)
    .select("id").ilike("title", cap).limit(1);
  if (whole?.length) return false;

  const { data: cands } = await (supabaseAdmin.from("movies") as any)
    .select(MOVIE_COLS).ilike("title", `%${name}%`).limit(8);
  const list = (cands ?? []) as any[];
  const exact = list.filter((r) => String(r.title).toLowerCase() === name.toLowerCase());
  const m = exact[0] ?? (list.length === 1 ? list[0] : null);
  if (!m) return false;

  const { data: ep, error } = await (supabaseAdmin.from("episodes") as any)
    .upsert(
      { movie_id: m.id, season, episode_number: num, telegram_file_id: fileId },
      { onConflict: "movie_id,season,episode_number" },
    )
    .select(EP_COLS)
    .single();
  await (supabaseAdmin.from("telegram_admins") as any).update({ pending_file_id: null }).eq("chat_id", chatId);
  if (error || !ep) {
    await sendMessage(chatId, "❌ Qismni saqlab bo'lmadi. Qayta urinib ko'ring.");
    return true;
  }
  const { data: reqs } = await (supabaseAdmin.from("telegram_episode_requests") as any)
    .select("chat_id").eq("episode_id", ep.id).limit(200);
  const eps = await loadEpisodes(supabaseAdmin, m.id);
  const idx = Math.max(0, eps.findIndex((e) => e.id === ep.id));
  const label = epLabel(ep, new Set(eps.map((e) => e.season)).size > 1);
  let sent = 0;
  for (const r of reqs ?? []) {
    const cap2 = `🎉 <b>Siz kutgan qism keldi!</b>\n📺 <b>${esc(m.title)}</b> — ${label}`;
    if (await deliverFileId(Number(r.chat_id), fileId, cap2, episodeKeyboard(m, eps, idx))) sent++;
  }
  await (supabaseAdmin.from("telegram_episode_requests") as any).delete().eq("episode_id", ep.id);
  await sendMessage(
    chatId,
    `✅ <b>Qism saqlandi</b>\n📺 ${esc(m.title)} — ${label}\nJami: ${eps.length} ta qism.${sent ? `\n📨 Kutayotgan ${sent} kishiga yuborildi.` : ""}\n\nKeyingi qismni ham shunday yuboring: <code>${esc(m.title)} ${num + 1}</code>`,
  );
  return true;
}

/** Kinoni chatning o'ziga yuboradi — video fayl sifatida, alohida sahifasiz. */
async function sendMovie(chatId: number, id: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: m } = await (supabaseAdmin.from("movies") as any)
    .select(MOVIE_COLS)
    .eq("id", id)
    .maybeSingle();
  if (!m) return sendMessage(chatId, "😕 Bu kino topilmadi.");

  // Serial — qismlar ro'yxatini ko'rsatamiz
  const eps = await loadEpisodes(supabaseAdmin, m.id);
  if (eps.length > 0) return sendSeriesMenu(supabaseAdmin, chatId, m, eps);

  const caption = movieCaption(m, 500);

  // 1) Botga avval yuklangan video (2 GB gacha) — darhol yuboriladi
  if (m.telegram_file_id && (await sendByFileId(chatId, m))) return;

  // 2) Saytga yuklangan kichik video (≤45 MB) — botning o'zi yuklab yuboradi
  let size = 0;
  if (m.video_url) {
    let url = String(m.video_url).trim();
    if (!/^https?:\/\//i.test(url)) {
      const { data: signed } = await supabaseAdmin.storage
        .from("media")
        .createSignedUrl(url.replace(/^\/+/, ""), 60 * 60 * 6);
      url = signed?.signedUrl ?? "";
    }
    if (url) {
      try {
        const head = await fetch(url, { method: "HEAD" });
        size = Number(head.headers.get("content-length") ?? "0");
      } catch {
        size = 0;
      }
      const MB = 1024 * 1024;
      if (size > 0 && size <= 45 * MB) {
        await tg("sendChatAction", { chat_id: chatId, action: "upload_video" });
        if (size <= 20 * MB) {
          const r = await tgJson("sendVideo", {
            chat_id: chatId, video: url, caption, parse_mode: "HTML", supports_streaming: true,
            reply_markup: movieKeyboard(m),
          });
          if (r?.ok) return rememberFileId(supabaseAdmin, m.id, r);
        }
        const r2 = await sendVideoFile(chatId, url, caption);
        if (r2?.ok) return rememberFileId(supabaseAdmin, m.id, r2);
      }
    }
  }

  if (m.full_youtube_id && !m.video_url) {
    await tg("sendMessage", {
      chat_id: chatId, parse_mode: "HTML",
      text: `${caption}\n\n▶️ <a href="https://youtu.be/${m.full_youtube_id}">YouTube'da tomosha qilish</a>`,
      reply_markup: movieKeyboard(m),
    });
    return;
  }

  // 3) Video katta (Telegram bot o'zi 50 MB dan kattasini yubora olmaydi) —
  //    so'rovni eslab qolamiz: admin videoni botga tashlashi bilan avtomatik yuboriladi.
  await (supabaseAdmin.from("telegram_movie_requests") as any).upsert(
    { chat_id: chatId, movie_id: m.id },
    { onConflict: "chat_id,movie_id" },
  );
  const isAdmin = Boolean(await getTelegramAdmin(supabaseAdmin, chatId));
  const sizeNote = size ? ` (${Math.round(size / 1024 / 1024)} MB)` : "";
  const waitText = isAdmin
    ? `\n\n🛠 <b>Admin uchun:</b> bu video${sizeNote} Telegram uchun katta, bot uni o'zi yubora olmaydi.\nVideo faylni shu chatga tashlang va izohiga <code>${esc(m.title)}</code> deb yozing — u kinoga biriktiriladi va kutayotganlarga darhol yuboriladi.`
    : `\n\n⏳ <b>Video tayyorlanmoqda.</b>\nTayyor bo'lishi bilan shu chatga o'zim yuboraman — hech narsa qilishingiz shart emas. 🔔`;
  await sendMoviePoster(supabaseAdmin, chatId, m.poster_url, `${movieCaption(m, 260)}${waitText}`, movieKeyboard(m));
  if (isAdmin) return;
  try {
    const { data: admins } = await (supabaseAdmin.from("telegram_admins") as any).select("chat_id").limit(20);
    for (const a of admins ?? []) {
      await tg("sendMessage", {
        chat_id: a.chat_id, parse_mode: "HTML",
        text: `🔔 <b>Yangi so'rov</b>\n${icon(m.type)} <b>${esc(m.title)}</b> videosini kutishyapti${sizeNote}.\n\nVideo faylni menga yuboring va izohiga <code>${esc(m.title)}</code> deb yozing — kutayotganlarga avtomatik yuboraman.`,
      });
    }
  } catch {
    /* eslatma ixtiyoriy */
  }
}

/** Poster bilan xabar yuboradi; poster bo'lmasa yoki xato bo'lsa — oddiy matn. */
async function sendMoviePoster(
  supabaseAdmin: any,
  chatId: number,
  posterUrl: string | null,
  text: string,
  kb?: { inline_keyboard: any[][] },
) {
  let poster = String(posterUrl ?? "").trim();
  if (poster && !/^https?:\/\//i.test(poster)) {
    const { data: signed } = await supabaseAdmin.storage
      .from("posters")
      .createSignedUrl(poster.replace(/^posters\/+/, ""), 60 * 60 * 6);
    poster = signed?.signedUrl ?? "";
  }
  if (poster && text.length <= 1000) {
    const ok = await tgCallOk("sendPhoto", {
      chat_id: chatId, photo: poster, caption: text, parse_mode: "HTML", ...(kb ? { reply_markup: kb } : {}),
    });
    if (ok) return;
  }
  await tg("sendMessage", { chat_id: chatId, text, parse_mode: "HTML", ...(kb ? { reply_markup: kb } : {}) });
}

/**
 * Videoni yuklab olib, Telegram'ga fayl sifatida yuboradi (ko'chirib yuklash).
 * Telegram Bot API ko'chirib yuklashda ~50MB gacha qabul qiladi.
 */
async function sendVideoFile(chatId: number, url: string, caption: string): Promise<any | null> {
  try {
    const head = await fetch(url, { method: "HEAD" });
    const len = Number(head.headers.get("content-length") ?? "0");
    if (len > 45 * 1024 * 1024) return null;
    const res = await fetch(url);
    if (!res.ok || !res.body) return null;
    const blob = await res.blob();
    if (blob.size > 45 * 1024 * 1024) return null;
    const form = new FormData();
    form.append("chat_id", String(chatId));
    form.append("caption", caption.replace(/<[^>]+>/g, ""));
    form.append("supports_streaming", "true");
    form.append("video", blob, "video.mp4");
    const gres = await fetch("https://connector-gateway.lovable.dev/telegram/sendVideo", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env["LOVABLE_API_KEY"]}`,
        "X-Connection-Api-Key": process.env["TELEGRAM_API_KEY"]!,
      },
      body: form,
    });
    if (!gres.ok) {
      console.error(`Telegram sendVideo(file) failed [${gres.status}]: ${await gres.text()}`);
      return null;
    }
    return await gres.json().catch(() => null);
  } catch (e) {
    console.error("sendVideoFile failed", e);
    return null;
  }
}

async function tgCallOk(method: string, payload: any) {
  const res = await fetch(`https://connector-gateway.lovable.dev/telegram/${method}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env["LOVABLE_API_KEY"]}`,
      "X-Connection-Api-Key": process.env["TELEGRAM_API_KEY"]!,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) console.error(`Telegram ${method} failed [${res.status}]: ${await res.text()}`);
  return res.ok;
}

export const Route = createFileRoute("/api/public/telegram/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const tgKey = process.env["TELEGRAM_API_KEY"];
        if (!tgKey) return new Response("Not configured", { status: 500 });

        const provided = request.headers.get("X-Telegram-Bot-Api-Secret-Token") ?? "";
        if (!safeEqual(provided, deriveSecret(tgKey))) {
          return new Response("Unauthorized", { status: 401 });
        }

        const update = await request.json();

        // Inline rejim: @KinozalX_bot <nom> — yozgan sari natijalar yangilanadi
        if (update.inline_query) {
          const iq = update.inline_query;
          const iquery = String(iq.query ?? "").trim().slice(0, 80);
          let results: any[] = [];
          if (iquery.length >= 2) {
            const { data } = await searchMovies(iquery);
            results = (data ?? []).map((m: any) => {
              const meta = metaLine(m);
              return {
                type: "article",
                id: String(m.id),
                title: m.title,
                description: meta,
                thumbnail_url: m.poster_url ?? undefined,
                input_message_content: {
                  message_text: `🎬 <b>${m.title}</b>${meta ? `\n${meta}` : ""}`,
                  parse_mode: "HTML",
                },
                reply_markup: {
                  inline_keyboard: [
                    [{ text: "▶️ Botda tomosha qilish", url: `https://t.me/KinozalX_bot?start=movie_${m.id}` }],
                  ],
                },
              };
            });
          }
          await tg("answerInlineQuery", {
            inline_query_id: iq.id,
            results,
            cache_time: 10,
            is_personal: true,
            button:
              iquery.length < 2
                ? { text: "Kino nomini yozing…", start_parameter: "help" }
                : undefined,
          });
          return Response.json({ ok: true });
        }

        // Tugmalar: sahifalash va janrlar
        if (update.callback_query) {
          const cq = update.callback_query;
          const cbChat = cq.message?.chat?.id;
          const cbMsg = cq.message?.message_id;
          const data = String(cq.data ?? "");
          await tg("answerCallbackQuery", { callback_query_id: cq.id });
          if (cbChat && cbMsg) {
            if (data.startsWith("mv:")) {
              await sendMovie(cbChat, data.slice(3));
            } else if (data.startsWith("ep:")) {
              await sendEpisode(cbChat, data.slice(3));
            } else if (data.startsWith("eps:")) {
              const [, movieId, pageStr, mode] = data.split(":");
              const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
              const { data: mv } = await (supabaseAdmin.from("movies") as any)
                .select(MOVIE_COLS).eq("id", movieId).maybeSingle();
              if (mv) {
                const eps = await loadEpisodes(supabaseAdmin, mv.id);
                if (mode === "new") await sendSeriesMenu(supabaseAdmin, cbChat, mv, eps);
                else
                  await tg("editMessageReplyMarkup", {
                    chat_id: cbChat,
                    message_id: cbMsg,
                    reply_markup: episodesKeyboard(mv, eps, Number(pageStr) || 0),
                  });
              }
            } else if (data.startsWith("att:")) {
              const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
              await attachVideo(supabaseAdmin, cbChat, data.slice(4));
            } else if (data === "genres") {
              await tg("editMessageText", {
                chat_id: cbChat,
                message_id: cbMsg,
                text: "🏷 <b>Janrni tanlang</b>\n<i>Qaysi janrdagi kinolarni ko'rmoqchisiz?</i>",
                parse_mode: "HTML",
                reply_markup: { inline_keyboard: await genresKeyboard() },
              });
            } else if (data.startsWith("br:")) {
              const [, pageStr, ...rest] = data.split(":");
              const page = Math.max(0, Number(pageStr) || 0);
              const genre = rest.join(":");
              const { rows, total } = await browsePage(page, genre);
              const view = browseView(rows, total, page, genre);
              await tg("editMessageText", {
                chat_id: cbChat,
                message_id: cbMsg,
                text: view.text,
                parse_mode: "HTML",
                reply_markup: { inline_keyboard: view.keyboard },
              });
            }
          }
          return Response.json({ ok: true });
        }

        const message = update.message ?? update.edited_message;
        const chatId = message?.chat?.id;
        const text: string = (message?.text ?? "").trim();
        if (!chatId) return Response.json({ ok: true, ignored: true });

        // Obunachini saqlash — yangi kino qo'shilganda xabar yuborish uchun
        try {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          await (supabaseAdmin.from("telegram_subscribers") as any).upsert(
            {
              chat_id: chatId,
              first_name: message?.from?.first_name ?? null,
              username: message?.from?.username ?? null,
              active: true,
            },
            { onConflict: "chat_id" },
          );
        } catch (e) {
          console.error("Subscriber upsert failed", e);
        }

        // Admin: Telegram akkauntini admin sifatida ulash (/start admin_<token>)
        const adminLink = /^\/start\s+admin_([A-Za-z0-9]{16,64})$/.exec(text);
        if (adminLink) {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { data: tok } = await (supabaseAdmin.from("telegram_link_tokens") as any)
            .select("user_id, created_at")
            .eq("token", adminLink[1])
            .maybeSingle();
          const fresh = tok && Date.now() - new Date(tok.created_at).getTime() < 60 * 60 * 1000;
          if (!fresh) {
            await sendMessage(chatId, "❌ Havola eskirgan. Admin paneldan yangisini oling.");
            return Response.json({ ok: true });
          }
          await (supabaseAdmin.from("telegram_link_tokens") as any).delete().eq("token", adminLink[1]);
          await (supabaseAdmin.from("telegram_admins") as any).upsert(
            { chat_id: chatId, user_id: tok.user_id },
            { onConflict: "chat_id" },
          );
          await sendMessage(
            chatId,
            "✅ <b>Admin ulandi!</b>\n\nEndi menga video fayl yuboring (2 GB gacha) va izohiga kino nomini yozing — video shu kinoga biriktiriladi va foydalanuvchilar botda bosganda darhol oladi.\n\n📺 <b>Serial qismi:</b> izohga nom va qism raqamini yozing, masalan <code>Cs 2</code> yoki <code>Cs S2E5</code> — qism avtomatik yaratiladi.",
          );
          return Response.json({ ok: true });
        }

        // Admin video yuborsa — kinoga biriktiramiz
        const vid =
          message?.video ??
          (String(message?.document?.mime_type ?? "").startsWith("video/") ? message.document : null);
        if (vid?.file_id) {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const adminRow = await getTelegramAdmin(supabaseAdmin, chatId);
          if (!adminRow) {
            await sendMessage(chatId, "🎬 Kino nomini yozing — men topib, videoni shu yerga yuboraman.");
            return Response.json({ ok: true });
          }
          await (supabaseAdmin.from("telegram_admins") as any)
            .update({ pending_file_id: vid.file_id })
            .eq("chat_id", chatId);
          const cap = String(message?.caption ?? "").trim().slice(0, 100);
          if (cap && (await attachEpisodeFromCaption(supabaseAdmin, chatId, vid.file_id, cap))) {
            return Response.json({ ok: true });
          }
          let rows: any[] = [];
          if (cap) {
            const { data } = await (supabaseAdmin.from("movies") as any)
              .select("id, title, year")
              .ilike("title", `%${cap}%`)
              .limit(8);
            rows = data ?? [];
            const exact = rows.filter((r) => String(r.title).toLowerCase() === cap.toLowerCase());
            if (exact.length === 1 || rows.length === 1) {
              const target = exact[0] ?? rows[0];
              await attachVideo(supabaseAdmin, chatId, target.id);
              return Response.json({ ok: true });
            }
          }
          if (rows.length === 0) {
            const { data } = await (supabaseAdmin.from("movies") as any)
              .select("id, title, year")
              .is("telegram_file_id", null)
              .order("created_at", { ascending: false })
              .limit(8);
            rows = data ?? [];
          }
          await tg("sendMessage", {
            chat_id: chatId,
            parse_mode: "HTML",
            text: rows.length
              ? "🎞 Bu video qaysi kinoga tegishli? Tanlang:"
              : "😕 Kino topilmadi. Avval saytda kinoni qo'shing, keyin videoni qayta yuboring.",
            reply_markup: {
              inline_keyboard: rows.map((r) => [
                { text: `${r.title}${r.year ? ` (${r.year})` : ""}`.slice(0, 50), callback_data: `att:${r.id}` },
              ]),
            },
          });
          return Response.json({ ok: true });
        }

        // Deep link: /start movie_<uuid> -> send that movie card directly
        const deep = /^\/start\s+movie_([0-9a-f-]{36})$/i.exec(text);
        if (deep) {
          await sendMovie(chatId, deep[1]!);
          return Response.json({ ok: true });
        }

        // Menyu buyruqlari
        const cmd = /^\/(kino|premyera|top|serial|anime|multfilm)\b/i.exec(text)?.[1]?.toLowerCase();
        if (cmd) {
          const filter =
            cmd === "premyera" ? "new" : cmd === "top" ? "top"
            : cmd === "serial" ? "t=Serial" : cmd === "anime" ? "t=Anime"
            : cmd === "multfilm" ? "t=Multfilm" : "";
          const { rows, total } = await browsePage(0, filter);
          const view = browseView(rows, total, 0, filter);
          await sendMessage(chatId, view.text, view.keyboard as InlineKeyboard);
          return Response.json({ ok: true });
        }

        if (!text || text === "/start" || text === "/help") {
          await sendMessage(
            chatId,
            `🍿 <b>KINOZAL</b> — kinolar shu yerda!\n\nSalom${message?.from?.first_name ? `, <b>${esc(message.from.first_name)}</b>` : ""}! 👋\nKino nomini yozing — topib, <b>videoni shu chatga</b> yuboraman.\n\n<blockquote>💡 Masalan: <code>Interstellar</code></blockquote>\n\n<b>Bo'limlar</b>\n🎞 /kino — barcha kinolar\n🆕 /premyera — eng yangilari\n⭐ /top — eng yuqori baholilar\n📺 /serial — seriallar\n🌸 /anime — anime\n🧸 /multfilm — multfilmlar\n🏷 /janrlar — janr bo'yicha\n\n🔔 <i>Yangi kino qo'shilsa, birinchi bo'lib sizga xabar beraman.</i>`,
            [
              [
                { text: "⭐ Top kinolar", callback_data: "br:0:top" },
                { text: "🆕 Premyeralar", callback_data: "br:0:new" },
              ],
              [
                { text: "🎬 Barcha kinolar", callback_data: "br:0:" },
                { text: "🏷 Janrlar", callback_data: "genres" },
              ],
              [{ text: "🌐 Kinozal sayti", url: SITE_URL }],
            ],
          );
          return Response.json({ ok: true });
        }

        // /kinolar — barcha kinolar, sahifalab
        if (/^\/(kinolar|barcha)/i.test(text)) {
          const { rows, total, error: bErr } = await browsePage(0, "");
          if (bErr) {
            await sendMessage(chatId, "❌ Xatolik yuz berdi. Keyinroq urinib ko'ring.");
            return Response.json({ ok: true });
          }
          const view = browseView(rows, total, 0, "");
          await sendMessage(chatId, view.text, view.keyboard as InlineKeyboard);
          return Response.json({ ok: true });
        }

        // /janrlar — janrlar ro'yxati
        if (/^\/(janrlar|janr)/i.test(text)) {
          await sendMessage(
            chatId,
            "🏷 <b>Janrni tanlang</b>\n<i>Qaysi janrdagi kinolarni ko'rmoqchisiz?</i>",
            (await genresKeyboard()) as InlineKeyboard,
          );
          return Response.json({ ok: true });
        }

        // /filmlar — faqat to'liq videosi (yuklangan yoki YouTube) bor kinolar
        if (/^\/(filmlar|videos)/i.test(text)) {
          const sb = publicClient();
          const { data: all, error: listErr } = await sb
            .from("movies")
            .select("id, title, year, type, rating, video_url, full_youtube_id")
            .order("created_at", { ascending: false })
            .limit(100);
          if (listErr) {
            console.error(`Movie list failed: ${listErr.message}`);
            await sendMessage(chatId, "❌ Xatolik yuz berdi. Keyinroq urinib ko'ring.");
            return Response.json({ ok: true });
          }
          const withVideo = (all ?? []).filter(hasVideo).slice(0, 8);
          if (withVideo.length === 0) {
            await sendMessage(chatId, "😕 Hozircha videosi bor kinolar yo'q.", [
              [{ text: "🎬 Saytga o'tish", url: SITE_URL }],
            ]);
            return Response.json({ ok: true });
          }
          const vlines = withVideo.map(
            (m: any) => `🎬 <b>${m.title}</b>\n${metaLine(m)}`,
          );
          const vkeyboard: InlineKeyboard = withVideo.map((m: any) => [
            { text: `▶️ ${String(m.title).slice(0, 30)}`, callback_data: `mv:${m.id}` },
          ]);
          await sendMessage(
            chatId,
            `📹 <b>Videosi bor kinolar</b> (${withVideo.length} ta):\n\n${vlines.join("\n\n")}\n\nTomosha qilish uchun tugmani bosing 👇`,
            vkeyboard,
          );
          return Response.json({ ok: true });
        }

        const q = text.replace(/^\/search\s*/i, "").slice(0, 80);
        const { data: found, error } = await searchMovies(q);
        const data = (found ?? []).slice(0, 5);


        if (error) {
          console.error(`Movie search failed: ${error.message}`);
          await sendMessage(chatId, "❌ Qidiruvda xatolik yuz berdi. Keyinroq urinib ko'ring.");
          return Response.json({ ok: true });
        }

        if (!data || data.length === 0) {
          await sendMessage(
            chatId,
            `😕 <b>"${esc(q)}"</b> bo'yicha hech narsa topilmadi.\n\n💡 Nomni qisqaroq yoki boshqacha yozib ko'ring.`,
            [[{ text: "🔎 Saytda qidirish", url: `${SITE_URL}/search?title=${encodeURIComponent(q)}` }]],
          );
          return Response.json({ ok: true });
        }

        const lines = data.map((m: any, i: number) => {
          const meta = metaLine(m);
          return `<b>${i + 1}.</b> ${icon(m.type)} <b>${esc(m.title)}</b>${meta ? `\n      <i>${meta}</i>` : ""}`;
        });

        const keyboard: InlineKeyboard = data.map((m: any, i: number) => [
          { text: `${i + 1}. ▶️ ${String(m.title).slice(0, 34)}`, callback_data: `mv:${m.id}` },
        ]);

        await sendMessage(
          chatId,
          `🔎 <b>"${esc(q)}"</b> — ${data.length} ta natija\n━━━━━━━━━━━━━━━\n\n${lines.join("\n\n")}\n\n👇 <i>Tanlang — video shu chatga keladi</i>`,
          keyboard,
        );
        return Response.json({ ok: true });
      },
    },
  },
});
