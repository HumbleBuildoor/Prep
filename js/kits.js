// The full kit of a pillar, as data. A list is not a plan: each thing here says why it earns its place, how many, where the app
// can see it, and who must not use it. A page shows the next thing, never the whole list.
//
// A thing: { id, part (the part of the pillar it belongs to), tier (the rung of that part's ladder that asks for it; 0 = an
//   option, never asked for), name, miss (how its lack reads in a few words), why, n (how many, where that is worth saying),
//   g: [capability, kind] (a piece of gear the app can see) or s: [area, type] (a supply it can see); with neither, only the
//   household can say it has it, who (who must not use it, or should ask first), spot (how to tell a real one from a copy), skip (the household may say "not for us",
//   which holds the rung as well as having it: nobody is asked to keep a medicine they cannot take) }.
// What the app is told about a household's kit: a map of id to 'log' (it is logged), 'said' (the household says it has it),
// 'skip' (it says the thing is not for it) or '' (neither).
// The app names the job and the kind of medicine. The dose is always the one on the pack.

export const KITS = [
  // ---- first aid: what a complete kit holds, beyond the kit bought as one piece ----
  { id: 'plasters', part: 'aid', tier: 4, name: 'Plasters and gauze pads', miss: 'plasters and gauze pads', why: 'Most injuries are small cuts. A covered cut stays clean.', n: 'About 25 plasters and 10 pads for four people.' },
  { id: 'bandage', part: 'aid', tier: 4, name: 'Bandage rolls, tape, two triangular bandages', miss: 'bandage rolls, tape and triangular bandages', why: 'Hold a dressing, support a sprain, make a sling.' },
  { id: 'dressing', part: 'aid', tier: 4, name: 'Waterproof dressings', miss: 'waterproof dressings', why: 'A wound must stay covered where there is floodwater.', s: ['medical', 'dressing'] },
  { id: 'antiseptic', part: 'aid', tier: 4, name: 'Antiseptic', miss: 'antiseptic', why: 'Cleans the skin around a wound.', s: ['medical', 'antiseptic'] },
  { id: 'rinse', part: 'aid', tier: 4, name: 'Saline or clean water, and a syringe', miss: 'saline and a syringe to rinse a wound', why: 'Washing a wound out is the treatment. The syringe gives the flow.' },
  { id: 'strips', part: 'aid', tier: 4, name: 'Wound closure strips', miss: 'wound closure strips', why: 'Close a clean, straight cut when no clinic is open. Not for a dirty or deep wound.' },
  { id: 'burn', part: 'aid', tier: 4, name: 'Burn gel dressings', miss: 'burn gel dressings', why: 'A power cut brings burns from stoves and flames, and cooling a burn takes running water you may not have.' },
  { id: 'sprain', part: 'aid', tier: 4, name: 'Elastic bandage and a cold pack', miss: 'an elastic bandage and a cold pack', why: 'Sprains and strains.' },
  { id: 'eye', part: 'aid', tier: 4, name: 'Eye wash and eye pads', miss: 'eye wash and eye pads', why: 'Dust, debris and splashes.', s: ['medical', 'eyewash'] },
  { id: 'aidtools', part: 'aid', tier: 4, name: 'Scissors, tweezers, safety pins', miss: 'scissors, tweezers and safety pins', why: 'Cut a dressing to size, lift out a splinter, pin a sling.' },
  { id: 'gloves', part: 'aid', tier: 4, name: 'Disposable gloves', miss: 'disposable gloves', why: 'Protect the one who helps.', n: 'Four pairs. They perish in heat: check them each year.', g: ['aid', 'gloves'] },
  { id: 'guide', part: 'aid', tier: 4, name: 'A first-aid guide on paper', miss: 'a first-aid guide on paper', why: 'The phone may be flat.' },
  { id: 'splint', part: 'aid', tier: 0, name: 'A splint you can shape', miss: 'a splint', why: 'Holds a broken limb still for the journey.', g: ['aid', 'splint'] },
  { id: 'shield', part: 'aid', tier: 0, name: 'A face shield for rescue breaths', miss: 'a face shield', why: 'A barrier between you and the person you are breathing for.' },

  // ---- bleeding ----
  { id: 'tq', part: 'bleed', tier: 2, name: 'Tourniquet with a windlass', miss: 'a tourniquet at home', spot: 'Real or fake: copies are common, and their rod bends or snaps. Buy one on the CoTCCC list, from its maker or a seller the maker names. A real one has a stiff rod with the maker’s mark moulded in.', why: 'For bleeding from an arm or a leg that hard pressure does not stop. A made one is probably better than one improvised.', n: 'One where each adult is: each grab bag, the home kit, each vehicle. Keep another for practice.', g: ['aid', 'tourniquet'] },
  { id: 'gauze', part: 'bleed', tier: 3, name: 'Packing gauze', miss: 'packing gauze', why: 'For a wound where a tourniquet cannot go. Gauze that helps blood clot is better; plain gauze works.', n: 'Two in a kit.', g: ['aid', 'gauze'] },
  { id: 'pressure', part: 'bleed', tier: 3, name: 'Pressure bandage', miss: 'a pressure bandage', why: 'Keeps the pressure on while your hands do the next thing.', n: 'One or two in a kit.', g: ['aid', 'pressure'] },
  { id: 'shears', part: 'bleed', tier: 4, name: 'Trauma shears', miss: 'trauma shears', why: 'Reach the wound through clothes.', g: ['aid', 'shears'] },
  { id: 'marker', part: 'bleed', tier: 4, name: 'A marker pen', miss: 'a marker pen with the kit', why: 'Write the time the tourniquet went on.' },
  { id: 'seal', part: 'bleed', tier: 0, name: 'Vented chest seals', miss: 'vented chest seals', why: 'For an open chest wound. Leaving the wound open to the air is also reasonable. If a seal is on and breathing gets worse, lift it.', n: 'A pair.', g: ['aid', 'chestseal'] },
  { id: 'warm', part: 'bleed', tier: 0, name: 'Emergency blanket with the kit', miss: 'an emergency blanket', why: 'Blood loss chills a person, even in heat.', g: ['shelter', 'foil'] },

  // ---- the home pharmacy, by job ----
  { id: 'fever', part: 'pharm', tier: 2, name: 'Fever medicine: paracetamol', miss: 'fever medicine', why: 'The first choice for fever and pain. Where dengue occurs it is the only one to use for a fever.', s: ['medical', 'fever'] },
  { id: 'ors', part: 'pharm', tier: 2, name: 'Rehydration salts', miss: 'rehydration salts', why: 'Losing water is the danger in diarrhoea. The salts are the treatment.', s: ['medical', 'ors'] },
  { id: 'antihist', part: 'pharm', tier: 4, name: 'Allergy tablets', miss: 'allergy tablets', why: 'Bites, hives, hay fever.', s: ['medical', 'antihist'] },
  { id: 'pain', part: 'pharm', tier: 4, name: 'Ibuprofen', miss: 'ibuprofen, or say it is not for you', why: 'Pain with swelling: a sprain, a toothache, period pain.', s: ['medical', 'pain'], skip: true,
    who: 'Not for a fever where dengue occurs. It may not suit someone with a stomach ulcer, asthma, a heart, kidney or liver condition, on blood thinners, or pregnant. Ask a pharmacist.' },
  { id: 'stopper', part: 'pharm', tier: 4, name: 'Loperamide', miss: 'loperamide, or say it is not for you', why: 'Comfort for an adult with diarrhoea who must travel. Rehydration salts come first.', s: ['medical', 'stopper'], skip: true,
    who: 'Not under 12. Not with blood in the stool and a fever. Not past 48 hours without a doctor.' },
  { id: 'antacid', part: 'pharm', tier: 4, name: 'Antacid', miss: 'an antacid', why: 'Stored food changes what you eat.', s: ['medical', 'antacid'] },
  { id: 'itch', part: 'pharm', tier: 4, name: 'Cream for itch and rash', miss: 'a cream for itch and rash', why: 'Bites, heat rash, a sting.', s: ['medical', 'cream'] },
  { id: 'fungus', part: 'pharm', tier: 5, name: 'Antifungal cream', miss: 'antifungal cream', why: 'Skin stays damp in heat and after a flood. Skin infection was common at flood relief centres.' },
  { id: 'eyedrops', part: 'pharm', tier: 5, name: 'Eye drops that wet the eye', miss: 'eye drops', why: 'Haze and dust.' },
  { id: 'tooth', part: 'pharm', tier: 5, name: 'A tooth kit', miss: 'a tooth kit', why: 'A temporary filling, floss and a numbing gel, for the weeks with no dentist.' },

  // ---- illness ----
  { id: 'thermo', part: 'ill', tier: 2, name: 'Thermometer', miss: 'a thermometer', why: 'A fever is where decisions start.', g: ['aid', 'thermometer'] },
  { id: 'masks', part: 'ill', tier: 2, name: 'Masks', miss: 'masks', why: 'A chest infection goes round a shared room. A plain mask for the one who is ill, an N95 for the one who cares for them.', g: ['aid', 'masks'] },
  { id: 'repellent', part: 'ill', tier: 3, name: 'Mosquito repellent', miss: 'mosquito repellent', why: 'Stopping the bite is how dengue is prevented.', s: ['medical', 'repellent'],
    who: 'No lemon eucalyptus oil on a child under 3. Sunscreen first, repellent second.' },
  { id: 'bleach', part: 'ill', tier: 4, name: 'Bleach or disinfectant', miss: 'bleach or disinfectant', why: 'Clean what a sick person touches. Never mix it with another cleaner.', s: ['hygiene', 'bleach'] },
  { id: 'apart', part: 'ill', tier: 4, name: 'A cup, a towel and a bin bag set apart', miss: 'a cup, towel and bin bag set apart for someone ill', why: 'What one person is ill with stays with that person.' },

  // ---- hygiene: the toilet ----
  { id: 'usedbin', part: 'toilet', tier: 5, name: 'A bin with a lid for used bags', miss: 'a bin with a lid for used bags', why: 'Tied bags wait here, away from food and water, until they can be collected.' },
  { id: 'paper', part: 'toilet', tier: 0, name: 'Toilet paper, or a jug to wash with', miss: 'toilet paper', why: 'Whichever your household uses. Paper must stay dry.', s: ['hygiene', 'toiletpaper'] },

  // ---- hygiene: hands ----
  { id: 'tap', part: 'hands', tier: 4, name: 'Container with a tap', miss: 'a container with a tap for washing hands', why: 'Water runs over the hands, and nobody dips into the clean water.', n: 'One beside each toilet.', g: ['hygiene', 'washtap'] },
  { id: 'basin', part: 'hands', tier: 4, name: 'A basin under it', miss: 'a basin to catch the water', why: 'Catches the used water, which can then flush a toilet.' },
  { id: 'tap2', part: 'hands', tier: 5, name: 'A second wash point where food is made', miss: 'a second wash point where food is made', why: 'Hands are washed before food as well as after the toilet.' },

  // ---- hygiene: body and teeth ----
  { id: 'washkit', part: 'body', tier: 2, name: 'A basin and a cloth, or body wipes', miss: 'a basin and a cloth, or body wipes', why: 'A daily wash with a litre or two keeps skin sound in heat.', s: ['hygiene', 'wipes'] },
  { id: 'teeth', part: 'body', tier: 2, name: 'Toothbrush and paste for each person', miss: 'a toothbrush and paste for each person', why: 'There may be no dentist for weeks.', n: 'One each, and a spare.', s: ['hygiene', 'teeth'] },
  { id: 'towel', part: 'body', tier: 3, name: 'A towel that dries fast, for each person', miss: 'a towel for each person', why: 'A towel that stays damp does not dry skin.' },
  { id: 'laundry', part: 'body', tier: 4, name: 'Laundry soap, a line and pegs', miss: 'laundry soap, a line and pegs', why: 'Clothes washed by hand when the machine has no power or water.', s: ['hygiene', 'laundry'] },
  { id: 'groom', part: 'body', tier: 4, name: 'Nail clippers, a comb, a razor', miss: 'nail clippers and a comb', why: 'Small tools for the weeks with no shop.' },
  { id: 'bagwash', part: 'body', tier: 5, name: 'Wipes, a toothbrush and dry socks in each grab bag', miss: 'wipes, a toothbrush and dry socks in each grab bag', why: 'Wet feet break down within days, and a wash lifts everyone.' },

  // ---- hygiene: waste, and cleaning up after water ----
  { id: 'bin', part: 'waste', tier: 2, name: 'A bin with a lid', miss: 'a bin with a lid', why: 'Rubbish that is not collected stays shut in.' },
  { id: 'boots', part: 'waste', tier: 5, name: 'Waterproof boots', miss: 'waterproof boots', why: 'Floodwater, and what it leaves behind, is dirty.' },
  { id: 'wgloves', part: 'waste', tier: 5, name: 'Heavy gloves', miss: 'heavy gloves', why: 'Cleaning up after water is where hands get cut.', g: ['tools', 'workgloves'] },
  { id: 'goggles', part: 'waste', tier: 5, name: 'Eye protection', miss: 'eye protection', why: 'Splashes of dirty water and of bleach.', g: ['tools', 'eyewear'] },
  { id: 'cmask', part: 'waste', tier: 5, name: 'Masks', miss: 'masks', why: 'Mould and dust when a wet home is cleared.', g: ['aid', 'masks'] },
  { id: 'cleaner', part: 'waste', tier: 5, name: 'Bleach or disinfectant', miss: 'bleach or disinfectant', why: 'Disinfects what floodwater touched. Never mix it with another cleaner.', s: ['hygiene', 'bleach'] },
  { id: 'mop', part: 'waste', tier: 5, name: 'Mop, squeegee and buckets', miss: 'a mop and buckets', why: 'A home dried within a day or two does not grow mould.' },
  { id: 'lids', part: 'waste', tier: 4, name: 'A lid or fine mesh on all stored water', miss: 'a lid on everything that holds water', why: 'Mosquitoes breed in open water. Empty, scrub or cover it once a week.' },
];

