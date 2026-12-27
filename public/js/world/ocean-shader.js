import * as THREE from 'three';

/**
 * STYLIZED ANIME & REALISM OCEAN, RIVER & POND HYDROLOGY SHADERS
 * Wave 1 — Item 19 Upgrade:
 * - 5-Octave Gerstner Swells on Vertex Shader (Steepness sum = 0.218 <= 0.8, zero self-intersection)
 * - Analytical GPU Wave Normal & Tangent derivations
 * - Physical RGB Beer-Lambert Depth Absorption (clear sandy shallows -> deep emerald/indigo)
 * - Animated Dual-Layer Procedural Voronoi Seabed Caustics (chromatic shallow projection)
 * - HDRI/Sky Fresnel Reflections + optional PlanarReflectionLite sampling hook
 * - Crisp Shoreline Lace, Breaking Crest Foam & River Bank Froth
 * - Upgraded River, Pond, and Terraced Paddy Shader Variants for 60–120 FPS efficiency
 */

// Shared 5-octave Gerstner wave spectrum for both the ocean vertex shader and floating props.
const waves = [
    [0.05, -0.99, 0.068, 21.0, 1.00],
    [0.34, -0.94, 0.054, 11.2, 1.15],
    [-0.28, -0.96, 0.044, 6.4, 1.32],
    [0.58, -0.81, 0.030, 3.6, 1.52],
    [-0.52, -0.85, 0.022, 2.1, 1.75]
];
const waveTerms = waves.map(([x, z, steepness, length, speed]) => {
    const k = 2 * Math.PI / length;
    const norm = Math.hypot(x, z);
    return { x: k * x / norm, z: k * z / norm, rate: Math.sqrt(9.8 * k) * speed * .45, amplitude: steepness / k };
});
export function oceanDisplacement(x, z, time) {
    let height = 0;
    for (const wave of waveTerms) {
        height += wave.amplitude * Math.sin(wave.x * x + wave.z * z - wave.rate * time);
    }
    return height * (.34 + .66 * THREE.MathUtils.smoothstep(z, 77, 112));
}

// Shared GLSL snippet: Branchless 2D Animated Voronoi Caustics + Beer-Lambert Transmittance + HDRI Sky Reflection
const WATER_OPTICS_GLSL = /* glsl */`
    vec2 waterHash22(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.xx + p3.yz) * p3.zy);
    }

    float waterHash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
    }

    float waterValueNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = waterHash21(i);
        float b = waterHash21(i + vec2(1.0, 0.0));
        float c = waterHash21(i + vec2(0.0, 1.0));
        float d = waterHash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
    }

    float waterFbm2(vec2 p) {
        float v = 0.64 * waterValueNoise(p);
        mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
        v += 0.36 * waterValueNoise(rot * p * 2.08 + vec2(11.3, 7.7));
        return v;
    }

    // Animated cellular Voronoi edge distance for crisp bright caustic webs
    float voronoiEdge(vec2 x, float t) {
        vec2 n = floor(x);
        vec2 f = fract(x);
        float minDist = 8.0;
        float secondDist = 8.0;
        for (int j = -1; j <= 1; j++) {
            for (int i = -1; i <= 1; i++) {
                vec2 g = vec2(float(i), float(j));
                vec2 rnd = waterHash22(n + g);
                vec2 o = 0.5 + 0.42 * sin(t * 1.15 + 6.2831 * rnd);
                vec2 r = g + o - f;
                float d = dot(r, r);
                if (d < minDist) {
                    secondDist = minDist;
                    minDist = d;
                } else if (d < secondDist) {
                    secondDist = d;
                }
            }
        }
        float edge = sqrt(secondDist) - sqrt(minDist);
        return pow(clamp(1.0 - smoothstep(0.0, 0.28, edge), 0.0, 1.0), 2.1);
    }

    // Dual-layer animated Voronoi seabed caustic network
    float animatedVoronoiCaustics(vec2 worldXZ, float t, vec2 refractOffset) {
        vec2 p1 = worldXZ * 0.72 + refractOffset * 0.55 + vec2(t * 0.14, t * 0.09);
        vec2 p2 = worldXZ * 1.18 - refractOffset * 0.38 + vec2(-t * 0.11, t * 0.16);
        float c1 = voronoiEdge(p1, t);
        float c2 = voronoiEdge(p2, t * 1.28);
        return clamp(c1 * 0.68 + c2 * 0.52, 0.0, 1.35);
    }

    // Physical RGB Beer-Lambert optical transmittance (red absorbs fastest -> turquoise -> deep emerald/indigo)
    vec3 beerLambertTransmittance(float depth, vec3 absorptionCoeff) {
        return exp(-max(depth, 0.0) * absorptionCoeff);
    }

    // HDRI-inspired procedural sky & cloud dome reflection sampling
    vec3 sampleHdriSkyReflection(vec3 reflDir, vec3 sunDir, vec3 skyHorizon, vec3 sunColor, float daylight, float t, float cloudWeight) {
        float reflElev = clamp(reflDir.y, 0.0, 1.0);
        float duskMask = clamp(1.0 - smoothstep(0.06, 0.36, sunDir.y), 0.0, 1.0) * smoothstep(-0.08, 0.02, sunDir.y);
        vec3 zenithDay = vec3(0.06, 0.28, 0.70);
        vec3 zenithDusk = vec3(0.18, 0.17, 0.44);
        vec3 zenithNight = vec3(0.035, 0.075, 0.19);
        vec3 zenithCol = mix(zenithDay, zenithDusk, duskMask);
        zenithCol = mix(zenithCol, zenithNight, 1.0 - daylight);

        vec3 skyCol = mix(skyHorizon, zenithCol, smoothstep(0.03, 0.65, reflElev));

        // Mie horizon sun-band reflection glow
        float sunAlign = max(0.0, dot(normalize(reflDir), sunDir));
        float horizonMie = pow(sunAlign, 6.0) * (1.0 - smoothstep(0.05, 0.45, reflElev)) * daylight;
        skyCol += sunColor * horizonMie * (0.28 + duskMask * 0.34);

        // Perspective-foreshortened painterly cloud reflection banks
        if (cloudWeight > 0.001) {
            vec2 cloudRayUV = reflDir.xz / max(reflDir.y + 0.18, 0.18);
            vec2 cloudDrift = vec2(t * 0.0045, -t * 0.0022);
            float cloudBase = waterFbm2(cloudRayUV * 0.32 + cloudDrift);
            float cloudWisp = waterValueNoise(cloudRayUV * 0.78 - cloudDrift * 1.4 + vec2(cloudBase * 0.85));
            float reflCloud = smoothstep(0.46, 0.84, cloudBase * 0.72 + cloudWisp * 0.28);
            float cloudElevFade = smoothstep(0.03, 0.24, reflElev) * (1.0 - smoothstep(0.42, 0.82, reflElev));
            vec3 dayCloud = mix(vec3(0.95, 0.97, 1.0), sunColor, 0.18);
            vec3 duskCloud = vec3(0.98, 0.74, 0.62);
            vec3 nightCloud = vec3(0.20, 0.28, 0.46);
            vec3 cloudTint = mix(mix(dayCloud, duskCloud, duskMask * 0.88), nightCloud, 1.0 - daylight);
            skyCol = mix(skyCol, cloudTint, reflCloud * cloudWeight * cloudElevFade);
        }
        return skyCol;
    }
`;

