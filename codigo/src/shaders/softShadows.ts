import * as THREE from 'three';

/**
 * SOMBRAS DIRECCIONALES SUAVES
 * Reemplaza el filtro de sombras de Three por uno con penumbra variable: nítida donde el objeto toca
 * la arena y más difusa mientras más lejos está lo que la proyecta, como con el sol bajo.
 *
 * - La distancia al objeto se estima con la misma comparación por hardware, probando varias profundidades.
 * - El sesgo sigue la pendiente del suelo respecto de la luz: evita el «shadow acne» sin despegar la
 *   sombra de los pies («peter-panning»).
 * - El borde del área cubierta se desvanece, así ninguna sombra aparece cortada.
 */
export const SHADOW_BOX = 30, SHADOW_NEAR = 1, SHADOW_FAR = 95;

const FILTER = /* glsl */ `
  float getShadow( sampler2DShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
    vec3 sc = shadowCoord.xyz / shadowCoord.w;
    // pendiente del receptor: cuánto cambia la profundidad al movernos en el mapa
    vec3 dx = dFdx( sc ), dy = dFdy( sc );
    float det = dx.x * dy.y - dx.y * dy.x;
    vec2 slope = abs( det ) > 1e-12 ? vec2( dy.y * dx.z - dx.y * dy.z, dx.x * dy.z - dy.x * dx.z ) / det : vec2( 0.0 );
    slope = clamp( slope, vec2( -1.6 ), vec2( 1.6 ) );
    vec2 texel = 1.0 / shadowMapSize;
    sc.z += shadowBias - dot( abs( slope ), texel ) * 0.9;
    vec2 e = min( sc.xy, 1.0 - sc.xy );
    float border = smoothstep( 0.0, 0.07, min( e.x, e.y ) );
    if ( border <= 0.0 || sc.z > 1.0 ) return 1.0;

    bool fine = shadowMapSize.x > 1500.0;
    float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2, unit = 1.0 / ${SHADOW_BOX.toFixed(1)}, deep = 1.0 / ${(SHADOW_FAR - SHADOW_NEAR).toFixed(1)};

    // 1) ¿qué tan lejos está lo que tapa la luz?
    int ns = fine ? 4 : 3; float any = 0.0, near1 = 0.0, near2 = 0.0, near3 = 0.0; float search = 0.17 * shadowRadius * unit;
    for ( int i = 0; i < ns; i ++ ) {
      vec2 o = vogelDiskSample( i, ns, phi ) * search; float z = sc.z + clamp( dot( slope, o ), -0.02, 0.02 );
      any += texture( shadowMap, vec3( sc.xy + o, z ) );
    }
    float n = float( ns ), occ = n - any;
    if ( occ < 0.001 ) return 1.0;                       // a pleno sol: casi toda la pantalla termina aquí
    for ( int i = 0; i < ns; i ++ ) {
      vec2 o = vogelDiskSample( i, ns, phi ) * search; float z = sc.z + clamp( dot( slope, o ), -0.02, 0.02 );
      near1 += texture( shadowMap, vec3( sc.xy + o, z - 0.6 * deep ) );
      near2 += texture( shadowMap, vec3( sc.xy + o, z - 2.2 * deep ) );
      near3 += texture( shadowMap, vec3( sc.xy + o, z - 7.0 * deep ) );
    }
    float dist = 0.25 + ( 0.9 * ( n - near1 ) + 2.6 * ( n - near2 ) + 6.0 * ( n - near3 ) ) / occ;

    // 2) penumbra proporcional a esa distancia
    float r = max( clamp( dist * 0.024, 0.012, 0.17 ) * shadowRadius * unit, texel.x * 1.1 );
    int nf = fine ? 12 : 7; float lit = 0.0;
    for ( int i = 0; i < nf; i ++ ) {
      vec2 o = vogelDiskSample( i, nf, phi + 1.7 ) * r;
      lit += texture( shadowMap, vec3( sc.xy + o, sc.z + clamp( dot( slope, o ), -0.02, 0.02 ) ) );
    }
    lit /= float( nf );
    return mix( 1.0, lit, shadowIntensity * border );
  }
`;

let done = false;
/** Se llama una vez, antes de compilar cualquier material. */
export function installSoftShadows() {
  if (done) return; done = true;
  const src = THREE.ShaderChunk.shadowmap_pars_fragment, a = src.indexOf('float getShadow( sampler2DShadow shadowMap'); if (a < 0) return;
  // recorre llaves hasta cerrar la función original
  let i = src.indexOf('{', a), depth = 0; do { if (src[i] === '{') depth++; else if (src[i] === '}') depth--; i++; } while (depth > 0 && i < src.length);
  (THREE.ShaderChunk as Record<string, string>).shadowmap_pars_fragment = src.slice(0, a) + FILTER + src.slice(i);
}
