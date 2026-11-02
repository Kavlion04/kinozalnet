/** Parse "90", "1:30", "01:20:05" into seconds. Returns null when invalid. */
export function parseTimeInput(raw: string): number | null {
  const s = raw.trim();
  if (!s) return null;
  const parts = s.split(":").map((p) => p.trim());
  if (parts.some((p) => p === "" || !/^\d+$/.test(p))) return null;
  const nums = parts.map(Number);
  if (nums.length === 1) return nums[0];
  if (nums.length === 2) return nums[0] * 60 + nums[1];
  if (nums.length === 3) return nums[0] * 3600 + nums[1] * 60 + nums[2];
  return null;
}

export function formatSeconds(s: number): string {
  if (!Number.isFinite(s) || s < 0) return "0:00";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = Math.floor(s % 60);
  return h > 0
    ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`
    : `${m}:${String(sec).padStart(2, "0")}`;
}

/** Kino davomiyligi: 120 → "2 soat", 106 → "1 soat 46 daq", 55 → "55 daq". */
export function formatDuration(minutes: number | null | undefined): string {
  if (!minutes || !Number.isFinite(minutes) || minutes <= 0) return "";
  const total = Math.round(minutes);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} daq`;
  if (m === 0) return `${h} soat`;
  return `${h} soat ${m} daq`;
}

/** Soat va daqiqa maydonlaridan jami daqiqa. Ikkalasi bo'sh bo'lsa null. */
export function toMinutes(hours: string, minutes: string): number | null {
  const h = Number(hours.trim() || 0);
  const m = Number(minutes.trim() || 0);
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || m < 0) return null;
  const total = Math.round(h * 60 + m);
  return total > 0 ? total : null;
}

/** Jami daqiqani soat/daqiqa maydonlariga ajratadi. */
export function splitMinutes(total: number | null | undefined): { hours: string; minutes: string } {
  if (!total || total <= 0) return { hours: "", minutes: "" };
  const h = Math.floor(total / 60);
  const m = total % 60;
  return { hours: h ? String(h) : "", minutes: m ? String(m) : "" };
}
