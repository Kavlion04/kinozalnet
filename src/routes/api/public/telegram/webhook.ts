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
    .select("id, title, year, type, rating, poster_url, video_url, full_youtube_id")
    .ilike("title", `%${q}%`)
    .limit(10);
}

const hasVideo = (m: any) => Boolean(m.video_url || m.full_youtube_id);
const metaLine = (m: any) =>
  [m.year, m.type, m.rating ? `⭐ ${m.rating}` : null, hasVideo(m) ? "📹 Video bor" : null]
    .filter(Boolean)
    .join(" · ");

const PAGE_SIZE = 6;

/** Bir sahifa kinolar: janr bo'yicha (bo'sh bo'lsa hammasi), video borlari birinchi. */
async function browsePage(page: number, genre: string) {
  const sb = publicClient();
  let q = sb
    .from("movies")
    .select("id, title, year, type, rating, video_url, full_youtube_id", { count: "exact" })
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
    : genre.startsWith("t=") ? `📺 <b>${genre.slice(2)}</b>`
    : genre ? `🏷 <b>${genre}</b>` : "🎬 <b>Barcha kinolar</b>";
  const text =
    rows.length === 0
      ? `${head}\n\n😕 Bu bo'limda kino topilmadi.`
      : `${head} — ${total} ta · sahifa ${page + 1}/${pages}\n\n${rows
          .map((m) => `🎬 <b>${m.title}</b>\n${metaLine(m)}`)
          .join("\n\n")}`;
  const keyboard: any[][] = rows.map((m) => [
    {
      text: `${hasVideo(m) ? "▶️" : "🎬"} ${String(m.title).slice(0, 30)}`,
      callback_data: `mv:${m.id}`,
    },
  ]);
  const nav: any[] = [];
  if (page > 0) nav.push({ text: "⬅️ Oldingi", callback_data: `br:${page - 1}:${genre}` });
  if (page + 1 < pages) nav.push({ text: "Keyingi ➡️", callback_data: `br:${page + 1}:${genre}` });
  if (nav.length) keyboard.push(nav);
  keyboard.push([{ text: "🏷 Janrlar", callback_data: "genres" }]);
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

/** Kutilayotgan videoni tanlangan kinoga biriktiradi. */
async function attachVideo(supabaseAdmin: any, chatId: number, movieId: string) {
  const row = await getTelegramAdmin(supabaseAdmin, chatId);
  if (!row?.pending_file_id) {
    await sendMessage(chatId, "❌ Avval video faylni yuboring.");
    return;
  }
  const { data: mv, error } = await (supabaseAdmin.from("movies") as any)
    .update({ telegram_file_id: row.pending_file_id })
    .eq("id", movieId)
    .select("title")
    .maybeSingle();
  await (supabaseAdmin.from("telegram_admins") as any).update({ pending_file_id: null }).eq("chat_id", chatId);
  await sendMessage(
    chatId,
    error || !mv
      ? "❌ Biriktirib bo'lmadi. Qayta urinib ko'ring."
      : `✅ Video <b>${mv.title}</b> kinosiga biriktirildi. Endi foydalanuvchilar bosganda darhol oladi.`,
  );
}

/** Kinoni chatning o'ziga yuboradi — video fayl sifatida, alohida sahifasiz. */
async function sendMovie(chatId: number, id: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: m } = await (supabaseAdmin.from("movies") as any)
    .select("id, title, year, type, rating, description, poster_url, video_url, full_youtube_id, telegram_file_id")
    .eq("id", id)
    .maybeSingle();
  if (!m) return sendMessage(chatId, "😕 Bu kino topilmadi.");
  const meta = metaLine(m);
  const caption = `🎬 <b>${m.title}</b>${meta ? `\n${meta}` : ""}${
    m.description ? `\n\n${String(m.description).slice(0, 700)}` : ""
  }`;

  // 1) Botga avval yuklangan video (2 GB gacha) — darhol yuboriladi
  if (m.telegram_file_id) {
    await tg("sendChatAction", { chat_id: chatId, action: "upload_video" });
    const r = await tgJson("sendVideo", {
      chat_id: chatId, video: m.telegram_file_id, caption, parse_mode: "HTML", supports_streaming: true,
    });
    if (r?.ok) return;
    const d = await tgJson("sendDocument", {
      chat_id: chatId, document: m.telegram_file_id, caption, parse_mode: "HTML",
    });
    if (d?.ok) return;
  }

  // 2) Saytga yuklangan kichik video (≤45 MB) — botning o'zi yuklab yuboradi
  if (m.video_url) {
    let url = String(m.video_url).trim();
    if (!/^https?:\/\//i.test(url)) {
      const { data: signed } = await supabaseAdmin.storage
        .from("media")
        .createSignedUrl(url.replace(/^\/+/, ""), 60 * 60 * 6);
      url = signed?.signedUrl ?? "";
    }
    if (url) {
      let size = 0;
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
          });
          if (r?.ok) return rememberFileId(supabaseAdmin, m.id, r);
        }
        const r2 = await sendVideoFile(chatId, url, caption);
        if (r2?.ok) return rememberFileId(supabaseAdmin, m.id, r2);
      }
    }
  }

  if (m.full_youtube_id) {
    await tg("sendMessage", {
      chat_id: chatId, parse_mode: "HTML",
      text: `${caption}\n\n▶️ https://youtu.be/${m.full_youtube_id}`,
    });
    return;
  }

  // 3) Video hali botga yuklanmagan — adminlarga eslatma
  await sendMoviePoster(
    supabaseAdmin, chatId, m.poster_url,
    `${caption}\n\n⏳ Bu kino tez orada shu yerga video bo'lib keladi.`,
  );
  try {
    const { data: admins } = await (supabaseAdmin.from("telegram_admins") as any).select("chat_id").limit(20);
    for (const a of admins ?? []) {
      if (Number(a.chat_id) === chatId) continue;
      await tg("sendMessage", {
        chat_id: a.chat_id, parse_mode: "HTML",
        text: `🔔 Foydalanuvchi <b>${m.title}</b> kinosini so'radi, lekin video botga yuklanmagan.\nVideo faylni menga yuboring va izohiga kino nomini yozing.`,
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
            } else if (data.startsWith("att:")) {
              const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
              await attachVideo(supabaseAdmin, cbChat, data.slice(4));
            } else if (data === "genres") {
              await tg("editMessageText", {
                chat_id: cbChat,
                message_id: cbMsg,
                text: "🏷 <b>Janrni tanlang</b>",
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
            "✅ <b>Admin ulandi!</b>\n\nEndi menga video fayl yuboring (2 GB gacha) va izohiga kino nomini yozing — video shu kinoga biriktiriladi va foydalanuvchilar botda bosganda darhol oladi.",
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
            `🎬 <b>Kinozal botiga xush kelibsiz!</b>\n\nKino nomini yozing — men bazadan topib, to'g'ridan-to'g'ri tomosha qilish tugmasini yuboraman.\n\nMasalan: <code>Interstellar</code>\n\n🎞 /kino — kinolar\n🆕 /premyera — yangilar\n⭐ /top — eng yaxshilar\n📺 /serial — seriallar\n📹 /filmlar — videosi bor kinolar\n🎬 /kinolar — barcha kinolar (sahifalab)\n🏷 /janrlar — janr bo'yicha tanlash\n\n🔔 Yangi kino qo'shilsa, sizga xabar yuboraman.`,
            [
              [{ text: "🎬 Kinolarni ko'rish", callback_data: "br:0:" }],
              [{ text: "🏷 Janrlar", callback_data: "genres" }],
              [{ text: "🍿 Kinozal saytiga o'tish", url: SITE_URL }],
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
            "🏷 <b>Janrni tanlang</b>",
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
            `😕 <b>"${q}"</b> bo'yicha hech narsa topilmadi.\n\nBoshqa nom bilan urinib ko'ring.`,
            [[{ text: "🔎 Saytda qidirish", url: `${SITE_URL}/search?title=${encodeURIComponent(q)}` }]],
          );
          return Response.json({ ok: true });
        }

        const lines = data.map((m: any) => {
          const meta = metaLine(m);
          return `🎬 <b>${m.title}</b>${meta ? `\n${meta}` : ""}`;
        });

        const keyboard: InlineKeyboard = data.flatMap((m: any) => [
          [{ text: `▶️ ${String(m.title).slice(0, 30)}`, callback_data: `mv:${m.id}` }],
          [{ text: `➕ To'plamga qo'sh`, url: `${SITE_URL}/movie/${m.id}?add=1` }],
        ]);

        await sendMessage(
          chatId,
          `🔎 <b>"${q}"</b> bo'yicha ${data.length} natija:\n\n${lines.join("\n\n")}\n\nTomosha qilish uchun pastdagi tugmani bosing 👇`,
          keyboard,
        );
        return Response.json({ ok: true });
      },
    },
  },
});
