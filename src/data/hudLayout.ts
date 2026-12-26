/** Where the combat HUD may be, so it never covers the hero in the middle of the screen. */

/** Banners live in this strip at the top of the viewport, whichever is smaller. */
export const HUD_TOP_STRIP = { maxPx: 168, maxViewportRatio: 0.24 } as const;

/** Chips of the build row before the rest becomes a `+N`. */
export const BUILD_CHIPS_MAX = { desktop: 4, mobile: 2 } as const;

export function topStripPx(viewportHeight: number): number {
  return Math.min(HUD_TOP_STRIP.maxPx, viewportHeight * HUD_TOP_STRIP.maxViewportRatio);
}

/** Top of a banner of `height` px that would like to be at `preferredY`: it moves up until it fits in the strip. */
export function fitInTopStrip(preferredY: number, height: number, viewportHeight: number): number {
  return Math.max(0, Math.min(preferredY, topStripPx(viewportHeight) - height));
}
