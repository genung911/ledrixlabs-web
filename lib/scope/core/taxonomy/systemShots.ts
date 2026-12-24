// ─── systemShots — the photos each system asks for, and how one is read (owner 2026-11-08) ────────────────────────
//
// Owner: "Can the first tile in each section be the 'photos needed' for that system… This 'suggest' the details possible
// from the photos and inspector confirms and assesses condition" · "I'm taking the photos, why do I have to do the data
// entry as well when it's right there on the photos. I should just be approving and adding findings and limitations or
// the obscure details/info." Mockup https://claude.ai/artifact/FQKuft3zPAjVMUVU55DNEq → "this was my original vision",
// then "build it all". Shot lists come from the owner's own photo test (Heating, Electrical, Water Heater ×2 houses;
// Roofing, Exterior, Plumbing, Crawlspace ×1) and Cooling (owner's typical set 2026-11-09: outdoor unit, plate, disconnect,
// return and supply readings; "drain can go with furnace since it's on that side anyway", the indoor coil is the
// company's call, the thermostat stays in Heating), Attic, Fireplace and Interior (owner's sets 2026-11-09: attic view,
// decking, insulation depth, access, bath fan duct · fireplace view, firebox / glass front, controls with the lower cover
// off, chimney or vent · room views, kitchen, bathrooms, stairs, windows), Appliances (owner 2026-11-09: range & hood,
// appliance tags — optional — and the dryer hookup, "a normal shot we try to take").
// `cooling:indoor` (the retired coil & drain shot) is not reused, nor are `interior:kitchen` and `interior:bathroom`
// (owner 2026-11-10: "interior kitchen and bathroom can go" — the Kitchen and Bathroom spaces have their own shots).
//
// PURE — no React, no store, no network. The service (services/systemPhotos.ts) takes the photo, calls the model and
// writes; everything that decides WHAT the model may answer, and whether an answer is allowed, lives here so a guard can
// run it (verify:system-photos).
//
// THE TEMPLATE DECIDES WHAT LEDRIX MAY FIND (owner's ruling). The read is handed only this inspection's OPEN Details
// questions (whatsHere — the same list Pre-Inspect asks) with their authored choices; an answer must be one of those
// choices exactly, or "can't tell". A finding Ledrix notices must be one of the item's own quick findings
// (findingIntents). A reading must name a reading slot the shot carries. Anything else is dropped here, before it is
// written — the model's words never reach a record unchecked.
//
// SHOT IDS ARE PERMANENT. `${systemBaseId}:${shot.id}` is the photo's ROLE (photoSlots.ts rule): renaming one orphans
// every photo already taken under it.

import { formatSizeEntry, parseSizeEntry } from './filterSize';
import { specPredicateHolds } from './applicability';
export type Shot = {
  /** Permanent role within its system. Never rename. */
  id: string;
  /** What to point the camera at. */
  label: string;
  /** Where to find it / how to frame it, in plain words. */
  hint: string;
  /** HOW MANY (owner 2026-12-14, floor-plan pins): this wide shot is also read for how many of this thing it shows — the
   *  noun, singular ("water heater"). Only the item's own wide shot counts; a room shot never does. */
  counts?: string;
  /** A ROOM'S WIDE VIEW (owner 2026-12-14): also read for the equipment standing IN the room (ROOM_EQUIPMENT) — never
   *  what is seen through a doorway. It places a pin; it never counts. */
  roomView?: true;
  /** Also read the printed label as a DATA PLATE (DataPlateService.ingestDataPlate — make, model, serial, year). */
  plate?: string;
  /** The shot shows an instrument's display: the reading slot (measurementPoints.json) it may propose. */
  reading?: { system: string; point: string;
    /** What else counts as this reading, told to the reader and the checker (owner 2026-11-09, of a thermostat's indoor
     *  temperature placed as the return-air reading: "I would accept that for a return air reading"). */
    accepts?: string };
  /** A shot a house has SEVERAL of (owner 2026-11-08: "a way to add another bathroom and label them… when one is taken,
   *  the blank tile populates again, but says next bathroom"). Each photo is its own square, named `base n` until the
   *  inspector renames it (the name is the photo's room); `next` is the empty square that follows. */
  repeat?: { base: string; next: string };
  /** Small print — a label, a directory, a printed size — read by the strong model (photoReaderSettings.strongShots). A
   *  plate or reading shot is small print too (smallPrintShot). */
  smallPrint?: true;
  /** A shot the inspector takes when they want it (owner 2026-11-09: appliance "ID tags make those optional"). It never
   *  counts as missing: the tile's "N shots · M taken" counts only the others. */
  optional?: true;
  /** Also read as an APPLIANCE TAG (applianceTags — which appliance, make, model, serial, year → one pending proposal on
   *  that appliance's item; confirmed, it joins the house record). Owner 2026-11-09, Appliances part 3. */
  tag?: true;
  /** THE CHECKLIST FIELDS IT ANSWERS (owner 2026-11-10: "follow checklist items", mockup QPJSux3ww7zjTPrJDeg8NA): Details
   *  keys `node|attr`. The shot is asked only while one of them is open on this inspection — in its checklist, applying
   *  to this house, unanswered — and drops away once they are answered. */
  answers?: readonly string[];
  /** THE CHECKLIST ITEMS IT DOCUMENTS, for a shot no Details field covers (a data plate's equipment record, a reading,
   *  an appliance tag, a fan duct): asked while one of these items is on this inspection's checklist, until taken. */
  documents?: readonly string[];
  /** A gas-side shot: not asked when the property panel's Gas supply says the house has none. */
  gas?: true;
};

/** Systems by template base id. A system with no entry has no Photos tile. */
export const SYSTEM_SHOTS: Record<string, readonly Shot[]> = {
  heating: [
    { id: 'furnace_wide', counts: 'furnace', label: 'Furnace wide', hint: 'The whole unit, with the pipes leaving it and the ductwork attached.', answers: ['hvac_heating|fuel_source', 'hvac_heating|fuel', 'hvac_flue|spec', 'hvac_combustion_air|spec', 'hvac_ducts|type', 'hvac_distribution|spec', 'hvac_furnace_pvc_vent|spec', 'hvac_furnace_draft_hood|spec', 'hvac_heating|location'] },
    // THE INSPECTOR'S SEQUENCE (owner 2026-11-15: "Furnace, wide shot, inside doors, burner, ID tag, filter, temp") — the
    // Shoot strip follows this order. Inside and burner document the items the reader can notice problems on.
    { id: 'inside', label: 'Inside, doors off', hint: 'Both doors off: the cabinet, blower, wiring, and any staining, rust or water.', documents: ['hvac_cabinet', 'hvac_evap_blower', 'hvac_heat_exchanger', 'hvac_furnace_condensate'] },
    { id: 'burner', label: 'Burner / flame', hint: 'The burners while firing: flame color and shape, and the area around them.', documents: ['hvac_burner', 'hvac_heat_exchanger'], gas: true, answers: ['hvac_burner|spec'] },
    { id: 'plate', label: 'Data plate', hint: 'The rating label, close enough to read every line.', plate: 'Furnace / heating unit', answers: ['hvac_heating|fuel', 'hvac_heating_age|system_age', 'hvac_furnace_eff|efficiency', 'hvac_dataplate|spec'], documents: ['hvac_heating'] },
    { id: 'filter', label: 'Filter edge', hint: 'Slide the filter out: the printed rim (size, MERV) and where it goes.', smallPrint: true, answers: ['hvac_filter|type', 'hvac_filter|size', 'hvac_filter|location', 'hvac_filter_location|location'] },
    // FILTER LOCATION IS ITS OWN ITEM (owner 2026-12-16: "location for an hvac filter can be in the wrong location"): a job
    // started on today's template asks `hvac_filter_location|location`; one started before keeps `hvac_filter|location`.
    // The plan asks only the keys the job's own checklist has, so each job asks one of the two.
    { id: 'temp', label: 'Temp reading', hint: 'The thermometer\'s display at a supply register, with the heat running.', reading: { system: 'heating', point: 'supply_register' }, documents: ['hvac_temp_rise'] },
    { id: 'condensate', label: 'Condensate drain', hint: 'Where the condensate line leaves the coil or furnace: the pipe, a pump if there is one, and where it runs.', answers: ['hvac_condensate|spec', 'hvac_furnace_condensate|spec'] },
    { id: 'thermostat', label: 'Thermostat', hint: 'The thermostat on the wall, face on.', answers: ['hvac_thermostat|spec'] },
  ],
  cooling: [
    { id: 'condenser_wide', counts: 'outdoor AC or heat pump unit', label: 'Outdoor unit', hint: 'The whole condenser or heat pump, with its disconnect if it is in view.', answers: ['hvac_cooling|spec'] },
    { id: 'plate', label: 'Data plate', hint: 'The outdoor unit\'s rating label, close enough to read.', plate: 'AC condenser / heat pump', answers: ['hvac_cooling_age|age', 'hvac_condenser|refrigerant', 'hvac_condenser|size', 'hvac_condenser|max_breaker'], documents: ['hvac_cooling'] },
    { id: 'disconnect', label: 'Disconnect, cover open', hint: 'The disconnect at the outdoor unit with its cover open: the switch, any fuses or breaker, and its label.', answers: ['hvac_disconnect|spec', 'hvac_disconnect|type'] },
    { id: 'return_air', label: 'Return air reading', hint: 'The thermometer\'s display at the return grille — or the thermostat\'s indoor temperature — with the system running in cooling.', reading: { system: 'cooling', point: 'return_air', accepts: 'a thermometer at the return grille, or the thermostat\'s indoor temperature display' }, documents: ['hvac_cooling'] },
    { id: 'supply_air', label: 'Supply register reading', hint: 'The thermometer\'s display at a supply register, with the system running in cooling.', reading: { system: 'cooling', point: 'supply_register' }, documents: ['hvac_cooling'] },
  ],
  water_heater: [
    { id: 'wh_wide', counts: 'water heater', label: 'Water heater wide', hint: 'Top to floor, with what surrounds it: pan, expansion tank, straps.', answers: ['plumb_wh_type|type', 'plumb_wh_type|fuel', 'plumb_wh_type|enclosure', 'plumb_wh_type|location', 'plumb_wh_tpr|spec', 'plumb_wh_expansion|spec', 'plumb_wh_seismic|spec', 'plumb_wh_gas_shutoff|spec', 'plumb_wh_isolation|spec', 'plumb_gas_connectors|spec'] },
    { id: 'plate', label: 'Data plate', hint: 'The rating label: fuel, gallons, BTU and the date.', plate: 'Water heater', answers: ['plumb_wh_type|fuel', 'plumb_wh_type|capacity', 'plumb_wh_type_age|age_est'], documents: ['plumb_wh_type'] },
    // 2026-11-16: the top shot shows the water connections too (Water Lines & Fittings).
    { id: 'vent_top', label: 'Vent and connections at the top', hint: 'Close on the top: the vent where it leaves the unit (the stamp on the pipe if there is one) and the water lines.', answers: ['plumb_wh_flue|spec', 'plumb_wh_flue|material', 'plumb_wh_water_lines|connector'] },
    { id: 'hot_water', label: 'Hot water reading', hint: 'The thermometer\'s display at a faucet, hot side, after it has run.', reading: { system: 'water_heater', point: 'hot_water_temp' }, documents: ['plumb_wh_type'] },
  ],
  electrical: [
    { id: 'service', label: 'Service drop & meter', hint: 'Where the wires reach the house, the meter, and the conduit or mast.', answers: ['elec_service|spec', 'elec_entrance|spec', 'elec_entrance|attachment', 'elec_svc_drop|spec', 'elec_svc_mast|spec', 'elec_meter|spec'] },
    { id: 'panel_label', label: 'Panel, door open', hint: 'The panel with its door open: the label and the circuit directory.', repeat: { base: 'Panel', next: 'Next panel' }, smallPrint: true, answers: ['elec_panel|brand', 'elec_panel|protection', 'elec_panel|role', 'elec_panel|fed_from', 'elec_panel|location', 'elec_main|spec', 'elec_deadfront|spec', 'elec_panel|location'], documents: ['elec_panel'] },
    { id: 'panel_open', label: 'Panel, cover off', hint: 'The wiring with the cover off, wide enough to show the room.', repeat: { base: 'Panel, cover off', next: 'Next panel, cover off' }, answers: ['elec_wiring|type', 'elec_wiring|method', 'elec_bonding|spec'], documents: ['elec_panel'] },
    // 2026-12-21 (GFCI / AFCI split): the electrode answers bonding only. `elec_grounding` is GFCI Protection (an id kept from
    // before), never the grounding electrode — and its answer is derived from its areas, never read off a photo.
    { id: 'grounding', label: 'Grounding electrode', hint: 'The ground rod clamp, or the clamp on the water pipe.', answers: ['elec_bonding|spec'] },
  ],
  plumbing: [
    { id: 'under_sink', label: 'Under the kitchen sink', hint: 'The supply lines and the drain, with the cabinet doors open.', answers: ['plumb_supply|spec', 'plumb_drain|spec'] },
    { id: 'main_shutoff', label: 'Main shutoff', hint: 'The main water valve and the pipe it sits on.', answers: ['plumb_main|spec', 'plumb_main|location', 'plumb_supply|spec'] },
    { id: 'drain_line', label: 'A drain line', hint: 'Where the printed markings show (ABS, PVC, cast iron).', answers: ['plumb_drain|spec', 'plumb_vent|spec'] },
    // A PHOTO CARRIES ITS NUMBER (owner 2026-12-08, mockup Tf7FuCE8AgbSk4wWzWTpMY board 3, "Approved 2-4"): the pressure
    // gauge's display is read like the thermometer's.
    { id: 'pressure', label: 'Water pressure gauge', hint: 'The gauge on a hose bib or the laundry tap, the needle and its numbers sharp.', reading: { system: 'plumbing', point: 'water_pressure' }, answers: ['plumb_pressure|spec'], documents: ['plumb_pressure'] },
    { id: 'gas_meter', label: 'Gas meter & piping', hint: 'The meter and the pipe or connector leaving it.', answers: ['plumb_gas|spec', 'plumb_gas_shutoff|spec', 'plumb_gas_meter|spec'], gas: true },
  ],
  roofing: [
    { id: 'roof', label: 'Roof plane', hint: 'A roof plane, from the ladder, the ground or a drone.', repeat: { base: 'Roof plane', next: 'Next roof plane' }, answers: ['roof_material|type', 'roof_material|layer_count', 'roof_flashing|spec', 'roof_boots|spec', 'roof_skylights|spec', 'roof_scuppers|spec', 'attic_exhaust|spec'], documents: ['roof_material'] },   // 2026-11-13: Remaining Life is the inspector's estimate, never read off a photo
    { id: 'roof_edge', label: 'Roof edge at an eave', hint: 'Close on the edge: the layers of shingle and the drip edge.', answers: ['roof_material|layer_count', 'roof_dripedge|spec', 'attic_intake|spec'] },
    // Gutter material left the template (owner 2026-12-21: "I don't think we need material for gutters"); the downspouts stay.
    { id: 'gutters', label: 'Gutter & downspout', hint: 'A gutter run and where a downspout comes down.', answers: ['roof_downspouts|spec'], documents: ['roof_gutters'] },
  ],
  exterior: [
    { id: 'front', label: 'Front of the house', hint: 'The whole front: siding, walkway, porch, windows.', answers: ['ext_siding|spec', 'ext_walkways|spec', 'ext_doors|spec', 'ext_trim|spec', 'ext_railings|spec', 'ext_ext_stairs|spec', 'elec_ext_lighting|spec'], documents: ['ext_siding'] },
    { id: 'back', label: 'Back of the house', hint: 'The whole back, with the deck or patio.', answers: ['ext_siding|spec', 'ext_deck|spec', 'ext_trim|spec', 'ext_railings|spec', 'ext_ext_stairs|spec', 'ext_retaining|spec', 'elec_ext_lighting|spec'], documents: ['ext_siding'] },
    { id: 'side', label: 'Side of the house', hint: 'A whole side, from the ground.', repeat: { base: 'Side', next: 'Next side' }, answers: ['ext_siding|spec', 'ext_trim|spec', 'ext_retaining|spec', 'ext_dryer|spec', 'elec_ext_lighting|spec'], documents: ['ext_siding'] },
    { id: 'siding_close', label: 'Siding up close', hint: 'A cut end or bottom edge of the siding — it tells the material apart.', answers: ['ext_siding|spec'] },
  ],
  foundation: [
    { id: 'crawl_wide', label: 'Crawlspace or basement wide', hint: 'From the hatch or stairs: floor framing, walls and the ground.', answers: ['found_type|type', 'found_joists|framing', 'found_cs_vapor|spec', 'found_cs_vent|spec', 'int_basement|spec', 'found_beams|spec', 'found_subfloor|spec', 'found_cs_piers|spec', 'found_cs_sump|spec'], documents: ['found_type'] },
    { id: 'wall_close', label: 'Foundation wall', hint: 'A wall up close — poured, block or stone.', answers: ['found_type|wall_material'] },
    { id: 'insulation', label: 'Under-floor insulation', hint: 'The insulation between the floor joists.', answers: ['found_cs_ins_type|spec'] },
  ],
  attic: [
    { id: 'attic_wide', label: 'Attic view', hint: 'Wide, from the hatch or inside: framing, sheathing, insulation, vents and any ductwork.', repeat: { base: 'Attic view', next: 'Next view' }, answers: ['attic_framing|spec', 'attic_exhaust|spec', 'attic_instype|type', 'attic_powered|spec'], documents: ['attic_framing'] },
    { id: 'decking', label: 'Decking close-up', hint: 'Close on the roof sheathing between the rafters: the APA stamp if one shows, or a sheet edge.', answers: ['roof_sheath|spec'] },
    { id: 'insulation_depth', label: 'Insulation depth', hint: 'A ruler standing in the insulation.', answers: ['attic_instype|est_r_value'] },
    { id: 'attic_access', label: 'Attic access', hint: 'The hatch or pull-down stair.', answers: ['attic_access|spec'] },
    { id: 'fan_duct', label: 'Bath fan duct', hint: 'A bath or kitchen fan duct, and where it ends: the roof, the soffit, or loose in the attic.', documents: ['primary_bathroom_exhaust_fan', 'attic_exhaust'] },
  ],
  interior: [
    { id: 'room_view', roomView: true, label: 'Room view', hint: 'Wide, from a doorway: the floor, walls, ceiling and windows.', repeat: { base: 'Room', next: 'Next room' }, answers: ['int_flooring|spec', 'int_walls|spec', 'ext_windows|spec', 'int_ceilings|spec'], documents: ['int_flooring'] },
    { id: 'stairs', label: 'Stairs & railings', hint: 'The stair from the bottom: treads, the handrail, and the guard or balusters.', documents: ['int_stairs'], answers: ['int_stairs|spec', 'int_handrails|spec'] },
  ],
  // 2026-11-23 (ap3, owner "Approve the split"): Windows & Doors is its own tile — the window close-up moved here from Interior.
  windows_doors: [
    { id: 'window_close', label: 'A window up close', hint: 'The frame and glass, where the label or spacer shows.', repeat: { base: 'Window', next: 'Next window' }, answers: ['win_glazing|spec', 'ext_windows|spec', 'int_windows|spec'] },
  ],
  // …and Wiring & Fixtures, the second Electrical tile: the cable itself, where it runs exposed.
  electrical_wiring: [
    { id: 'wiring', label: 'Exposed wiring', hint: 'Wiring in the basement, crawlspace or attic: the cable and its jacket, close enough to read.', answers: ['elec_wiring|type', 'elec_wiring|method'] },
  ],
  fireplace: [
    { id: 'fp_wide', counts: 'fireplace', label: 'Fireplace view', hint: 'The whole fireplace and its surround, with the hearth in front.', answers: ['fp_type|spec', 'fp_type|fuel', 'fp_gas_logs|spec'], documents: ['fp_type'] },   // Type + Fuel since the split (sc2, 2026-12-20)
    { id: 'firebox', label: 'Firebox / glass front', hint: 'Close on the firebox: through the glass on a sealed unit, doors open on an open one.', answers: ['fp_type|spec', 'fp_type|fuel', 'fp_liner|spec', 'fp_firebox|spec'] },
    { id: 'controls', label: 'Controls, lower cover off', hint: 'With the lower louver off: the gas valve, the controls and the rating label behind it.', answers: ['fp_gas_logs|spec', 'fp_gas_shutoff|spec'], documents: ['fp_type'], gas: true },
    { id: 'chimney', label: 'Chimney or vent on the roof', hint: 'The chimney or vent cap where it leaves the roof or wall.', answers: ['fp_chimney|spec', 'fp_gas_vent|spec', 'fp_cap|spec'] },
  ],
  appliances: [
    { id: 'range', label: 'Range & hood', hint: 'The cooktop and the hood above it — the burners or glass top, and the hood\'s filter or vent.', answers: ['kit_range|spec', 'kit_hood|spec', 'kit_oven|fuel', 'kit_microwave|spec'], documents: ['kit_range'] },
    { id: 'tag', label: 'Appliance tag', hint: 'The rating label: inside the door, on the frame, or under the cooktop — make, model, serial and the date.', repeat: { base: 'Tag', next: 'Next tag' }, optional: true, smallPrint: true, tag: true, documents: ['kit_range', 'kit_oven', 'kit_fridge', 'kit_dishwasher', 'kit_hood', 'kit_microwave', 'kit_disposal'] },
    { id: 'dryer', label: 'Dryer hookup', hint: 'Behind the dryer: the outlet (240V) or the gas line and its shutoff, and where the vent leaves.', answers: ['laundry_dryer|spec'], documents: ['laundry_dryer'] },
  ],
};

