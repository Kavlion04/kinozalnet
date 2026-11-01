import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Send, LoaderCircle } from "lucide-react";
import { createTelegramAdminLink } from "@/lib/telegram-admin.functions";

/** Telegram botga katta kinolarni (2 GB gacha) yuklash uchun admin ulash kartasi. */
export function AdminTelegram() {
  const create = useServerFn(createTelegramAdminLink);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const open = async () => {
    setBusy(true);
    setErr(null);
    try {
      const { url } = await create({});
      window.open(url, "_blank", "noopener");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Xatolik");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-6 rounded-2xl border border-border bg-card p-5">
      <div className="flex items-start gap-4">
        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary/15 text-primary">
          <Send className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold">Telegram botga kino yuklash</h3>
          <ol className="mt-2 list-decimal space-y-1 pl-4 text-sm text-muted-foreground">
            <li>Pastdagi tugmani bosing — bot sizni admin sifatida taniydi.</li>
            <li>Botga video faylni yuboring (2 GB gacha), izohiga kino nomini yozing.</li>
            <li>Foydalanuvchilar botda kinoni bosganda video chatga darhol keladi.</li>
          </ol>
          <button
            type="button"
            onClick={open}
            disabled={busy}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60"
          >
            {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            Botni admin sifatida ulash
          </button>
          {err && <p className="mt-2 text-xs text-destructive">{err}</p>}
        </div>
      </div>
    </div>
  );
}
