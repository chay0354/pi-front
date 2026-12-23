/** Top of the property-size slider; it reads "500+" and means no upper limit. */
export const AREA_FILTER_CAP = 500;

/** Slider ends mean "no limit", so an untouched slider hides nothing. */
export function areaBoundsToFilter(min, max) {
  const lo = Math.min(min, max);
  const hi = Math.max(min, max);
  return {
    area: lo > 0 ? lo : null,
    areaMax: hi < AREA_FILTER_CAP ? hi : null,
  };
}

/** `areas`: every size the listing offers. Unknown size passes only when no limit is set. */
export function areasMatchFilter(areas, min, max) {
  if (min == null && max == null) return true;
  return areas.some(
    a =>
      a > 0 &&
      (min == null || a >= Number(min)) &&
      (max == null || a <= Number(max)),
  );
}