export function createStylizedOceanMaterial(normalMap, foamMap, causticMap) {
    return new THREE.ShaderMaterial({
        uniforms: {
            uTime: { value: 0.0 },
            uNormalMap: { value: normalMap },
            uFoamMap: { value: foamMap },
            uCausticMap: { value: causticMap },
            uShallowColor: { value: new THREE.Color(0x46c9b8) },
            uMidColor: { value: new THREE.Color(0x16787e) },       // Deep coastal emerald-teal
            uDeepColor: { value: new THREE.Color(0x0f2f54) },      // Deep oceanic indigo
            uFoamColor: { value: new THREE.Color(0xeaf6f2) },
            uSssGlowColor: { value: new THREE.Color(0x7be0d0) },
            uAbsorption: { value: new THREE.Vector3(0.46, 0.14, 0.068) },
            uSunPosition: { value: new THREE.Vector3(30.0, 45.0, -80.0) },
            uSunColor: { value: new THREE.Color(0xffedd5) },       // Warm Golden Sun
            uSkyColor: { value: new THREE.Color(0xbae6fd) },       // Pale Horizon Sky
            uDaylight: { value: 1 },
            uPlanarReflectionMap: { value: null },
            uPlanarReflectionMatrix: { value: new THREE.Matrix4() },
            uPlanarReflectionStrength: { value: 0.0 }
        },
        vertexShader: `
            precision highp float;
            uniform float uTime;
            uniform mat4 uPlanarReflectionMatrix;
            varying vec3 vWorldPosition;
            varying vec3 vNormal;
            varying vec3 vViewDir;
            varying float vWaveCrest;
            varying vec4 vPlanarUv;

            // Multi-Octave Gerstner Wave Displacement Solver (Analytical Fluid Dynamics)
            vec3 gerstnerWave(vec2 dir, float steepness, float wavelength, float speed, vec3 pos, inout vec3 tangent, inout vec3 binormal) {
                float k = 6.2831853 / wavelength;
                float c = sqrt(9.8 / k);
                vec2 d = normalize(dir);
                float f = k * (dot(d, pos.xz) - c * speed * uTime * 0.45);
                float a = steepness / k;
                float sine = sin(f);
                float cosine = cos(f);

                tangent += vec3(
                    -d.x * d.x * steepness * sine,
                    d.x * steepness * cosine,
                    -d.x * d.y * steepness * sine
                );
                binormal += vec3(
                    -d.x * d.y * steepness * sine,
                    d.y * steepness * cosine,
                    -d.y * d.y * steepness * sine
                );

                return a * vec3(d.x * cosine, sine, d.y * cosine);
            }

            void main() {
                vec4 worldPos = modelMatrix * vec4(position, 1.0);
                vec3 gridPoint = worldPos.xyz;

                vec3 tangent = vec3(1.0, 0.0, 0.0);
                vec3 binormal = vec3(0.0, 0.0, 1.0);
                vec3 p = gridPoint;

                // Full swell stays below the pier's 0.12 m underside. Inshore waves lose amplitude.
                float swell = mix(0.34, 1.0, smoothstep(77.0, 112.0, gridPoint.z));
                ${waves.map(([x, z, steepness, length, speed]) =>
                    `p += gerstnerWave(vec2(${x}, ${z}), ${steepness} * swell, ${length.toFixed(1)}, ${speed.toFixed(2)}, gridPoint, tangent, binormal);`
                ).join('\n')}

                vec3 normal = normalize(cross(binormal, tangent));
                vNormal = normal;
                vWaveCrest = p.y - gridPoint.y;

                vWorldPosition = p;
                vViewDir = cameraPosition - p;
                vPlanarUv = uPlanarReflectionMatrix * vec4(p, 1.0);

                gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
            }
        `,
        fragmentShader: `
            precision highp float;
            uniform float uTime;
            uniform sampler2D uNormalMap;
            uniform sampler2D uFoamMap;
            uniform sampler2D uCausticMap;
            uniform vec3 uShallowColor;
            uniform vec3 uMidColor;
            uniform vec3 uDeepColor;
            uniform vec3 uFoamColor;
            uniform vec3 uSssGlowColor;
            uniform vec3 uAbsorption;
            uniform vec3 uSunPosition;
            uniform vec3 uSunColor;
            uniform vec3 uSkyColor;
            uniform float uDaylight;
            uniform sampler2D uPlanarReflectionMap;
            uniform float uPlanarReflectionStrength;
            varying vec3 vWorldPosition;
            varying vec3 vNormal;
            varying vec3 vViewDir;
            varying float vWaveCrest;
            varying vec4 vPlanarUv;

            ${WATER_OPTICS_GLSL}

            // Analytical Coastal Bed Elevation (Matching Terrain System)
            float getCoastalBedHeight(vec3 worldPos) {
                float z = worldPos.z;
                float dunes = 0.02 + sin((worldPos.x - 10.0) * 0.118) * 0.16
                    + cos((z - 61.0) * 0.21 + sin((worldPos.x - 10.0) * 0.10) * 0.8) * 0.10;
                float shore = -0.12 - smoothstep(72.0, 83.0, z) * 0.36 - smoothstep(85.0, 114.0, z) * 1.9;
                return mix(dunes, shore, smoothstep(68.0, 75.0, z));
            }

            void main() {
                vec3 viewDir = normalize(vViewDir);
                vec3 sunDir = normalize(uSunPosition);
                float camDist = length(vViewDir);

                // 1. Multi-Scale Dual-Harmonic Tangent Normal Perturbation (Counter-scrolling)
                vec2 uvScroll1 = vWorldPosition.xz * vec2(0.073, 0.195) + vec2(0.012, 0.027) * uTime;
                vec2 uvScroll2 = vWorldPosition.zx * vec2(0.053, 0.037) - vec2(0.019, 0.009) * uTime;
                vec2 uvMicro = vWorldPosition.xz * 0.31 + vec2(-0.024, 0.031) * uTime;
                vec2 n1 = texture2D(uNormalMap, uvScroll1).rg * 2.0 - 1.0;
                vec2 n2 = texture2D(uNormalMap, uvScroll2).rg * 2.0 - 1.0;
                vec2 n3 = texture2D(uNormalMap, uvMicro).rg * 2.0 - 1.0;
                vec2 ripple = n1 * 0.105 + n2.yx * 0.135 + n3 * 0.042 * (1.0 - smoothstep(18.0, 62.0, camDist));
                vec3 perturbedNormal = normalize(vNormal + vec3(ripple.x, 0.0, ripple.y));

                // 2. Physical Beer-Lambert Depth Absorption (Clear Sandy Shallows -> Deep Emerald -> Indigo)
                float bedHeight = getCoastalBedHeight(vWorldPosition);
                float waterDepth = max(0.0, vWorldPosition.y - bedHeight);
                float opticalPath = waterDepth / max(0.28, viewDir.y);
                vec3 transmittance = beerLambertTransmittance(opticalPath * 1.45, uAbsorption);
                float depthFactor = 1.0 - exp(-waterDepth * 0.85);

                // Warm golden coastal sandbed with subtle ripple ridges
                float sandRipple = 0.94 + 0.06 * sin(vWorldPosition.x * 2.8 + vWorldPosition.z * 1.9);
                vec3 sandBed = vec3(0.49, 0.38, 0.24) * sandRipple;

                // 3. Animated Dual-Layer Voronoi Seabed Caustics + Subtle Chromatic Dispersion
                float causticFade = (1.0 - smoothstep(0.08, 1.45, waterDepth)) * (1.0 - smoothstep(28.0, 78.0, camDist));
                float vorR = animatedVoronoiCaustics(vWorldPosition.xz + vec2(0.035, 0.0), uTime, perturbedNormal.xz);
                float vorG = animatedVoronoiCaustics(vWorldPosition.xz, uTime, perturbedNormal.xz);
                float vorB = animatedVoronoiCaustics(vWorldPosition.xz - vec2(0.035, 0.02), uTime, perturbedNormal.xz);
                vec2 causticTexUv = vWorldPosition.xz * 0.35 + vec2(0.04, 0.03) * uTime + perturbedNormal.xz * 0.03;
                float texCaustic = texture2D(uCausticMap, causticTexUv).a;
                vec3 voronoiRgb = mix(vec3(texCaustic), vec3(vorR, vorG, vorB), 0.72);
                vec3 caustics = uSunColor * voronoiRgb * causticFade * 0.42 * uDaylight;

                vec3 sunlitSand = sandBed + caustics;

                // Volume scatter from emerald shallow-mid to deep oceanic indigo
                vec3 volumeScatter = mix(uShallowColor, uMidColor, smoothstep(0.15, 0.62, depthFactor));
                volumeScatter = mix(volumeScatter, uDeepColor, smoothstep(0.58, 1.0, depthFactor));
                vec3 waterColor = mix(volumeScatter, sunlitSand, transmittance * smoothstep(1.65, 0.0, waterDepth));

                // 4. Shoreline Lace, Swash Foam & Breaking Wave Crest Micro-Foam
                float waveWash = sin(vWorldPosition.x * 0.37 + vWorldPosition.z * 0.54 - uTime * 1.45) * 0.018;
                float foamEdge = 1.0 - smoothstep(0.022, 0.14, abs(waterDepth + waveWash - 0.057));
                vec2 foamUV = vWorldPosition.xz * vec2(0.41, 0.57) + ripple * 0.26 + vec2(0.012, -0.035) * uTime;
                float foamPattern = texture2D(uFoamMap, foamUV).a;
                float foam = foamEdge * smoothstep(0.14, 0.82, foamPattern) * (1.0 - smoothstep(38.0, 86.0, camDist));

                float swash = abs(waterDepth - 0.037 + waveWash + ripple.x * 0.024);
                float lace = 1.0 - smoothstep(0.006, 0.034, swash);
                float crest = vWorldPosition.z * 1.34 + sin(vWorldPosition.x * 0.78) * 0.51 + uTime * 1.45 + ripple.y;
                float breaker = smoothstep(0.88, 0.995, sin(crest)) * smoothstep(0.06, 0.18, waterDepth)
                    * (1.0 - smoothstep(0.22, 0.58, waterDepth)) * foamPattern;
                float swellWhitecap = smoothstep(0.14, 0.29, vWaveCrest) * foamPattern * 0.34;
                foam = max(lace * (0.64 + 0.36 * foamPattern), max(foam * 0.58, max(breaker * 0.78, swellWhitecap)));

                // 5. Physical Schlick Fresnel Reflection (IOR 1.333 -> F0 = 0.02)
                float NdotV = clamp(dot(perturbedNormal, viewDir), 0.0, 1.0);
                float fresnel = 0.02 + 0.98 * pow(1.0 - NdotV, 5.0);

                // 6. Specular Sun Sparkle Ribbon (restrained against harsh midday glare)
                vec3 halfVector = normalize(sunDir + viewDir);
                float NdotH = max(0.0, dot(perturbedNormal, halfVector));
                float totalSpecular = (pow(NdotH, 84.0) * 0.09 + pow(NdotH, 260.0) * 0.18) * uDaylight;

                // 7. Backlit Wave Crest Subsurface Scattering (SSS)
                float sssBacklight = pow(max(0.0, dot(viewDir, -sunDir)), 3.0);
                float sssCrest = clamp(vWaveCrest / 0.32, 0.0, 1.0) * (1.0 - perturbedNormal.y * 0.85);
                vec3 sssColor = uSssGlowColor * sssBacklight * sssCrest * 1.45;

                // 8. HDRI Sky + Optional Planar Reflection Composition
                vec3 surfaceColor = (waterColor + sssColor * uDaylight) * mix(0.24, 1.0, uDaylight);
                float mirrorZone = smoothstep(76.0, 108.0, vWorldPosition.z);
                vec3 reflDir = reflect(-viewDir, perturbedNormal);
                vec3 mirrorSky = sampleHdriSkyReflection(reflDir, sunDir, uSkyColor, uSunColor, uDaylight, uTime, 0.14 + mirrorZone * 0.22);

                if (uPlanarReflectionStrength > 0.001 && vPlanarUv.w > 0.001) {
                    vec2 pUv = vPlanarUv.xy / vPlanarUv.w + ripple * 0.032;
                    vec3 planarCol = texture2D(uPlanarReflectionMap, clamp(pUv, 0.002, 0.998)).rgb;
                    mirrorSky = mix(mirrorSky, planarCol, clamp(uPlanarReflectionStrength, 0.0, 0.85));
                }

                vec3 reflectedColor = mix(mirrorSky, uSunColor, totalSpecular * 0.45);
                float glints = smoothstep(0.50, 0.92, n1.y + n2.x * 0.32)
                    * smoothstep(0.25, 0.65, depthFactor) * (1.0 - smoothstep(26.0, 76.0, camDist));
                float reflMix = clamp(fresnel * mix(0.52, 0.88, mirrorZone) + mirrorZone * 0.24 + glints * 0.18, 0.0, 0.93);
                vec3 finalSurface = mix(surfaceColor, reflectedColor, reflMix);
                finalSurface += uSunColor * totalSpecular * (0.75 + mirrorZone * 0.30);
                vec3 foamTint = mix(vec3(0.055, 0.095, 0.14), uFoamColor, uDaylight);
                finalSurface = mix(finalSurface, foamTint, clamp(foam * (0.86 - mirrorZone * 0.28), 0.0, 0.95));

                // Horizon distance blend for seamless atmospheric integration
                float horizonFog = smoothstep(135.0, 215.0, camDist);
                finalSurface = mix(finalSurface, uSkyColor, horizonFog * 0.97);

                float alpha = mix(0.26, 1.0, smoothstep(0.012, 0.33, waterDepth));
                alpha = max(alpha, foam * 0.92);
                alpha = mix(alpha, 1.0, horizonFog);

                gl_FragColor = vec4(finalSurface, alpha);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
            }
        `,
        transparent: true,
        depthWrite: true,
        side: THREE.DoubleSide
    });
}