// ── THE SPACES' SHOTS (owner 2026-11-10, mockup HvfZznRpbbddWgKWQLS174: "Shoot Garage", Laundry's Hookups · Dryer vent ·
// Washer tag). A space's photo is read against the open questions of every record the space links to; an appliance tag
// is optional and read as a tag, as in Appliances.
const SPACE_TAG: Shot = { id: 'tag', label: 'Appliance tag', hint: 'The rating label: inside the door or on the frame — make, model, serial and the date.', repeat: { base: 'Tag', next: 'Next tag' }, optional: true, smallPrint: true, tag: true,
  documents: ['kit_range', 'kit_oven', 'kit_fridge', 'kit_dishwasher', 'kit_hood', 'kit_microwave', 'kit_disposal', 'laundry_washer', 'laundry_dryer'] };
Object.assign(SYSTEM_SHOTS, {
  space_garage: [
    // + the door's Insulation (2026-12-21, "Separate"): the inside face shows the panels and any insulation. A
    // company's Operation (Idaho) is asked of Garage and Exterior photos as their own (ALSO_ASKED_HERE).
    { id: 'garage_view', roomView: true, label: 'Garage view', hint: 'Wide, from the house door: the floor, the walls and ceiling, and the vehicle door.', answers: ['ext_garage_door|spec', 'gar_door|spec', 'gar_door|insulation', 'gar_drain|spec'], documents: ['gar_floor', 'gar_firewall', 'ext_garage_door'] },
    { id: 'opener', label: 'Opener & photo-eyes', hint: 'The opener on the ceiling, and a photo-eye at the bottom of the door track.', documents: ['gar_opener'], answers: ['gar_opener|spec'] },
    { id: 'house_door', label: 'Door to the house', hint: 'The door into the house, closed: the door, its hinges and a self-closer if it has one.', documents: ['gar_firedoor'] },
  ],
  space_kitchen: [
    { id: 'kitchen_view', roomView: true, label: 'Kitchen view', hint: 'Wide: the counters, cabinets, range and hood, and the sink.', answers: ['kit_counter|spec', 'kit_range|spec', 'kit_hood|spec', 'kit_fridge|fridge_type', 'kit_fridge|water_ice', 'kit_backsplash|spec', 'kit_cabinets|spec'], documents: ['kit_cabinets', 'kit_counter'] },
    // A CLOSE LOOK AT THE COUNTER (owner 2026-11-14, "Yes add the photo recommendation"): a wide view left the countertop
    // material unread; up close, the edge and the surface tell quartz from solid surface, granite from laminate.
    { id: 'countertop', label: 'Countertop close-up', hint: 'Close on the counter: the surface and its front edge, with the sink and faucet.', answers: ['kit_counter|spec', 'plumb_sinks|sink_material', 'plumb_sinks|faucet'], documents: ['kit_counter', 'plumb_sinks'] },
    { id: 'under_sink', label: 'Under the sink', hint: 'The cabinet open: the supply valves, the drain and trap, the disposal and the dishwasher line.', answers: ['kit_supplydrain|drain', 'kit_supplydrain|supply', 'kit_disposal|spec', 'kit_dishwasher|spec'], documents: ['kit_supplydrain', 'kit_leaks', 'kit_disposal'] },
    SPACE_TAG,
  ],
  space_laundry: [
    { id: 'hookups', label: 'Hookups', hint: 'Behind the washer and dryer: the water valves and drain, and the dryer outlet (240V) or gas line and shutoff.', answers: ['laundry_dryer|spec', 'laundry_drain|spec', 'laundry_washer|spec'], documents: ['laundry_washer', 'laundry_dryer'] },
    { id: 'dryer_vent', label: 'Dryer vent', hint: 'The dryer duct where it leaves the dryer and goes into the wall.', documents: ['ext_dryer', 'laundry_dryer'], answers: ['ext_dryer|spec'] },
    { ...SPACE_TAG, label: 'Washer / dryer tag' },
  ],
  space_bathroom: [
    { id: 'bath_view', roomView: true, label: 'Bathroom view', hint: 'Wide: the tub or shower, the toilet, the counter and the floor.', answers: ['plumb_tubshower|spec', 'plumb_toilets|spec'], documents: ['plumb_tubshower', 'plumb_toilets', 'plumb_sinks'] },
    { id: 'vanity', label: 'Counter & sink close-up', hint: 'Close on the vanity top and the sink: the surface, the edge and the faucet.', answers: ['plumb_sinks|sink_material', 'plumb_sinks|faucet'], documents: ['plumb_sinks'] },
    { id: 'under_sink', label: 'Under the sink', hint: 'The vanity open: the supply valves, the drain and trap.', answers: ['primary_bathroom_drain_traps|drain'], documents: ['primary_bathroom_drain_traps', 'plumb_sinks'] },
    { id: 'fan', label: 'Exhaust fan', hint: 'The fan in the ceiling, with its grille.', optional: true, answers: ['primary_bathroom_exhaust_fan|spec'], documents: ['primary_bathroom_exhaust_fan'] },
  ],
  // The Bedroom (owner 2026-12-21, "Go"): the room wide, its window, and the smoke alarm.
  space_bedroom: [
    { id: 'bedroom_view', roomView: true, label: 'Bedroom view', hint: 'Wide, from the doorway: the floor, the walls and ceiling, the window and the closet.', answers: ['int_flooring|spec', 'int_walls|spec', 'int_ceilings|spec'], documents: ['int_flooring', 'int_closets'] },
    { id: 'window', label: 'Window', hint: 'The window up close, open if it opens: the frame, the latch and how far it opens.', answers: ['int_windows|spec'], documents: ['int_windows', 'int_egress'] },
    { id: 'smoke', label: 'Smoke alarm', hint: 'The smoke or CO alarm on the ceiling or wall, close enough to read its face.', answers: ['elec_smoke|spec'], documents: ['elec_smoke'] },
  ],
});

const baseOf = (id: string) => String(id).split('~')[0];
export const shotsFor = (systemId: string): readonly Shot[] => SYSTEM_SHOTS[baseOf(systemId)] ?? [];

