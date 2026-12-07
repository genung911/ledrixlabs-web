// The floor plan on the website (ledrix-app 2026-12-06, "Floor plan on the website": "Oh we can mention floor plan now…
// Building too"; desktop mockup JXnr2ncyMdQ4438GQJtBTy, "Approved").
//
// lib/plan/core/home/** are byte-identical copies of the phone's plan modules (ledrix-app scripts/export-plan-bundle.mjs;
// scripts/verify-plan-web.mjs checks them). This file is the website's side: the drawing and the outline as the hub
// loaded them, into the same 3D floors the phone draws; and an edit saved back as the phone saves it — the whole drawing
// as the home's `home_floor_plan` fact, which the phone pulls on its next sync.
import { supabase } from '@/lib/supabaseClient';
import { shapeFromRaw, bounds, plannedRuns, type Shape } from './core/home/houseShape';
import { floorPlanFrom, FLOOR_PLAN_KEY } from './core/home/floorPlan';
import { fromFloorPlan, doorsFromFloorPlan, toFloorPlan, type DrawRoom, type DrawDoor } from './core/home/drawPlan';
import { drawnLevels } from './core/home/drawnHouse';
import type { Floor } from './core/home/insideWalk';

export type Drawing = { rooms: Partial<Record<Floor, DrawRoom[]>>; doors: Partial<Record<Floor, DrawDoor[]>> };

/** The outline and the drawing, or null for either the phone hasn't sent. */
export function drawingOf(drawingRaw: unknown, exteriorRaw: unknown): { shape: Shape | null; draw: Drawing | null } {
  let shape: Shape | null = null;
  try { const raw = (exteriorRaw as any)?.shape ?? null; shape = raw ? shapeFromRaw(raw) : null; } catch { shape = null; }
  let draw: Drawing | null = null;
  try { const fp = floorPlanFrom(drawingRaw); if (fp?.drawn) draw = { rooms: fromFloorPlan(fp), doors: doorsFromFloorPlan(fp) }; } catch { draw = null; }
  return { shape, draw };
}

export const levelsOf = (shape: Shape, draw: Drawing) => drawnLevels(shape, draw.rooms, draw.doors);
export const runsOf = (shape: Shape) => plannedRuns(shape.runs);

/** Save the drawing as the phone does (toFloorPlan → the home's home_floor_plan fact). Resolves to an error word or null. */
export async function saveDrawing(homeId: string, shape: Shape, draw: Drawing): Promise<string | null> {
  const { W, D } = bounds(shape.runs);
  const fp = toFloorPlan(draw.rooms, W, D, Date.now(), draw.doors);
  const { error } = await supabase.from('home_specs').upsert(
    { home_id: homeId, node_id: FLOOR_PLAN_KEY, label: 'Floor plan (drawn)', value: fp ? JSON.stringify(fp) : '', updated_at: new Date().toISOString() },
    { onConflict: 'home_id,node_id' });
  return error ? 'Could not save the floor plan.' : null;
}
