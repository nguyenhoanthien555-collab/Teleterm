import * as THREE from '/vendor/three/build/three.module.js';

/**
 * TELETERM 3D — GHIBLI SKY DOME & TWINKLING STARFIELD SYSTEM
 * Milestone 3: Dynamic Celestial Traversal & Ghibli Atmosphere
 *
 * Implements:
 * 1. Custom WebGL ShaderMaterial with Rayleigh/Mie scattering mapped to inverted sphere (R=750m)
 * 2. Painted Ghibli color banding (stepped threshold quantization mimicking watercolor brush strokes)
 * 3. Solar & Lunar celestial discs with forward Mie scattering and atmospheric corona
 * 4. Spherical point cloud starfield (1,200 stars) with localized non-uniform harmonic twinkling
 * 5. Smooth daytime-to-nighttime crossfade driven by sun elevation
 */

export class GhibliSkyDome {
    constructor(scene) {
        this.scene = scene;
        this.group = new THREE.Group();
        this.group.name = 'GhibliSkyDomeGroup';

        this.skyMesh = null;
        this.starfield = null;
        this.timeOfDay = 12.0;

        this.initSkyShader();
        this.initStarfield();

        if (this.scene) {
            this.scene.add(this.group);
        }

        if (typeof window !== 'undefined') {
            window.ghibliSkyDome = this;
        }
    }

