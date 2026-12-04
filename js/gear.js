// Gear: what a household owns and uses again, sorted by what it lets them do.
// Supplies say how long a household lasts. Gear says what it can do: make water safe, cook, see, get news, treat a cut, carry.
// A plan or a protocol can only be chosen from what is really at hand, so each piece is logged exactly: what it is, its brand
// and model, where it is kept, and whether it has been tried.
//
// This file is the catalogue and the sorting. It has no DOM and no storage, so it can be tested in Node.
//
// Where a piece of gear is stored as an item:
//   - gear the calculations already count keeps its own area: a stove (fuel), a light, a power bank or station (power),
//     a filter or tablets (water). Nothing about how those are counted changes.
//   - everything else is kept in the area older versions call kit, with the capability as its type and the tile as its kind.

/** The ten things gear lets a household do, in the order the sweep asks about them. */
export const CAPS = [
  { id: 'water', label: 'Water', title: 'What do you have for water?', why: 'To carry it, store it and make it safe.' },
  { id: 'cook', label: 'Cooking', title: 'What do you cook and eat with?', why: 'A stove is no use without a pot, a flame and a way into the can.' },
  { id: 'light', label: 'Light', title: 'What lights do you have?', why: 'A headlamp leaves both hands free. Say what each light runs on, and the app can match your spare batteries to it.' },
  { id: 'power', label: 'Power', title: 'How do you charge things?', why: 'A power bank is a store. A panel or a car charger fills it again. Spare batteries feed whatever takes them.' },
  { id: 'comms', label: 'News and contact', title: 'How do you get news and reach people?', why: 'When mobile data is down, a radio still brings news and a written list still has the numbers.' },
  { id: 'aid', label: 'First aid', title: 'What do you have for first aid?', why: 'For the cuts, burns and fevers that still happen when a clinic is hard to reach.' },
  { id: 'shelter', label: 'Shelter', title: 'What keeps you dry, warm or cool?', why: 'At home without power, or away from it.' },
  { id: 'tools', label: 'Tools and safety', title: 'What tools and safety gear do you have?', why: 'To shut off, cut, tie and fix, to warn you of smoke, and to put out a small fire.' },
  { id: 'hygiene', label: 'Hygiene', title: 'How do you stay clean without running water?', why: 'With the taps off, the toilet is the first thing that stops working. Bags, soap and paper are used up, so they are supplies under Health.' },
  { id: 'carry', label: 'Carrying', title: 'What do you carry it all in?', why: 'What you can lift and walk with decides what really leaves with you.' },
];
export const CAP_IDS = CAPS.map(c => c.id);
export const capLabel = id => (CAPS.find(c => c.id === id) || { label: 'Other' }).label;

// Icons: 24 by 24, drawn with a stroke, no fill. One for each capability and one for each tile.
export const CAP_ICON = {
  water: '<path d="M12 3s6 6.6 6 11a6 6 0 0 1-12 0c0-4.4 6-11 6-11z"/>',
  cook: '<path d="M5 10h14v7a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3z"/><path d="M3 12h2M19 12h2M9 7h6"/>',
  light: '<path d="M9.5 18h5M10.5 21h3"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3z"/>',
  power: '<path d="M13 2 5 14h6l-1 8 8-12h-6z"/>',
  comms: '<rect x="3" y="8" width="18" height="12" rx="2"/><circle cx="8.5" cy="14" r="2.5"/><path d="M14 12h4M14 16h4M7 8l9-5"/>',
  aid: '<rect x="3.5" y="7" width="17" height="13" rx="2"/><path d="M9 7V4.5h6V7M12 10.5v6M9 13.5h6"/>',
  shelter: '<path d="M3 20 12 5l9 15z"/><path d="M12 20v-6"/>',
  tools: '<path d="M14.5 6.5a4 4 0 0 0 5 5L11 20a2.1 2.1 0 0 1-3-3z"/>',
  hygiene: '<rect x="5" y="10" width="14" height="9" rx="3"/><circle cx="8" cy="6" r="1.3"/><circle cx="12" cy="4.5" r="1"/><circle cx="15.5" cy="6.5" r="1.5"/>',
  carry: '<rect x="5" y="8.5" width="14" height="12" rx="4"/><path d="M9 8.5V7a3 3 0 0 1 6 0v1.5"/><path d="M9 14h6v3H9z"/>',
  other: '<rect x="3.5" y="8" width="17" height="11.5" rx="2"/><path d="M9 8V5.5h6V8M3.5 13h17"/>',
};

