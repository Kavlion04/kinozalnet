import { supabase } from "@/integrations/supabase/client";

/**
 * Katta video/subtitr fayllarni "media" bucket'iga bo'laklab (TUS) yuklaydi.
 * Uzilib qolsa — xuddi shu fayl qayta tanlanganda to'xtagan joyidan davom etadi.
 * Saqlangan obyekt yo'lini qaytaradi.
 */
export async function uploadMediaResumable(
  file: File,
  folder: string,
  onProgress?: (pct: number) => void,
): Promise<string> {
  const safe = file.name.replace(/[^\w.-]+/g, "_");
  let path = `${folder}/${Date.now()}-${safe}`;
  const { Upload: TusUpload } = await import("tus-js-client");
  const projectUrl = import.meta.env.VITE_SUPABASE_URL as string;
  const ref = new URL(projectUrl).hostname.split(".")[0];
  let lastPct = -1;
  const warn = (e: BeforeUnloadEvent) => {
    e.preventDefault();
    e.returnValue = "";
  };
  window.addEventListener("beforeunload", warn);
  try {
    await new Promise<void>((resolve, reject) => {
      const up = new TusUpload(file, {
        endpoint: `https://${ref}.storage.supabase.co/storage/v1/upload/resumable`,
        retryDelays: [0, 2000, 5000, 10000, 20000, 30000, 60000],
        headers: {
          apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string,
          "x-upsert": "true",
        },
        onBeforeRequest: async (req) => {
          const { data: sess } = await supabase.auth.getSession();
          const token = sess.session?.access_token;
          if (token) req.setHeader("authorization", `Bearer ${token}`);
        },
        uploadDataDuringCreation: true,
        removeFingerprintOnSuccess: true,
        chunkSize: 6 * 1024 * 1024,
        metadata: {
          bucketName: "media",
          objectName: path,
          contentType: file.type || "application/octet-stream",
          cacheControl: "3600",
        },
        onError: reject,
        onProgress: (sent, total) => {
          const pct = Math.floor((sent / total) * 100);
          if (pct !== lastPct) {
            lastPct = pct;
            onProgress?.(pct);
          }
        },
        onSuccess: () => resolve(),
      });
      void up.findPreviousUploads().then((prev) => {
        if (prev.length) {
          up.resumeFromPreviousUpload(prev[0]);
          const prevName = prev[0].metadata?.objectName;
          if (prevName) path = prevName;
        }
        up.start();
      });
    });
  } catch (e) {
    const msg = (e as Error).message || "";
    throw new Error(
      /413|too large|exceeded/i.test(msg)
        ? "Fayl juda katta (maksimum 5 GB)."
        : `Yuklashda xato: ${msg.slice(0, 200)}. Qaytadan tanlang — to'xtagan joyidan davom etadi.`,
    );
  } finally {
    window.removeEventListener("beforeunload", warn);
  }
  return path;
}

/** Fayl nomidan qism raqamini topadi: "Cs_E05.mp4" → 5, "12-qism.mp4" → 12. */
export function guessEpisodeNumber(name: string): number | null {
  const base = name.replace(/\.[^.]+$/, "");
  const m =
    /(?:^|[^a-z])(?:e|ep|episode|qism|seriya)[\s._-]*(\d{1,4})/i.exec(base) ??
    /(\d{1,4})[\s._-]*(?:qism|seriya|-?chi)/i.exec(base) ??
    /(\d{1,4})(?!.*\d)/.exec(base);
  const n = m ? Number(m[1]) : NaN;
  return Number.isFinite(n) && n >= 1 && n <= 5000 ? n : null;
}
