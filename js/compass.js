// The compass: which way the top of the phone points, from what the phone's own sensors tell the browser. Pure sums only.
// A phone's compass can be 10 to 20 degrees out indoors or near metal: it is a guide, to be checked against a landmark.

export const norm = d => ((d % 360) + 360) % 360;
/**
 * The heading in degrees clockwise from north, or null when the event carries none. e: a device orientation event.
 * An iPhone gives webkitCompassHeading. Others give alpha, counted the other way, and only an absolute reading is a compass.
 * angle: how far the screen is turned from the phone's own top (screen.orientation.angle).
 */
export function headingOf(e, angle = 0) {
  const ev = e || {};
  let h = null;
  if (typeof ev.webkitCompassHeading === 'number' && ev.webkitCompassHeading >= 0) h = ev.webkitCompassHeading;
  else if (ev.absolute === true && typeof ev.alpha === 'number') h = 360 - ev.alpha;
  return h === null || !Number.isFinite(h) ? null : norm(h + (Number(angle) || 0));
}
/** A reading eased toward the new one by the short way round, so the needle does not jump or spin through 360. */
export function smooth(prev, next, k = 0.25) {
  if (prev === null || prev === undefined) return norm(next);
  const d = ((next - prev + 540) % 360) - 180;
  return norm(prev + d * k);
}
export const cardinal = d => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(norm(d) / 45) % 8];