const kit = (cap, key, label, icon) => ({ key, label, icon, set: { area: 'kit', type: cap, kind: key, name: label } });

/**
 * The tiles of each capability: the gear most households could own, by name. Anything else is typed in.
 * set is the item a tile creates. Stoves, lights and power banks are listed in the first run, so only what it does not ask is here.
 */
export const CATALOG = {
  water: [
    { key: 'filter', label: 'Water filter', icon: '<rect x="9" y="3" width="6" height="12" rx="2"/><path d="M9 7h6M10 15h4v2l-2 2-2-2z"/><path d="M12 21.5v.5"/>', set: { area: 'water', type: 'treatment', kind: 'filter', name: 'Water filter' } },
    { key: 'tablets', label: 'Water tablets', icon: '<rect x="4" y="5" width="16" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><circle cx="15" cy="10" r="1.6"/><circle cx="9" cy="15" r="1.6"/><circle cx="15" cy="15" r="1.6"/>', set: { area: 'water', type: 'treatment', kind: 'tablets', name: 'Water purification tablets' } },
    { key: 'purifier', label: 'Purifier (viruses too)', icon: '<rect x="7" y="3" width="6" height="12" rx="2"/><path d="M7 7h6M8 15h4v2l-2 2-2-2z"/><path d="M15.5 8.500l2 2 3.500-4"/>', set: { area: 'water', type: 'treatment', kind: 'purifier', name: 'Water purifier' } },
    { key: 'uv', label: 'UV pen', icon: '<rect x="10" y="2.500" width="4" height="10" rx="1.500"/><path d="M12 12.500V17M8 15.500l-2.500 1.500M16 15.500l2.500 1.500M9.500 18.500l-1.500 2.500M14.500 18.500l1.500 2.500"/>', set: { area: 'water', type: 'treatment', kind: 'uv', name: 'UV pen' } },
    { key: 'ro', label: 'Reverse osmosis', rare: true, icon: '<rect x="4" y="8" width="16" height="8" rx="4"/><path d="M9 8v8M15 8v8M2 12h2M20 12h2"/>', set: { area: 'water', type: 'treatment', kind: 'ro', name: 'Reverse osmosis unit' } },
    // (rare: few homes hold one that runs with no mains, so the interview's sweep does not ask after it. It can be added from Gear.)
    // Closed, so it counts for drinking water: a can, a jug, or a storage bladder. A new piece is still named "Water container".
    (t => ({ ...t, set: { ...t.set, name: 'Water container' } }))(kit('water', 'jerry', 'Water container or bladder', '<path d="M6 8l3-4h6l3 4v12H6z"/><path d="M10 4V2.5h4V4M9 11l6 6M15 11l-6 6"/>')),
    kit('water', 'bucket', 'Bucket', '<path d="M5 9h14l-1.5 11h-11z"/><path d="M5 9a7 5 0 0 1 14 0"/>'),
    kit('water', 'bottle', 'Bottle or canteen', '<path d="M10 3h4v3l1.5 2.5V20a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1V8.5L10 6z"/><path d="M8.5 13h7"/>'),
  ],
  cook: [
    kit('cook', 'pot', 'Pot', CAP_ICON.cook),
    kit('cook', 'kettle', 'Kettle', '<path d="M6 20h10l1-9H5z"/><path d="M8 11a3.5 3.5 0 0 1 6 0M17 13l3-2v3"/>'),
    kit('cook', 'lighter', 'Lighter or matches', '<rect x="8" y="10" width="7" height="11" rx="1.5"/><path d="M9 10V7.5h4V10"/><path d="M11.5 5.5c.8-1 .8-2 0-3-.8 1-.8 2 0 3z"/>'),
    kit('cook', 'opener', 'Can opener', '<path d="M6 8v11a6 2 0 0 0 12 0V8"/><ellipse cx="12" cy="8" rx="6" ry="2"/><path d="M14 4.5l4 1.500"/>'),
    kit('cook', 'flask', 'Vacuum flask', '<rect x="8" y="7" width="8" height="14" rx="2"/><path d="M9.5 7V4.5h5V7M8 11h8"/>'),
  ],
  light: [
    { key: 'torch', label: 'Torch', icon: '<path d="M4 9l5 2h9a2 2 0 0 1 0 4H9l-5 2z"/><path d="M13 13h2"/>', set: { area: 'power', type: 'light', kind: 'torch', name: 'Torch' } },
    { key: 'headlamp', label: 'Headlamp', icon: '<path d="M4 13a8 8 0 0 1 16 0"/><rect x="9" y="11" width="6" height="5" rx="1.5"/><path d="M12 19v2M8 18.5l-1 1.500M16 18.500l1 1.500"/>', set: { area: 'power', type: 'light', kind: 'headlamp', name: 'Headlamp' } },
    { key: 'lantern', label: 'Lantern', icon: '<path d="M9 8h6l1 9H8z"/><path d="M10 8V6h4v2M9 20h6M8 17h8"/><path d="M10 6a2 2 0 0 1 4 0"/>', set: { area: 'power', type: 'light', kind: 'lantern', name: 'Lantern' } },
    { key: 'solarlight', label: 'Solar light', icon: '<circle cx="12" cy="6.5" r="2.5"/><path d="M12 1.5v1M7.5 3.500l.7.7M16.500 3.500l-.7.7M6 6.500h1M17 6.500h1"/><path d="M9 13h6l1 7H8z"/><path d="M10 13v-1.500h4V13"/>', set: { area: 'power', type: 'light', kind: 'solarlight', name: 'Solar light' } },
    kit('light', 'candles', 'Candles', '<rect x="9" y="10" width="6" height="11" rx="1"/><path d="M12 10V8"/><path d="M12 6.5c1-1.200 1-2.300 0-3.500-1 1.200-1 2.300 0 3.500z"/>'),
  ],
  power: [
    kit('power', 'batteries', 'Spare batteries', '<rect x="7" y="6" width="10" height="15" rx="2"/><path d="M10 6V4h4v2M10 12h4M12 10v4"/>'),
    kit('power', 'cellcharger', 'Battery charger', '<rect x="4" y="6" width="16" height="13" rx="2"/><path d="M8 10v5M12 10v5M16 10v5M9 6V4M15 6V4"/>'),
    kit('power', 'solar', 'Solar panel', '<rect x="3" y="6" width="18" height="11" rx="1"/><path d="M9 6v11M15 6v11M3 11.5h18M12 17v4M9 21h6"/>'),
    kit('power', 'carcharger', 'Car charger', '<rect x="8" y="3" width="8" height="10" rx="2"/><path d="M10 13v3h4v-3M12 16v5M11 7h2"/>'),
    kit('power', 'cables', 'Charging cables', '<path d="M5 8a3 3 0 0 1 6 0v8a3 3 0 0 0 6 0V8"/><path d="M3.5 5h3v3h-3zM15.5 5h3v3h-3z"/>'),
    kit('power', 'charger', 'Wall charger', '<path d="M9 3v5M15 3v5"/><path d="M7 8h10v3a5 5 0 0 1-10 0z"/><path d="M12 16v5"/>'),
  ],
  comms: [
    kit('comms', 'radio', 'Radio', CAP_ICON.comms),
    kit('comms', 'walkie', 'Walkie-talkies', '<rect x="8" y="8" width="8" height="13" rx="2"/><path d="M10 8V3M11 12h2M11 15h2"/>'),
    kit('comms', 'pen', 'Pen and paper', '<path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M14 7l3 3"/>'),
    kit('comms', 'whistle', 'Whistle', '<circle cx="9" cy="14" r="5"/><path d="M13 10h8v4h-7"/><path d="M9 14v.5"/>'),
    kit('comms', 'phone', 'Spare phone', '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/>'),
    kit('comms', 'contacts', 'Written contacts', '<path d="M6 3h12v18H6z"/><path d="M9 8h6M9 12h6M9 16h4"/>'),
    kit('comms', 'satmsg', 'Satellite messenger', '<rect x="8" y="8" width="8" height="13" rx="2"/><path d="M12 8V5M7.500 4.500a6 6 0 0 1 9 0M10 12h4"/>'),
    kit('comms', 'satnet', 'Satellite internet', '<path d="M4 14a8 8 0 0 0 8 6M5 9l10 10M5 9c3-4 9-4 12 1s2 7-2 9"/><path d="M12 14l5-5"/>'),
    kit('comms', 'library', 'Computer or offline library', '<rect x="5" y="5" width="14" height="10" rx="1.500"/><path d="M3 18.500h18"/>'),
    kit('comms', 'drone', 'Drone', '<circle cx="6" cy="7" r="2.500"/><circle cx="18" cy="7" r="2.500"/><path d="M6 9.500 10 14h4l4-4.500M10 14v4M14 14v4"/>'),
    kit('comms', 'map', 'Paper map', '<path d="M3.500 6.500 9 4l6 2.500L20.500 4v13.500L15 20l-6-2.500-5.500 2.500z"/><path d="M9 4v13.500M15 6.500V20"/>'),
  ],
  aid: [
    kit('aid', 'firstaid', 'First aid kit', CAP_ICON.aid),
    kit('aid', 'thermometer', 'Thermometer', '<path d="M10 14.5V5a2 2 0 0 1 4 0v9.500a4 4 0 1 1-4 0z"/><path d="M12 9v8"/>'),
    kit('aid', 'masks', 'N95 masks', '<path d="M6 9c2-1.5 4-2 6-2s4 .5 6 2v5c-2 2-4 3-6 3s-4-1-6-3z"/><path d="M6 10H3M18 10h3M9 12h6"/>'),
    kit('aid', 'tourniquet', 'Tourniquet', '<rect x="3.500" y="9" width="17" height="6" rx="1.500"/><path d="M9 9v6M12 5v4M10 5h4"/>'),
    kit('aid', 'gauze', 'Packing gauze', '<rect x="4" y="8" width="16" height="8" rx="4"/><path d="M8 8v8M12 8v8M16 8v8"/>'),
    kit('aid', 'pressure', 'Pressure bandage', '<rect x="3.5" y="8" width="17" height="8" rx="1.5"/><rect x="9.5" y="10" width="6" height="4" rx="1"/><path d="M3.5 12h6M15.5 12h5"/>'),
    kit('aid', 'chestseal', 'Vented chest seals', '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.5"/><path d="M12 4v2.5M12 17.5V20M4 12h2.5M17.5 12H20"/>'),
    kit('aid', 'shears', 'Trauma shears', '<circle cx="7" cy="17" r="2.5"/><circle cx="14" cy="18.5" r="2.5"/><path d="M8.5 15L17 4M12.5 16.5L19 6"/>'),
    kit('aid', 'splint', 'Splint', '<path d="M5 19L17 4M8 21L20 6"/><path d="M7.5 15.5l3 2.500M11 11l3 2.500M14.500 6.500l3 2.500"/>'),
    kit('aid', 'gloves', 'Disposable gloves', '<path d="M8 21v-6l-2.500-3a1.500 1.500 0 0 1 2.200-2L9 11.500V6a3 3 0 0 1 6 0v9l1 6z"/><path d="M8 18h8"/>'),
  ],
  shelter: [
    kit('shelter', 'tarp', 'Tarp or tent', CAP_ICON.shelter),
    kit('shelter', 'blanket', 'Blanket or sleeping bag', '<rect x="4" y="8" width="16" height="9" rx="4.5"/><path d="M8 8v9M16 8v9"/>'),
    kit('shelter', 'foil', 'Emergency blanket', '<path d="M4 7l8-3 8 3v10l-8 3-8-3z"/><path d="M12 4v16M4 7l8 3 8-3"/>'),
    kit('shelter', 'outfit', 'Tough clothes', '<path d="M8 4 3.500 7l2 3.500L8 9.500V20h8V9.500l2.500 1 2-3.500L16 4a4 4 0 0 1-8 0z"/>'),
    kit('shelter', 'hat', 'Cap or hat', '<path d="M4.500 14a7.500 7.500 0 0 1 15 0M3 14h18v2.500H3z"/>'),
    kit('shelter', 'poncho', 'Raincoat or poncho', '<path d="M9 4h6l5 6-3 2v8H7v-8l-3-2z"/><path d="M9 4a3 3 0 0 0 6 0"/>'),
    kit('shelter', 'neckwrap', 'Bandana or scarf', '<path d="M5 6c4 2.500 10 2.500 14 0l-1 5c-3.500 2.500-8.500 2.500-12 0z"/><path d="M10 12.500 8 20l4-2.500 2 2.500-1-7"/>'),
    kit('shelter', 'net', 'Mosquito net', '<path d="M4 20a8 14 0 0 1 16 0z"/><path d="M12 6v14M8 9.5V20M16 9.500V20M5 15h14M12 6V3"/>'),
    kit('shelter', 'fan', 'Battery fan', '<circle cx="12" cy="11" r="7"/><path d="M12 11c0-3 2-4 3-3s0 3-3 3zM12 11c-3 0-4-2-3-3s3 0 3 3zM12 11c0 3-2 4-3 3s0-3 3-3z"/><path d="M12 18v3M9 21h6"/>'),
  ],
  tools: [
    kit('tools', 'multitool', 'Knife or multitool', '<path d="M3 21l7-7"/><path d="M10 14l9-9c1.500 3 1 6-1.500 8.500L14 17z"/>'),
    kit('tools', 'tape', 'Duct tape', '<circle cx="11" cy="12" r="7"/><circle cx="11" cy="12" r="2.5"/><path d="M18 12v7h3"/>'),
    kit('tools', 'cord', 'Rope or cord', '<ellipse cx="12" cy="12" rx="8" ry="5"/><ellipse cx="12" cy="12" rx="4" ry="2"/><path d="M20 12v6"/>'),
    kit('tools', 'eyewear', 'Eye protection', '<circle cx="7.500" cy="13" r="3.500"/><circle cx="16.500" cy="13" r="3.500"/><path d="M11 13h2M4 12 2.500 9M20 12l1.500-3"/>'),
    kit('tools', 'watch', 'Watch', '<circle cx="12" cy="12" r="5"/><path d="M9.500 7.500 10 3.500h4l.5 4M9.500 16.500l.5 4h4l.5-4M12 10v2l1.500 1"/>'),
    kit('tools', 'workgloves', 'Work gloves', '<path d="M8 21v-6l-2.500-3a1.500 1.500 0 0 1 2.200-2L9 11.500V6a3 3 0 0 1 6 0v9l1 6z"/><path d="M8 18h8"/>'),
    kit('tools', 'wrench', 'Wrench or pliers', CAP_ICON.tools),
    kit('tools', 'extinguisher', 'Fire extinguisher', '<rect x="8" y="9" width="8" height="12" rx="2"/><path d="M10 9V6h4v3M14 6h4l-1 3M12 6V3"/>'),
    kit('tools', 'alarm', 'Smoke or CO alarm', '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 4v1.500M12 18.500V20M4 12h1.500M18.500 12H20"/>'),
    kit('tools', 'jumper', 'Jump starter or cables', '<path d="M4 20V9l2-5 2 5v11M16 20V9l2-5 2 5v11"/><path d="M6 13c4-4 8 4 12 0"/>'),
    kit('tools', 'toolparts', 'Bits, sheath or tool parts', '<path d="M9 3h6l-1 6h-4zM10 9v9l2 3 2-3V9"/>'),
    { ...kit('tools', 'trolley', 'Trolley or cart', '<path d="M6 3v13h12M6 16l-2 3"/><rect x="9" y="6" width="8" height="7" rx="1"/><circle cx="9" cy="19" r="1.800"/><circle cx="16" cy="19" r="1.800"/>'), rare: true },
    kit('tools', 'triangle', 'Warning triangle', '<path d="M12 4 21 20H3z"/><path d="M12 10v4.500M12 17.200v.100"/>'),
  ],
  hygiene: [
    kit('hygiene', 'toilet', 'Bucket toilet', '<path d="M6 10h12l-1.500 10h-9z"/><ellipse cx="12" cy="10" rx="7" ry="2.5"/>'),
    kit('hygiene', 'washtap', 'Hand-wash container with a tap', '<path d="M6 6h9v13H6zM15 14h3v3M9 6V4h3v2"/>'),
  ],
  carry: [
    kit('carry', 'backpack', 'Backpack', CAP_ICON.carry),
    kit('carry', 'drybag', 'Dry bag', '<path d="M8 8h8l1.500 12h-11z"/><path d="M8 8l1-3h6l1 3M10 12h4"/>'),
    kit('carry', 'trolley', 'Trolley or cart', '<path d="M7 4v13h11"/><rect x="9" y="7" width="8" height="8" rx="1"/><circle cx="9" cy="19.5" r="1.5"/><circle cx="16" cy="19.500" r="1.500"/>'),
    kit('carry', 'shoes', 'Sturdy shoes', '<path d="M7 4h5v8l7 3a2 2 0 0 1 1.300 1.900V19H7z"/><path d="M7 16h13"/>'),
    kit('carry', 'pouch', 'Pouch or money belt', '<rect x="4" y="9" width="16" height="9" rx="3"/><path d="M4 12h16M10 12v2h4v-2M2 11h2M20 11h2"/>'),
    kit('carry', 'petcarrier', 'Pet carrier or lead', '<circle cx="6.5" cy="11" r="1.6"/><circle cx="10" cy="6.8" r="1.6"/><circle cx="14" cy="6.8" r="1.6"/><circle cx="17.5" cy="11" r="1.6"/><path d="M12 12c-2.600 0-4.600 2.300-4.600 4.400 0 1.700 1.500 2.600 2.900 2.200.9-.3 2.500-.3 3.400 0 1.400.4 2.900-.5 2.900-2.200 0-2.100-2-4.400-4.600-4.400z"/>'),
  ],
};

