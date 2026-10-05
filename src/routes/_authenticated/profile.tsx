import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Camera, History, LoaderCircle, LogOut, Trash2, User } from "lucide-react";
import { Navbar } from "@/components/Navbar";
import { SafeImage } from "@/components/SafeImage";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import {
  clearMyHistory,
  getMyProfile,
  listMyFavorites,
  listMyHistory,
  updateMyProfile,
  type HistoryRow,
  type ProfileDTO,
} from "@/lib/user-data.functions";
import { listMoviesByIds, type MovieDTO } from "@/lib/movies.functions";

export const Route = createFileRoute("/_authenticated/profile")({
  head: () => ({
    meta: [
      { title: "Mening profilim — Kinozal" },
      { name: "description", content: "Profil sozlamalari, tomosha tarixi va sevimlilar soni." },
      { property: "og:title", content: "Mening profilim — Kinozal" },
      { property: "og:description", content: "Profil va tomosha tarixi." },
      { property: "og:type", content: "profile" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ProfilePage,
});

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

function ProfilePage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const avatarInput = useRef<HTMLInputElement>(null);
  const profileFn = useServerFn(getMyProfile);
  const saveFn = useServerFn(updateMyProfile);
  const favFn = useServerFn(listMyFavorites);
  const histFn = useServerFn(listMyHistory);
  const clearFn = useServerFn(clearMyHistory);

  const handleSignOut = async () => {
    await signOut();
    await qc.resetQueries();
    navigate({ to: "/" });
  };

  const { data: profile } = useQuery({
    queryKey: ["my-profile"],
    queryFn: () => profileFn({}) as Promise<ProfileDTO>,
  });
  const { data: favorites = [] } = useQuery({
    queryKey: ["my-favorites"],
    queryFn: () => favFn({}),
  });
  const { data: history = [] } = useQuery({
    queryKey: ["my-history"],
    queryFn: () => histFn({}) as Promise<HistoryRow[]>,
  });
  const { data: movies = [] } = useQuery({
    queryKey: ["history-movies", history.map((h) => h.movie_id).join(",")],
    queryFn: () =>
      listMoviesByIds({
        data: { ids: history.slice(0, 20).map((h) => h.movie_id) },
      }) as Promise<MovieDTO[]>,
    enabled: history.length > 0,
  });

  const [name, setName] = useState("");
  const [tag, setTag] = useState("");
  const [avatar, setAvatar] = useState("");
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  useEffect(() => {
    setName(profile?.display_name ?? "");
    setTag(profile?.tag ?? "");
    setAvatar(profile?.avatar_url ?? "");
  }, [profile?.display_name, profile?.tag, profile?.avatar_url]);

  useEffect(() => {
    if (!avatar) {
      setAvatarPreview(null);
      return;
    }
    if (/^https?:\/\//i.test(avatar)) {
      setAvatarPreview(avatar);
      return;
    }
    let active = true;
    void supabase.storage
      .from("avatars")
      .createSignedUrl(avatar.replace(/^\/+/, ""), 60 * 60)
      .then(({ data }) => {
        if (active) setAvatarPreview(data?.signedUrl ?? null);
      });
    return () => {
      active = false;
    };
  }, [avatar]);

  const uploadAvatar = async (file: File) => {
    setFormError(null);
    if (!user) return;
    if (!file.type.match(/^image\/(jpeg|png|webp)$/)) {
      setFormError("Faqat JPG, PNG yoki WebP rasm tanlang.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setFormError("Rasm hajmi 2 MB dan oshmasligi kerak.");
      return;
    }
    setAvatarBusy(true);
    const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const path = `${user.id}/avatar.${ext}`;
    const { error } = await supabase.storage.from("avatars").upload(path, file, {
      upsert: true,
      contentType: file.type,
      cacheControl: "3600",
    });
    if (error) {
      setFormError("Rasm yuklanmadi. Qayta urinib ko‘ring.");
      setAvatarBusy(false);
      return;
    }
    setAvatar(path);
    const { data } = await supabase.storage.from("avatars").createSignedUrl(path, 60 * 60);
    setAvatarPreview(data?.signedUrl ?? null);
    setAvatarBusy(false);
  };

  const save = useMutation({
    mutationFn: () =>
      saveFn({
        data: {
          display_name: name.trim() || null,
          tag: tag.trim().toLowerCase() || null,
          avatar_url: avatar.trim() || null,
        },
      }),
    onMutate: () => setFormError(null),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["my-profile"] }),
    onError: (error: Error) => {
      setFormError(
        error.message.toLowerCase().includes("unique") || error.message.includes("profiles_tag")
          ? "Bu teg band. Boshqa teg tanlang."
          : error.message,
      );
    },
  });
  const clear = useMutation({
    mutationFn: () => clearFn({}),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["my-history"] }),
  });

  const byId = new Map(movies.map((m) => [m.id, m]));

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 sm:flex sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <Button
              type="button"
              variant="ghost"
              aria-label="Profil rasmini tanlash"
              onClick={() => avatarInput.current?.click()}
              className="group relative h-16 w-16 shrink-0 overflow-hidden rounded-full border border-border bg-primary/15 p-0 text-primary"
            >
              {avatarPreview ? (
                <SafeImage
                  src={avatarPreview}
                  alt="Avatar"
                  className="h-full w-full object-cover"
                  showIcon={false}
                />
              ) : (
                <User className="h-5 w-5" />
              )}
              <span className="absolute inset-x-0 bottom-0 grid h-6 place-items-center bg-background/80 text-foreground transition group-hover:bg-primary group-hover:text-primary-foreground">
                {avatarBusy ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />}
              </span>
            </Button>
            <input
              ref={avatarInput}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void uploadAvatar(file);
                event.target.value = "";
              }}
            />
            <div className="min-w-0">
              <h1 className="truncate text-2xl sm:text-3xl">
                {profile?.display_name || "Mening profilim"}
              </h1>
              {profile?.tag && <p className="text-sm font-medium text-primary">@{profile.tag}</p>}
              <p className="text-sm text-muted-foreground">
                {favorites.length} sevimli • {history.length} ta ko'rilgan
              </p>
            </div>
          </div>
          <Button
            type="button"
            onClick={handleSignOut}
            variant="secondary"
          >
            <LogOut className="h-4 w-4" /> Chiqish
          </Button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
          className="mt-8 space-y-3 rounded-2xl border border-border bg-card p-5"
        >
          <h2 className="text-lg">Sozlamalar</h2>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ko'rinadigan ism"
            maxLength={60}
            className="w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm outline-none focus:border-primary"
          />
          <div className="relative">
            <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground">@</span>
            <input
              value={tag}
              onChange={(e) => setTag(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))}
              placeholder="teg"
              minLength={3}
              maxLength={24}
              pattern="[a-z0-9_]{3,24}"
              className="w-full rounded-lg border border-input bg-background py-2.5 pl-7 pr-3 text-sm outline-none focus:border-primary"
            />
          </div>
          <p className="text-xs text-muted-foreground">Avatar ustiga bosib qurilmangizdan rasm tanlang.</p>
          {formError && <p className="text-sm text-destructive">{formError}</p>}
          <Button
            type="submit"
            disabled={save.isPending || avatarBusy}
          >
            {save.isPending ? "Saqlanmoqda..." : "Saqlash"}
          </Button>
        </form>

        <section className="mt-10">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="inline-flex items-center gap-2 text-xl">
              <History className="h-5 w-5 text-muted-foreground" /> Tomosha tarixi
            </h2>
            {history.length > 0 && (
              <Button
                type="button"
                onClick={() => clear.mutate()}
                variant="outline"
                size="sm"
                className="text-muted-foreground hover:text-destructive"
              >
                <Trash2 className="h-3.5 w-3.5" /> Tozalash
              </Button>
            )}
          </div>

          {history.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
              Hali tomosha tarixi yo'q.{" "}
              <Link to="/" className="text-primary underline">
                Kinolarni ko'rish
              </Link>
            </p>
          ) : (
            <ul className="space-y-2">
              {history.map((h) => {
                const m = byId.get(h.movie_id);
                const pct =
                  h.duration_seconds && h.duration_seconds > 0
                    ? Math.min(100, (h.position_seconds / h.duration_seconds) * 100)
                    : 0;
                return (
                  <li key={h.movie_id} className="rounded-xl border border-border bg-card p-3">
                    <Link
                      to="/movie/$id"
                      params={{ id: h.movie_id }}
                      className="grid grid-cols-[48px_minmax(0,1fr)] items-center gap-3"
                    >
                      <div className="h-16 w-12 shrink-0 overflow-hidden rounded-md">
                        <SafeImage
                          src={m?.poster_url}
                          alt={m?.title ?? "Kino"}
                          className="h-full w-full object-cover"
                          showIcon={false}
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{m?.title ?? "Kino"}</p>
                        <p className="text-xs text-muted-foreground">
                          {fmt(h.position_seconds)} {h.completed ? "• ko'rib tugatilgan" : ""}
                        </p>
                        <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-secondary">
                          <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