// ── WHICH SHOTS ARE ASKED (owner 2026-11-10: "follow checklist items" → "Use the mix", mockup QPJSux3ww7zjTPrJDeg8NA
// approved; answered shots "stay thumbnails"). Pure. A shot is asked while one of the Details fields it answers is OPEN
// (asked on this inspection — in its checklist and applying to this house — and unanswered), or while an item it documents
// is on the checklist; a taken shot always stays (TAKEN). Every other shot says why it is not asked. Nobody edits a list.
export type ShotWhy = 'answered' | 'not_here' | 'not_in_checklist' | 'no_gas';
export type ShotPlan = {
  /** Asked, not taken yet; `open` = the open fields it answers (none for a shot that documents an item). */
  needed: { shot: Shot; open: string[] }[];
  taken: Shot[];
  notAsked: { shot: Shot; why: ShotWhy }[];
  /** Open fields no asked shot answers — any photo of the section reads for them, or Details answers them. */
  noShot: string[];
};
export function planShots(shots: readonly Shot[], f: {
  /** The Details keys asked on this inspection for this page (in its checklist, applying), answered or not. */
  asked: ReadonlySet<string>;
  answered: (key: string) => boolean;
  /** The item is on this inspection's checklist (its resolved template). */
  inChecklist: (nodeId: string) => boolean;
  takenCount: (shotId: string) => number;
  /** The property panel's Gas supply says the house has none ("No gas service"); unknown is not none. */
  noGas: boolean;
}): ShotPlan {
  const plan: ShotPlan = { needed: [], taken: [], notAsked: [], noShot: [] };
  const nodeOf = (k: string) => k.split('|')[0];
  for (const shot of shots) {
    if (f.takenCount(shot.id) > 0) { plan.taken.push(shot); continue; }
    if (shot.gas && f.noGas) { plan.notAsked.push({ shot, why: 'no_gas' }); continue; }
    // A SHOT NAMES THE SOURCE ITEM; A ROOM ASKS ITS OWN COPY (owner 2026-11-14): `kit_counter|spec` is the Kitchen's
    // `space_kitchen__link_kit_counter|spec` on a room's page, so the shot answers whichever this page asks.
    const keys = (shot.answers ?? []).flatMap(k => [k, ...[...f.asked].filter(a => a.endsWith(`__link_${k}`))]);
    const docs = shot.documents ?? [];
    const open = keys.filter(k => f.asked.has(k) && !f.answered(k));
    if (open.length || docs.some(f.inChecklist) || (!keys.length && !docs.length)) { plan.needed.push({ shot, open }); continue; }
    if (keys.some(k => f.asked.has(k))) plan.notAsked.push({ shot, why: 'answered' });
    else if (keys.some(k => f.inChecklist(nodeOf(k)))) plan.notAsked.push({ shot, why: 'not_here' });
    else plan.notAsked.push({ shot, why: 'not_in_checklist' });
  }
  const covered = new Set(plan.needed.flatMap(n => n.open));
  plan.noShot = [...f.asked].filter(k => !f.answered(k) && !covered.has(k));
  return plan;
}
export const SHOT_WHY: Record<ShotWhy, string> = {
  answered: 'answered in Details',
  not_here: "doesn't apply to this house",
  not_in_checklist: "isn't in this company's checklist",
  no_gas: 'the property panel says this house has no gas',
};
/** A shot whose value is in small print — a plate, a display, a printed size or label. */
export const smallPrintShot = (s: Shot | undefined): boolean => !!s && !!(s.plate || s.reading || s.smallPrint);

// ── A SECTION'S OWN PHOTOS (owner 2026-11-09, mockup 4Xkqk9mTKEPu7dJd5Wf8ZA approved) ─────────────────────────────────
// "I'd be going inside there, and I'd start taking my general photos throughout there, and all those would be stored inside
// that attic section, and Ledrix would pull all that kind of general information." A general photo has the role
// `${system}:general` — never a square — and is read like a shot. It is not counted in "N shots · M taken".
export const GENERAL_SHOT_ID = 'general';
export const generalShot = (systemLabel: string): Shot => ({
  id: GENERAL_SHOT_ID, label: `${systemLabel} photo`,
  hint: 'A photo taken in this section — read for this section, and for anything else it plainly shows.',
});
/** The shot a role names: a listed shot, or the section's general photo. */
export const shotOf = (systemId: string, shotId: string, systemLabel = 'Section'): Shot | undefined =>
  shotsFor(systemId).find(s => s.id === shotId) ?? (shotId === GENERAL_SHOT_ID && SYSTEM_SHOTS[baseOf(systemId)] ? generalShot(systemLabel) : undefined);
/** Every role a photo holds — its own and the others it was used for (one photo can fill several shots). */
export const rolesOf = (e: { shot?: string; alsoShots?: readonly string[] } | null | undefined): string[] =>
  [...(e?.shot ? [e.shot] : []), ...(e?.alsoShots ?? [])];

// ── ANOTHER TRADE'S ITEMS A SPACE'S PHOTOS MAY SHOW (owner 2026-11-09) ──────────────────────────────────────────────────
// "It goes in electrical. That's how a homeowner would think about it… It's an electrician repair." A photo taken in the
// attic may notice one of THESE items' quick findings too, and the finding files under that item's own system, observed in
// the space. Closed lists, so the read stays closed: `x_*` is every condition card whose id starts `x_`.
export const CROSS_TRADE: Readonly<Record<string, readonly string[]>> = {
  attic: ['elec_wir_*', 'hvac_distribution', 'hvac_flue', 'plumb_vent', 'plumb_wh_flue', 'roof_sheath'],
  foundation: ['elec_wir_*', 'plumb_sup_*', 'plumb_dwv_*', 'plumb_gas', 'hvac_distribution'],
};
export const crossTradeMatch = (systemId: string, nodeId: string): boolean =>
  (CROSS_TRADE[baseOf(systemId)] ?? []).some(p => (p.endsWith('*') ? baseOf(nodeId).startsWith(p.slice(0, -1)) : baseOf(nodeId) === p));
/** WHERE A FOUNDATION PHOTO WAS TAKEN, IN WORDS (owner 2026-11-15: "in the crawlspace … see ducting loose"): a finding
 *  another trade's item files from a Foundation photo prints "observed in the crawlspace", not "in Foundation". The
 *  house's own answer (found_type) names it; both a crawlspace and a basement → "crawlspace or basement"; a slab or an
 *  unanswered type → null (the caller keeps the system's label). */
export const foundationAreaOf = (types: readonly string[]): string | null => {
  const crawl = types.some(t => /crawl/i.test(t)), base = types.some(t => /basement/i.test(t));
  return crawl && base ? 'Crawlspace or basement' : crawl ? 'Crawlspace' : base ? 'Basement' : null;
};
/** The photo's role, stored on the evidence item: `heating:plate`. */
export const shotRole = (systemId: string, shotId: string) => `${baseOf(systemId)}:${shotId}`;

// ── THE READ ────────────────────────────────────────────────────────────────────────────────────────────────────

/** An open Details question offered to the read: `node|attr`, its words, its authored choices. */
/** `dimensions` (Filter › Size): any size read off the photo is a proposal, in the stored "20x20x1" form — not only the
 *  listed common sizes. */
/** `when` (2026-11-09): a FOLLOW-UP asked in the same read as the question it waits on — Refrigerant waits on the AC
 *  type, and the outdoor unit and its plate are read before anyone confirms that. Its answer is kept only when THIS read
 *  answers each parent so that the follow-up's own predicate holds (the one predicate rule, specPredicateHolds). */
export type ShotCondition = { key: string; includes?: readonly string[]; unlisted?: readonly string[]; exact?: true };
/** A FOLLOW-UP'S CONDITION IN WORDS (2026-12-22, fix 7: the read printed "(only if you answer plumb_wh_type|type as )" —
 *  a condition with no listed values came out half-empty, so 27 of the garage photo's 99 questions read as if they could
 *  never apply). The same three cases specPredicateHolds tests: listed values ("as "Tank" or "Heat Pump""); `unlisted`
 *  values (any answer EXCEPT those: "as anything but "Electric Baseboard" or …"); neither (any real answer: the key alone,
 *  "only if you answer plumb_wh_type|type"). A condition repeated on one question is said once. */
/** A condition that holds on any real answer (no listed values either way). Beside a specific one on the same key it says
 *  nothing more, so the prompt leaves it out ("found_type|type and found_type|type as "crawlspace"" read as two rules). */
export const isAnyAnswer = (w: ShotCondition): boolean => !(w.includes ?? []).length && !(w.unlisted ?? []).length;
export function conditionWords(w: ShotCondition): string {
  const inc = w.includes ?? [];
  if (inc.length) return `${w.key} as ${inc.map(c => JSON.stringify(c)).join(' or ')}`;
  if (w.unlisted?.length) return `${w.key} as anything but ${w.unlisted.map(c => JSON.stringify(c)).join(' or ')}`;
  return w.key;
}
/** WHAT A FOLLOW-UP GOES WITH (owner 2026-12-23, build 1378: two attic photos, OSB, trusses, blown insulation and a flexible
 *  duct in plain view, answered nothing). Every attic question waits on Attic Access, and the read was told "only if you answer
 *  attic_access|spec" — the hatch, which a photo taken inside the attic never shows. Ducts waited on Distribution the same way.
 *  The rule since 2026-11-09 is UNANSWERED IS IGNORED (validateShotRead): a follow-up falls only when THIS photo answers its
 *  parent with a value that rules it out. The words now say that. A condition any answer meets rules nothing out: not written. */
export function goesWithWords(when: readonly ShotCondition[] | undefined): string {
  return [...new Set((when ?? []).filter(w => !isAnyAnswer(w)).map(conditionWords))].join(' and ');
}
export const GOES_WITH_RULE = 'A field that "goes with" another answer: leave it out only when this photo shows a DIFFERENT answer there. '
  + 'When the photo does not show that other item, still answer the field from what it does show.';
export const DUCT_ITSELF_RULE = 'Ductwork\'s own type is read from the duct itself, without tracing it: a large supply or return duct in an attic, '
  + 'crawlspace or basement (never a small bath fan, dryer or range hood duct). Its insulation R-value only from print on its jacket.';
/** `collects` (2026-11-09): a WHOLE-HOUSE field one house holds several values of — carpet in the bedrooms, tile in the
 *  bath, hardwood in the living room. It stays asked after its first answer; `have` is what it already holds (confirmed,
 *  or proposed by an earlier photo), and the read may only ADD a value not in it, one answer per value. */
/** `year` (owner 2026-11-13: "Water heater and cooling age should be entered as the year manufactured like heating does,
 *  then age calculated by Ledrix and compared to the age limits"): a plate-bearing unit's Age is asked as the YEAR it was
 *  made, read off a printed date — never as one of the field's old ranges ("Under 5 years old" came back for a condenser
 *  whose label read "DATE OF MANUFACTURE JAN 2023"). Its answer is the 4-digit year. */
export type ShotQuestion = { key: string; system: string; label: string; choices: readonly string[]; dimensions?: boolean; year?: boolean; when?: readonly ShotCondition[]; collects?: { have: readonly string[] }
  /** A SECOND LOOK (owner 2026-12-15, "Launch fix"): the field holds Ledrix's own answer, asked again. `was` is that answer —
   *  never written into the prompt (no anchoring); only the read's caller compares against it. */
  recheck?: { was: string };
  /** ASKED HERE AS THIS SECTION'S OWN (owner 2026-12-21: "Plumbing should look in garage and foundation, usually a water
   *  shut off is in one. Wiring yes. Window and doors can look in interior, exterior, garage"): another system's question
   *  this photo's section is asked as its own — a room's linked item, or ALSO_ASKED_HERE. Listed with the section's own
   *  questions, never in the long "Other systems'" block; still never a can't-tell (that stays the item's own section's). */
  here?: true;
  /** The item's and the field's own names (2026-12-22, Design B): the lean form names each item once, its fields under it. */
  item?: string; field?: string };
/** A year a unit can have been made in, as the read's answer (a printed date: "JAN 2023", "2023", "01/2023"). */
export function madeYearOf(value: unknown, nowYear: number = new Date().getFullYear()): string | null {
  const m = /\b((?:19|20)\d{2})\b/.exec(String(value ?? ''));
  const y = m ? Number(m[1]) : NaN;
  return y >= 1950 && y <= nowYear ? String(y) : null;
}

/** The whole-house fields (`node|attr`). Owner 2026-11-09, on the interior set: one bedroom photo must not close Floors
 *  for the living room's hardwood. Insulation is here for the attic (blown fill on the floor, foam on the kneewalls). */
export const COLLECTING_FIELDS: ReadonlySet<string> = new Set([
  'int_flooring|spec', 'int_walls|spec', 'kit_counter|spec', 'attic_instype|type', 'ext_siding|spec',
  // Ceilings joins Walls and Floors (owner 2026-12-21, fifteenth, "Go"): Interior asks all three ONCE for the house — every
  // material present — and any room's photo adds what it shows (drywall in the bedrooms, popcorn in the hall).
  'int_ceilings|spec',
  // A house with two returns has two filter sizes (owner's test 2026-11-09: 20x20x1 and 14x14x1).
  'hvac_filter|size',
]);
// ── QUESTIONS A SECTION'S PHOTOS ARE ASKED AS THEIR OWN (owner 2026-12-21, build 1366 Giantsbane: "Plumbing should look in
// garage and foundation, usually a water shut off is in one. Wiring yes. Window and doors can look in interior, exterior,
// garage") ── On 1366 every one of these questions WAS on the read's form, open — and the reads were silent: a trade's photo
// lists its own few questions, then ~100 lines under "Other systems' questions — answer only if this photo plainly shows
// them", and a room's photo listed NOTHING as its own ("Questions for GARAGE: (none open)": a room owns no items, so even
// its own Garage Vehicle Door sat in the long block). The gas meter, the open panel, the slider window and the sectional
// door were all read and none was answered. A room's linked items and these keys are now listed as the section's own.
// Keys are `node|attr` of the item's library id; a section is its base id; `space_*` is every room.
const PLUMBING_HERE = ['plumb_main|location', 'plumb_main|spec', 'plumb_gas_shutoff|main_location', 'plumb_gas_shutoff|spec', 'plumb_gas|spec'];
const WINDOWS_DOORS_HERE = ['ext_windows|spec', 'win_glazing|spec', 'int_windows|spec', 'ext_doors|spec'];
// THE GARAGE DOOR ONLY WHERE IT IS (owner 2026-12-21, "Limit"): Garage (the room) and Exterior photos; windows everywhere.
// Its Type and Insulation since the split ("Separate", scripts/split-garage-door.mjs; no Material), and its Operation.
const GARAGE_DOOR_HERE = ['gar_door|spec', 'gar_door|insulation', 'gar_door|operation'];
const SMOKE_HERE = ['elec_smoke|spec'];
// THE TOP TEN (owner 2026-12-21, all approved — scratchpad crossmap_proposal.md, from the server read ledger and the 1366
// sheets): the strongest pairings were never in the map (attic → sheathing: 18 proposed / 6 confirmed / 0 rejected).
const WATER_HEATER_HERE = ['plumb_wh_type|type', 'plumb_wh_type|fuel'];
// Expansion tank and TPR (owner 2026-12-21, E): asked of Water Heater photos (its own) and Garage photos.
const WH_PARTS_HERE = ['plumb_wh_expansion|spec', 'plumb_wh_tpr|spec'];
// THE TEMPLATE IS THE ONE LIST FOR A SECTION (owner 2026-12-22: "Use your suggestion and recommendation to use the template"): a
// section's LINKS ("Also show in") decide which other systems' items its photos are asked as its own (systemPhotos.shotContext,
// `linked`) and which its page shows ("From other systems"). The section entries that lived here — Foundation, Exterior,
// Electrical, Attic, Interior — were seeded as links (scripts/seed-section-links.mjs; Idaho: SQL #216) and retired. What stays:
// the rooms (a room's own links are its items; these are the other trades' keys a room's photo is asked) and the two unit
// sections, whose links are out of scope.
export const ALSO_ASKED_HERE: Readonly<Record<string, readonly string[]>> = {
  // 4 · the attic hatch in the garage ceiling; 8 · the water heater and the furnace standing in the garage.
  space_garage: [...PLUMBING_HERE, ...WINDOWS_DOORS_HERE, ...GARAGE_DOOR_HERE, 'attic_access|spec', ...WATER_HEATER_HERE,
    'plumb_wh_type|enclosure', 'hvac_heating|fuel_source', ...WH_PARTS_HERE],
  // 8 · side by side: a furnace photo shows the water heater, and the other way round.
  heating: WATER_HEATER_HERE,
  water_heater: ['hvac_heating|fuel_source'],
  space_: [...WINDOWS_DOORS_HERE, ...SMOKE_HERE],   // every other room
};
/** NEVER FROM THESE PHOTOS (owner 2026-12-21, C: "Keep garage floors off interior"): a garage's slab, drywall and ceiling are
 *  not the house's interior finishes — 7 garage slabs were confirmed into Interior Floors as "Concrete". */