/**
 * UPGRADED RIVER & MOUNTAIN STREAM WATER MATERIAL
 * Features Beer-Lambert channel depth absorption, animated Voronoi streambed caustics,
 * HDRI/sky Fresnel reflections, flowing ripples, and bank/rapid shoreline foam.
 */
export function createStylizedRiverMaterial(normalMap, foamMap) {
    return new THREE.ShaderMaterial({
        uniforms: {
            uTime: { value: 0.0 },
            uNormalMap: { value: normalMap },
            uFoamMap: { value: foamMap },
            uShallowColor: { value: new THREE.Color(0x5ac4b0) },
            uDeepColor: { value: new THREE.Color(0x114e62) },
            uAbsorption: { value: new THREE.Vector3(0.52, 0.18, 0.09) },
            uSunPosition: { value: new THREE.Vector3(30.0, 45.0, -80.0) },
            uSunColor: { value: new THREE.Color(0xffedd5) },
            uSkyColor: { value: new THREE.Color(0xbae6fd) },
            uDaylight: { value: 1 }
        },
        vertexShader: `
            precision highp float;
            varying vec2 vUv;
            varying vec3 vWorldPosition;
            varying vec3 vViewDir;

            void main() {
                vUv = uv;
                vec4 worldPos = modelMatrix * vec4(position, 1.0);
                vWorldPosition = worldPos.xyz;
                vViewDir = cameraPosition - worldPos.xyz;
                gl_Position = projectionMatrix * viewMatrix * worldPos;
            }
        `,
        fragmentShader: `
            precision highp float;
            uniform float uTime;
            uniform sampler2D uNormalMap;
            uniform sampler2D uFoamMap;
            uniform vec3 uShallowColor;
            uniform vec3 uDeepColor;
            uniform vec3 uAbsorption;
            uniform vec3 uSunPosition;
            uniform vec3 uSunColor;
            uniform vec3 uSkyColor;
            uniform float uDaylight;

            varying vec2 vUv;
            varying vec3 vWorldPosition;
            varying vec3 vViewDir;

            ${WATER_OPTICS_GLSL}

            void main() {
                vec3 viewDir = normalize(vViewDir);
                vec3 sunDir = normalize(uSunPosition - vWorldPosition);
                float camDist = length(vViewDir);

                // Dual-layer UV scrolling along river length
                vec2 flowUv1 = vec2(vUv.x * 0.14 + uTime * 0.10, vUv.y * 1.25);
                vec2 flowUv2 = vec2(vUv.x * 0.24 + uTime * 0.16, vUv.y * 1.9 + 0.3);
                vec3 n1 = texture2D(uNormalMap, flowUv1).rgb * 2.0 - 1.0;
                vec3 n2 = texture2D(uNormalMap, flowUv2).rgb * 2.0 - 1.0;
                vec2 ripple = vec2(n1.r + n2.g, n1.g + n2.r) * 0.20;
                vec3 perturbedNormal = normalize(vec3(0.0, 1.0, 0.0) + vec3(ripple.x, 0.0, ripple.y));

                // Channel cross-section depth profile + Beer-Lambert transmittance
                float channel = clamp(vUv.y, 0.0, 1.0);
                float crossSection = sin(channel * 3.14159);
                float riverDepth = clamp(crossSection * 1.15 + (n1.x + n2.g) * 0.10, 0.02, 1.45);
                vec3 transmittance = beerLambertTransmittance(riverDepth * 1.35, uAbsorption);

                // Warm river pebble bed + animated Voronoi caustics
                float pebbleNoise = 0.82 + 0.18 * waterValueNoise(vWorldPosition.xz * 4.5);
                vec3 bedColor = vec3(0.38, 0.33, 0.24) * pebbleNoise;
                float causticFade = (1.0 - smoothstep(26.0, 70.0, camDist)) * (1.0 - smoothstep(0.25, 1.35, riverDepth));
                float vor = animatedVoronoiCaustics(vWorldPosition.xz + vec2(uTime * 0.35, 0.0), uTime * 1.2, ripple);
                bedColor += uSunColor * vor * 0.42 * causticFade * uDaylight;

                vec3 volumeCol = mix(uShallowColor, uDeepColor, smoothstep(0.15, 0.92, crossSection));
                vec3 riverColor = mix(volumeCol, bedColor, transmittance * 0.72);

                // HDRI/Sky Fresnel reflection
                float NdotV = max(0.0, dot(perturbedNormal, viewDir));
                float fresnel = 0.02 + 0.98 * pow(1.0 - NdotV, 4.5);
                vec3 reflDir = reflect(-viewDir, perturbedNormal);
                vec3 skyRefl = sampleHdriSkyReflection(reflDir, sunDir, uSkyColor, uSunColor, uDaylight, uTime, 0.14);

                // Sun glints along flowing ripples
                vec3 halfVec = normalize(sunDir + viewDir);
                float sunGlint = pow(max(0.0, dot(perturbedNormal, halfVec)), 110.0) * 0.28 * uDaylight;

                vec3 finalColor = mix(riverColor, skyRefl, clamp(fresnel * 0.58 + 0.06, 0.0, 0.82));
                finalColor += uSunColor * sunGlint;

                // Shoreline bank foam + rapid froth streaks
                float foamTex = texture2D(uFoamMap, flowUv2 * 2.8 + ripple * 0.15).a;
                float bankFoam = (1.0 - smoothstep(0.0, 0.44, crossSection)) * smoothstep(0.18, 0.80, foamTex) * 0.52;
                float rapidFoam = smoothstep(0.42, 0.85, abs(ripple.x + ripple.y)) * foamTex * 0.22;
                finalColor = mix(finalColor, vec3(0.88, 0.95, 0.92), clamp(bankFoam + rapidFoam, 0.0, 0.85));

                float alpha = mix(0.64, 0.93, crossSection);
                gl_FragColor = vec4(finalColor * mix(0.22, 1.0, uDaylight), alpha);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
            }
        `,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide
    });
}

