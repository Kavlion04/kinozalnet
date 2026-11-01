import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const BOT_USERNAME = "KinozalX_bot";

/** Admin-only: bir martalik havola — Telegram akkauntini botga admin sifatida ulaydi. */
export const createTelegramAdminLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ url: string }> => {
    const { data: isAdmin } = await (context.supabase.rpc as any)("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (isAdmin !== true) throw new Error("Faqat admin uchun");
    const token = crypto.randomUUID().replace(/-/g, "");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await (supabaseAdmin.from("telegram_link_tokens") as any).insert({
      token,
      user_id: context.userId,
    });
    if (error) throw new Error(error.message);
    return { url: `https://t.me/${BOT_USERNAME}?start=admin_${token}` };
  });