export const NEVER_ASKED_HERE: Readonly<Record<string, readonly string[]>> = {
  space_garage: ['int_flooring|spec', 'int_walls|spec', 'int_ceilings|spec'],
};
/** ONLY FROM THESE PHOTOS (owner 2026-12-23: "Interior ductwork does not need to be insulated. Can this be asked in places like
 *  crawlspace, basement and attic since most ductwork is in those spots") — a bare plenum over a furnace in a hall closet read as
 *  "Uninsulated". A crawlspace and a basement are Foundation's photos. The inspector can still answer it by hand. */
export const ONLY_ASKED_FROM: Readonly<Record<string, readonly string[]>> = {
  'hvac_ducts|insulation': ['foundation', 'attic'],
};
export function neverAskedHere(sectionId: string, key: string): boolean {
  const [node, attr] = String(key).split('|');
  const only = ONLY_ASKED_FROM[`${baseOf(String(node ?? ''))}|${attr ?? ''}`];
  if (only && !only.includes(baseOf(sectionId))) return true;
  return !!NEVER_ASKED_HERE[baseOf(sectionId)]?.includes(`${baseOf(String(node ?? ''))}|${attr ?? ''}`);
}
/** WHAT A QUESTION IS NOT (owner 2026-12-21, D — the wrong-item answers in the ledger): a few words on the question's line,
 *  from the template alone (so the cached form stays the same for every photo). Observation, not inference. */
export const QUESTION_NOTES: Readonly<Record<string, string>> = {
  'int_walls|spec': 'the wall surface itself — never a kitchen backsplash or a tub / shower surround',
  'laundry_drain|spec': "the laundry's own pan or floor drain — never a water heater's pan",
  // A GUESS IS NOT A DEPTH, AN I-JOIST IS NOT A TRUSS (2026-12-23, the 34-photo check of the goes-with wording).
  'attic_instype|depth': 'only from a ruler or depth marker standing in the insulation, never by eye',
  'attic_instype|est_r_value': 'only from a printed label, or a ruler or depth marker standing in the insulation, never by eye',
  'found_joists|framing': 'a thin solid wood-panel web between flanges is an I-joist; open-web means triangular webbing you can see through',
  'plumb_gas|spec': 'the gas supply pipe — a flexible connector at an appliance (yellow or stainless) is not the supply and never CSST',
  'elec_panel|location': 'where the breaker panel itself is — never the meter or the meter base',
  'plumb_wh_expansion|spec': '"None" only when the top of the water heater and its cold-water line are plainly in view',
  'plumb_wh_tpr|spec': 'the pipe from the relief valve on the tank; "None" only when that valve is plainly in view with no pipe on it',
};
const noteOf = (key: string): string => { const [node, attr] = String(key).split('|'); const n = QUESTION_NOTES[`${baseOf(String(node ?? ''))}|${attr ?? ''}`]; return n ? ` (${n})` : ''; };
/** A READING A SECTION'S PHOTOS MAY CARRY (owner 2026-12-21: "exterior doesn't need to have a plumbing spot in the scope for
 *  when an inspector wants to put water pressure in, since exterior can look for plumbing in the exterior image reads"): an
 *  Exterior photo with no reading of its own may propose the Water Pressure — only off a pressure gauge whose face is legible
 *  in the photo (no gauge, no reading). Confirmed like any photo reading (systemPhotos.confirmShotReading). */
export const READING_HERE: Readonly<Record<string, NonNullable<Shot['reading']>>> = {
  exterior: { system: 'plumbing', point: 'water_pressure', accepts: 'only a pressure gauge on a hose bib whose needle and numbers are legible in this photo' },
};
export const readingHere = (sectionId: string): NonNullable<Shot['reading']> | null => READING_HERE[baseOf(sectionId)] ?? null;

/** Is this question (`node|attr`, any instance) asked of this section's photos as their own? */
export function askedHere(sectionId: string, key: string): boolean {
  const sec = baseOf(sectionId);
  const [node, attr] = String(key).split('|');
  const k = `${baseOf(String(node ?? '')).replace(/~i\d+$/, '')}|${attr ?? ''}`;
  const list = ALSO_ASKED_HERE[sec] ?? (sec.startsWith('space_') ? ALSO_ASKED_HERE.space_ : undefined);
  return !!list?.includes(k);
}

/** A condition item of the shot's system and its own quick findings (findingIntents with a controlled id). */
export type ShotItem = { nodeId: string; label: string; intents: readonly { id: string; label: string }[];
  /** Another trade's item (CROSS_TRADE): the system it files under. */
  systemId?: string; systemLabel?: string };
/** The equipment a room's wide view is read for (pin keys of houseSketch PIN_ITEMS; verify:house-sketch holds them equal). */
export const ROOM_EQUIPMENT: readonly { key: string; label: string }[] = [
  { key: 'furnace', label: 'Furnace (a forced-air heating unit)' },
  { key: 'water_heater', label: 'Water heater (tank or tankless)' },
  { key: 'panel', label: 'Electrical panel (the breaker or fuse box)' },
  { key: 'water_main', label: 'Main water shut-off valve' },
  { key: 'fireplace', label: 'Fireplace or stove' },
  { key: 'attic', label: 'Attic hatch or pull-down stair' },
  // 2026-12-21 (owner, build 1366: "Somehow we should be able to use wider photos for locations"): the crawl space's access.
  { key: 'crawl', label: 'Crawl space access (a hatch or door into the crawl space)' },
];
// ── WHERE IT IS, FROM THE ROOM IT STANDS IN (owner 2026-12-21, build 1366: "Somehow we should be able to use wider photos for
// locations"; the garage's wide shot showed the water heater, the furnace and the attic hatch, and no Location was filled) ──
// A room photo's "in_room" names the equipment standing IN the room; each such item's Location question, when it is open,
// is proposed as the room — only when exactly one of its choices names that room. Observation, not inference: never an
// item seen through a doorway, never a room the photo is not filed in.
export const LOCATION_OF: Readonly<Record<string, readonly string[]>> = {
  water_heater: ['plumb_wh_type|location'],
  furnace: ['hvac_heating|location'],
  panel: ['elec_panel|location'],
  water_main: ['plumb_main|location'],
  attic: ['attic_access|location'],
  crawl: ['found_cs_access|location'],
};
const words = (x: string) => String(x ?? '').toLowerCase().replace(/[^a-z ]+/g, ' ').split(/\s+/).filter(w => w.length > 2 && !['room', 'the', 'and'].includes(w));
/** The one choice that names this room ("Garage" → "Garage"; "Laundry" → "Laundry Room"), else null. */
export function choiceForRoom(room: string | null | undefined, choices: readonly string[]): string | null {
  const rw = words(String(room ?? ''));
  if (!rw.length) return null;
  const hits = choices.filter(c => { const cw = words(c); return cw.length > 0 && rw.some(w => cw.includes(w)); });
  return hits.length === 1 ? hits[0] : null;
}
/** The Location answers a room photo's "in_room" proposes: open questions only (in `questions`), one per item, never one
 *  the read already answered. */
export function locationsFromRoom(inRoom: readonly string[] | null | undefined, room: string | null | undefined,
  questions: readonly ShotQuestion[], answered: ReadonlySet<string> = new Set()): { key: string; value: string; seen: string }[] {
  const out: { key: string; value: string; seen: string }[] = [];
  for (const k of inRoom ?? []) for (const key of LOCATION_OF[k] ?? []) {
    const q = questions.find(x => x.key === key || x.key.replace(/~i\d+\|/, '|') === key);
    if (!q || answered.has(q.key) || out.some(o => o.key === q.key)) continue;
    const v = choiceForRoom(room, q.choices);
    const label = ROOM_EQUIPMENT.find(e => e.key === k)?.label.split(' (')[0] ?? k;
    if (v) out.push({ key: q.key, value: v, seen: `${label} stands in this photo of the ${String(room)}` });
  }
  return out;
}
/** THE ROOMS A PHOTO CAN NAME (owner 2026-12-15, "Can 3 be used when it can and not forced? So no photo instructions for
 *  the inspector"; Labs): an inside photo's read also says which room it was taken in and the rooms seen through a doorway
 *  — only when the picture plainly shows it. One of these names or nothing: never free text. */
export const ROOM_NAMES = ['Kitchen', 'Bathroom', 'Bedroom', 'Living room', 'Dining room', 'Family room', 'Laundry', 'Garage', 'Hallway',
  'Entry', 'Office', 'Closet', 'Pantry', 'Mudroom', 'Utility room', 'Stairway', 'Loft', 'Bonus room', 'Attic', 'Basement', 'Crawlspace'] as const;
export type ShotContext = {
  /** The room this photo was taken in and the rooms seen through openings, when the picture plainly shows them (Labs). */
  placeRoom?: boolean;
  /** The noun this shot counts (Shot.counts): "units_in_view". */
  countUnits?: string;
  /** A room's wide view: the equipment to name when it stands IN the room ("in_room"). */
  roomEquipment?: readonly { key: string; label: string }[];
  /** ADDRESS CHECK (owner 2026-12-09, artboard-Arrive "Approved"): an outside photo also reads the street number on the
   *  house — never shown when it matches; a mismatch alerts, and the inspector confirms the address at the review. */
  houseNumber?: boolean;
  systemLabel: string;
  shot: Shot;
  /** This system's open questions first; then other systems' (a photo can show them too). */
  questions: readonly ShotQuestion[];
  systemId: string;
  items: readonly ShotItem[];
  /** Another trade's items this space's photo may show (CROSS_TRADE) — noticed only when plainly visible. */
  otherItems?: readonly ShotItem[];
  /** THE HELPFUL SHOTS a section photo may BE (owner 2026-11-09: "Ledrix should place those photos in the proper spot if
   *  it can, high confidence"). Only on a section photo; the read names one only when the photo plainly IS that shot. */
  placeable?: readonly { id: string; label: string; hint: string }[];
  /** The reading slot this shot carries, with the units it may be in. */
  reading?: { point: string; label: string; units: readonly string[]; accepts?: string } | null;
  /** What the inspector named this photo (a repeating shot's room: "Hall bath"), if anything. */
  place?: string | null;
  /** "LEDRIX SAW IT" (x45, owner 2026-11-14, mockup https://claude.ai/artifact/HBehRKSCZB6ARJfRKQ55q6 → "Approved"): the
   *  company's own if-installed equipment in this section that nothing records yet — a catalog part the company ticked
   *  as 'if_present' (a humidifier, a condensate pump) or an item the company added itself (a trash compactor). The
   *  read names the ones the photo plainly shows; the inspector says It's there / Not there. Never Ledrix's own items. */
  sightable?: readonly { nodeId: string; label: string }[];
  /** REQUIRED PHOTOS TO LOOK FOR (owner 2026-12-21, "Go all" — 6454 W Piaffe: the gas meter was photographed on Exterior
   *  and never found, because it has no detail to ask): the items the company needs a photo of that have none yet, anywhere
   *  in the house. The read names the ones the photo plainly shows ("shows"); the photo is then filed on each. It proves a
   *  photo only — never a condition or a finding. Per photo (it shrinks as photos are filed), so it rides the uncached tail. */
  photoOnly?: readonly { nodeId: string; label: string }[];
  /** SECTIONS THIS JOB LEAVES OUT (owner 2026-12-21, "Go" — 6454 W Piaffe: a lit gas fireplace in an Interior photo, and the
   *  job never offered Fireplace): the template's systems not in this inspection's scope (systemPhotos.leftOutOf). The read
   *  names the ones the photo plainly shows ("absent_seen"); each becomes a Possible addition the inspector confirms
   *  (coverageDiscoveryService) — never added by itself, never a condition or a finding. From the template alone, so it
   *  rides the cached form. */
  leftOut?: readonly { id: string; label: string }[];
  /** GFCI / AFCI BREAKERS (owner 2026-12-21, after the GFCI / AFCI split): a panel photo also lists the breakers plainly marked
   *  GFCI or AFCI and the area words their labels print (protectionAreas.protectionSeen — breakers only). Each proposes "Yes"
   *  for that area (protectionSightings), never a No, never a finding. Per photo: it rides the tail. */
  protection?: boolean;
  /** THE WATCH LIST (2026-12-22, Design B — owner "Plus watch list"): equipment types this house has NOT recorded, per
   *  answered type field (WATCH_FIELDS). The read names one only when the thing itself is plainly in the photo
   *  ("watch_seen"); it becomes a "Ledrix saw something new" card (watchSightings). Lean prompt only. */
  watch?: readonly WatchEntry[];
  /** THINGS THE COMPANY WATCHES FOR (owner 2026-12-22, mockup 92dp4jmYi5MFrjqyawLAuL): what the template does not hold but
   *  the company wants to hear about — a sauna, a pool, an EV charger (knowledge/watchFeatures.featuresToWatch). The read names
   *  the ones the photo plainly shows ("feature_seen"); each becomes a Review step (featureSightings): Inspect it / Add
   *  limitation / Not there — never added by itself, never a finding. From the template alone, so it rides the cached form. */
  features?: readonly { id: string; label: string }[];
};
/** One answered equipment-type field and the kinds it has NOT recorded (never an absence choice). */
export type WatchEntry = { field: string; label: string; recorded: string; kinds: readonly string[] };
/** The single-select equipment-type fields watched for another kind (owner 2026-12-22: a house recorded as Split System may
 *  still have a mini-split head — "doesn't mean the house doesn't have a mini split"). */
