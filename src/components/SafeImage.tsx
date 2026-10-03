import { useEffect, useState } from "react";
import { Film } from "lucide-react";

/** Upgrade TMDB thumbnails to a sharp size suited for where they're shown. */
function sharpen(url: string, kind: "poster" | "backdrop") {
  const m = url.match(/^(https?:\/\/image\.tmdb\.org\/t\/p\/)([^/]+)(\/.+)$/i);
  if (!m) return { src: url, srcSet: undefined as string | undefined };
  const [, base, , path] = m;
  if (kind === "backdrop") {
    return { src: `${base}w1280${path}`, srcSet: `${base}w780${path} 780w, ${base}w1280${path} 1280w, ${base}original${path} 1920w` };
  }
  return { src: `${base}w500${path}`, srcSet: `${base}w342${path} 342w, ${base}w500${path} 500w, ${base}w780${path} 780w` };
}

export function SafeImage({
  src,
  alt,
  label,
  className,
  fallbackClassName,
  loading = "lazy",
  showIcon = true,
  kind = "poster",
  sizes,
}: {
  src?: string | null;
  alt: string;
  label?: string | null;
  className?: string;
  fallbackClassName?: string;
  loading?: "lazy" | "eager";
  showIcon?: boolean;
  kind?: "poster" | "backdrop";
  sizes?: string;
}) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setFailed(false);
    setLoaded(false);
  }, [src]);

  const usable = typeof src === "string" && /^https?:\/\//i.test(src.trim()) && !failed;

  if (!usable) {
    return (
      <div
        className={`flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-secondary to-card px-3 text-center ${fallbackClassName ?? ""}`}
        aria-label={alt}
        role="img"
      >
        {showIcon && <Film className="h-6 w-6 text-muted-foreground" />}
        {label && <span className="line-clamp-2 text-xs text-muted-foreground">{label}</span>}
      </div>
    );
  }

  const { src: s, srcSet } = sharpen(src!.trim(), kind);
  return (
    <img
      src={s}
      srcSet={srcSet}
      sizes={sizes ?? (kind === "backdrop" ? "100vw" : "(max-width: 640px) 45vw, 220px")}
      alt={alt}
      loading={loading}
      decoding="async"
      fetchPriority={loading === "eager" ? "high" : "auto"}
      onLoad={() => setLoaded(true)}
      onError={() => setFailed(true)}
      className={`${className ?? ""} object-center transition-opacity duration-500 ${loaded ? "" : "opacity-0"}`}
    />
  );
}
