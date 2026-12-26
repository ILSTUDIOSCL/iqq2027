/**
 * CÁUSTICAS
 * No es una textura animada: es la refracción de la luz a través de las mismas ondas pequeñas.
 * Cada rayo que cruza la superficie llega al fondo desplazado por la pendiente del agua; donde muchos
 * rayos se juntan, brilla. Esa concentración es 1 / |det J| del desplazamiento, con J calculada de forma
 * exacta a partir de ondas de frecuencias que no comparten múltiplos, así que el dibujo no se repite.
 */
export const CAUSTICS_GLSL = /* glsl */ `
vec3 caustics(vec2 p, float depth, float t) {
  p += (vec2(vnoise(p * 0.31 + t * 0.05), vnoise(p * 0.31 + 19.7 - t * 0.04)) - 0.5) * 2.4; // deforma la trama
  float hxx = 0.0, hyy = 0.0, hxy = 0.0, k = 1.35, a = 0.6;
  for (int i = 0; i < CAUSTICAS_ONDAS; i++) {
    vec2 d = vec2(cos(a), sin(a)); float s = sin(dot(d, p) * k + t * sqrt(k) * 1.25 + a * 5.0);
    hxx += d.x * d.x * s; hyy += d.y * d.y * s; hxy += d.x * d.y * s;
    a += 2.39996; k *= 1.243;
  }
  float f = 0.17 + 0.20 * clamp(depth * 1.6, 0.0, 1.0); // a más fondo, más se cruzan los rayos
  vec3 g = f * vec3(0.95, 1.0, 1.05);                      // leve dispersión de color
  vec3 det = (1.0 + g * hxx) * (1.0 + g * hyy) - g * g * hxy * hxy;
  vec3 c = 1.0 / (abs(det) + 0.16) - 0.86;
  return clamp(c, -0.25, 3.4);
}
`;
