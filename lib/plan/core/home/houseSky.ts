// ─── houseSky — the weather the 3D house wears (owner 2026-12-06: "Use the weather and show real weather"; mockup
//     RLUTmcR19V2R8f2qRdD2Rr, "Approved") ─────────────────────────────────────────────────────────────────────────────
//
// The hour's sky code (WMO 4677, as weatherProvider.describeAt returns it), the temperature and where the sun is over the
// home turn into what House3D draws: clear, cloudy, rain, snow or fog, by day or by night, and the words for the chip on
// top ("42° · Light rain · Freeze tonight"). Tesla's energy screen does the same with its sky.
//
// IMPORTS NOTHING, so `verify:house-3d` runs it as it is.

export type SkyLook = 'clear' | 'cloudy' | 'rain' | 'snow' | 'fog';
export type HouseSky = { look: SkyLook; night: boolean; tempF: number | null; word: string; alert: string | null };

/** WMO 4677 → the look and its words. */
export function lookOf(code: number | null | undefined): { look: SkyLook; word: string } {
  const c = Number(code);
  if (!Number.isFinite(c)) return { look: 'cloudy', word: 'Cloudy' };
  if (c <= 1) return { look: 'clear', word: c === 0 ? 'Clear' : 'Mostly clear' };
  if (c <= 3) return { look: 'cloudy', word: c === 2 ? 'Partly cloudy' : 'Overcast' };
  if (c === 45 || c === 48) return { look: 'fog', word: 'Fog' };
  if ((c >= 71 && c <= 77) || c === 85 || c === 86) return { look: 'snow', word: c === 71 || c === 85 ? 'Light snow' : 'Snow' };
  if (c >= 95) return { look: 'rain', word: 'Thunderstorm' };
  if ((c >= 51 && c <= 67) || (c >= 80 && c <= 82)) return { look: 'rain', word: c === 51 || c === 61 || c === 80 ? 'Light rain' : c === 56 || c === 57 || c === 66 || c === 67 ? 'Freezing rain' : 'Rain' };
  return { look: 'cloudy', word: 'Cloudy' };
}

/** The sun's height over the horizon at a place and moment, in degrees (the usual approximation, good to a degree or
 *  so: plenty to tell day from night). */
export function sunElevation(lat: number, lon: number, ms: number): number {
  const d = new Date(ms), rad = Math.PI / 180;
  const start = Date.UTC(d.getUTCFullYear(), 0, 0), day = (ms - start) / 86400000;
  const g = (2 * Math.PI / 365) * (day - 1 + (d.getUTCHours() - 12) / 24);
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const minutes = d.getUTCHours() * 60 + d.getUTCMinutes() + eq + 4 * lon;
  const ha = (minutes / 4 - 180) * rad, la = lat * rad;
  return Math.asin(Math.sin(la) * Math.sin(decl) + Math.cos(la) * Math.cos(decl) * Math.cos(ha)) / rad;
}

/** What the house wears now. Night once the sun is under the horizon (civil dusk counts as night: the lights are on). */
export function houseSky(code: number | null | undefined, tempF: number | null | undefined, lat: number, lon: number, ms: number, alert: string | null = null): HouseSky {
  const { look, word } = lookOf(code);
  return { look, word, night: sunElevation(lat, lon, ms) < -2, tempF: Number.isFinite(Number(tempF)) && tempF != null ? Math.round(Number(tempF)) : null, alert };
}

/** The chip's words: "42° · Light rain", and the warning after it when there is one. */
export function skyLine(s: HouseSky): string {
  return [s.tempF != null ? `${s.tempF}°` : null, s.night && s.look === 'clear' ? 'Clear night' : s.word].filter(Boolean).join(' · ');
}
