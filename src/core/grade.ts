/**
 * The look of the finished picture. Every material in the game writes light in
 * linear units; this is the one curve that turns it into what is shown.
 *
 * It is a film curve: shadows a little deeper, the brightest light rolled off
 * instead of clipped to flat white, and colour a little richer than the light
 * alone gives. It costs nothing extra, since it is part of each material and
 * not a second pass over the screen.
 */
import { CustomToneMapping, ShaderChunk, type WebGLRenderer } from 'three';

const CURVE = /* glsl */ `vec3 CustomToneMapping( vec3 color ) {
  vec3 x = max( color * toneMappingExposure, 0.0 );
  vec3 f = ( x * ( 2.51 * x + 0.03 ) ) / ( x * ( 2.43 * x + 0.59 ) + 0.14 );
  float l = dot( f, vec3( 0.2126, 0.7152, 0.0722 ) );
  f = mix( vec3( l ), f, GRADE_SATURATION );
  return clamp( f, 0.0, 1.0 );
}`;

let installed = false;

/** Call once, before anything is drawn. */
export function installGrade(renderer: WebGLRenderer, exposure = 0.86, saturation = 1.1): void {
  if (!installed) {
    const plain = 'vec3 CustomToneMapping( vec3 color ) { return color; }';
    if (ShaderChunk.tonemapping_pars_fragment.includes(plain)) {
      ShaderChunk.tonemapping_pars_fragment = ShaderChunk.tonemapping_pars_fragment.replace(
        plain,
        CURVE.replace('GRADE_SATURATION', saturation.toFixed(3)),
      );
      installed = true;
    }
  }
  if (installed) {
    renderer.toneMapping = CustomToneMapping;
    renderer.toneMappingExposure = exposure;
  }
}