export const WATCH_FIELDS: readonly string[] = ['hvac_heating|fuel_source', 'hvac_cooling|spec', 'plumb_wh_type|type', 'fp_type|spec'];
export const MAX_WATCH_SEEN = 2;

/** At most this many sightings per photo. */
export const MAX_SEEN = 3;
/** At most this many required-photo items one photo is filed on, and listed per read (the cost: ~12 tokens a line). */
export const MAX_SHOWS = 3;
export const MAX_PHOTO_ONLY = 8;
/** At most this many left-out sections listed per read (~10 tokens a line), and named per photo. */
export const MAX_LEFT_OUT = 10;
export const MAX_ABSENT_SEEN = 2;
/** Things the company watches for: at most this many named by one read. */
export const MAX_FEATURE_SEEN = 2;
/** The company's things-to-watch-for lines ("feature_seen"). '' when there are none. */
export function featureLines(features: readonly { id: string; label: string }[] | undefined): string {
  return features?.length ? `\nThings this company watches for, not on this inspection (for "feature_seen" — the thing itself plainly in the photo):\n${features.map(f => `- ${f.id} — ${f.label}`).join('\n')}\n` : '';
}
/** At most this many GFCI / AFCI breakers kept per photo. */
export const MAX_PROTECTION = 6;
/** The panel photo's GFCI / AFCI ask (owner 2026-12-21): the same rule as the coverage read's (protectionAreas.PROTECTION_ASK),
 *  breakers only — Ledrix may propose Yes for the area a breaker's label names, never a No. */
const PROTECTION_RULE_READ = (generic: boolean) => '5i. "protection": ' + (generic ? 'ONLY when the photo\'s line below asks for it — ' : '') +
  'each breaker plainly marked GFCI or AFCI (a test button or a printed marking), with the area words its label prints ' +
  '("Bedrooms", "Kitchen") or null; never a receptacle, never a breaker you only suspect; else [].\n';

export const MAX_NOTICED = 2;

/** A quick finding a still photo can show (owner's test 2026-11-09: "Not cooling — low temperature split" noticed on a
 *  photo of an outdoor unit). An `inoperable` finding — not cooling, a pilot that does not light, an alarm that did not
 *  sound — is found by running the equipment, never in a photo. */
export const seenInAPhoto = (intentId: string): boolean => intentId !== 'inoperable';
/** A notice must say what it sees: a note that only restates the finding's name (or is too short to describe anything)
 *  is no observation (the same test: both notes were the finding's own title, word for word). */
export const describesSomething = (note: string, intentLabel: string): boolean => {
  const n = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  return n(note).length >= 12 && n(note) !== n(intentLabel) && !n(intentLabel).includes(n(note));
};

/** THE FORM'S LISTS, after its questions — what each named field of the reply may hold: items and their quick findings, equipment
 *  to look for, required photos, left-out sections, watched things, room names, helpful shots. ONE writer for both prompts
 *  (2026-12-23, build 1375: the lean form left out the helpful shots, the room names and the equipment to look for, so a
 *  furnace's data plate was never named the plate and its serial was never read). */
function formLists(ctx: ShotContext): string {
  return (
    (ctx.items.length ? `\nItems and their quick findings (for "noticed"):\n${ctx.items.map(i => `- ${i.nodeId} — ${i.label}: ${i.intents.map(t => `${t.id} (${t.label})`).join(', ')}`).join('\n')}\n` : '') +
    (ctx.otherItems?.length ? `\nOther trades' items this space can show (for "noticed" too, only if plainly visible):\n${ctx.otherItems.map(i => `- ${i.nodeId} — ${i.systemLabel ?? ''} › ${i.label}: ${i.intents.map(t => `${t.id} (${t.label})`).join(', ')}`).join('\n')}\n` : '') +
    (ctx.sightable?.length ? `\nEquipment to look for (for "seen" — the company's if-installed items):\n${ctx.sightable.map(i => `- ${i.nodeId} — ${i.label}`).join('\n')}\n` : '') +
    (ctx.reading ? `\nReading slot: ${ctx.reading.label}, in ${ctx.reading.units.join(' or ')}${ctx.reading.accepts ? ` — ${ctx.reading.accepts}` : ''}.\n` : '') +
    (ctx.photoOnly?.length ? photoOnlyLines(ctx.photoOnly) : '') +
    (ctx.leftOut?.length ? `\nSections this job leaves out (for "absent_seen"):\n${ctx.leftOut.slice(0, MAX_LEFT_OUT).map(x => `- ${x.id} — ${x.label}`).join('\n')}\n` : '') +
    featureLines(ctx.features) +
    (ctx.placeRoom ? `\nRoom names (for "room" and "through"): ${ROOM_NAMES.join(', ')}\n` : '') +
    (ctx.roomEquipment?.length ? `\nRoom equipment (for "in_room"):\n${ctx.roomEquipment.map(e => `- ${e.key} — ${e.label}`).join('\n')}\n` : '') +
    (ctx.placeable?.length ? `\nHelpful shots (for "shot"):\n${ctx.placeable.map(p => `- ${p.id} — ${p.label}: ${p.hint}`).join('\n')}\n` : '')
  );
}
/** THE GUARDS (owner 2026-11-09: "Are we able to prevent those made up answers?… Let's run that test"). Off unless the
 *  photo reader's `guards` switch is on (services/photoReaderSettings): every answer carries what was SEEN and where, the
 *  choices come in a shuffled order (gpt-4o-mini gave the first listed size, 16x25x1, on three photos), a check pass keeps
 *  only what it confirms, and the quick look narrows the questions. */
export type ReadGuards = { guards?: boolean; rand?: () => number;
  /** ONE ORDER PER INSPECTION (owner 2026-12-17, "Approved", after the 123 Demo Ave side-by-side: the cached read found 47
   *  facts against 46 at a quarter of the cost): with guards, each question's choices are shuffled ONCE, seeded by this (the
   *  inspection) and the question's key — the same order on every photo, whatever else the list holds, so the question
   *  block repeats byte for byte and is read from Claude's cache. Still shuffled against position bias; never per photo. */
  orderSeed?: string };