export const kitItem = id => KITS.find(k => k.id === id) || null;
/** The things of a part, in the order of the rungs that ask for them; the options last. */
export const kitOf = part => KITS.filter(k => k.part === part).sort((a, b) => (a.tier || 9) - (b.tier || 9));
/** Whether a thing is held: logged, said, or said to be not for this household. */
export const held = (c, id) => !!((c && c.kit) || {})[id];
/** The first thing a rung of a part asks for that is not held, as a few words; '' when the rung's things are all held. leave: ids not asked for here. */
export function missing(c, part, tier, leave) {
  const k = KITS.find(x => x.part === part && x.tier === tier && !(leave || []).includes(x.id) && !held(c, x.id));
  return k ? k.miss : '';
}
/** A part's kit read: [{ ...thing, state: 'log' | 'said' | 'skip' | '', need: asked for by a rung }]. */
export const readKit = (c, part) => kitOf(part).map(k => ({ ...k, state: ((c && c.kit) || {})[k.id] || '', need: k.tier > 0 }));
/** Whether the app can see a thing as logged gear or stock. */
export const loggable = k => !!(k && (k.g || k.s));
/** What the household's word is kept under: its "have it" and its "not for us". */
export const saidKey = id => 'k:' + id, skipKey = id => 'x:' + id;
/** The map the rules read, from what the app can see and what the household said. seen(thing): the app sees it logged. */
export function kitState(seen, said) {
  const s = said || {}, out = {};
  // A thing the app can see as logged gear or stock is read from the log alone. A word stands only for what cannot be logged.
  for (const k of KITS) out[k.id] = seen(k) ? 'log' : !loggable(k) && s[saidKey(k.id)] ? 'said' : k.skip && s[skipKey(k.id)] ? 'skip' : '';
  return out;
}
