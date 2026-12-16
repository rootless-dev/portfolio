import * as THREE from 'three'

// The air in the room: a faint haze that the overhead light catches on its
// way down, so the pool on the floor has a beam above it. Each pixel's view
// ray is walked through the light's cone and the light scattered towards
// the camera is added up. It ignores what stands in the beam; the haze is
// thin enough for that not to show.

export const HazeShader = {
  name: 'HazeShader',
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uProjectionInverse: { value: new THREE.Matrix4() },
    uCameraWorld: { value: new THREE.Matrix4() },
    uLightAt: { value: new THREE.Vector3() },
    uLightAim: { value: new THREE.Vector3(0, -1, 0) },
    /** Cosine of the cone's half angle. */
    uConeCos: { value: 0.9 },
    /** The light's colour times how much of it the air scatters. */
    uHaze: { value: new THREE.Color(0, 0, 0) },
    uTime: { value: 0 },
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
    uniform mat4 uProjectionInverse;
    uniform mat4 uCameraWorld;
    uniform vec3 uLightAt;
    uniform vec3 uLightAim;
    uniform float uConeCos;
    uniform vec3 uHaze;
    uniform float uTime;
    varying vec2 vUv;

    const int STEPS = 12;
    const float REACH = 16.0;

    float hash( vec2 p ) {
      vec3 q = fract( vec3( p.xyx ) * 0.1031 );
      q += dot( q, q.yzx + 33.33 );
      return fract( ( q.x + q.y ) * q.z );
    }

    // How strongly the light reaches a point: the spot's soft-edged cone,
    // thinning with the square of the distance.
    float lightAt( vec3 p ) {
      vec3 fromLight = p - uLightAt;
      float d2 = dot( fromLight, fromLight );
      float along = dot( fromLight, uLightAim ) / sqrt( d2 );
      float inCone = smoothstep( 0.0, 0.8, ( along - uConeCos ) / ( 1.0 - uConeCos ) );
      return inCone / d2;
    }

    void main() {
      vec3 color = texture2D( tDiffuse, vUv ).rgb;
      vec4 view = uProjectionInverse * vec4( vUv * 2.0 - 1.0, 1.0, 1.0 );
      vec3 rd = normalize( ( uCameraWorld * vec4( view.xyz / view.w, 0.0 ) ).xyz );
      vec3 ro = uCameraWorld[ 3 ].xyz;

      // The ray ends at the floor.
      float tEnd = rd.y < -1e-4 ? min( -ro.y / rd.y, REACH ) : REACH;

      // Where it crosses the cone's surface: the stretch inside lies between
      // those crossings, the ray's start and its end.
      vec3 co = ro - uLightAt;
      float c2 = uConeCos * uConeCos;
      float rdAxis = dot( rd, uLightAim );
      float coAxis = dot( co, uLightAim );
      float a = rdAxis * rdAxis - c2;
      float b = 2.0 * ( rdAxis * coAxis - dot( rd, co ) * c2 );
      float c = coAxis * coAxis - dot( co, co ) * c2;
      float disc = b * b - 4.0 * a * c;
      float t0 = 0.0;
      float t1 = tEnd;
      if ( disc > 0.0 && abs( a ) > 1e-6 ) {
        float root = sqrt( disc );
        float tA = ( -b - root ) / ( 2.0 * a );
        float tB = ( -b + root ) / ( 2.0 * a );
        // Three candidate stretches; keep the one whose middle is inside.
        float edges[ 4 ];
        edges[ 0 ] = 0.0;
        edges[ 1 ] = clamp( min( tA, tB ), 0.0, tEnd );
        edges[ 2 ] = clamp( max( tA, tB ), 0.0, tEnd );
        edges[ 3 ] = tEnd;
        t0 = tEnd;
        t1 = tEnd;
        for ( int i = 0; i < 3; i++ ) {
          float from = edges[ i ];
          float to = edges[ i + 1 ];
          if ( to - from < 1e-4 ) continue;
          vec3 middle = co + rd * ( 0.5 * ( from + to ) );
          if ( dot( middle, uLightAim ) > uConeCos * length( middle ) ) {
            t0 = min( t0, from );
            t1 = to;
          }
        }
      }

      float span = max( t1 - t0, 0.0 );
      float jitter = hash( gl_FragCoord.xy + fract( uTime ) * 91.7 );
      float gathered = 0.0;
      for ( int i = 0; i < STEPS; i++ ) {
        gathered += lightAt( ro + rd * ( t0 + span * ( float( i ) + jitter ) / float( STEPS ) ) );
      }
      color += uHaze * gathered * span / float( STEPS );
      gl_FragColor = vec4( color, 1.0 );
    }
  `,
}
