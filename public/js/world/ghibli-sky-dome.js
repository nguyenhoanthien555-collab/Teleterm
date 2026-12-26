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
        const clouds = new THREE.CanvasTexture(cloudCanvas);
        clouds.wrapS = THREE.RepeatWrapping;

        const uniforms = {
            uSunPosition: { value: new THREE.Vector3(0, 1, 0) },
            uTime: { value: 0.0 },
            uSkyTopColor: { value: new THREE.Color(0x1976d2) },
            uSkyHorizonColor: { value: new THREE.Color(0xbbdefb) },
            uSkyGroundColor: { value: new THREE.Color(0x334155) },
            uSunGlowColor: { value: new THREE.Color(0xfff3d6) },
            uCloudMask: { value: clouds },
            uNightFactor: { value: 0.0 },
            uKatawareFactor: { value: 0.0 }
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

            varying vec3 vWorldPosition;

            void main() {
                vec3 dir = normalize(vWorldPosition - cameraPosition);
                float elevation = clamp(dir.y, 0.0, 1.0);
                vec3 skyColor = mix(uSkyHorizonColor, uSkyTopColor, 1.0 - exp(-elevation * 2.55));

                // Kataware-doki (17:30-18:45) Makoto Shinkai twilight enrichment:
                // deep cobalt zenith -> luminous violet-magenta mid-sky -> molten amber-gold horizon
                if (uKatawareFactor > 0.001) {
                    vec3 kataZenith = vec3(0.06, 0.13, 0.44);
                    vec3 kataMid = vec3(0.50, 0.21, 0.56);
                    vec3 kataRose = vec3(0.95, 0.34, 0.34);
                    vec3 kataAmber = vec3(1.0, 0.56, 0.18);

                    vec3 kataSky = mix(kataAmber, kataRose, smoothstep(0.0, 0.12, elevation));
                    kataSky = mix(kataSky, kataMid, smoothstep(0.08, 0.34, elevation));
                    kataSky = mix(kataSky, kataZenith, smoothstep(0.30, 0.78, elevation));
                    skyColor = mix(skyColor, kataSky, uKatawareFactor * 0.86);
                }

                skyColor = mix(skyColor, uSkyGroundColor, smoothstep(0.0, 0.53, -dir.y));

                float longitude = atan(dir.z, dir.x) * 0.159155;
                vec2 cloudUv = vec2(longitude + 0.5 + uTime * 0.00040, elevation);
                float cloud = texture2D(uCloudMask, cloudUv).r;
                float cloudLayer = smoothstep(0.045, 0.18, elevation) * (1.0 - smoothstep(0.54, 0.91, elevation));
                vec3 cloudTint = mix(uSkyHorizonColor * 0.72, vec3(0.88, 0.88, 0.83), 0.46);
                vec3 kataCloudTint = mix(vec3(1.0, 0.62, 0.36), vec3(0.84, 0.44, 0.64), smoothstep(0.10, 0.42, elevation));
                cloudTint = mix(cloudTint, kataCloudTint, uKatawareFactor * 0.80);
                skyColor = mix(skyColor, cloudTint, cloud * cloudLayer * (0.78 - 0.51 * uNightFactor));

                vec3 sunDir = normalize(uSunPosition);
                float cosSun = dot(dir, sunDir);
                float daylight = smoothstep(-0.07, 0.08, sunDir.y);
                float mieCorona = pow(max(0.0, cosSun), 24.0) * 0.24 * daylight;
                float sunDisc = smoothstep(0.9990, 0.9997, cosSun) * 1.08 * daylight;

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

                        // Primary radiant cyan-white Tiamat nucleus + soft coma + diffraction star glints
                        float primaryCore = exp(-r2 * 5200.0);
                        float primaryHalo = exp(-r2 * 420.0);
                        float starCross = exp(-abs(along) * 140.0) * exp(-abs(across) * 26.0) * 0.42
                            + exp(-abs(across) * 140.0) * exp(-abs(along) * 26.0) * 0.42;

                        // Primary gracefully fanning ion/dust tail
                        float tailLen = max(0.0, along);
                        float tailWidth = 0.0075 + tailLen * 0.078;
                        float tailMask = smoothstep(-0.004, 0.014, along) * exp(-tailLen * 6.4);
                        float tailCore = exp(-pow(across / (tailWidth * 0.42), 2.0)) * tailMask;
                        float tailDust = exp(-pow(across / tailWidth, 2.0)) * tailMask;
                        float tailShimmer = 0.88 + 0.12 * sin(tailLen * 84.0 - uTime * 2.4 + across * 40.0);

                        vec3 primaryCol = vec3(0.88, 0.98, 1.0) * (primaryCore * 2.1 + starCross)
                            + vec3(0.44, 0.84, 1.0) * (primaryHalo * 0.78 + tailCore * 1.05 * tailShimmer)
                            + vec3(0.54, 0.62, 0.98) * (tailDust * 0.46 * tailShimmer);

                        // Splitting crimson-amber Tiamat fragment curving downward from the primary nucleus
                        vec2 fragOrigin = vec2(0.052, -0.026);
                        vec2 df = vec2(along, across) - fragOrigin;
                        float fR2 = dot(df, df);
                        float fragCore = exp(-fR2 * 7600.0);
                        float fragHalo = exp(-fR2 * 780.0);

                        float splitAlong = max(0.0, df.x);
                        float splitCurve = df.y + splitAlong * 0.24 + splitAlong * splitAlong * 0.85;
                        float splitWidth = 0.0055 + splitAlong * 0.062;
                        float splitMask = smoothstep(-0.003, 0.012, df.x) * exp(-splitAlong * 8.2);
                        float splitCore = exp(-pow(splitCurve / (splitWidth * 0.45), 2.0)) * splitMask;
                        float splitDust = exp(-pow(splitCurve / splitWidth, 2.0)) * splitMask;

                        vec3 fragCol = vec3(1.0, 0.82, 0.44) * (fragCore * 1.85)
                            + vec3(1.0, 0.34, 0.26) * (fragHalo * 0.72 + splitCore * 0.95)
                            + vec3(0.98, 0.56, 0.24) * (splitDust * 0.48);

                        float horizFade = smoothstep(0.02, 0.14, elevation);
                        finalColor += (primaryCol + fragCol) * uKatawareFactor * horizFade;
                    }
                }

                // 3. Lunar Disc & Soft Silvery Moon Halo
                vec3 moonDir = -sunDir;
                float cosMoon = dot(dir, moonDir);
                float moonDisc = smoothstep(0.9992, 0.9997, cosMoon) * 0.85 * uNightFactor;
                float moonHalo = pow(max(0.0, cosMoon), 28.0) * 0.15 * uNightFactor;
                vec3 moonTint = vec3(0.82, 0.92, 1.0);

                finalColor += moonTint * (moonDisc + moonHalo);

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
        const starCount = 1200;
        const starGeo = new THREE.BufferGeometry();

        const positions = new Float32Array(starCount * 3);
        const twinkleFreqs = new Float32Array(starCount);
        const twinklePhases = new Float32Array(starCount);
        const starSizes = new Float32Array(starCount);

        const radius = 740;

        for (let i = 0; i < starCount; i++) {
            // Distribute across upper hemisphere (elevation y between 0.06 and 1.0)
            const phi = Math.acos(THREE.MathUtils.randFloat(0.06, 0.98));
            const theta = THREE.MathUtils.randFloat(0, Math.PI * 2);

            positions[i * 3 + 0] = radius * Math.sin(phi) * Math.cos(theta);
            positions[i * 3 + 1] = radius * Math.cos(phi);
            positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);

            twinkleFreqs[i] = THREE.MathUtils.randFloat(1.5, 4.0);
            twinklePhases[i] = THREE.MathUtils.randFloat(0, Math.PI * 2);
            starSizes[i] = THREE.MathUtils.randFloat(2.5, 5.0);
        }

        starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        starGeo.setAttribute('aFreq', new THREE.BufferAttribute(twinkleFreqs, 1));
        starGeo.setAttribute('aPhase', new THREE.BufferAttribute(twinklePhases, 1));
        starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSizes, 1));

        const starUniforms = {
            uTime: { value: 0.0 },
            uNightFactor: { value: 0.0 }
        };

        const starVertexShader = `
            attribute float aFreq;
            attribute float aPhase;
            attribute float aSize;

            uniform float uTime;
            uniform float uNightFactor;

            varying float vAlpha;

            void main() {
                // Non-uniform harmonic twinkle: sin(t * freq + phase)
                float twinkle = 0.65 + 0.35 * sin(uTime * aFreq + aPhase);
                vAlpha = twinkle * uNightFactor;

                vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
                gl_PointSize = aSize * (300.0 / -mvPosition.z) * (0.8 + 0.2 * twinkle);
                gl_Position = projectionMatrix * mvPosition;
            }
        `;

        const starFragmentShader = `
            varying float vAlpha;

            void main() {
                if (vAlpha <= 0.01) discard;

                // Circular anti-aliased star point
                vec2 coord = gl_PointCoord - vec2(0.5);
                float dist = length(coord);
                if (dist > 0.5) discard;

                float core = smoothstep(0.5, 0.0, dist);
                vec3 starColor = vec3(0.92, 0.96, 1.0);

                gl_FragColor = vec4(starColor, core * vAlpha);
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
