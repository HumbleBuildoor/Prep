// The loadout: what each adult carries and wears. Core is the bare essentials, enough to pull through a day away from home.
// Above it the steps show how far a loadout can go: every slot filled is the ceiling. Nothing here holds a rank back.
// Pure functions, so they can be tested in Node. A thing is filled by a real piece of gear, which is an item marked as carried by that
// adult (the app finds those), or by a tick. The ticks are settings.loadout: one list of thing ids for each adult, in order.
// Cash, documents and personal medicine are ticks and nothing more. A tick on anything else was made before pieces could be
// picked: it still counts, so no step is lost, and the page asks for the real piece.

/** The slots of an operator, head to toe, then what is carried. */
export const SLOTS = [['head', 'Head'], ['eyes', 'Eyes'], ['face', 'Face'], ['hands', 'Hands'], ['body', 'Body'], ['feet', 'Feet'], ['wrist', 'Wrist'],
  ['pockets', 'Pockets'], ['tool', 'Tool'], ['medical', 'Medical'], ['carry', 'Carry']].map(([id, name]) => ({ id, name }));
/** The steps, lowest first. Step 1 is what the app asks of everyone; the rest is the ceiling. */
export const STEPS = ['', 'Core', 'Ready', 'Kitted', 'Fully decked out'];
/** Each thing: the slot it fills and the step it belongs to. needs: 'class' counts only once a bleeding-control class is in date. */
export const ITEMS = [
  ['light', 'pockets', 1, 'A light'], ['power', 'pockets', 1, 'Phone power'], ['cash', 'pockets', 1, 'Some cash'],
  ['water', 'carry', 2, 'Water bottle'], ['mask', 'face', 2, 'Mask'], ['whistle', 'pockets', 2, 'Whistle'], ['papers', 'carry', 2, 'ID copy and key numbers'], ['meds', 'medical', 2, 'Plasters and your medicine'],
  ['gloves', 'hands', 3, 'Work gloves'], ['eyes', 'eyes', 3, 'Eye protection'], ['shoes', 'feet', 3, 'Sturdy shoes'], ['outfit', 'body', 3, 'Tough outfit and rain shell'], ['tool', 'tool', 3, 'Multitool'], ['lighter', 'pockets', 3, 'Lighter'],
  ['hat', 'head', 4, 'Cap or hat'], ['watch', 'wrist', 4, 'Watch'], ['radio', 'carry', 4, 'Pocket radio'], ['pen', 'pockets', 4, 'Pen and paper'], ['tq', 'medical', 4, 'Tourniquet and dressing', 'class'],
].map(([id, slot, tier, name, needs]) => ({ id, slot, tier, name, needs: needs || '' }));

/** The things that are a tick and not a piece of gear: nothing to photograph, and nothing to know by brand. */
export const TICKS = ['cash', 'papers', 'meds'];
export const isTick = id => TICKS.includes(id);

/**
 * One adult's loadout: { step, slots, filled, next, has, via }.
 *   via(id) how a thing is filled: 'item' by a real piece, 'tick' by a tick, '' when it is not
 *   held    the ids of the things this adult has a real piece for
 *   step    the highest step whose things, and those of every step below, are all carried (0 to 4)
 *   slots   [{ id, name, items, have, of, full }]      filled   how many slots are full
 *   next    the things of the next step still missing      has(id)   whether a thing counts
 * trained: someone holds a bleeding-control class in date. A tourniquet ticked without one is shown, and does not count.
 */
export function read(ticks, trained, held) {
  const mine = Array.isArray(ticks) ? ticks : [], real = Array.isArray(held) ? held : [], via = id => (real.includes(id) ? 'item' : mine.includes(id) ? 'tick' : '');
  const has = id => { const it = ITEMS.find(x => x.id === id); return !!it && !!via(id) && (it.needs !== 'class' || !!trained); };
  let step = 0;
  for (let n = 1; n < STEPS.length; n++) { if (ITEMS.filter(x => x.tier === n).every(x => has(x.id))) step = n; else break; }
  const slots = SLOTS.map(s => { const items = ITEMS.filter(x => x.slot === s.id), have = items.filter(x => has(x.id)).length; return { ...s, items, have, of: items.length, full: have === items.length }; });
  return { step, slots, filled: slots.filter(s => s.full).length, next: step < 4 ? ITEMS.filter(x => x.tier === step + 1 && !has(x.id)) : [], has, via };
}

/**
 * The household's loadouts: one for each adult, and the step they all reach. An adult with no list of their own takes the
 * household's older answer about what is carried every day (legacy), so nothing is ticked twice. heldBy: for each adult, the ids
 * of the things they have a real piece for.
 */
export function household(lists, adults, legacy, trained, heldBy) {
  const n = Math.max(1, Math.round(Number(adults) || 1)), each = Array.from({ length: n }, (_, i) => read(Array.isArray((lists || [])[i]) ? lists[i] : legacy, trained, (heldBy || [])[i]));
  const step = Math.min(...each.map(x => x.step)), worst = each.reduce((a, b) => (b.step < a.step || (b.step === a.step && b.next.length > a.next.length) ? b : a));
  return { each, step, worst, filled: Math.min(...each.map(x => x.filled)) };
}

/** An adult's list with one thing ticked or unticked. */
export const toggle = (ticks, id) => { const mine = (Array.isArray(ticks) ? ticks : []).filter(x => ITEMS.some(i => i.id === x)); return !ITEMS.some(i => i.id === id) ? mine : mine.includes(id) ? mine.filter(x => x !== id) : mine.concat(id); };
