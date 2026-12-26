/** Color del cielo en función de la dirección. Lo comparten la cúpula y el reflejo del océano. */
export const SKY_GLSL = /* glsl */ `
uniform float uNight;
uniform vec3 uSunDir;
vec3 skyColor(vec3 d) {
  float h = clamp(d.y, 0.0, 1.0);
  float s = dot(normalize(d.xz + 1e-5), normalize(uSunDir.xz)) * 0.5 + 0.5;
  float s2 = s * s;
  // Atardecer
  vec3 hor = mix(vec3(0.72, 0.36, 0.42), vec3(1.55, 0.62, 0.20), s2 * s);
  vec3 low = mix(vec3(0.60, 0.30, 0.46), vec3(1.02, 0.40, 0.27), s2);
  vec3 mid = mix(vec3(0.27, 0.22, 0.47), vec3(0.50, 0.27, 0.45), s);
  vec3 zen = vec3(0.075, 0.115, 0.33);
  vec3 day = mix(hor, low, smoothstep(0.0, 0.13, h));
  day = mix(day, mid, smoothstep(0.09, 0.34, h));
  day = mix(day, zen, smoothstep(0.26, 0.85, h));
  // Hora azul
  vec3 blue = mix(mix(vec3(0.36, 0.16, 0.27), vec3(0.62, 0.23, 0.20), s2), vec3(0.09, 0.075, 0.24), smoothstep(0.0, 0.22, h));
  blue = mix(blue, vec3(0.018, 0.028, 0.11), smoothstep(0.15, 0.7, h));
  // Noche
  vec3 nig = mix(vec3(0.050, 0.040, 0.105), vec3(0.013, 0.017, 0.058), smoothstep(0.0, 0.25, h));
  nig = mix(nig, vec3(0.005, 0.008, 0.030), smoothstep(0.2, 0.9, h));
  vec3 c = mix(day, blue, smoothstep(0.0, 0.5, uNight));
  return mix(c, nig, smoothstep(0.42, 1.0, uNight));
}
`;

export const NOISE_GLSL = /* glsl */ `
float hash21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash21(i), hash21(i+vec2(1,0)), f.x), mix(hash21(i+vec2(0,1)), hash21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for(int i=0;i<4;i++){ s += a*vnoise(p); p = p*2.03+vec2(17.1,9.2); a *= 0.5; } return s; }
`;
