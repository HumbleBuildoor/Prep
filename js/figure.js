// The figure of the loadout: a real body, from the MakeHuman model (js/body.js holds its picture, outline and zones; see
// tools/figure). Nothing is drawn on the body. A piece that is carried lights the zone it sits on: the body is pictured in pale
// cloth, and what carries nothing is darkened. Pure functions that return markup, so they can be tested in Node.
import { BODY } from './body.js';

/** The zones of the body a piece can sit on, in the order they are painted: a strap lies over the torso, a hand over a sleeve. */
export const ZONES = ['torso', 'back', 'neck', 'face', 'eyes', 'head', 'feet', 'wrist', 'hands'];
/** The top of the head and the soles, in the figure's own coordinates. x 0 is its centre line. */
export const TOP = 12, SOLE = 410;

/** The build a person is drawn with: male, female, or neutral while their sex is not said. */
export const buildOf = sex => (sex === 'm' || sex === 'f' ? sex : 'n');

/**
 * The figure's markup, for inside an svg, in its own coordinates.
 *   build   'm', 'f' or 'n'
 *   lit     { zone: state }: the zones that carry a piece, each with a word for its state. The word becomes a class of the
 *           zone's edge (s-full, s-part), so the page colours it. A zone left out, or with no word, carries nothing.
 *   sel     the zone to mark as the one being looked at, if any
 *   id      a name for this figure, unique on the page: its mask is named after it
 * Returns { svg, at, half }: the markup; where a leader line meets each zone, [x, y]; and half the figure's width.
 */
export function figure(o = {}) {
  const build = BODY[o.build] ? o.build : 'n', B = BODY[build], lit = o.lit || {}, id = 'fg-' + String(o.id || build).replace(/[^\w-]/g, '');
  const [x, y, w, h] = B.img, box = `x="${x}" y="${y}" width="${w}" height="${h}"`;
  const on = ZONES.filter(z => lit[z] && B.zones[z]);
  const svg = `<mask id="${id}" maskUnits="userSpaceOnUse" ${box}><path d="${B.sil}" fill="#fff"/>${on.map(z => `<path d="${B.zones[z]}" fill="#000"/>`).join('')}</mask>
    <image href="${B.src}" ${box}/>
    <rect class="fg-dim" ${box} mask="url(#${id})"/>
    ${on.map(z => `<path class="fg-zone ${String(lit[z]).replace(/[^\w -]/g, '')}${o.sel === z ? ' sel' : ''}" data-zone="${z}" d="${B.zones[z]}"/>`).join('')}
    ${o.sel && !on.includes(o.sel) && B.zones[o.sel] ? `<path class="fg-zone s-empty sel" data-zone="${o.sel}" d="${B.zones[o.sel]}"/>` : ''}
    <path class="fg-out" d="${B.sil}"/>`;
  return { svg, at: B.at, half: B.half };
}
