// The last pass over the finished picture: a lens's darker corners, a fine
// grain that keeps the dark gradients from banding, and the fade to black
// the camera's passage through the display ends on.

export const FinishShader = {
  name: 'FinishShader',
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uFade: { value: 1 },
    uAspect: { value: 1 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uFade;
    uniform float uAspect;
    varying vec2 vUv;

    float hash( vec2 p ) {
      vec3 q = fract( vec3( p.xyx ) * 0.1031 );
      q += dot( q, q.yzx + 33.33 );
      return fract( ( q.x + q.y ) * q.z );
    }

    void main() {
      vec3 color = texture2D( tDiffuse, vUv ).rgb;
      vec2 fromCentre = ( vUv - 0.5 ) * vec2( uAspect, 1.0 );
      color *= mix( 1.0, 0.72, smoothstep( 0.3, 1.0, length( fromCentre ) ) );
      float grain = hash( gl_FragCoord.xy + fract( uTime ) * 311.7 ) + hash( gl_FragCoord.yx + fract( uTime * 1.3 ) * 173.1 ) - 1.0;
      color += grain * 0.014;
      gl_FragColor = vec4( color * uFade, 1.0 );
    }
  `,
}