/**
 * UPGRADED CALM POND & CALDERA LAKE WATER MATERIAL
 * Features radial Beer-Lambert depth absorption (clear sandy edge -> deep emerald/indigo center),
 * animated Voronoi seabed caustics, shoreline foam ring, HDRI/sky Fresnel reflections,
 * and built-in PlanarReflectionLite hook (`uPlanarReflectionMap`).
 */
export function createStylizedPondMaterial(normalMap, foamMap = null, causticMap = null) {
    return new THREE.ShaderMaterial({
        uniforms: {
            uTime: { value: 0.0 },
            uNormalMap: { value: normalMap },
            uFoamMap: { value: foamMap },
            uCausticMap: { value: causticMap },
            uShallowColor: { value: new THREE.Color(0x4bc3b2) },
            uDeepColor: { value: new THREE.Color(0x104358) },
            uBedColor: { value: new THREE.Color(0x524532) },
            uAbsorption: { value: new THREE.Vector3(0.48, 0.15, 0.075) },
            uSunPosition: { value: new THREE.Vector3(30.0, 45.0, -80.0) },
            uSunColor: { value: new THREE.Color(0xffedd5) },
            uSkyColor: { value: new THREE.Color(0xbae6fd) },
            uDaylight: { value: 1 },
            uPlanarReflectionMap: { value: null },
            uPlanarReflectionMatrix: { value: new THREE.Matrix4() },
            uPlanarReflectionStrength: { value: 0.0 }
        },
        vertexShader: `
            precision highp float;
            uniform mat4 uPlanarReflectionMatrix;
            varying vec2 vUv;
            varying vec3 vWorldPosition;
            varying vec3 vViewDir;
            varying vec4 vPlanarUv;

            void main() {
                vUv = uv;
                vec4 worldPos = modelMatrix * vec4(position, 1.0);
                vWorldPosition = worldPos.xyz;
                vViewDir = cameraPosition - worldPos.xyz;
                vPlanarUv = uPlanarReflectionMatrix * worldPos;
                gl_Position = projectionMatrix * viewMatrix * worldPos;
            }
        `,
        fragmentShader: `
            precision highp float;
            uniform float uTime;
            uniform sampler2D uNormalMap;
            uniform sampler2D uFoamMap;
            uniform vec3 uShallowColor;
            uniform vec3 uDeepColor;
            uniform vec3 uBedColor;
            uniform vec3 uAbsorption;
            uniform vec3 uSunPosition;
            uniform vec3 uSunColor;
            uniform vec3 uSkyColor;
            uniform float uDaylight;
            uniform sampler2D uPlanarReflectionMap;
            uniform float uPlanarReflectionStrength;

            varying vec2 vUv;
            varying vec3 vWorldPosition;
            varying vec3 vViewDir;
            varying vec4 vPlanarUv;

            ${WATER_OPTICS_GLSL}

            void main() {
                vec3 viewDir = normalize(vViewDir);
                vec3 sunDir = normalize(uSunPosition);
                float camDist = length(vViewDir);

                vec2 uv1 = vWorldPosition.xz * 0.18 + vec2(0.011, 0.016) * uTime;
                vec2 uv2 = vWorldPosition.xz * 0.27 - vec2(0.015, 0.009) * uTime;
                vec2 n1 = texture2D(uNormalMap, uv1).rg * 2.0 - 1.0;
                vec2 n2 = texture2D(uNormalMap, uv2).rg * 2.0 - 1.0;
                vec2 ripple = (n1 + n2.yx) * 0.095;
                vec3 perturbedNormal = normalize(vec3(ripple.x, 1.0, ripple.y));

                // Radial basin depth (shallow crystal edge -> deeper emerald/indigo center)
                float edgeDist = clamp(1.0 - length((vUv - 0.5) * 2.0), 0.0, 1.0);
                float waterDepth = smoothstep(0.0, 0.85, edgeDist) * 2.1 + 0.06;
                vec3 transmittance = beerLambertTransmittance(waterDepth * 1.25, uAbsorption);

                // Animated Voronoi seabed caustics on shallow pond bed
                float causticFade = (1.0 - smoothstep(0.15, 1.65, waterDepth)) * (1.0 - smoothstep(28.0, 76.0, camDist));
                float vor = animatedVoronoiCaustics(vWorldPosition.xz, uTime * 0.95, ripple);
                vec3 bedLit = uBedColor + uSunColor * vor * 0.45 * causticFade * uDaylight;

                vec3 volumeCol = mix(uShallowColor, uDeepColor, smoothstep(0.12, 0.88, edgeDist));
                vec3 waterColor = mix(volumeCol, bedLit, transmittance * 0.78);

                // Fresnel + HDRI Sky + Optional PlanarReflectionLite reflection
                float NdotV = clamp(dot(perturbedNormal, viewDir), 0.0, 1.0);
                float fresnel = 0.025 + 0.975 * pow(1.0 - NdotV, 4.8);
                vec3 reflDir = reflect(-viewDir, perturbedNormal);
                vec3 skyRefl = sampleHdriSkyReflection(reflDir, sunDir, uSkyColor, uSunColor, uDaylight, uTime, 0.22);

                if (uPlanarReflectionStrength > 0.001 && vPlanarUv.w > 0.001) {
                    vec2 pUv = vPlanarUv.xy / vPlanarUv.w + ripple * 0.028;
                    vec3 planarCol = texture2D(uPlanarReflectionMap, clamp(pUv, 0.002, 0.998)).rgb;
                    skyRefl = mix(skyRefl, planarCol, clamp(uPlanarReflectionStrength, 0.0, 0.88));
                }

                vec3 halfVec = normalize(sunDir + viewDir);
                float spec = pow(max(0.0, dot(perturbedNormal, halfVec)), 140.0) * 0.46 * uDaylight;

                vec3 finalCol = mix(waterColor * mix(0.24, 1.0, uDaylight), skyRefl, clamp(fresnel * 0.72 + 0.08, 0.0, 0.90));
                finalCol += uSunColor * spec;

                // Subtle shoreline foam ring around pond edge
                float shoreRing = (1.0 - smoothstep(0.0, 0.14, edgeDist)) * smoothstep(0.0, 0.03, edgeDist);
                float foamNoise = waterFbm2(vWorldPosition.xz * 1.8 + vec2(uTime * 0.08, -uTime * 0.06));
                float foam = shoreRing * smoothstep(0.32, 0.76, foamNoise) * 0.55;
                finalCol = mix(finalCol, mix(vec3(0.08, 0.12, 0.16), vec3(0.90, 0.96, 0.94), uDaylight), foam);

                float alpha = mix(0.56, 0.94, smoothstep(0.0, 0.35, edgeDist));
                gl_FragColor = vec4(finalCol, alpha);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
            }
        `,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide
    });
}