// Types the kit area had before it was sorted by capability. An item logged then keeps its type and is shown where it belongs.
const LEGACY = { radio: 'comms', stove: 'cook', documents: 'other', cash: 'other' };

/**
 * What a piece of gear lets a household do: one of the ten capabilities, 'other' for kit that fits none,
 * or null for an item that is not gear at all (water, food, fuel that is used up).
 */
export function capOf(it) {
  if (!it) return null;
  if (it.area === 'kit') return CAP_IDS.includes(it.type) ? it.type : LEGACY[it.type] || 'other';
  if (it.area === 'fuel') return it.type === 'stove' ? 'cook' : null;
  if (it.area === 'power') return it.type === 'light' ? 'light' : 'power';
  if (it.area === 'water') return it.type === 'treatment' ? 'water' : null;
  return null;
}
export const isGear = it => capOf(it) !== null;

/** What a piece of gear that is used up becomes as a supply: bags, soap, wipes and paper were tiles of gear before health had supplies of its own. */
export const USED_UP = { binbags: 'toiletbag', soap: 'soap', wipes: 'wipes', paper: 'toiletpaper' };

/** Whether a piece is something that holds water: a bottle or bladder, a jerry can, a bucket. Such a piece has holdsL, the litres one of them holds. */
export const holdsWater = it => !!it && it.area === 'kit' && it.type === 'water' && ['jerry', 'bucket', 'bottle'].includes(it.kind);

