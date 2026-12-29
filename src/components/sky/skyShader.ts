import { SKY_STOPS } from './skyPalette';

export const SKY_VERTEX = `
attribute vec2 a_pos;
void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }
`;

const vec = (c: readonly number[]) => `vec3(${c.map((n) => n.toFixed(4)).join(',')})`;

/** Turns the colour stops into a small GLSL function, so the colours are written down only once. */
function ramp(name: string, layer: 'zenith' | 'mid' | 'horizon' | 'ground'): string {
  const lines = SKY_STOPS.slice(1).map((stop, i) => {
    const prev = SKY_STOPS[i];
    return `  c = mix(c, ${vec(stop[layer])}, clamp((l - ${prev.at.toFixed(3)}) / ${(stop.at - prev.at).toFixed(3)}, 0.0, 1.0));`;
  });
  return `vec3 ${name}(float l) {\n  vec3 c = ${vec(SKY_STOPS[0][layer])};\n${lines.join('\n')}\n  return c;\n}`;
}

export const SKY_FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform vec2 u_res;
uniform float u_px;
uniform float u_time;
uniform float u_light;
uniform float u_hz;
uniform vec2 u_shift;
uniform vec2 u_moon;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 345.45));
  p += dot(p, p + 34.345);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float ridge(float x, float seed, float freq) {
  float v = noise(vec2(x * freq + seed, seed)) * 0.6;
  v += noise(vec2(x * freq * 2.3 + seed * 1.7, seed + 4.0)) * 0.28;
  v += noise(vec2(x * freq * 5.1 + seed * 2.9, seed + 9.0)) * 0.12;
  return v;
}

${ramp('zenithAt', 'zenith')}
${ramp('midAt', 'mid')}
${ramp('horizonAt', 'horizon')}
${ramp('groundAt', 'ground')}

