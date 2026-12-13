import * as THREE from 'three';

const ATMOSPHERE_RADIUS = 1.026;

const SURFACE_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPosition;

  void main() {
    vUv = uv;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    vWorldPosition = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorldPosition, 1.0);
  }
`;

const EARTH_FRAGMENT = /* glsl */ `
  uniform sampler2D uSurface;
  uniform sampler2D uCloudMask;
  uniform vec3 uSun;
  uniform float uCloudOffset;
  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPosition;

  void main() {
    vec3 normal = normalize(vWorldNormal);
    vec3 viewDirection = normalize(cameraPosition - vWorldPosition);
    vec3 surface = texture2D(uSurface, vUv).rgb;
    float sunAngle = dot(normal, uSun);
    float daylight = smoothstep(-0.23, 0.26, sunAngle);
    float sunlitSide = pow(max(sunAngle, 0.0), 0.53);
    vec2 shadowUv = vec2(fract(vUv.x + uCloudOffset + 0.0037), clamp(vUv.y - 0.0019, 0.0, 1.0));
    float shadow = 1.0 - 0.45 * texture2D(uCloudMask, shadowUv).r * daylight;
    vec3 reflectedLight = mix(vec3(0.09, 0.15, 0.26), vec3(0.51, 0.62, 0.77), daylight);
    vec3 light = reflectedLight + 1.63 * sunlitSide * shadow * vec3(1.0, 0.97, 0.91);
    float sea = smoothstep(0.009, 0.052, surface.b - surface.r);
    vec3 halfVector = normalize(viewDirection + uSun);
    float glint = pow(max(dot(halfVector, normal), 0.0), 23.0) * sea * daylight * shadow;
    float edge = pow(1.0 - max(dot(normal, viewDirection), 0.0), 4.7);
    vec3 color = surface * light;
    float luminance = dot(color, vec3(0.2126, 0.7152, 0.0722));
    color = mix(color, vec3(luminance) + vec3(0.004, 0.010, 0.018), sea * 0.52);
    color += glint * vec3(0.047, 0.078, 0.117);
    color += edge * daylight * vec3(0.016, 0.036, 0.068);
    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const CLOUD_FRAGMENT = /* glsl */ `
  uniform sampler2D uCloudMask;
  uniform vec3 uSun;
  uniform float uCloudOffset;
  uniform float uOpacity;
  varying vec2 vUv;
  varying vec3 vWorldNormal;

  void main() {
    vec2 sampleUv = vec2(fract(vUv.x + uCloudOffset), vUv.y);
    float bank = texture2D(uCloudMask, sampleUv).r;
    float bankShadow = texture2D(uCloudMask, sampleUv + vec2(0.0014, -0.0011)).r;
    float cloudDensity = smoothstep(0.029, 0.81, bank);
    float sunAngle = dot(normalize(vWorldNormal), uSun);
    float light = smoothstep(-0.19, 0.78, sunAngle);
    float relief = clamp(0.86 + (bank - bankShadow) * 0.85, 0.51, 1.14);
    vec3 color = mix(vec3(0.18, 0.236, 0.31), vec3(1.30, 1.27, 1.20), light) * relief;
    gl_FragColor = vec4(color, cloudDensity * uOpacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const ATMOSPHERE_FRAGMENT = /* glsl */ `
  uniform vec3 uSun;
  uniform vec3 uTint;
  uniform float uRadius;
  uniform float uAmount;
  varying vec3 vWorldPosition;

  void main() {
    vec3 origin = cameraPosition / uRadius;
    vec3 ray = normalize(vWorldPosition - cameraPosition);
    float b = dot(origin, ray);
    float originSquared = dot(origin, origin);
    const float atmosphereRadius = ${ATMOSPHERE_RADIUS};
    float outer = b * b - originSquared + atmosphereRadius * atmosphereRadius;
    if (outer < 0.0) discard;
    float outerRoot = sqrt(outer);
    float start = -b - outerRoot;
    float end = -b + outerRoot;
    float surface = b * b - originSquared + 1.0;
    if (surface > 0.0) end = min(end, -b - sqrt(surface));

    float stepSize = max(0.0, end - start) / 8.0;
    float air = 0.0;
    for (int index = 0; index < 8; index++) {
      vec3 point = origin + ray * (start + (float(index) + 0.5) * stepSize);
      float altitude = max(0.0, length(point) - 1.0);
      float density = exp(-altitude * 158.0);
      float sunlit = smoothstep(-0.27, 0.56, dot(normalize(point), uSun));
      air += density * (0.18 + 0.82 * sunlit) * stepSize;
    }
    float direction = dot(ray, uSun);
    float scattering = (0.78 + 0.22 * direction * direction) * air;
    gl_FragColor = vec4(uTint * scattering * 2.9 * uAmount, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createPlanet(sun: THREE.Vector3, atmosphereTint: THREE.Color) {
  const cloudMask = { value: null as THREE.Texture | null };
  const cloudOffset = { value: 0 };
  const sunlight = { value: sun };
  const surface = new THREE.Mesh(new THREE.SphereGeometry(1, 144, 96), new THREE.ShaderMaterial({
    uniforms: { uSurface: { value: null as THREE.Texture | null }, uCloudMask: cloudMask, uCloudOffset: cloudOffset, uSun: sunlight },
    vertexShader: SURFACE_VERTEX,
    fragmentShader: EARTH_FRAGMENT,
  }));
  const clouds = new THREE.Mesh(new THREE.SphereGeometry(1.0045, 128, 80), new THREE.ShaderMaterial({
    uniforms: { uCloudMask: cloudMask, uCloudOffset: cloudOffset, uSun: sunlight, uOpacity: { value: 0.94 } },
    vertexShader: SURFACE_VERTEX,
    fragmentShader: CLOUD_FRAGMENT,
    transparent: true,
    depthWrite: false,
  }));
  clouds.renderOrder = 2;
  const atmosphere = new THREE.Mesh(new THREE.SphereGeometry(ATMOSPHERE_RADIUS, 112, 72), new THREE.ShaderMaterial({
    uniforms: { uTint: { value: atmosphereTint }, uRadius: { value: 1 }, uSun: sunlight, uAmount: { value: 1 } },
    vertexShader: SURFACE_VERTEX,
    fragmentShader: ATMOSPHERE_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }));
  atmosphere.renderOrder = 3;

  const group = new THREE.Group();
  group.add(surface, clouds, atmosphere);

  return {
    group,
    setMaps(surfaceMap: THREE.Texture, cloudsMap: THREE.Texture) {
      surface.material.uniforms.uSurface.value = surfaceMap;
      cloudMask.value = cloudsMap;
    },
    update(rotation: number, cloudShift: number, radius: number, diagram: number) {
      group.rotation.y = rotation;
      group.scale.setScalar(radius);
      cloudOffset.value = cloudShift;
      clouds.material.uniforms.uOpacity.value = 0.94 * (1 - diagram);
      atmosphere.material.uniforms.uRadius.value = radius;
      atmosphere.material.uniforms.uAmount.value = 1 - 0.85 * diagram;
    },
  };
}
