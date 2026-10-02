import { useEffect, useState } from "react";
import { Download, X, Share, Plus } from "lucide-react";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const DISMISS_KEY = "kinozal-install-dismissed";

export function InstallPrompt() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [show, setShow] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(display-mode: standalone)").matches) {
      setInstalled(true);
      return;
    }
    if (localStorage.getItem(DISMISS_KEY)) return;

    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    setIsIOS(ios);

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
      setShow(true);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", () => {
      setInstalled(true);
      setShow(false);
    });

    // iOS has no beforeinstallprompt — show manual instructions after a delay
    if (ios) {
      const t = setTimeout(() => setShow(true), 4000);
      return () => {
        clearTimeout(t);
        window.removeEventListener("beforeinstallprompt", onPrompt);
      };
    }
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  if (!show || installed) return null;

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, "1");
    setShow(false);
  };

  const install = async () => {
    if (!deferred) return;
    await deferred.prompt();
    const choice = await deferred.userChoice;
    if (choice.outcome === "accepted") setShow(false);
    setDeferred(null);
  };

  return (
    <div className="fixed inset-x-0 bottom-0 z-[90] p-4 sm:left-auto sm:right-4 sm:max-w-sm">
      <div className="relative rounded-2xl border border-border bg-card p-4 shadow-2xl">
        <button
          type="button"
          onClick={dismiss}
          aria-label="Yopish"
          className="absolute right-3 top-3 rounded-full p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>
        <div className="flex items-start gap-3">
          <img
            src="/icons/icon-192.png"
            alt="Kinozal"
            width={48}
            height={48}
            className="h-12 w-12 rounded-xl"
          />
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-foreground">Kinozal'ni telefonga o'rnating</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Ilova kabi ochiladi — tezroq ishlaydi, alohida oynada ko'rinadi.
            </p>
            {isIOS ? (
              <p className="mt-2 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                Safari'da <Share className="h-3.5 w-3.5 text-primary" /> tugmasini bosing, so'ng
                <span className="inline-flex items-center gap-0.5 font-medium text-foreground">
                  <Plus className="h-3.5 w-3.5" /> Bosh ekranga qo'shish
                </span>
                ni tanlang.
              </p>
            ) : (
              <button
                type="button"
                onClick={install}
                className="mt-3 inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
              >
                <Download className="h-4 w-4" />
                O'rnatish
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