/** A small seeded generator (mulberry32 over a string hash): the same seed, the same sequence. */
export function seededRand(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  let a = h >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const shuffled = <T,>(xs: readonly T[], rand: () => number): T[] => {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
export function buildShotPrompt(ctx: ShotContext, g: ReadGuards = {},
  /** GENERIC (2026-12-19, buildCachedShotPrompt): the per-shot rules (units_in_view, in_room, house_number) are always stated
   *  and always in the JSON, each "only when the photo's line asks" — so the system text is the same for every photo. */
  generic = false): { system: string; user: string; head: string; body: string } {
  const order = (cs: readonly string[], key = '') => (!g.guards ? cs
    : shuffled(cs, g.orderSeed ? seededRand(`${g.orderSeed}|${key}`) : (g.rand ?? Math.random)));
  const own = ctx.questions.filter(q => q.system === ctx.systemId || q.here);
  const other = ctx.questions.filter(q => q.system !== ctx.systemId && !q.here);
  const cond = (x: ShotQuestion) => { const w = goesWithWords(x.when); return w ? ` (goes with ${w})` : ''; };
  const gather = (x: ShotQuestion) => (x.collects
    ? ` (a house has several — one answer for EACH one this photo shows${x.collects.have.length ? `; already recorded: ${x.collects.have.map(h => JSON.stringify(h)).join(', ')} — answer only others` : ''})`
    : '');
  const q = (x: ShotQuestion) => x.dimensions
    ? `- ${x.key} — ${x.label}${noteOf(x.key)}${gather(x)}: the size printed on it — often along the frame, sideways or upside down — as WIDTHxHEIGHTxDEPTH in inches (e.g. "16x25x1")`
    : x.year
    ? `- ${x.key} — ${x.label}${cond(x)}: the 4-digit YEAR the unit was made, only from a manufacture date printed on its plate or label (e.g. "2023" for "DATE OF MANUFACTURE JAN 2023"); never from the serial number, never from how it looks`
    : `- ${x.key} — ${x.label}${noteOf(x.key)}${cond(x)}${gather(x)}: ${order(x.choices, x.key).map(c => JSON.stringify(c)).join(' | ')}`;
  const finds = ctx.items.length > 0 || !!ctx.otherItems?.length;
  const system =
    'You read ONE photo a licensed home inspector took, and fill in a form from what the photo SHOWS. You never guess.\n' +
    'Rules:\n' +
    '1. For each question, answer ONLY with one of its listed choices, copied exactly, and only when the photo shows it ' +
    'plainly — printed text (a data plate, a pipe stamp, a label; read it in any orientation, sideways or upside down) or an ' +
    'unmistakable look. Otherwise leave it out, or put it ' +
    'in cant_tell with the photo that WOULD settle it (under 60 characters).\n' +
    // CAN'T CONFIRM (owner 2026-12-15, "Add the follow up now"): whether the thing is in the frame at all — so a photo that does
    // not show it never questions an answer, and one that shows where it is but cannot tell does. Asked of every cant_tell,
    // never only of a second look: the prompt still says nothing about which fields already hold an answer.
    '1b. A cant_tell entry says "in_view": true when the photo shows WHERE the thing is (its part of the house is in the ' +
    'frame) but its answer cannot be told — covered, hidden, too dark or too far; false when the photo does not show it.\n' +
    // CAN'T TELL MEANS CAN'T TELL (owner 2026-12-21, build 1366: floor joists behind insulation read as Dimensional Lumber —
    // they were I-joists; a dark crawlspace wall read as Concrete Block — it was poured).
    '1c. A structural member or surface (joists, framing, a foundation wall, sheathing, a subfloor) is answered only when that ' +
    'member itself is plainly visible — its face, edge or web, lit and in frame. Covered by insulation, in shadow, far off or ' +
    'half out of frame: put it in cant_tell with in_view true. Never answer it from what surrounds it or what is usual.\n' +
    // WHERE IT IS (owner 2026-12-21: "Somehow we should be able to use wider photos for locations").
    '1d. A Location question is answered only when the item itself is plainly in this photo: its location is the space the ' +
    'photo shows — the room its line names, or a space the picture plainly shows (a garage\'s vehicle door, a crawlspace\'s ' +
    'dirt floor). Never from where a pipe or wire leads.\n' +
    // ONE PIPE, ONE APPLIANCE (owner 2026-12-21, the map's pass-throughs: a B-vent in the attic is the same pipe for the furnace,
    // the water heater and a gas fireplace).
    '1e. A vent, flue, duct or pipe passing through (an attic, a crawlspace, a wall) answers a question only for the appliance ' +
    'it is plainly traced to or labelled for; one pipe never answers for two appliances. Otherwise put it in cant_tell with ' +
    'in_view true. ' + DUCT_ITSELF_RULE + '\n' +
    '1f. ' + GOES_WITH_RULE + '\n' +
    '2. Never answer an age from how something looks. Only from a printed date.\n' +
    // THE FLUE IS NOT THE DRAIN (owner 2026-12-15: "Ledrix suggested pvc and used the same pipe for the drain and the
    // flue"): asked only when a flue or vent question is on the form.
    (ctx.questions.some(x => FLUE_QUESTION.test(x.key)) ? FLUE_RULE_READ : '') +
    // PHOTOS FILL IN, THEY DO NOT FIND (owner 2026-11-19): with no quick findings listed, the read is not asked to notice.
    (finds
      ? '3. "noticed": at most ' + MAX_NOTICED + ' problems that are CLEARLY visible, each one of the listed quick findings for ' +
        'one listed item, with a short plain note of WHAT you see and WHERE (not the finding\'s name again). Most photos have ' +
        'none — return an empty list.\n'
      : '3. You are not judging condition. Never report damage, wear or defects — the inspector does that.\n') +
    '3b. Each answer\'s "box": WHERE in the photo you read it — the smallest box around that part (the floor strip, the ' +
    'label, the pipe), as fractions of the image width and height from the top-left corner (0 to 1). Omit it when the ' +
    'answer comes from the whole photo.\n' +
    '4. "reading": only if a reading slot is listed and an instrument\'s display is legible: the number and unit shown.\n' +
    '5b. "seen": only if equipment to look for is listed — each listed item the photo PLAINLY shows (it is unmistakably ' +
    'there), with a short note of what you see and where. Never one you only suspect. Most photos show none.\n' +
    (generic || ctx.leftOut?.length ? '5h. "absent_seen": only if sections this job leaves out are listed — the ids of the listed ' +
      `sections whose equipment this photo PLAINLY shows (the thing itself — a fireplace, a heat pump), at most ${MAX_ABSENT_SEEN}; ` +
      'else []. It only offers to add the section — never a condition or a problem.\n' : '') +
    (generic || ctx.features?.length ? '5i. "feature_seen": only if things this company watches for are listed — each listed thing this photo PLAINLY ' +
      `shows (the thing itself — a sauna, a pool, an EV charger; never one you only suspect), with a few words on where, at most ${MAX_FEATURE_SEEN}; ` +
      'else []. It only tells the inspector it is there — never a condition or a problem.\n' : '') +
    (generic || ctx.photoOnly?.length ? '5g. "shows": only if required photos are listed — the ids of the listed items this photo PLAINLY shows ' +
      `(the thing itself is in the frame), at most ${MAX_SHOWS}; else []. It only files the photo — never a condition or a problem.\n` : '') +
    (generic || ctx.protection ? PROTECTION_RULE_READ(generic) : '') +
    (generic ? '5d. "units_in_view": ONLY when the photo\'s line below asks for it — how many separate units of the kind it ' +
      'names this photo shows: whole units, each plainly visible. Ducts, coils, plenums, an expansion tank, pipes, vents and other ' +
      'equipment are not units. Null when you cannot tell, or when the line does not ask.\n' +
      '5e. "in_room": ONLY when the photo\'s line below lists room equipment — the keys of those that stand or are mounted IN the ' +
      'space this photo shows. Never one seen through a doorway, window or opening into another space. Most rooms have none.\n' : '') +
    (!generic && ctx.countUnits ? `5d. "units_in_view": how many separate ${ctx.countUnits}s this photo shows — whole units, each plainly ` +
      `visible. Ducts, coils, plenums, an expansion tank, pipes, vents and other equipment are not ${ctx.countUnits}s. Null when ` +
      'you cannot tell.\n' : '') +
    (!generic && ctx.roomEquipment?.length ? '5e. "in_room": the keys of the listed room equipment that stands or is mounted IN the space this ' +
      'photo shows. Never one seen through a doorway, window or opening into another space. Most rooms have none.\n' : '') +
    (ctx.placeRoom ? '5f. "room": ONLY when the photo plainly shows which room or space it was taken in, one of the listed room ' +
      'names; else null — most close-ups cannot tell, and null is the normal answer. "through": the listed rooms plainly seen ' +
      'THROUGH a doorway or opening from here (at most 3); else []. Never guess either.\n' : '') +
    (generic ? '5c. "house_number": ONLY when the photo\'s line below asks for it — the street number mounted on the house (or ' +
      'its mailbox), digits only, ONLY when the digits are plainly legible; else null. Never guess one.\n' : '') +
    (!generic && ctx.houseNumber ? '5c. "house_number": the street number mounted on the house (or its mailbox), digits only, ONLY when the ' +
      'digits are plainly legible in the photo; else null. Never guess one.\n' : '') +
    '5. "shot": only if helpful shots are listed — the one this photo plainly IS (a legible data plate is the "plate"), ' +
    'else null. Never a shot it merely shows part of.\n' +
    (g.guards
      ? '6. EVERY answer needs "seen": the exact text you read, or what you see and WHERE in the photo (e.g. "20X20X1 printed ' +
        'on the filter frame, top edge"). No "seen", no answer. The order of the choices means nothing.\n' +
        'Return JSON: {"answers":[{"key":"…","value":"…","seen":"…","box":[x1,y1,x2,y2]}],"cant_tell":[{"key":"…","need":"…","in_view":true|false}],'
      : 'Return JSON: {"answers":[{"key":"…","value":"…","box":[x1,y1,x2,y2]}],"cant_tell":[{"key":"…","need":"…","in_view":true|false}],') +
    (finds ? '"noticed":[{"node":"…","finding":"…","note":"…"}],' : '') + '"seen":[{"node":"…","note":"…"}],"reading":{"value":0,"unit":"…"}|null,"shot":"…"|null' + (generic || ctx.houseNumber ? ',"house_number":"…"|null' : '')
    + (generic || ctx.photoOnly?.length ? ',"shows":["…"]' : '')
    + (generic || ctx.leftOut?.length ? ',"absent_seen":["…"]' : '')
    + (generic || ctx.features?.length ? ',"feature_seen":[{"id":"…","where":"…"}]' : '')
    + (generic || ctx.protection ? ',"protection":[{"type":"GFCI"|"AFCI","seen":"breaker","area":"…"|null}]' : '')
    + (generic || ctx.countUnits ? ',"units_in_view":0|null' : '') + (generic || ctx.roomEquipment?.length ? ',"in_room":["…"]' : '') + (ctx.placeRoom ? ',"room":"…"|null,"through":["…"]' : '') + '}';
  // HEAD and BODY (2026-12-17): the photo's own line, and everything else — the read sends the body first, cached, then the
  // head and the photo (systemPhotos). `user` stays head + body for every other caller.
  const head = `Photo: "${ctx.shot.label}" for ${ctx.systemLabel}${ctx.place ? ` — the inspector named it "${ctx.place}"` : ''}. ${ctx.shot.hint}\n\n`;
  const body =
    `Questions for ${ctx.systemLabel}:\n${own.length ? own.map(q).join('\n') : '(none open)'}\n` +
    (other.length ? `\nOther systems' questions — answer only if this photo plainly shows them:\n${other.map(q).join('\n')}\n` : '') +
    formLists(ctx);
  return { system, user: head + body, head, body };
}

/** THE CACHED READ (owner 2026-12-19: "Do 1 and 2" — the photo reads are the biggest cost, and on a real 101-photo import
 *  about 45 reads rewrote Claude's cache instead of reading it: the question block changed with every answer filled, every
 *  shot's extras and every section). The read is sent in two parts:
 *    · CACHED — the system rules (generic: the same for every photo) and the section's FULL form (`full`: every question
 *      as if nothing were answered yet, every helpful shot, every if-installed item) — byte for byte the same for every
 *      photo of the section in this inspection (one choice order per inspection);
 *    · TAIL — after the cache: the photo's own line, the keys still OPEN for it (ctx — the inspector's answers, settled
 *      reads, a follow-up whose parent holds), what a whole-house field already holds, and this shot's own asks (a count,
 *      room equipment, the house number, a reading, the house's own extras questions).
 *  What is kept is unchanged: validateShotRead still reads against `ctx`, so a key that is not open is dropped as before. */
/** The required-photo list, one line per item (MAX_PHOTO_ONLY). */
const photoOnlyLines = (items: readonly { nodeId: string; label: string }[]): string =>
  `\nRequired photos (for "shows" — the company needs a photo of each):\n${items.slice(0, MAX_PHOTO_ONLY).map(i => `- ${i.nodeId} — ${i.label}`).join('\n')}\n`;
export function buildCachedShotPrompt(full: ShotContext, ctx: ShotContext, g: ReadGuards = {}): { system: string; body: string; tail: string } {
  const stable: ShotContext = { ...full, reading: null, place: null, countUnits: undefined, roomEquipment: undefined, houseNumber: undefined, photoOnly: undefined, protection: undefined,
    placeRoom: ctx.placeRoom, questions: full.questions.map(q => (q.collects ? { ...q, collects: { have: [] } } : q)) };
  const { system, body } = buildShotPrompt(stable, g, true);
  const inForm = new Map(full.questions.map(q => [q.key, q]));
  const open = ctx.questions.filter(q => inForm.has(q.key));
  const extra = ctx.questions.filter(q => !inForm.has(q.key));
  const outright = open.filter(q => !q.when?.length && !!inForm.get(q.key)?.when?.length).map(q => q.key);
  const have = open.filter(q => q.collects?.have.length).map(q => `- ${q.key}: ${q.collects!.have.map(h => JSON.stringify(h)).join(', ')} — answer only others`);
  const extraLines = extra.length ? buildShotPrompt({ ...ctx, questions: extra, items: [], otherItems: [], placeable: [], sightable: [], photoOnly: undefined, leftOut: undefined, features: undefined, reading: null, protection: undefined }, g).body
    .split('\n').filter(l => l.startsWith('- ')) : [];
  const head = `Photo: "${ctx.shot.label}" for ${ctx.systemLabel}${ctx.place ? ` — the inspector named it "${ctx.place}"` : ''}. ${ctx.shot.hint}\n`;
  const tail = head +
    `\nOPEN for this photo — answer only these keys from the form above; leave every other key out:\n${open.length ? open.map(q => q.key).join(', ') : '(none)'}\n` +
    (outright.length ? `Asked outright (their condition already holds): ${outright.join(', ')}\n` : '') +
    (have.length ? `\nAlready recorded — the house has several; give only ones not listed:\n${have.join('\n')}\n` : '') +
    (extraLines.length ? `\nAlso for this photo:\n${extraLines.join('\n')}\n` : '') +
    (ctx.countUnits ? `\nunits_in_view: count the ${ctx.countUnits}s.\n` : '') +
    (ctx.roomEquipment?.length ? `\nRoom equipment (for "in_room"):\n${ctx.roomEquipment.map(e => `- ${e.key} — ${e.label}`).join('\n')}\n` : '') +
    (ctx.houseNumber ? `\nhouse_number: read it if plainly legible.\n` : '') +
    (ctx.reading ? `\nReading slot: ${ctx.reading.label}, in ${ctx.reading.units.join(' or ')}${ctx.reading.accepts ? ` — ${ctx.reading.accepts}` : ''}.\n` : '') +
    (ctx.photoOnly?.length ? photoOnlyLines(ctx.photoOnly) : '') +
    (ctx.protection ? `\nprotection: list the GFCI / AFCI breakers.\n` : '');
  return { system, body, tail };
}

// ── DESIGN B: THE LEAN PROMPT (owner 2026-12-22, "Design B" · "Plus watch list" · "Approved") ────────────────────────────────
// The 1366 side-by-side (63 photos, both prompts, the same routing): today's prompt 58 right / 9 wrong, 24 empty reads; this
// one 80 / 8, 19 empty, a quarter smaller, the same speed. NO NARROWING (owner: "I don't want to narrow the prompt"): every
// question the cached read asks is on the form — grouped by system and item, each item named once; the tail lists what is
// already ANSWERED instead of every open key; one short rule set keeps the real traps; and a WATCH line names the equipment
// kinds this house has not recorded. The same JSON keys as buildShotPrompt (plus "watch_seen"), so validateShotRead reads
// it unchanged. Behind the reader switch `leanPrompt` (photoReaderSettings), off by default.
export const LEAN_RULES = [
  'You read ONE photo a licensed home inspector took at this house, and fill in its inspection form from what the photo shows.',
  '1. First decide which of the form\'s items this photo shows (the equipment or part itself is in the frame). Answer only those items\' fields and ignore every other item: no cant_tell for an item the photo does not show.',
  '2. Answer a field with one of its listed choices, copied exactly, when the photo shows it: printed text (a data plate, label or stamp, in any orientation) or an unmistakable look. When the item is in the photo but a field cannot be told (too far, covered, too dark), put it in cant_tell with the photo that would settle it (under 60 characters) and "in_view": true.',
  '3. Known traps: never an age from looks, only from a printed date. Joists, framing, foundation walls and sheathing only when the member itself is visible, not behind insulation or in shadow. A location is the space this photo shows, and only when the item itself is in the photo, never from where a pipe or wire leads. A pipe, vent or duct passing through answers only for the appliance it is traced or labelled to; one pipe never answers for two appliances. ' + DUCT_ITSELF_RULE,
  '3b. ' + GOES_WITH_RULE,
  '4. You do not judge condition: never report damage, wear or defects.',
  '5. Each answer\'s "seen": a short phrase, 3 to 10 words, on what you read or see and where ("data plate, lower front panel"). Its "box": the smallest box around that part (the label, the pipe), as fractions of the image width and height from the top-left corner (0 to 1); omit it when the answer comes from the whole photo.',
  '6. The extra fields, only when the photo\'s lines below ask for them, else empty or null: "in_room" (keys of the listed room equipment standing in this space, not seen through a doorway); "room" and "through" (the listed room this photo was taken in, and rooms seen through an opening, when plainly shown); "units_in_view"; "house_number" (legible digits only); "shot" (the listed helpful shot this photo IS); "shows" (listed required items in the frame); "absent_seen" (listed left-out sections whose equipment is in the frame); "protection" (breakers plainly marked GFCI or AFCI, with the area words their label prints); "reading" (a legible instrument display); "seen" (listed equipment to look for, plainly in view); "feature_seen" (a listed thing this company watches for, itself plainly in the photo, with a few words on where — never one you only suspect); "watch_seen" (a watched kind below whose equipment itself is plainly in the photo, with a few words on where — never one you only suspect).',
].join('\n');
const LEAN_JSON = 'Return JSON: {"answers":[{"key":"…","value":"…","seen":"…","box":[x1,y1,x2,y2]}],"cant_tell":[{"key":"…","need":"…","in_view":true}],'
  + '"noticed":[{"node":"…","finding":"…","note":"…"}],"seen":[{"node":"…","note":"…"}],"reading":{"value":0,"unit":"…"}|null,"shot":"…"|null,'
  + '"house_number":"…"|null,"shows":["…"],"absent_seen":["…"],"protection":[{"type":"GFCI"|"AFCI","seen":"breaker","area":"…"|null}],'
  + '"units_in_view":0|null,"in_room":["…"],"room":"…"|null,"through":["…"],"feature_seen":[{"id":"…","where":"…"}],"watch_seen":[{"field":"…","kind":"…","where":"…"}]}';
/** The lean form: system → item → fields. Each item named once (ShotQuestion.item, else its label up to " — "). */
export function leanForm(qs: readonly ShotQuestion[], g: ReadGuards = {}, sectionName: (id: string) => string = id => id): string {
  const order = (cs: readonly string[], key = '') => (!g.guards ? cs
    : shuffled(cs, g.orderSeed ? seededRand(`${g.orderSeed}|${key}`) : (g.rand ?? Math.random)));
  const bySys = new Map<string, Map<string, { name: string; lines: string[] }>>();
  for (const q of qs) {
    const [node, attr] = q.key.split('|');
    const itemName = q.item ?? String(q.label).split(' — ')[0];
    const fieldName = q.field && q.field !== itemName ? q.field : null;
    const conds = goesWithWords(q.when);
    const kind = q.dimensions ? 'the size printed on it, as WIDTHxHEIGHTxDEPTH in inches (e.g. "16x25x1")'
      : q.year ? 'the 4-digit year printed on its plate or label' : order(q.choices, q.key).map(c => JSON.stringify(c)).join(' | ');
    const several = q.collects ? ' (a house has several: one answer for each this photo shows)' : '';
    if (!bySys.has(q.system)) bySys.set(q.system, new Map());
    const items = bySys.get(q.system)!;
    if (!items.has(node)) items.set(node, { name: itemName, lines: [] });
    items.get(node)!.lines.push(`    ${attr}${fieldName ? ` (${fieldName})` : ''}${noteOf(q.key)}${conds ? ` — goes with ${conds}` : ''}${several}: ${kind}`);
  }
  const out = ['The form, by system and item ("item_id — Name", its fields under it). An answer\'s key is item_id|field.'];
  for (const [sid, items] of bySys) {
    out.push(`\n${String(sectionName(sid) || sid).toUpperCase()}`);
    for (const [node, it] of items) { out.push(`  ${node} — ${it.name}`); out.push(...it.lines); }
  }
  return out.join('\n') + '\n';
}
/** The watch line: per answered type field, the kinds it has not recorded. '' when there is nothing to watch for. */
export function watchLines(watch: readonly WatchEntry[] | undefined): string {
  const w = (watch ?? []).filter(e => e.kinds.length);
  if (!w.length) return '';
  return `\nWatch for — equipment this house has NOT recorded (for "watch_seen", only when the equipment itself is plainly in the photo):\n`
    + w.map(e => `- ${e.field} — ${e.label} (on record: ${e.recorded}): ${e.kinds.map(k => JSON.stringify(k)).join(' | ')}`).join('\n') + '\n';
}
/** THE LEAN READ — the same { system, body, tail } as buildCachedShotPrompt, from the same blank form (`full`) and the photo's
 *  open questions (`ctx`): the body is the whole form grouped (cached, the same for every photo of the section), the tail
 *  says what is already answered and carries every per-photo line the cached tail carries, plus the watch line. */
export function buildLeanShotPrompt(full: ShotContext, ctx: ShotContext, g: ReadGuards = {},
  opts: { sectionName?: (id: string) => string } = {}): { system: string; body: string; tail: string } {
  const cached = buildCachedShotPrompt(full, ctx, g);
  const open = new Set(ctx.questions.map(q => q.key));
  const answered = full.questions.map(q => q.key).filter(k => !open.has(k));
  const flue = full.questions.some(x => FLUE_QUESTION.test(x.key)) ? `\n${FLUE_RULE_READ.trim()}` : '';
  const finds = ctx.items.length > 0 || !!ctx.otherItems?.length;
  const system = `${LEAN_RULES}${flue}${finds ? '\n7. "noticed": at most ' + MAX_NOTICED + ' problems that are CLEARLY visible, each one of the listed quick findings for one listed item, with a short note of what and where. Most photos have none.' : ''}\n${LEAN_JSON}`;
  // THE FORM'S LISTS (2026-12-23, formLists): the same as today's prompt sends, from the same writer — the lean form alone had
  // dropped the left-out sections, then the helpful shots, the room names and the equipment to look for. What belongs to
  // one photo (a reading, required photos, room equipment) stays in the tail, so the body repeats for the whole job.
  const body = leanForm(full.questions, g, opts.sectionName)
    + formLists({ ...full, reading: null, photoOnly: undefined, roomEquipment: undefined, placeRoom: ctx.placeRoom });
  const tail = cached.tail.replace(/\nOPEN for this photo[^\n]*\n[^\n]*\n/, `\nAlready answered — leave these out: ${answered.length ? answered.join(', ') : '(none)'}\n`)
    + watchLines(ctx.watch);
  return { system, body, tail };
}

/** A breaker's marking as the read said it (never a finding's type). */
export type BreakerKind = 'GFCI' | 'AFCI';
export type ShotRead = {
  /** The helpful shot this photo plainly is (a section photo only; one of ctx.placeable), else null. */
  shot?: string | null;
  /** `seen` — with the guards, what in the photo shows it and where. */
  answers: { key: string; value: string; seen?: string; box?: number[] }[];
  cantTell: { key: string; need: string }[];
  /** CAN'T CONFIRM (owner 2026-12-15): second-look fields (ShotQuestion.recheck) this photo shows WHERE they are but cannot
   *  tell — never a "can't tell" ask (the field has its answer); systemPhotos records it as the photo's second-look verdict. */
  unconfirmed?: string[];
  noticed: { nodeId: string; intentId: string; intentLabel: string; note: string; systemId?: string }[];
  /** Equipment the photo plainly shows (ctx.sightable only) — a proposal the inspector confirms. */
  seen?: { nodeId: string; label: string; note: string }[];
  /** Required-photo items the photo plainly shows (ctx.photoOnly only) — the photo is filed on each; nothing else. */
  shows?: string[];
  /** Left-out sections the photo plainly shows (ctx.leftOut only) — each a Possible addition; nothing else. */
  absentSeen?: string[];
  /** GFCI / AFCI breakers the photo plainly shows (ctx.protection only) — breakers only, as the read said them; parsed for
   *  the areas by protectionSightings (protectionAreas.protectionSeen — the coverage read's own rules); each a proposed "Yes". */
  protection?: { type: BreakerKind; seen: 'breaker'; area: string | null }[];
  reading: { point: string; value: number; unit: string } | null;
  /** The street number read on the house (ctx.houseNumber only): 1–6 digits, an optional letter. */
  houseNumber?: string | null;
  /** How many of its own item the shot shows (ctx.countUnits only): 1–9. */
  unitsInView?: number | null;
  /** Room equipment standing in the room (ctx.roomEquipment only): its keys. */
  inRoom?: string[];
  /** The room the photo was taken in, and the rooms seen through openings (ctx.placeRoom only): ROOM_NAMES. */
  room?: string | null;
  through?: string[];
  /** Watched kinds the photo plainly shows (ctx.watch only): a listed field and one of ITS listed kinds, at most 2. */
  watchSeen?: { field: string; kind: string; where: string }[];
  /** Things the company watches for that the photo plainly shows (ctx.features only): listed ids, each once, at most 2. */
  featureSeen?: { id: string; where: string }[];
};

const norm = (s: unknown) => String(s ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

/** A CHOICE NO PHOTO CAN ANSWER (owner 2026-12-14, the 123 Demo Ave report: "Not determined" on the electrode and "Not
 *  visible" on the heat exchanger and wall framing came from photos, were confirmed with a tap, and printed — two of them as
 *  Limitations). "I couldn't see it" is the inspector's statement, never something a photo shows: such a choice is never
 *  offered to the read, and an answer that is one is dropped. "None" and "Not present" stay: those are things seen. */
export const NOT_SEEN_RE = /\b(?:not (?:visible|determined|determinable|accessible|inspected|evaluated|observed|operated|tested|readable|legible|known|verified)|unknown|undetermined|indeterminate|inaccessible|no access|concealed|obscured|unable|could ?n'?t|cannot)\b/i;
export const isNotSeenChoice = (v: unknown): boolean => NOT_SEEN_RE.test(String(v ?? ''));

/** Keep only what the template allows. The model's answer is a proposal; this decides whether it may even be one. */
/** Evidence that says something: a few words, and not just the answer again. */
export const seenSays = (seen: unknown, value: string): boolean => {
  const n = (x: unknown) => String(x ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  return n(seen).length >= 12 && n(seen) !== n(value);
};
export function validateShotRead(raw: any, ctx: ShotContext, g: ReadGuards = {}): ShotRead {
  const byKey = new Map(ctx.questions.map(q => [q.key, q]));
  const answers: ShotRead['answers'] = [];
  const seen = new Set<string>();
  const slot = (q: ShotQuestion, v: string) => (q.collects ? `${q.key}=${norm(v)}` : q.key);
  for (const a of Array.isArray(raw?.answers) ? raw.answers : []) {
    const q = byKey.get(String(a?.key ?? ''));
    if (!q) continue;
    const size = q.dimensions ? parseSizeEntry(String(a?.value ?? '')) : null;
    if (isNotSeenChoice(a?.value)) continue;   // a photo never says what it could not see
    const hit = q.year ? madeYearOf(a?.value) : size ? formatSizeEntry(size) : q.choices.find(c => norm(c) === norm(a?.value));
    if (!hit) continue;   // never a value the template does not offer (a size field takes any real size)
    if (g.guards && !seenSays(a?.seen, hit)) continue;   // the guards: no evidence, no answer
    // One answer per question — or, on a whole-house field, one per value it does not already hold.
    if (seen.has(slot(q, hit)) || q.collects?.have.some(h => norm(h) === norm(hit))) continue;
    seen.add(slot(q, hit));
    // Where it was read (2026-12-11, photo annotations), as the model gave it: four numbers, checked where it is drawn
    // (report/photoMarks.spotAmong → parseBox) — the suggestion card's white box.
    const box = Array.isArray(a?.box) && a.box.length === 4 && a.box.every((v: unknown) => typeof v === 'number') ? (a.box as number[]).slice(0, 4) : null;
    answers.push({ key: q.key, value: hit, ...(g.guards ? { seen: String(a.seen).trim().slice(0, 160) } : {}), ...(box ? { box } : {}) });
  }
  // A same-read follow-up stands only on this read's own answer to what it waits on (a whole-house field's values together).
  const got = new Map<string, string>();
  for (const a of answers) got.set(a.key, got.has(a.key) ? `${got.get(a.key)}, ${a.value}` : a.value);
  // UNANSWERED IS IGNORED (2026-11-09, the owner's guarded runs: both filter sizes dropped because the filter photo could
  // not also say "forced air", and the furnace photos had not finished reading). A follow-up falls only when THIS read
  // answers its parent with a value that rules it out — the applicability engine's own Rule 2.
  const stands = (q: ShotQuestion | undefined) => !!q && (q.when ?? []).every(w => { const v = got.get(w.key); return !v || specPredicateHolds(v, w); });
  for (let i = answers.length - 1; i >= 0; i--) if (!stands(byKey.get(answers[i].key))) answers.splice(i, 1);
  const answeredKeys = new Set(answers.map(a => a.key));
  const cantTell: ShotRead['cantTell'] = [];
  const unconfirmed: string[] = [];
  for (const c of Array.isArray(raw?.cant_tell) ? raw.cant_tell : []) {
    const q = byKey.get(String(c?.key ?? ''));
    // CAN'T CONFIRM (owner 2026-12-15, "Add the follow up now"): a second look this photo shows in view but cannot tell is
    // kept apart — only `in_view: true` exactly; a photo that does not show the thing questions nothing.
    if (q?.recheck && q.system === ctx.systemId && c?.in_view === true && !answeredKeys.has(q.key) && stands(q) && !unconfirmed.includes(q.key)) unconfirmed.push(q.key);
    // A second look that cannot tell asks nothing: the field already has its answer.
    if (!q || q.system !== ctx.systemId || answeredKeys.has(q.key) || q.collects?.have.length || q.recheck || !stands(q) || cantTell.some(x => x.key === q.key)) continue;
    const need = String(c?.need ?? '').trim().slice(0, 80);
    cantTell.push({ key: q.key, need });
  }
  const noticed: ShotRead['noticed'] = [];
  for (const n of Array.isArray(raw?.noticed) ? raw.noticed : []) {
    if (noticed.length >= MAX_NOTICED) break;
    const item = ctx.items.find(i => i.nodeId === String(n?.node ?? '')) ?? ctx.otherItems?.find(i => i.nodeId === String(n?.node ?? ''));
    const intent = item?.intents.find(t => t.id === String(n?.finding ?? '') || norm(t.label) === norm(n?.finding));
    const note = String(n?.note ?? '').trim().slice(0, 160);
    if (!item || !intent || !note || !seenInAPhoto(intent.id) || !describesSomething(note, intent.label)
      || noticed.some(x => x.nodeId === item.nodeId && x.intentId === intent.id)) continue;
    noticed.push({ nodeId: item.nodeId, intentId: intent.id, intentLabel: intent.label, note, ...(item.systemId ? { systemId: item.systemId } : {}) });
  }
  const sightings: NonNullable<ShotRead['seen']> = [];
  for (const x of Array.isArray(raw?.seen) ? raw.seen : []) {
    if (sightings.length >= MAX_SEEN) break;
    const item = ctx.sightable?.find(i => i.nodeId === String(x?.node ?? ''));
    const note = String(x?.note ?? '').trim().slice(0, 160);
    if (!item || !describesSomething(note, item.label) || sightings.some(y => y.nodeId === item.nodeId)) continue;
    sightings.push({ nodeId: item.nodeId, label: item.label, note });
  }
  const listedPhotoOnly = new Set((ctx.photoOnly ?? []).slice(0, MAX_PHOTO_ONLY).map(i => i.nodeId));
  const shows = [...new Set((Array.isArray(raw?.shows) ? raw.shows : []).map((x: any) => String(x ?? '').trim()).filter((id: string) => listedPhotoOnly.has(id)))].slice(0, MAX_SHOWS) as string[];
  const listedLeftOut = new Set((ctx.leftOut ?? []).slice(0, MAX_LEFT_OUT).map(x => x.id));
  const absentSeen = [...new Set((Array.isArray(raw?.absent_seen) ? raw.absent_seen : []).map((x: any) => String(x ?? '').trim()).filter((id: string) => listedLeftOut.has(id)))].slice(0, MAX_ABSENT_SEEN) as string[];
  // Breakers only: a receptacle needs the room it was photographed in, which a panel photo is not (protectionSightings).
  // (Kept free of imports beyond its two: several guards load this module alone.)
  const protection = ctx.protection ? (Array.isArray(raw?.protection) ? raw.protection : [])
    .filter((x: any) => String(x?.seen ?? '').trim().toLowerCase() === 'breaker' && /^(gfci|afci)$/i.test(String(x?.type ?? '').trim()))
    .map((x: any) => ({ type: String(x.type).trim().toUpperCase() as BreakerKind, seen: 'breaker' as const, area: String(x?.area ?? '').trim() || null }))
    .slice(0, MAX_PROTECTION) : [];
  let reading: ShotRead['reading'] = null;
  const rv = raw?.reading;
  if (ctx.reading && rv && Number.isFinite(Number(rv.value))) {
    const unit = ctx.reading.units.find(u => norm(u) === norm(rv.unit) || norm(u).replace('°', '') === norm(rv.unit).replace('°', '').replace('deg', '').trim());
    if (unit) reading = { point: ctx.reading.point, value: Math.round(Number(rv.value) * 10) / 10, unit };
  }
  const placed = String(raw?.shot ?? '').trim();
  const shot = ctx.placeable?.some(p => p.id === placed) ? placed : null;
  const hn = String(raw?.house_number ?? '').trim().toUpperCase();
  const houseNumber = ctx.houseNumber && /^\d{1,6}[A-Z]?$/.test(hn) ? hn : null;
  const uv = Number(raw?.units_in_view);
  const unitsInView = ctx.countUnits && Number.isInteger(uv) && uv >= 1 && uv <= 9 ? uv : null;
  const keys = new Set((ctx.roomEquipment ?? []).map(e => e.key));
  const inRoom = [...new Set((Array.isArray(raw?.in_room) ? raw.in_room : []).map((k: any) => String(k ?? '').trim()).filter((k: string) => keys.has(k)))] as string[];
  const roomName = (v: unknown) => ROOM_NAMES.find(r => norm(r) === norm(v)) ?? null;
  const room = ctx.placeRoom ? roomName(raw?.room) : null;
  const through = ctx.placeRoom ? [...new Set((Array.isArray(raw?.through) ? raw.through : []).map(roomName).filter((r: string | null): r is string => !!r && r !== room))].slice(0, 3) as string[] : [];
  // THE WATCH LIST (Design B): only a listed field, only one of ITS listed (unrecorded) kinds, each once, at most 2.
  const watchSeen: { field: string; kind: string; where: string }[] = [];
  for (const w of ctx.watch?.length && Array.isArray(raw?.watch_seen) ? raw.watch_seen : []) {
    const entry = ctx.watch!.find(e => e.field === String(w?.field ?? '').trim());
    const kind = entry?.kinds.find(k => norm(k) === norm(w?.kind));
    if (!entry || !kind || watchSeen.some(x => x.field === entry.field && x.kind === kind)) continue;
    watchSeen.push({ field: entry.field, kind, where: String(w?.where ?? '').trim().slice(0, 80) });
    if (watchSeen.length >= MAX_WATCH_SEEN) break;
  }
  const featureSeen: { id: string; where: string }[] = [];
  const listedFeatures = new Set((ctx.features ?? []).map(f => f.id));
  for (const f of listedFeatures.size && Array.isArray(raw?.feature_seen) ? raw.feature_seen : []) {
    const id = String(typeof f === 'string' ? f : f?.id ?? '').trim();
    if (!listedFeatures.has(id) || featureSeen.some(x => x.id === id)) continue;
    featureSeen.push({ id, where: String(typeof f === 'string' ? '' : f?.where ?? '').trim().slice(0, 80) });
    if (featureSeen.length >= MAX_FEATURE_SEEN) break;
  }
  return { ...(watchSeen.length ? { watchSeen } : {}), ...(featureSeen.length ? { featureSeen } : {}), answers, cantTell, ...(unconfirmed.length ? { unconfirmed } : {}), noticed, ...(sightings.length ? { seen: sightings } : {}), ...(shows.length ? { shows } : {}), ...(absentSeen.length ? { absentSeen } : {}), ...(protection.length ? { protection } : {}), reading, shot, ...(houseNumber ? { houseNumber } : {}),
    ...(unitsInView ? { unitsInView } : {}), ...(inRoom.length ? { inRoom } : {}), ...(room ? { room } : {}), ...(through.length ? { through } : {}) };
}

// ── ANSWERS THAT CANNOT BOTH BE TRUE (owner's run on build 759: "it says I have a metal b vent on the furnace even though
// it said 90%"). A condensing (90%+) furnace vents in PVC; an 80% furnace never does. A proposal that contradicts what the
// house already has (confirmed, settled or proposed) is held back; two in one read that contradict each other both are —
// the inspector decides. Closed and short: physics, not opinion.
export const CONFLICTS: readonly { a: { key: string; values: readonly string[] }; b: { key: string; values: readonly string[] } }[] = [
  { a: { key: 'hvac_furnace_eff|efficiency', values: ['90%+ (High Efficiency)'] }, b: { key: 'hvac_flue|spec', values: ['Metal B-Vent', 'Masonry Chimney', 'Single-Wall Metal'] } },
  { a: { key: 'hvac_furnace_eff|efficiency', values: ['80% (Standard)'] }, b: { key: 'hvac_flue|spec', values: ['PVC (High-Eff)', 'Direct Vent (Sealed)'] } },
];
const clashes = (k1: string, v1: string, k2: string, v2: string) => CONFLICTS.some(c =>
  (c.a.key === k1 && c.a.values.includes(v1) && c.b.key === k2 && c.b.values.includes(v2))
  || (c.b.key === k1 && c.b.values.includes(v1) && c.a.key === k2 && c.a.values.includes(v2)));
/** Drop every answer that clashes with what the house already has (`known`: key → its values) or with another answer of
 *  the same read. */
export function dropConflicts<A extends { key: string; value: string }>(answers: readonly A[], known: (key: string) => readonly string[]): A[] {
  return answers.filter(a =>
    !CONFLICTS.some(c => [c.a.key, c.b.key].includes(a.key)) || (
      !CONFLICTS.flatMap(c => [c.a.key, c.b.key]).some(k => k !== a.key && known(k).some(v => clashes(a.key, a.value, k, v)))
      && !answers.some(o => o !== a && clashes(a.key, a.value, o.key, o.value))));
}

// ── THE CHECK PASS (the guards) ── a second look at the same photo with what the read proposed: is each one PLAINLY
// visible? Only a "yes" survives — an answer, a notice or a reading the check does not confirm is dropped.
/** A flue or vent question (a furnace's, a water heater's) — the ones a condensate drain gets mistaken for. */
export const FLUE_QUESTION = /^(hvac_flue|plumb_wh_flue|hvac_furnace_pvc_vent)\|/;
export const FLUE_RULE_READ = '2b. A flue or vent is the pipe that leaves the draft fan (inducer) or the top of the appliance and runs ' +
  'toward the roof or an outside wall. A small pipe with a trap loop, or one running to a floor drain or a pump, is the ' +
  'condensate drain: it says nothing about the flue. Never name a flue or vent from a drain.\n';
export const FLUE_RULE_CHECK = 'A flue or vent line is true only when the pipe it names plainly leaves the draft fan (inducer) or the ' +
  'top of the appliance toward the roof or an outside wall; a condensate drain (a small pipe with a trap loop) never counts.\n';

export function buildCheckPrompt(read: ShotRead, ctx: ShotContext): { system: string; user: string } | null {
  const lines = [
    ...read.answers.map((a, i) => `a${i} — ${ctx.questions.find(q => q.key === a.key)?.label ?? a.key}: "${a.value}"${a.seen ? ` (seen: ${a.seen})` : ''}`),
    ...read.noticed.map((n, i) => `n${i} — a problem: ${n.intentLabel} (${n.note})`),
    ...(read.seen ?? []).map((x, i) => `e${i} — this photo shows a ${x.label} (${x.note})`),
    ...(read.reading ? [`r0 — ${ctx.reading ? `the ${ctx.reading.label} reading` : 'an instrument display reading'}: ${read.reading.value} ${read.reading.unit}${ctx.reading?.accepts ? ` (counts: ${ctx.reading.accepts})` : ''}`] : []),
    // THE PLACEMENT IS CHECKED TOO (2026-11-09: a placement was the one thing the checker never saw).
    ...(read.shot ? (() => { const p = ctx.placeable?.find(x => x.id === read.shot); return p ? [`s0 — this photo IS the "${p.label}" shot: ${p.hint}`] : []; })() : []),
  ];
  if (!lines.length) return null;
  return {
    system: 'You check a form someone filled in from ONE photo. For each line, answer true only if the photo PLAINLY shows ' +
      'it — the printed text is legible, or the thing is unmistakably there. A guess, an assumption or "probably" is false.\n' +
      (read.answers.some(a => FLUE_QUESTION.test(a.key)) ? FLUE_RULE_CHECK : '') +
      'Return JSON: {"<id>": true|false, …} for every id.',
    user: `Photo: ${ctx.shot.label} (${ctx.systemLabel}).\nLines:\n${lines.join('\n')}`,
  };
}
export function applyCheck(read: ShotRead, raw: any): ShotRead {
  const yes = (id: string) => raw?.[id] === true;
  return {
    ...read,
    answers: read.answers.filter((_, i) => yes(`a${i}`)),
    noticed: read.noticed.filter((_, i) => yes(`n${i}`)),
    ...(read.seen ? { seen: read.seen.filter((_, i) => yes(`e${i}`)) } : {}),
    reading: read.reading && yes('r0') ? read.reading : null,
    shot: read.shot && yes('s0') ? read.shot : null,
  };
}

// ── THE QUICK LOOK (owner 2026-11-09: "do they all need to go through AI or do we have something… to lower the amount")
// A section photo is first looked at small and cheap: which helpful shot it is, whether it can answer anything still
// open, whether it shows a problem, or whether it is unusable. Only a photo worth it gets the full read. Closed, like the
// read: a shot must be one listed; the rest are yes / no.
export type ShotSort = { shot: string | null; useful: boolean; issue: boolean; unusable: boolean;
  /** One of the company's if-installed items (ctx.sightable) is plainly in the photo (x45). */
  sees?: boolean;
  /** With the guards: the open questions (keys) this photo could plausibly answer — the full read asks only these. */
  relevant?: string[] };
export function buildSortPrompt(ctx: ShotContext, g: ReadGuards = {}): { system: string; user: string } {
  const own = ctx.questions.filter(q => q.system === ctx.systemId || q.here).map(q => q.label);
  // Other systems' open questions too, by name (owner's test 2026-11-09: an attic ductwork photo taken in Cooling, and a
  // thermostat photo, were sorted as "nothing new" — their questions live in Heating).
  const others = ctx.questions.filter(q => q.system !== ctx.systemId && !q.here).map(q => q.label);
  const system =
    'You sort ONE photo a home inspector took. Answer only what the photo plainly shows; never guess.\n' +
    'Return JSON: {"shot":"<id>"|null,"useful":true|false,"issue":true|false,"unusable":true|false' + (lookFor(ctx).length ? ',"sees":true|false' : '') + '}\n' +
    '- shot: the listed helpful shot this photo plainly IS, else null.\n' +
    '- useful: true if the photo could answer one of the open questions (a material, a type, printed text, a label).\n' +
    '- issue: true if a defect or safety concern is visible (damage, leak, rust, missing part, open wiring…).\n' +
    '- unusable: true if it is too blurry or dark to tell anything.' +
    (lookFor(ctx).length ? '\n- sees: true if one of the listed equipment items is plainly in the photo.' : '') +
    (g.guards ? '\n- relevant: the keys of the questions this photo could plausibly answer (only listed keys; [] if none).' : '');
  const user =
    `Section: ${ctx.systemLabel}.\n` +
    (ctx.placeable?.length ? `Helpful shots:\n${ctx.placeable.map(p => `- ${p.id} — ${p.label}`).join('\n')}\n` : 'Helpful shots: none\n') +
    (g.guards
      ? `Open questions (key — question):\n${ctx.questions.map(q => `- ${q.key} — ${q.label}`).join('\n') || '(none)'}`
      : `Open questions: ${own.length ? own.join('; ') : 'none'}.` +
        (others.length ? `\nOther systems' open questions (useful too, if the photo plainly shows one): ${others.join('; ')}.` : '')) +
    (lookFor(ctx).length ? `\nEquipment to look for: ${lookFor(ctx).map(i => i.label).join('; ')}.` : '');
  return { system, user };
}
/** What the quick look looks for: the if-installed items, and the required photos (2026-12-21) — a photo that shows only
 *  the gas meter is worth its full read. */
const lookFor = (ctx: ShotContext) => [...(ctx.sightable ?? []), ...(ctx.photoOnly ?? []).slice(0, MAX_PHOTO_ONLY),
  ...(ctx.leftOut ?? []).slice(0, MAX_LEFT_OUT).map(x => ({ nodeId: x.id, label: x.label }))];   // + a left-out section (2026-12-21)
export function validateSort(raw: any, ctx: ShotContext): ShotSort {
  const id = String(raw?.shot ?? '').trim();
  return {
    shot: ctx.placeable?.some(p => p.id === id) ? id : null,
    useful: raw?.useful === true, issue: raw?.issue === true, unusable: raw?.unusable === true,
    ...(lookFor(ctx).length && raw?.sees === true ? { sees: true } : {}),
    ...(Array.isArray(raw?.relevant) ? { relevant: raw.relevant.map(String).filter((k: string) => ctx.questions.some(q => q.key === k)) } : {}),
  };
}
/** The full read's questions, narrowed to what the quick look picked — with each follow-up's parent, so its condition can
 *  stand. No pick at all keeps every question (the narrowing never empties a read the look found worth doing). */
export function narrowQuestions(ctx: ShotContext, relevant: readonly string[] | undefined): ShotContext {
  if (!relevant?.length) return ctx;
  const keep = new Set(relevant);
  for (const q of ctx.questions) if (keep.has(q.key)) for (const w of q.when ?? []) keep.add(w.key);
  return { ...ctx, questions: ctx.questions.filter(q => keep.has(q.key)) };
}
// ── A READ AGAIN FOR NEW QUESTIONS (owner 2026-12-21, build 1366 Giantsbane: "Yes need a read again") ── the furnace photos
// were read while Heating's Type still waited in the review, so Filter Type, Filter location and Thermostat location (asked
// once the Type holds) were never on their form; the water heater's Vent Material the same. A photo keeps what it was asked
// of its own section; a question that appears there later is asked of it once, by itself.
/** What a photo is asked as its own: its section's open questions, those asked there as its own (`here`), and — for a section
 *  it showed while the job left it out (`absent_seen`), now added — that section's. `node|attr`, in order. */
export function askedKeysOf(ctx: Pick<ShotContext, 'questions' | 'systemId'>, sectionsItShowed: readonly string[] = []): string[] {
  const extra = new Set(sectionsItShowed.map(baseOf));
  return [...new Set(ctx.questions.filter(q => q.system === ctx.systemId || q.here || extra.has(baseOf(q.system))).map(q => q.key))];
}
/** The read for new questions: only these keys (each follow-up's parent rides along), and nothing else asked of the photo. */
export function onlyTheseQuestions(ctx: ShotContext, keys: readonly string[]): ShotContext {
  const want = new Set(keys);
  const parents = new Set(ctx.questions.filter(q => want.has(q.key)).flatMap(q => (q.when ?? []).map(w => w.key)));
  return { ...ctx, questions: ctx.questions.filter(q => want.has(q.key) || parents.has(q.key)),
    placeable: [], sightable: undefined, photoOnly: undefined, leftOut: undefined, reading: null, countUnits: undefined, roomEquipment: undefined,
    houseNumber: undefined, placeRoom: undefined, protection: undefined };
}

/** Whether a sorted photo gets the full read: it is a helpful shot, can answer something, or shows a problem — never when
 *  it is unusable (unless it is a helpful shot: the inspector can still see it was found). */
// A problem alone no longer earns a full read (owner 2026-11-19: photos fill in, they do not find) — only a shot, an answer
// or a sighting does. `issue` stays in the sort so the Finding shutter's path is unchanged.
export const worthFullRead = (s: ShotSort): boolean => !!s.shot || ((s.useful || !!s.sees) && !s.unusable);
