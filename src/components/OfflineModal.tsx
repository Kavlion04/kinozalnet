import { useEffect, useState } from "react";
import { WifiOff, RefreshCw } from "lucide-react";

/** Real connectivity check — navigator.onLine gives false alarms in some browsers/webviews. */
async function reallyOffline() {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 5000);
    await fetch(`/favicon.ico?ping=${Date.now()}`, { cache: "no-store", signal: ctrl.signal });
    clearTimeout(t);
    return false;
  } catch {
    return true;
  }
}

export function OfflineModal() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      const off = await reallyOffline();
      if (!cancelled) setOffline(off);
    };
    const goOffline = () => {
      // wait a bit, then confirm before showing the modal
      setTimeout(check, 1500);
    };
    const goOnline = () => setOffline(false);
    window.addEventListener("offline", goOffline);
    window.addEventListener("online", goOnline);
    if (!navigator.onLine) goOffline();
    return () => {
      cancelled = true;
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("online", goOnline);
    };
  }, []);

  useEffect(() => {
    if (!offline) return;
    const id = setInterval(async () => {
      if (!(await reallyOffline())) setOffline(false);
    }, 4000);
    return () => clearInterval(id);
  }, [offline]);

  if (!offline) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-6 text-center shadow-2xl">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-destructive/15">
          <WifiOff className="h-7 w-7 text-destructive" />
        </div>
        <h2 className="text-lg font-semibold text-foreground">Internet aloqasi yo'q</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Tarmoq ulanishini tekshiring. Aloqa tiklanganda sahifa avtomatik davom etadi.
        </p>
        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={() => setOffline(false)}
            className="flex-1 rounded-md border border-border px-4 py-2.5 text-sm font-medium text-foreground hover:bg-accent"
          >
            Yopish
          </button>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            <RefreshCw className="h-4 w-4" />
            Qayta urinish
          </button>
        </div>
      </div>
    </div>
  );
}