    initSkyShader() {
        const skyGeo = new THREE.SphereGeometry(750, 36, 24);
        let clouds;
        if (typeof document !== 'undefined') {
            const cloudCanvas = document.createElement('canvas');
            cloudCanvas.width = 256;
            cloudCanvas.height = 128;
            const paint = cloudCanvas.getContext('2d');
            paint.fillStyle = '#000';
            paint.fillRect(0, 0, 256, 128);
            let seed = 6242;
            const random = () => {
                seed = (seed * 1664525 + 1013904223) >>> 0;
                return seed / 4294967296;
            };
            for (let index = 0; index < 54; index++) {
                const x = random() * 256;
                const y = random() * 128;
                const size = 8 + random() * 24;
                paint.save();
                paint.translate(x, y);
                paint.scale(1.75, 0.57);
                for (const offset of [-256 / 1.75, 0, 256 / 1.75]) {
                    const cloud = paint.createRadialGradient(offset, 0, 0, offset, 0, size);
                    cloud.addColorStop(0, 'rgba(255,255,255,0.56)');
                    cloud.addColorStop(0.42, 'rgba(255,255,255,0.22)');
                    cloud.addColorStop(1, 'rgba(255,255,255,0)');
                    paint.fillStyle = cloud;
                    paint.fillRect(offset - size, -size, size * 2, size * 2);
                }
                paint.restore();
            }
            clouds = new THREE.CanvasTexture(cloudCanvas);
            clouds.wrapS = THREE.RepeatWrapping;
        } else {
            clouds = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
            clouds.needsUpdate = true;
        }

        const uniforms = {
            uSunPosition: { value: new THREE.Vector3(0, 1, 0) },
            uTime: { value: 0.0 },
            uSkyTopColor: { value: new THREE.Color(0x1976d2) },
            uSkyHorizonColor: { value: new THREE.Color(0xbbdefb) },
            uSkyGroundColor: { value: new THREE.Color(0x334155) },
            uSunGlowColor: { value: new THREE.Color(0xfff3d6) },
            uCloudMask: { value: clouds },
            uNightFactor: { value: 0.0 },
            uKatawareFactor: { value: 0.0 },
            uAerialPerspective: { value: 1.0 },
            uRayleighStrength: { value: 1.0 },
            uMieAnisotropy: { value: 0.76 }
        };

        const vertexShader = `
            varying vec3 vWorldPosition;

            void main() {
                vec4 worldPos = modelMatrix * vec4(position, 1.0);
                vWorldPosition = worldPos.xyz;
                gl_Position = projectionMatrix * viewMatrix * worldPos;
            }
        `;

        const fragmentShader = `
            uniform vec3 uSunPosition;
            uniform vec3 uSkyTopColor;
            uniform vec3 uSkyHorizonColor;
            uniform vec3 uSkyGroundColor;
            uniform vec3 uSunGlowColor;
            uniform sampler2D uCloudMask;
            uniform float uNightFactor;
            uniform float uKatawareFactor;
            uniform float uTime;
            uniform float uAerialPerspective;
            uniform float uRayleighStrength;
            uniform float uMieAnisotropy;

            varying vec3 vWorldPosition;

            float hash21(vec2 p) {
                p = fract(p * vec2(127.1, 311.7));
                p += dot(p, p + 34.5);
                return fract(p.x * p.y);
            }

            float vnoise(vec2 p) {
                vec2 i = floor(p);
                vec2 f = fract(p);
                f = f * f * (3.0 - 2.0 * f);
                float a = hash21(i);
                float b = hash21(i + vec2(1.0, 0.0));
                float c = hash21(i + vec2(0.0, 1.0));
                float d = hash21(i + vec2(1.0, 1.0));
                return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
            }

            float fbm(vec2 p) {
                float v = 0.0;
                float a = 0.5;
                mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
                for (int i = 0; i < 5; i++) {
                    v += a * vnoise(p);
                    p = rot * p * 2.04 + vec2(11.3, 7.1);
                    a *= 0.5;
                }
                return v;
            }

            // Seamless cylindrical coordinate from azimuth so zero seam appears at +-PI
            vec2 seamFreeAz(float lon, float freq, float drift) {
                float ang = lon * 6.2831853 + drift;
                return vec2(cos(ang), sin(ang)) * freq;
            }

            void main() {
                vec3 dir = normalize(vWorldPosition - cameraPosition);
                vec3 sunDir = normalize(uSunPosition);
                float elevation = clamp(dir.y, 0.0, 1.0);
                float lon = atan(dir.z, dir.x) * 0.1591549;
                float daylight = smoothstep(-0.08, 0.14, sunDir.y);
                float golden = smoothstep(-0.06, 0.12, sunDir.y) * (1.0 - smoothstep(0.18, 0.46, sunDir.y));
                float duskGlow = clamp(max(uKatawareFactor, golden * 0.85), 0.0, 1.0);

                // 1. Rich Makoto Shinkai Sky Gradient (vivid cobalt zenith -> cerulean -> pearl-aqua horizon)
                vec3 shinkaiTop = vec3(0.04, 0.25, 0.72);
                vec3 shinkaiMid = vec3(0.16, 0.54, 0.92);
                vec3 shinkaiHor = vec3(0.68, 0.86, 0.96);
                vec3 daySky = mix(shinkaiHor, shinkaiMid, smoothstep(0.0, 0.28, elevation));
                daySky = mix(daySky, shinkaiTop, smoothstep(0.22, 0.82, elevation));

                vec3 baseSky = mix(uSkyHorizonColor, uSkyTopColor, 1.0 - exp(-elevation * 2.65));
                vec3 skyColor = mix(baseSky, daySky, daylight * (1.0 - uNightFactor) * 0.78);

                // Golden Hour & Dawn alpenglow wash
                if (golden > 0.001 && uNightFactor < 0.85) {
                    vec3 goldHor = vec3(1.00, 0.66, 0.36);
                    vec3 goldMid = vec3(0.84, 0.46, 0.54);
                    vec3 goldTop = vec3(0.14, 0.26, 0.62);
                    vec3 gSky = mix(goldHor, goldMid, smoothstep(0.0, 0.22, elevation));
                    gSky = mix(gSky, goldTop, smoothstep(0.20, 0.72, elevation));
                    skyColor = mix(skyColor, gSky, golden * 0.48 * (1.0 - uKatawareFactor * 0.7));
                }

                // Kataware-doki (17:30-18:45) molten twilight gradient
                if (uKatawareFactor > 0.001) {
                    vec3 kataZenith = vec3(0.045, 0.095, 0.36);
                    vec3 kataMid = vec3(0.46, 0.16, 0.52);
                    vec3 kataRose = vec3(0.96, 0.30, 0.34);
                    vec3 kataAmber = vec3(1.0, 0.54, 0.16);
                    vec3 kataSky = mix(kataAmber, kataRose, smoothstep(0.0, 0.13, elevation));
                    kataSky = mix(kataSky, kataMid, smoothstep(0.09, 0.34, elevation));
                    kataSky = mix(kataSky, kataZenith, smoothstep(0.30, 0.78, elevation));
                    skyColor = mix(skyColor, kataSky, uKatawareFactor * 0.90);
                }

                // Velvet starry night gradient + sweeping diagonal Milky Way nebula band
                if (uNightFactor > 0.01 && dir.y > -0.02) {
                    vec3 nightZenith = vec3(0.012, 0.024, 0.078);
                    vec3 nightMid = vec3(0.028, 0.052, 0.145);
                    vec3 nightHor = vec3(0.072, 0.105, 0.215);
                    vec3 nSky = mix(nightHor, nightMid, smoothstep(0.0, 0.26, elevation));
                    nSky = mix(nSky, nightZenith, smoothstep(0.22, 0.78, elevation));

                    // Sweeping Milky Way band angled across the zenith
                    vec3 mwAxis = normalize(vec3(0.42, 0.62, -0.66));
                    float mwDist = abs(dot(dir, mwAxis));
                    float mwBand = exp(-mwDist * mwDist * 13.5) * smoothstep(0.04, 0.26, elevation);
                    vec2 mwUv = vec2(dot(dir, vec3(0.75, 0.15, 0.64)), dir.y) * 5.2;
                    float mwNeb = fbm(mwUv + vec2(0.0, uTime * 0.002));
                    float mwDust = fbm(mwUv * 2.1 + 4.3);
                    vec3 mwCol = mix(vec3(0.09, 0.14, 0.38), vec3(0.34, 0.24, 0.58), mwNeb);
                    mwCol = mix(mwCol, vec3(0.18, 0.52, 0.78), smoothstep(0.55, 0.85, mwNeb) * 0.65);
                    mwCol *= smoothstep(0.26, 0.78, mwNeb) * (1.0 - smoothstep(0.58, 0.90, mwDust) * 0.55);
                    nSky += mwCol * mwBand * 0.95;

                    skyColor = mix(skyColor, nSky, uNightFactor * 0.92);
                }

                // Ground bounce below horizon
                skyColor = mix(skyColor, uSkyGroundColor, smoothstep(0.0, 0.53, -dir.y));

                // 2. Physical Rayleigh + Henyey-Greenstein Mie Aerial Perspective & Solar Horizon Glow
                float cosSun = dot(dir, sunDir);
                float viewAirMass = 1.0 / (max(elevation, 0.0) + 0.145 * pow(max(elevation * 90.0 + 6.07995, 1.0), -1.253));
                float sunAirMass = 1.0 / (max(sunDir.y, 0.0) + 0.15);

                // Rayleigh wavelength-dependent atmospheric scatter (deep azure zenith -> luminous horizon veil)
                float rayleighPhase = 0.75 * (1.0 + cosSun * cosSun);
                vec3 betaRayleigh = vec3(0.24, 0.56, 1.0);
                vec3 sunExtinction = exp(-vec3(0.065, 0.14, 0.28) * min(sunAirMass, 6.5));
                float horizonAirBelt = (1.0 - exp(-viewAirMass * 0.22)) * smoothstep(-0.06, 0.04, dir.y);
                vec3 rayleighAerial = betaRayleigh * rayleighPhase * horizonAirBelt * 0.16 * daylight * (1.0 - uNightFactor) * uRayleighStrength;

                // Henyey-Greenstein Mie forward-scattering aureole & sun-azimuth horizon glow
                float g = clamp(uMieAnisotropy, 0.35, 0.92);
                float g2 = g * g;
                float miePhase = (1.0 - g2) / (12.56637 * pow(max(0.004, 1.0 + g2 - 2.0 * g * cosSun), 1.5));
                float mieTight = clamp(miePhase * 0.18, 0.0, 2.2);
                float sunHorizonWrap = exp(-elevation * mix(9.2, 4.8, duskGlow)) * smoothstep(-0.08, 0.04, dir.y);
                vec3 mieTint = mix(uSunGlowColor, mix(vec3(1.0, 0.74, 0.42), vec3(1.0, 0.44, 0.22), duskGlow), clamp((sunAirMass - 1.0) * 0.22, 0.0, 1.0));
                vec3 mieHorizonGlow = mieTint * sunExtinction * (mieTight * (0.20 + 0.34 * duskGlow) + sunHorizonWrap * pow(max(0.0, cosSun * 0.5 + 0.5), 3.0) * (0.18 + 0.28 * duskGlow)) * daylight;

                // Subtle anti-solar Belt of Venus rose-lavender aerial band during low sun elevation
                float antiSolar = pow(max(0.0, -cosSun * 0.5 + 0.5), 2.5) * exp(-elevation * 7.5) * duskGlow * (1.0 - uNightFactor);
                vec3 beltOfVenus = vec3(0.86, 0.48, 0.68) * antiSolar * 0.18;

                float forwardScatter = pow(max(0.0, cosSun), 8.0);
                float rayAz = atan(dir.z - sunDir.z, dir.x - sunDir.x);
                float crepuscular = pow(max(0.0, cos(rayAz * 9.0 + uTime * 0.04) * 0.5 + 0.5), 4.0)
                    * pow(max(0.0, cosSun), 5.0) * (1.0 - smoothstep(0.05, 0.52, elevation)) * daylight * (0.11 + 0.14 * duskGlow);
                skyColor += (rayleighAerial + mieHorizonGlow + beltOfVenus) * uAerialPerspective;
                skyColor += uSunGlowColor * (forwardScatter * 0.12 * daylight + crepuscular);

                // 3. Broad, Rounded Makoto Shinkai Cauliflower Cumulus Cloud Banks
                if (dir.y > -0.02) {
                    vec2 towerAz = seamFreeAz(lon, 1.35, uTime * 0.004);
                    float towerSeed = fbm(towerAz * 0.72 + vec2(3.7, -1.9));
                    float peakSeed = fbm(towerAz * 1.45 + vec2(-2.4, 5.1));
                    // Broad, gentle cumulus bank envelope with crisp open sky between cloud banks
                    float towerMask = smoothstep(0.38, 0.70, towerSeed);
                    float domeCrown = mix(towerMask, sqrt(towerMask), 0.5);
                    float towerTop = mix(0.055, 0.205, domeCrown) + peakSeed * 0.055 * towerMask;
                    float flatBase = 0.044 + fbm(towerAz * 1.85 + vec2(1.2, -0.6)) * 0.016;

                    // Smooth dome falloff + isotropic seam-free cauliflower billow puffs (no spiky peaks!)
                    float baseEnv = smoothstep(flatBase - 0.022, flatBase + 0.036, elevation);
                    float topEnv = clamp(1.0 - smoothstep(flatBase + 0.024, towerTop + 0.028, elevation), 0.0, 1.0);
                    float domeEnv = baseEnv * mix(topEnv, sqrt(topEnv), 0.55);
                    float bankPresence = smoothstep(0.16, 0.56, towerMask);

                    vec2 puffAz = seamFreeAz(lon, 2.1, uTime * 0.004);
                    float billowA = fbm(puffAz * 1.25 + vec2(0.0, elevation * 4.8));
                    float billowB = fbm(puffAz * 1.25 + vec2(elevation * 4.8, 0.0) + vec2(7.3, -4.1));
                    float billow = 0.52 * billowA + 0.48 * billowB;
                    float detail = fbm(puffAz * 2.55 + vec2(-elevation * 8.6, elevation * 8.6) + vec2(3.1, 8.7));
                    float cloudField = domeEnv * bankPresence * (0.28 + 0.78 * billow + 0.24 * detail);

                    // Soft painterly cumulus alpha with gentle lower-horizon clearance for coastal silhouettes
                    float lowHorizonClear = smoothstep(0.032, 0.095, elevation);
                    float cloudAlpha = smoothstep(0.32, 0.62, cloudField)
                        * (1.0 - smoothstep(0.27, 0.35, elevation)) * lowHorizonClear;

                    // Directional light estimate toward sun & puff crown for soft 3D cumulus volume
                    vec2 sunAzOffset = normalize(sunDir.xz + vec2(0.0001)) * 0.14;
                    float sampleUpA = fbm(puffAz * 1.25 + vec2(sunAzOffset.x, (elevation + 0.032) * 4.8));
                    float sampleUpB = fbm(puffAz * 1.25 + vec2((elevation + 0.032) * 4.8, sunAzOffset.y) + vec2(7.3, -4.1));
                    float sampleUp = 0.52 * sampleUpA + 0.48 * sampleUpB;
                    float crestLight = clamp((elevation - flatBase) / max(0.06, towerTop - flatBase), 0.0, 1.0);
                    float litFactor = clamp(0.22 + crestLight * 0.62 + (billow - sampleUp) * 1.35 + max(0.0, cosSun) * 0.22, 0.0, 1.0);
                    float shadeStep = smoothstep(0.20, 0.60, litFactor);
                    float brightStep = smoothstep(0.56, 0.88, litFactor);

                    // Luminous yet soft palettes (avoids blowing out western headland lighthouse contrast)
                    vec3 dayShadow = vec3(0.46, 0.57, 0.76);
                    vec3 dayMid = vec3(0.70, 0.78, 0.88);
                    vec3 dayCrest = vec3(0.86, 0.88, 0.90);

                    vec3 duskShadow = vec3(0.28, 0.18, 0.42);
                    vec3 duskMid = vec3(0.78, 0.38, 0.50);
                    vec3 duskCrest = vec3(0.96, 0.72, 0.48);

                    vec3 nightShadow = vec3(0.032, 0.045, 0.10);
                    vec3 nightMid = vec3(0.08, 0.11, 0.21);
                    vec3 nightCrest = vec3(0.22, 0.29, 0.44);

                    vec3 cShadow = mix(dayShadow, duskShadow, duskGlow);
                    vec3 cMid = mix(dayMid, duskMid, duskGlow);
                    vec3 cCrest = mix(dayCrest, duskCrest, duskGlow);

                    cShadow = mix(cShadow, nightShadow, uNightFactor);
                    cMid = mix(cMid, nightMid, uNightFactor);
                    cCrest = mix(cCrest, nightCrest, uNightFactor);

                    vec3 cloudCol = mix(cShadow, cMid, shadeStep);
                    cloudCol = mix(cloudCol, cCrest, brightStep);

                    // Subtle silver-lining forward scattering along thin sun-facing cumulus rims
                    float rimMask = cloudAlpha * (1.0 - smoothstep(0.46, 0.78, cloudField));
                    vec3 rimTint = mix(vec3(0.96, 0.94, 0.88), vec3(1.0, 0.68, 0.42), duskGlow);
                    rimTint = mix(rimTint, vec3(0.55, 0.70, 0.92), uNightFactor);
                    cloudCol += rimTint * rimMask * (0.08 + 0.22 * pow(max(0.0, cosSun), 6.0));

                    // Layer 4: High-Altitude Wind-Swept Cirrus Wisps (elev 0.24..0.88)
                    vec2 cirrusAz = seamFreeAz(lon, 1.55, uTime * 0.0022);
                    vec2 cPlane = cirrusAz / (0.28 + elevation * 1.15);
                    float cStreak = fbm(vec2(cPlane.x * 2.6 + cPlane.y * 0.9, cPlane.y * 6.8 - cPlane.x * 1.1));
                    float cirrusMask = smoothstep(0.58, 0.82, cStreak)
                        * smoothstep(0.20, 0.36, elevation) * (1.0 - smoothstep(0.74, 0.95, elevation));
                    vec3 cirrusTint = mix(vec3(0.84, 0.88, 0.94), vec3(0.98, 0.66, 0.56), duskGlow);
                    cirrusTint = mix(cirrusTint, vec3(0.18, 0.25, 0.42), uNightFactor);
                    skyColor = mix(skyColor, cirrusTint, cirrusMask * (0.42 - 0.24 * uNightFactor));

                    // Blend rounded cumulus cloud banks softly over sky & cirrus
                    float castleOpacity = cloudAlpha * mix(0.78, 0.42, uNightFactor);
                    skyColor = mix(skyColor, cloudCol, castleOpacity);

                    // Delicate Rayleigh/Mie atmospheric horizon aerial veil without washing out distant silhouettes
                    float horBaseHaze = (1.0 - smoothstep(0.0, 0.072, elevation)) * (0.26 + 0.10 * duskGlow) * uAerialPerspective;
                    vec3 hazeCol = mix(uSkyHorizonColor, mix(vec3(0.98, 0.68, 0.44), uSunGlowColor, 0.35), duskGlow * 0.65);
                    hazeCol += mieTint * pow(max(0.0, cosSun), 4.0) * 0.22 * daylight * (1.0 - uNightFactor);
                    hazeCol = mix(hazeCol, vec3(0.075, 0.11, 0.22), uNightFactor);
                    skyColor = mix(skyColor, hazeCol, clamp(horBaseHaze, 0.0, 0.55));
                }

                // Sun & Moon crisp celestial discs
                float mieCorona = pow(max(0.0, cosSun), 28.0) * 0.28 * daylight;
                float sunDisc = smoothstep(0.9989, 0.9996, cosSun) * 1.35 * daylight;
                vec3 finalColor = skyColor + uSunGlowColor * (mieCorona + sunDisc);

                // Twin Tiamat Comet streaking directly above Itomori Crater during Kataware-doki (+0 draw calls!)
                if (uKatawareFactor > 0.001 && dir.y > 0.02) {
                    vec3 cometHead = normalize(vec3(0.45, 0.42, -0.78));
                    float cosComet = dot(dir, cometHead);
                    if (cosComet > 0.45) {
                        vec3 tailSeed = normalize(vec3(-0.56, 0.68, 0.24));
                        vec3 tDir = normalize(tailSeed - cometHead * dot(tailSeed, cometHead));
                        vec3 tPerp = normalize(cross(cometHead, tDir));

                        vec3 dOff = dir - cometHead * cosComet;
                        float along = dot(dOff, tDir);
                        float across = dot(dOff, tPerp);
                        float r2 = along * along + across * across;

                        float primaryCore = exp(-r2 * 5200.0);
                        float primaryHalo = exp(-r2 * 420.0);
                        float starCross = exp(-abs(along) * 140.0) * exp(-abs(across) * 26.0) * 0.45
                            + exp(-abs(across) * 140.0) * exp(-abs(along) * 26.0) * 0.45;

                        float tailLen = max(0.0, along);
                        float tailWidth = 0.0075 + tailLen * 0.082;
                        float tailMask = smoothstep(-0.004, 0.014, along) * exp(-tailLen * 6.0);
                        float tailCore = exp(-pow(across / (tailWidth * 0.42), 2.0)) * tailMask;
                        float tailDust = exp(-pow(across / tailWidth, 2.0)) * tailMask;
                        float tailShimmer = 0.88 + 0.12 * sin(tailLen * 84.0 - uTime * 2.4 + across * 40.0);

                        vec3 primaryCol = vec3(0.90, 0.99, 1.0) * (primaryCore * 2.3 + starCross)
                            + vec3(0.42, 0.85, 1.0) * (primaryHalo * 0.84 + tailCore * 1.15 * tailShimmer)
                            + vec3(0.56, 0.60, 1.0) * (tailDust * 0.50 * tailShimmer);

                        vec2 fragOrigin = vec2(0.052, -0.026);
                        vec2 df = vec2(along, across) - fragOrigin;
                        float fR2 = dot(df, df);
                        float fragCore = exp(-fR2 * 7600.0);
                        float fragHalo = exp(-fR2 * 780.0);

                        float splitAlong = max(0.0, df.x);
                        float splitCurve = df.y + splitAlong * 0.24 + splitAlong * splitAlong * 0.85;
                        float splitWidth = 0.0055 + splitAlong * 0.064;
                        float splitMask = smoothstep(-0.003, 0.012, df.x) * exp(-splitAlong * 8.0);
                        float splitCore = exp(-pow(splitCurve / (splitWidth * 0.45), 2.0)) * splitMask;
                        float splitDust = exp(-pow(splitCurve / splitWidth, 2.0)) * splitMask;

                        vec3 fragCol = vec3(1.0, 0.84, 0.46) * (fragCore * 2.0)
                            + vec3(1.0, 0.34, 0.26) * (fragHalo * 0.78 + splitCore * 1.02)
                            + vec3(0.98, 0.56, 0.24) * (splitDust * 0.52);

                        float horizFade = smoothstep(0.02, 0.14, elevation);
                        finalColor += (primaryCol + fragCol) * uKatawareFactor * horizFade;
                    }
                }

                // Luminous Lunar Disc & Silvery Corona
                vec3 moonDir = -sunDir;
                float cosMoon = dot(dir, moonDir);
                float moonDisc = smoothstep(0.9991, 0.99965, cosMoon) * 1.15 * uNightFactor;
                float moonHalo = pow(max(0.0, cosMoon), 22.0) * 0.22 * uNightFactor;
                finalColor += vec3(0.84, 0.92, 1.0) * (moonDisc + moonHalo);

                gl_FragColor = vec4(finalColor, 1.0);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
            }
        `;

        this.skyMaterial = new THREE.ShaderMaterial({
            uniforms,
            vertexShader,
            fragmentShader,
            side: THREE.BackSide,
            depthWrite: false,
            fog: false
        });

        this.skyMesh = new THREE.Mesh(skyGeo, this.skyMaterial);
        this.skyMesh.renderOrder = -100;
        this.group.add(this.skyMesh);
    }