/** The tile an item was added from, if any. */
export function tileOf(it) {
  const cap = capOf(it);
  return cap && CATALOG[cap] ? CATALOG[cap].find(t => t.set.area === it.area && t.set.type === it.type && t.key === it.kind) || null : null;
}
/**
 * What a vehicle is asked to carry, as tiles of the catalogue. From Ready.gov's emergency kit for the car (ready.gov/car), leaving out
 * the pieces for snow and ice: jumper cables, a reflective triangle, a car phone charger and a map.
 */
export const CAR_KIT = [['power', 'carcharger'], ['tools', 'jumper'], ['tools', 'triangle'], ['comms', 'map']];
export const carKit = () => CAR_KIT.map(([cap, key]) => CATALOG[cap].find(t => t.key === key)).filter(Boolean);

/** Whether an item belongs to a tile: the same area and type, and the tile's own kind. */
export const ofTile = (it, t) => it.area === t.set.area && it.type === t.set.type && it.kind === t.key;

/** Whether a piece is known exactly: it has a brand or a model, so its manual can be found and advice can be specific. */
export const identified = it => !!(String((it && it.brand) || '').trim() || String((it && it.model) || '').trim());
/** What to call a piece: its brand and model when known, and what kind of thing it is. */
export function title(it) {
  const exact = [it.brand, it.model].map(x => String(x || '').trim()).filter(Boolean).join(' ');
  return exact || String(it.name || '').trim() || 'Unnamed gear';
}

/**
 * The household's gear, sorted. items: the live items. loc: a location name, or '' for everywhere.
 * Returns { groups: [{ cap, label, items }], total, exact, tried, byLoc: { location: count } }, groups in the order of CAPS with Other last.
 */
export function board(items, loc) {
  const all = (items || []).filter(it => !it.deleted && isGear(it)), byLoc = {};
  for (const it of all) byLoc[it.location || ''] = (byLoc[it.location || ''] || 0) + 1;
  const mine = loc ? all.filter(it => it.location === loc) : all;
  const groups = CAPS.map(c => ({ cap: c.id, label: c.label, items: mine.filter(it => capOf(it) === c.id) }))
    .concat([{ cap: 'other', label: 'Other', items: mine.filter(it => capOf(it) === 'other') }]).filter(g => g.items.length);
  return { groups, total: mine.length, all: all.length, exact: mine.filter(identified).length, tried: mine.filter(it => it.tested === true).length, byLoc };
}