void main() {
  vec2 uv = gl_FragCoord.xy / u_res;
  float asp = u_res.x / u_res.y;
  float k = min(asp, 1.6);
  vec2 p = vec2((uv.x - 0.5) * asp, uv.y);
  float l = u_light;
  float h = clamp((uv.y - u_hz) / (1.0 - u_hz), 0.0, 1.0);

  vec3 hor = horizonAt(l);
  vec3 col = mix(hor, midAt(l), smoothstep(0.0, 0.38, h));
  col = mix(col, zenithAt(l), smoothstep(0.22, 0.95, h));

  // Sun: a glow under the horizon first, then the disc
  float rise = smoothstep(0.46, 1.0, l);
  vec2 sun = vec2(0.17 * k + u_shift.x * 0.01, u_hz + mix(-0.07, 0.25, rise));
  float d = length(p - sun);
  float glow = smoothstep(0.08, 0.6, l);
  col += vec3(1.0, 0.55, 0.32) * exp(-d * mix(4.4, 3.0, rise)) * glow * mix(0.42, 0.16, rise);
  col += vec3(1.0, 0.8, 0.55) * exp(-d * 11.0) * smoothstep(0.42, 0.75, l) * mix(0.55, 0.2, rise);
  float disc = smoothstep(0.062, 0.055, d) * smoothstep(0.42, 0.56, l);
  col = mix(col, mix(vec3(1.0, 0.72, 0.45), vec3(1.0, 0.98, 0.9), rise), disc);

  // Stars fade out as the light comes
  float night = 1.0 - smoothstep(0.06, 0.56, l);
  if (night > 0.0 && uv.y > u_hz) {
    vec2 g = gl_FragCoord.xy / (u_px * 30.0) + u_shift * 0.03;
    vec2 id = floor(g);
    float r = hash(id);
    if (r > 0.42) {
      vec2 c = vec2(hash(id + 7.1), hash(id + 3.7)) * 0.8 + 0.1;
      float size = mix(0.018, 0.052, pow(hash(id + 1.3), 5.0));
      float tw = 0.72 + 0.28 * sin(u_time * (0.5 + r * 1.6) + r * 40.0);
      float star = smoothstep(size, size * 0.15, length(fract(g) - c));
      col += mix(vec3(0.78, 0.86, 1.0), vec3(1.0, 0.88, 0.74), hash(id + 5.5)) * star * tw * night * smoothstep(0.02, 0.35, h) * (0.45 + r * 0.55);
    }
    // Faint band of the milky way
    float band = exp(-pow((p.y - u_hz - 0.32 - p.x * 0.55) * 4.6, 2.0));
    col += vec3(0.16, 0.18, 0.32) * band * noise(p * 5.0 + 3.0) * night * 0.42;
  }

  // Moon, sinking as morning comes
  vec2 moon = vec2((u_moon.x - 0.5) * asp + u_shift.x * 0.008, u_moon.y - l * 0.75);
  float moonOn = 1.0 - smoothstep(0.26, 0.5, l);
  float md = length(p - moon);
  float lune = smoothstep(0.032, 0.029, md) * smoothstep(0.026, 0.03, length(p - moon - vec2(0.016, 0.009)));
  col += vec3(0.4, 0.5, 0.8) * exp(-md * 9.0) * moonOn * 0.24;
  col = mix(col, vec3(0.96, 0.95, 0.88), lune * moonOn);

  // Thin clouds, lit from below
  vec2 q = vec2(p.x * 1.5 + u_time * 0.006 + u_shift.x * 0.02, (uv.y - u_hz) * 7.5);
  float cl = noise(q) * 0.55 + noise(q * vec2(2.3, 2.1) + 4.0) * 0.3 + noise(q * vec2(5.0, 3.6) - 2.0) * 0.15;
  cl = smoothstep(0.52, 0.86, cl) * smoothstep(0.02, 0.16, h) * smoothstep(0.95, 0.3, h);
  vec3 lit = mix(midAt(l) * 1.25, mix(hor, vec3(1.0), smoothstep(0.7, 1.0, l) * 0.75), smoothstep(0.1, 0.5, l));
  col = mix(col, lit, cl * mix(0.22, 0.5, smoothstep(0.1, 0.7, l)));

  // Four ridges, each closer and darker than the last
  vec3 ground = groundAt(l);
  for (int i = 0; i < 4; i++) {
    float f = float(i);
    float x = p.x + u_shift.x * (0.004 + f * 0.008);
    float top = u_hz + (0.115 - f * 0.052) * k * 0.9 + (ridge(x, 3.0 + f * 7.3, 2.6 - f * 0.45) - 0.5) * (0.17 - f * 0.034) + u_shift.y * f * 0.004;
    if (f > 2.5) top = u_hz - 0.035 + sin(x * 2.1 + 0.9) * 0.012 + (noise(vec2(x * 26.0, 2.0)) - 0.5) * 0.004;
    float edge = 1.4 / u_res.y;
    float m = smoothstep(top + edge, top - edge, uv.y);
    vec3 c = mix(mix(hor, midAt(l), 0.35), ground, 0.34 + f * 0.22);
    // Mist pools at the foot of each ridge
    c = mix(c, hor, exp(-max(0.0, uv.y - (u_hz - 0.045)) * 30.0) * (0.34 - f * 0.1) * step(f, 2.5));
    c += vec3(1.0, 0.6, 0.35) * smoothstep(0.03, 0.0, top - uv.y) * smoothstep(0.35, 0.7, l) * (1.0 - smoothstep(0.85, 1.0, l)) * exp(-abs(p.x - sun.x) * 3.2) * 0.3;
    if (f > 2.5) c = mix(ground * 1.32, ground * 0.72, smoothstep(top, 0.0, uv.y));
    col = mix(col, c, m);
  }

  // Dither, so the long gradients do not band
  col += (hash(gl_FragCoord.xy + 0.37) - 0.5) * 0.012;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;