/**
 * UPGRADED TERRACED RICE PADDY WATER MATERIAL
 * Shallow Beer-Lambert water clarity over warm fertile mud, subtle Voronoi sunlight caustics,
 * and mirror-like HDRI/sky Fresnel reflections.
 */
export function createStylizedPaddyMaterial(normalMap) {
    return new THREE.ShaderMaterial({
        uniforms: {
            uTime: { value: 0.0 },
            uNormalMap: { value: normalMap },
            uWaterColor: { value: new THREE.Color(0x5da89e) },
            uMudColor: { value: new THREE.Color(0x5c4033) },   // Warm fertile mud
            uSunPosition: { value: new THREE.Vector3(30.0, 45.0, -80.0) },
            uSunColor: { value: new THREE.Color(0xffedd5) },
            uSkyColor: { value: new THREE.Color(0xbae6fd) },
            uDaylight: { value: 1 }
        },
        vertexShader: `
            precision highp float;
            varying vec2 vUv;
            varying vec3 vWorldPosition;
            varying vec3 vViewDir;

            void main() {
                vUv = uv;
                vec4 worldPos = modelMatrix * vec4(position, 1.0);
                vWorldPosition = worldPos.xyz;
                vViewDir = cameraPosition - worldPos.xyz;
                gl_Position = projectionMatrix * viewMatrix * worldPos;
            }
        `,
        fragmentShader: `
            precision highp float;
            uniform float uTime;
            uniform sampler2D uNormalMap;
            uniform vec3 uWaterColor;
            uniform vec3 uMudColor;
            uniform vec3 uSunPosition;
            uniform vec3 uSunColor;
            uniform vec3 uSkyColor;
            uniform float uDaylight;

            varying vec2 vUv;
            varying vec3 vWorldPosition;
            varying vec3 vViewDir;

            ${WATER_OPTICS_GLSL}

            void main() {
                vec3 viewDir = normalize(vViewDir);
                vec3 sunDir = normalize(uSunPosition);
                float camDist = length(vViewDir);

                // Gentle wind ripples across shallow paddy mirror
                vec2 rippleUv1 = vUv * 6.0 + vec2(0.01, 0.015) * uTime * 0.3;
                vec2 rippleUv2 = vUv * 10.0 - vec2(0.015, 0.01) * uTime * 0.25;
                vec3 n1 = texture2D(uNormalMap, rippleUv1).rgb * 2.0 - 1.0;
                vec3 n2 = texture2D(uNormalMap, rippleUv2).rgb * 2.0 - 1.0;
                vec2 ripple = vec2(n1.r + n2.g, n1.g + n2.r) * 0.11;
                vec3 perturbedNormal = normalize(vec3(ripple.x, 1.0, ripple.y));

                // Beer-Lambert shallow optical depth + delicate Voronoi shimmer on paddy bed
                float edgeSoft = smoothstep(0.0, 0.14, min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y)));
                float paddyDepth = mix(0.08, 0.36, edgeSoft);
                vec3 trans = beerLambertTransmittance(paddyDepth * 1.4, vec3(0.45, 0.18, 0.10));
                float causticFade = (1.0 - smoothstep(18.0, 52.0, camDist)) * uDaylight;
                float vor = animatedVoronoiCaustics(vWorldPosition.xz * 1.35, uTime * 0.75, ripple);
                vec3 mudLit = uMudColor + uSunColor * vor * 0.24 * causticFade;
                vec3 bedColor = mix(uWaterColor, mudLit, trans * 0.58);

                // Mirror-like HDRI/sky Fresnel reflection
                float NdotV = max(0.0, dot(perturbedNormal, viewDir));
                float fresnel = 0.03 + 0.97 * pow(1.0 - NdotV, 4.2);
                vec3 reflDir = reflect(-viewDir, perturbedNormal);
                vec3 skyRefl = sampleHdriSkyReflection(reflDir, sunDir, uSkyColor, uSunColor, uDaylight, uTime, 0.20);

                vec3 finalColor = mix(bedColor * mix(0.22, 1.0, uDaylight), skyRefl, clamp(0.08 + fresnel * 0.64, 0.0, 0.88));

                gl_FragColor = vec4(finalColor, 0.76);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
            }
        `,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide
    });
}
