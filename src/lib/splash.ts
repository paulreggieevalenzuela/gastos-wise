/**
 * iOS launch screens for the home-screen app (public/splash, light + dark).
 * Without these, an installed PWA shows a blank black/white screen until the
 * first page arrives. iOS picks the image whose media query matches the
 * device exactly, so each current iPhone size is listed.
 * They use the default green; a custom accent applies once the app loads.
 */
const IPHONES: [cssWidth: number, cssHeight: number, pixelRatio: number][] = [
  [440, 956, 3],
  [430, 932, 3],
  [428, 926, 3],
  [420, 912, 3],
  [414, 896, 3],
  [414, 896, 2],
  [414, 736, 3],
  [402, 874, 3],
  [393, 852, 3],
  [390, 844, 3],
  [375, 812, 3],
  [375, 667, 2],
];

export const appleStartupImages = IPHONES.flatMap(([w, h, r]) =>
  (["light", "dark"] as const).map((scheme) => ({
    url: `/splash/iphone-${w * r}x${h * r}-${scheme}.png`,
    media: `screen and (device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${r}) and (orientation: portrait) and (prefers-color-scheme: ${scheme})`,
  })),
);
