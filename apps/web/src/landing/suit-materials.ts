import * as THREE from 'three';
import { thermalPalette } from './earth-limb';

// Keep Blender's PBR fabric, normals and skinning. The extra pass through the
// visor is a second, live view of the same rig, lined up with the next shot.
const visor = /* glsl */ `
  uniform sampler2D uDay, uClouds, uReflection;
  uniform vec2 uResolution;
  uniform float uDive, uExit;
  vec3 visorLight(vec3 n, vec3 eye) {
    vec3 ray = reflect(-eye, n);
    vec3 light = normalize(vec3(-.15,.49,1.));
    float d = length(ray-light);
    vec3 glint = vec3(1.,.90,.65) * (exp(-d*2.85)*.91 + exp(-d*d*147.)*1.58);
    vec3 centre = normalize(vec3(.04,-1.,-.10));
    float planet = dot(ray, centre);
    vec3 point = normalize(ray*(planet - sqrt(max(planet*planet-.16,0.))) - centre);
    vec2 uv = vec2(.58,.51) + point.xz * vec2(.17,.27);
    vec3 ground = sqrt(texture2D(uDay, uv).rgb);
    float deck = texture2D(uClouds,uv*1.4-.21).r + .35*texture2D(uClouds,uv*5.31).r;
    vec3 earth = mix(vec3(.25,.205,.161) + ground * vec3(.74,.58,.38),vec3(.96,.9,.74),smoothstep(.04,.82,deck));
    earth += vec3(.38,.42,.33) * exp(-abs(planet-.408)*18.);
    float mask = smoothstep(.38,.417,planet);
    vec3 glass = mix(vec3(.045,.036,.024),earth,mask);
    vec2 screen = gl_FragCoord.xy / uResolution;
    vec3 nextView = sqrt(texture2D(uReflection,screen).rgb);
    float lowerRim = .576 + .4*vRest.x*vRest.x;
    vec3 hotLimb = thermalColor(.58 + .18 * sin(planet*33.+deck)) *
      (1. - smoothstep(lowerRim-.032,lowerRim,vRest.y));
    glass = mix(glass, max(nextView,hotLimb),uDive);
    return pow(mix(glass + glint,nextView,uExit),vec3(2.2));
  }
`;

const inspection = /* glsl */ `
  varying vec3 vRest;
  uniform float uHeat, uCooling;
  ${thermalPalette}
  vec3 inspectSuit(vec3 base, vec3 n) {
    float illumination = dot(n, normalize(vec3(-.71,.77,.22)));
    float heat = .31 + illumination * .42 + .09 * vRest.y + dot(base,vec3(.043));
    vec3 heatMap = thermalColor(heat);
    if (uCooling > .001) {
      // The cooling tubes follow rest coordinates, so they deform with the sleeves.
      float arm = step(.28,abs(vRest.x)) * step(-.10,vRest.y) * step(vRest.y,.45) * step(-.098,vRest.z);
      float leg = step(vRest.y,-.18) * step(-.85,vRest.y) * step(vRest.z,.18);
      float limb = arm + leg;
      float line = vRest.z + arm*(.419*vRest.y + .016*sin(vRest.y*15.))
                   + leg * (.09 + .14 * sin((vRest.y+.23)*5.));
      float tubes = smoothstep(.48,.98,cos(line * 199.));
      vec3 tubing = mix(vec3(1.,.84,.34),vec3(.59,.14,.07),tubes) * (.87 + .17*n.y);
      vec3 warm = thermalColor(.636 + .115 * illumination);
      heatMap = mix(heatMap,mix(warm,tubing,min(limb,1.)),uCooling);
    }
    return mix(base,pow(heatMap,vec3(2.2)),uHeat);
  }
`;

export function dressSuit(suit: THREE.Group, day: THREE.Texture, clouds: THREE.Texture) {
  const uniforms = {
    uHeat: { value: 0 }, uCooling: { value: 0 }, uDive: { value: 0 }, uExit: { value: 0 },
    uDay: { value: day }, uClouds: { value: clouds },
    uReflection: { value: null as THREE.Texture | null },
    uResolution: { value: new THREE.Vector2() },
  };
  suit.traverse(object => {
    if (!(object instanceof THREE.SkinnedMesh)) return;
    const material: THREE.MeshStandardMaterial = object.material;
    const gold = material.name === 'Gold visor';
    material.customProgramCacheKey = () => gold ? 'atlas-glass' : 'atlas-fabric';
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = 'varying vec3 vRest;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;',
      );
      shader.fragmentShader = inspection + (gold ? visor : '') + shader.fragmentShader.replace(
        '#include <colorspace_fragment>',
        `${gold ? 'gl_FragColor.rgb = visorLight(normal, normalize(vViewPosition));' : ''}
         if (uHeat > .001) gl_FragColor.rgb = inspectSuit(gl_FragColor.rgb, normal);
         #include <colorspace_fragment>`,
      );
    };
  });
  return uniforms;
}

// Nested, bevelled pressure layers. They move outward along the upper arm's
// local normal and remain attached to the shoulder throughout the animation.
export const layerColors = ['#643cdb', '#2165ff', '#21bcec', '#24dda0', '#b0e43d', '#ffd33e', '#f47736', '#e42345'];

export function makeSleeve(suit: THREE.Group) {
  const arm = suit.getObjectByName('R_arm_upper')!;
  const root = new THREE.Group();
  const profile = new THREE.Shape();
  profile.moveTo(-.12, -.08);
  profile.bezierCurveTo(-.13, .17, -.08, .21, 0, .216);
  profile.bezierCurveTo(.11, .21, .122, .14, .119, -.064);
  profile.bezierCurveTo(.12, -.202, -.124, -.196, -.12, -.08);
  const shell = new THREE.ExtrudeGeometry(profile, {
    depth: .012, bevelEnabled: true, bevelSize: .003, bevelThickness: .003, bevelSegments: 2, curveSegments: 12,
  });
  const layers = layerColors.map(color => {
    const piece = new THREE.Mesh(shell, new THREE.MeshStandardMaterial({
      color, emissive: color, emissiveIntensity: .26, metalness: .23, roughness: .36, toneMapped: false,
    }));
    root.add(piece);
    return piece;
  });
  suit.updateMatrixWorld(true);
  root.position.set(.396,.288,.007);
  root.rotation.set(.05,.68,.11,'YXZ');
  suit.add(root);
  arm.attach(root);
  return (amount: number) => {
    root.visible = amount > .002;
    if (!root.visible) return;
    layers.forEach((piece, index) => {
      const scale = 1 - index * .113;
      piece.position.z = (.015 + .019 * amount) * index;
      piece.scale.set(scale, scale, 1);
    });
    root.scale.setScalar(Math.sqrt(amount));
  };
}

