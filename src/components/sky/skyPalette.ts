/** One source for the sky colours. The shader, the plain CSS fallback, the road strip and the share card all read it. */

export type Rgb = [number, number, number];

export interface SkyStop {
  at: number;
  zenith: Rgb;
  mid: Rgb;
  horizon: Rgb;
  /** Colour of the nearest hill */
  ground: Rgb;
}

export const SKY_STOPS: SkyStop[] = [
  { at: 0, zenith: [0.027, 0.043, 0.11], mid: [0.055, 0.078, 0.19], horizon: [0.13, 0.145, 0.3], ground: [0.02, 0.031, 0.075] },
  { at: 0.25, zenith: [0.047, 0.07, 0.185], mid: [0.14, 0.135, 0.32], horizon: [0.44, 0.27, 0.42], ground: [0.036, 0.043, 0.105] },
  { at: 0.5, zenith: [0.1, 0.14, 0.33], mid: [0.36, 0.26, 0.47], horizon: [0.95, 0.52, 0.4], ground: [0.066, 0.063, 0.15] },
  { at: 0.75, zenith: [0.17, 0.3, 0.55], mid: [0.47, 0.45, 0.63], horizon: [1, 0.74, 0.47], ground: [0.08, 0.145, 0.2] },
  { at: 1, zenith: [0.4, 0.67, 0.9], mid: [0.68, 0.84, 0.94], horizon: [1, 0.93, 0.78], ground: [0.13, 0.34, 0.32] },
];

type Layer = 'zenith' | 'mid' | 'horizon' | 'ground';

export function skyColor(light: number, layer: Layer): Rgb {
  const l = Math.min(1, Math.max(0, light));
  let i = 0;
  while (i < SKY_STOPS.length - 2 && l > SKY_STOPS[i + 1].at) i += 1;
  const a = SKY_STOPS[i];
  const b = SKY_STOPS[i + 1];
  const t = (l - a.at) / (b.at - a.at);
  return [0, 1, 2].map((k) => a[layer][k] + (b[layer][k] - a[layer][k]) * t) as Rgb;
}

export const toCss = ([r, g, b]: Rgb): string =>
  `rgb(${Math.round(r * 255)} ${Math.round(g * 255)} ${Math.round(b * 255)})`;

/** Same sky without a shader: used before WebGL is ready and on devices without it. */
export function skyGradient(light: number, horizon = 0.36): string {
  const h = Math.round((1 - horizon) * 100);
  return `linear-gradient(to bottom, ${toCss(skyColor(light, 'zenith'))} 0%, ${toCss(skyColor(light, 'mid'))} ${Math.round(h * 0.62)}%, ${toCss(skyColor(light, 'horizon'))} ${h}%, ${toCss(skyColor(light, 'ground'))} ${h + 5}%, ${toCss(skyColor(light, 'ground'))} 100%)`;
}

/** From this point on the sky is bright enough for dark text. */
export const DARK_TEXT_FROM = 0.86;
