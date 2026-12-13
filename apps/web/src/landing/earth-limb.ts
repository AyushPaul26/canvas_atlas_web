import * as THREE from 'three';
import type { SceneContext } from '../scene/mount-scene';
import type { StoryFrame } from './story-frame';

export const thermalPalette = /* glsl */ `
  vec3 thermalColor(float heat) {
    vec3 c = mix(vec3(.030,.007,.11), vec3(.18,.024,.48), smoothstep(.05,.29,heat));
    c = mix(c, vec3(.73,.027,.56), smoothstep(.24,.52,heat));
    c = mix(c, vec3(.99,.25,.15), smoothstep(.48,.68,heat));
    c = mix(c, vec3(1.,.77,.24), smoothstep(.65,.85,heat));
    return mix(c, vec3(1.,.99,.88), smoothstep(.80,1.,heat));
  }
`;

// Rays hit a spherical Earth at low orbital altitude. Derive the tilt from the
// tangent so the measured horizon stays in place when the viewport changes.
const fragmentShader = /* glsl */ `
  uniform sampler2D clouds;
  uniform sampler2D surface;
  uniform vec2 track;
  uniform float aspect, limb, bank, thermal, sunset;
  varying vec2 screen;
  ${thermalPalette}

  // Fade out each detail octave near its polar seam. Folding or clamping
  // the UVs here would smear the clouds into bands as the camera turns.
  float bankAt(vec2 uv) {
    float latitude = abs(fract(uv.y) - .5);
    return texture2D(clouds, uv).r * (1. - smoothstep(.29,.42,latitude));
  }

  float atmosphere(vec2 uv) {
    float base = bankAt(uv);
    float detail = bankAt(uv * 3.71 + vec2(.31,.16));
    float fine = bankAt(uv * 12.3 + vec2(.0,.24));
    return smoothstep(.115,.714,base * 1.02 + detail * .46 + fine * .4);
  }

  void main() {
    const float altitude = 1.043;
    const float lens = .65;
    vec2 frame = (screen - .5) * vec2(aspect, 1.);
    float tilt = acos(1. / altitude) + atan((.5 - limb) * lens);
    vec3 ray = normalize(vec3(frame.x * lens, (frame.y + bank * frame.x) * lens, -1.));
    ray.yz = mat2(cos(tilt),-sin(tilt),sin(tilt),cos(tilt)) * ray.yz;
    float down = -ray.y * altitude;
    float discriminant = down * down + 1. - altitude * altitude;
    float distanceToEdge = down - sqrt(altitude * altitude - 1.);
    if (distanceToEdge < -.047) discard;
    if (distanceToEdge < 0.) {
      float alpha = exp(distanceToEdge * 101.);
      vec3 halo = mix(vec3(.38,.5,.86), vec3(.64,.06,.77), thermal);
      gl_FragColor = vec4(pow(halo,vec3(2.2)), alpha);
    } else {
      float lightAngle = sqrt(max(discriminant, 0.));
      vec3 hit = vec3(0., altitude, 0.) + ray * (down - lightAngle);
      vec2 ground = vec2(hit.x, -hit.z);
      // Different cloud octaves give grazing light both long banks and wisps.
      vec2 uv = mat2(.94,.342,-.342,.94) * ground;
      uv = vec2(.253,.314) + uv * vec2(1.32, 1.56) + track * vec2(.229,.071);
      uv += vec2(.002,.002) * sin(uv.yx * vec2(116.,85.));
      float cloud = atmosphere(uv);
      float shade = atmosphere(uv + vec2(.00085, -.0013));
      float edge = exp(-lightAngle * 9.);
      float haze = exp(-lightAngle * 3.7);
      vec3 land = texture2D(surface, vec2(.18,.47) + (ground + track * .24) * vec2(.19,.38)).rgb;
      vec3 ocean = mix(vec3(.046,.154,.295),vec3(.30,.43,.60),haze) + sqrt(land) * vec3(.08,.07,.1);
      ocean *= 1. - .42 * shade;
      vec3 white = vec3(.985,.967,.968) * (.97 - shade * .076 + (cloud - shade) * .10);
      vec3 color = mix(ocean,white,cloud);
      color = mix(color,vec3(.77,.769,.872),edge * .75);
      color = mix(color, vec3(.38,.5,.86), exp(-distanceToEdge * 202.));
      float dusk = smoothstep(-.34,.83,frame.x);
      vec3 evening = color * mix(vec3(1.04,.82,.72),vec3(.57,.32,.38),dusk) + vec3(.041,.016,.052);
      color = mix(color, evening, sunset);
      float hot = .78 + .067 * cloud - .12 * shade - .38 * edge - frame.x * .1;
      color = mix(color,thermalColor(hot),thermal);
      gl_FragColor = vec4(pow(color,vec3(2.2)),1.);
    }
    #include <colorspace_fragment>
  }
`;

export function makeLimb({ world, surface, clouds }: SceneContext) {
  const uniforms = {
    clouds: { value: clouds }, surface: { value: surface },
    track: { value: new THREE.Vector2() }, aspect: { value: 1 },
    limb: { value: 0 }, bank: { value: 0 }, sunset: { value: 0 }, thermal: { value: 0 },
  };
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      varying vec2 screen;
      void main() {
        screen = uv;
        gl_Position = vec4(position.xy, .99999, 1.);
      }
    `,
    fragmentShader,
    transparent: true,
    depthWrite: false,
  }));
  plane.frustumCulled = false;
  plane.renderOrder = -1;
  world.add(plane);
  return (frame: StoryFrame, aspect: number, elapsed: number, thermal: number) => {
    const { limb, bank, latitude, longitude, sunset } = frame.earth;
    plane.visible = limb < 1.12;
    uniforms.track.value.set(longitude + .0015 * elapsed, latitude);
    uniforms.aspect.value = aspect;
    uniforms.limb.value = limb + .003 * Math.sin(.4 * elapsed);
    uniforms.bank.value = bank;
    uniforms.sunset.value = sunset;
    uniforms.thermal.value = thermal;
  };
}