    initStarfield() {
        const starCount = 1800;
        const starGeo = new THREE.BufferGeometry();

        const positions = new Float32Array(starCount * 3);
        const twinkleFreqs = new Float32Array(starCount);
        const twinklePhases = new Float32Array(starCount);
        const starSizes = new Float32Array(starCount);
        const starColors = new Float32Array(starCount * 3);

        const radius = 740;
        const palette = [
            [0.95, 0.97, 1.0],
            [0.78, 0.88, 1.0],
            [1.0, 0.91, 0.78],
            [1.0, 0.80, 0.86],
            [0.82, 0.96, 1.0]
        ];

        for (let i = 0; i < starCount; i++) {
            const phi = Math.acos(THREE.MathUtils.randFloat(0.06, 0.99));
            const theta = THREE.MathUtils.randFloat(0, Math.PI * 2);

            positions[i * 3 + 0] = radius * Math.sin(phi) * Math.cos(theta);
            positions[i * 3 + 1] = radius * Math.cos(phi);
            positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);

            twinkleFreqs[i] = THREE.MathUtils.randFloat(1.3, 4.2);
            twinklePhases[i] = THREE.MathUtils.randFloat(0, Math.PI * 2);
            starSizes[i] = i < 160 ? THREE.MathUtils.randFloat(5.2, 8.2) : THREE.MathUtils.randFloat(2.0, 4.4);
            const tint = palette[i % palette.length];
            starColors[i * 3 + 0] = tint[0];
            starColors[i * 3 + 1] = tint[1];
            starColors[i * 3 + 2] = tint[2];
        }

        starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        starGeo.setAttribute('aFreq', new THREE.BufferAttribute(twinkleFreqs, 1));
        starGeo.setAttribute('aPhase', new THREE.BufferAttribute(twinklePhases, 1));
        starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSizes, 1));
        starGeo.setAttribute('aColor', new THREE.BufferAttribute(starColors, 3));

        const starUniforms = {
            uTime: { value: 0.0 },
            uNightFactor: { value: 0.0 }
        };

        const starVertexShader = `
            attribute float aFreq;
            attribute float aPhase;
            attribute float aSize;
            attribute vec3 aColor;

            uniform float uTime;
            uniform float uNightFactor;

            varying float vAlpha;
            varying vec3 vColor;

            void main() {
                float twinkle = 0.62 + 0.38 * sin(uTime * aFreq + aPhase);
                vAlpha = twinkle * smoothstep(0.05, 0.65, uNightFactor);
                vColor = aColor;

                vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
                gl_PointSize = aSize * (300.0 / max(1.0, -mvPosition.z)) * (0.82 + 0.18 * twinkle);
                gl_Position = projectionMatrix * mvPosition;
            }
        `;

        const starFragmentShader = `
            varying float vAlpha;
            varying vec3 vColor;

            void main() {
                if (vAlpha <= 0.01) discard;
                vec2 coord = gl_PointCoord - vec2(0.5);
                float dist = length(coord);
                if (dist > 0.5) discard;

                float core = smoothstep(0.24, 0.0, dist);
                float halo = pow(max(0.0, 1.0 - dist * 2.0), 2.8) * 0.55;
                gl_FragColor = vec4(vColor, (core + halo) * vAlpha);
            }
        `;

        this.starMaterial = new THREE.ShaderMaterial({
            uniforms: starUniforms,
            vertexShader: starVertexShader,
            fragmentShader: starFragmentShader,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending
        });

        this.starfield = new THREE.Points(starGeo, this.starMaterial);
        this.group.add(this.starfield);
    }

    /**
     * Tune Rayleigh + Mie aerial perspective strength (e.g. boosted slightly in Realism preset).
     */
    setAtmosphericPreset(options = {}) {
        if (!this.skyMaterial?.uniforms) return;
        const u = this.skyMaterial.uniforms;
        if (typeof options.aerialPerspective === 'number' && u.uAerialPerspective) {
            u.uAerialPerspective.value = options.aerialPerspective;
        }
        if (typeof options.rayleighStrength === 'number' && u.uRayleighStrength) {
            u.uRayleighStrength.value = options.rayleighStrength;
        }
        if (typeof options.mieAnisotropy === 'number' && u.uMieAnisotropy) {
            u.uMieAnisotropy.value = options.mieAnisotropy;
        }
    }

    /**
     * Updates celestial shader uniforms based on sun position and time-of-day
     */
    update(delta, sunDir, timeOfDay, atmosphereColors = null, katawareFactor = null) {
        this.timeOfDay = timeOfDay;

        // 1. Calculate night factor (1.0 at midnight, 0.0 at midday)
        // Twilight transition between 17:30 and 20:00 (sunset), and 05:00 and 07:30 (sunrise)
        let nightFactor = 0.0;
        if (timeOfDay >= 20.0 || timeOfDay < 5.0) {
            nightFactor = 1.0;
        } else if (timeOfDay >= 17.5 && timeOfDay < 20.0) {
            nightFactor = (timeOfDay - 17.5) / 2.5; // Smoothstep to night
        } else if (timeOfDay >= 5.0 && timeOfDay < 7.5) {
            nightFactor = 1.0 - ((timeOfDay - 5.0) / 2.5); // Smoothstep to day
        }

        const resolvedKataware = typeof katawareFactor === 'number'
            ? katawareFactor
            : THREE.MathUtils.smoothstep(timeOfDay, 17.5, 17.95) * (1.0 - THREE.MathUtils.smoothstep(timeOfDay, 18.4, 18.75));

        const nowSec = performance.now() / 1000.0;

        if (this.skyMaterial) {
            this.skyMaterial.uniforms.uTime.value = nowSec;
            this.skyMaterial.uniforms.uNightFactor.value = nightFactor;
            this.skyMaterial.uniforms.uKatawareFactor.value = resolvedKataware;

            if (sunDir) {
                this.skyMaterial.uniforms.uSunPosition.value.copy(sunDir);
            }

            if (atmosphereColors) {
                if (atmosphereColors.skyTop) this.skyMaterial.uniforms.uSkyTopColor.value.copy(atmosphereColors.skyTop);
                if (atmosphereColors.skyHorizon) this.skyMaterial.uniforms.uSkyHorizonColor.value.copy(atmosphereColors.skyHorizon);
                if (atmosphereColors.sunColor) this.skyMaterial.uniforms.uSunGlowColor.value.copy(atmosphereColors.sunColor);
            }
        }

        if (this.starMaterial) {
            this.starMaterial.uniforms.uTime.value = nowSec;
            this.starMaterial.uniforms.uNightFactor.value = nightFactor;
        }
    }
}
