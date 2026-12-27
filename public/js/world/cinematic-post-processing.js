import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export const QUALITY_PRESETS = {
    REALISM: 'realism',
    ULTRA: 'ultra',
    HIGH: 'high',
    MEDIUM: 'medium',
    LOW: 'low'
};

/**
 * Tasteful Makoto Shinkai linear-HDR color grading presets.
 * Keeps defaults crisp and airy (vignette <= 0.14), preserving black depth & HDR headroom.
 */
export const SHINKAI_GRADING_PRESETS = Object.freeze({
    midday: Object.freeze({
        shadowTint: [0.04, 0.11, 0.21],
        shadowStrength: 0.16,
        highlightTint: [1.035, 1.012, 0.965],
        highlightStrength: 0.46,
        contrast: 1.03,
        saturation: 1.12,
        vignette: 0.10
    }),
    dawn: Object.freeze({
        shadowTint: [0.07, 0.08, 0.20],
        shadowStrength: 0.18,
        highlightTint: [1.055, 0.995, 0.945],
        highlightStrength: 0.52,
        contrast: 1.035,
        saturation: 1.13,
        vignette: 0.11
    }),
    kataware: Object.freeze({
        shadowTint: [0.08, 0.07, 0.22],
        shadowStrength: 0.22,
        highlightTint: [1.075, 1.005, 0.915],
        highlightStrength: 0.58,
        contrast: 1.045,
        saturation: 1.14,
        vignette: 0.13
    }),
    night: Object.freeze({
        shadowTint: [0.03, 0.08, 0.18],
        shadowStrength: 0.20,
        highlightTint: [1.04, 1.01, 0.95],
        highlightStrength: 0.44,
        contrast: 1.04,
        saturation: 1.10,
        vignette: 0.13
    }),
    sky_shrine_storm: Object.freeze({
        shadowTint: [0.04, 0.09, 0.18],
        shadowStrength: 0.20,
        highlightTint: [0.99, 1.015, 1.035],
        highlightStrength: 0.36,
        contrast: 1.035,
        saturation: 1.08,
        vignette: 0.12
    }),
    sky_shrine_sun: Object.freeze({
        shadowTint: [0.04, 0.11, 0.22],
        shadowStrength: 0.15,
        highlightTint: [1.05, 1.02, 0.955],
        highlightStrength: 0.52,
        contrast: 1.035,
        saturation: 1.13,
        vignette: 0.09
    }),
    ever_after: Object.freeze({
        shadowTint: [0.08, 0.05, 0.19],
        shadowStrength: 0.22,
        highlightTint: [1.07, 0.975, 0.94],
        highlightStrength: 0.54,
        contrast: 1.045,
        saturation: 1.14,
        vignette: 0.14
    })
});

export const ShinkaiFilmicGradeShader = {
    name: 'ShinkaiFilmicGradeShader',
    uniforms: {
        tDiffuse: { value: null },
        uShadowTint: { value: new THREE.Vector3(0.04, 0.11, 0.21) },
        uShadowStrength: { value: 0.16 },
        uHighlightTint: { value: new THREE.Vector3(1.035, 1.012, 0.965) },
        uHighlightStrength: { value: 0.46 },
        uContrast: { value: 1.03 },
        uSaturation: { value: 1.12 },
        uVignette: { value: 0.10 }
    },
    vertexShader: /* glsl */`
        varying vec2 vUv;
        void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
    `,
    fragmentShader: /* glsl */`
        uniform sampler2D tDiffuse;
        uniform vec3 uShadowTint;
        uniform float uShadowStrength;
        uniform vec3 uHighlightTint;
        uniform float uHighlightStrength;
        uniform float uContrast;
        uniform float uSaturation;
        uniform float uVignette;
        varying vec2 vUv;

        void main() {
            vec4 texel = texture2D(tDiffuse, vUv);
            vec3 col = max(texel.rgb, vec3(0.0));

            // Perceptual HDR-safe luminance guide (preserves full linear HDR peaks for OutputPass ACES)
            float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
            float tLuma = luma / (1.0 + luma);

            // 1. Subtle cool cyan-indigo shadow whisper (scales smoothly to zero at pure black)
            float blackProtect = smoothstep(0.002, 0.06, luma);
            float shadowWeight = pow(clamp(1.0 - tLuma * 1.95, 0.0, 1.0), 2.0) * blackProtect;
            col += uShadowTint * shadowWeight * uShadowStrength * (luma + 0.035);

            // 2. Warm golden-ivory highlight kiss (multiplicative so HDR highlights never clip)
            float highWeight = smoothstep(0.30, 0.85, tLuma);
            col *= mix(vec3(1.0), uHighlightTint, highWeight * uHighlightStrength);

            // 3. Gentle S-curve micro-contrast around linear 18% grey pivot with HDR peak protection
            float safeLuma = max(luma, 1e-5);
            float contrastLuma = pow(safeLuma / 0.18, uContrast) * 0.18;
            float hdrDamp = 1.0 / (1.0 + max(0.0, luma - 0.85) * 0.75);
            float targetLuma = mix(luma, contrastLuma, hdrDamp);
            col *= targetLuma / safeLuma;

            // 4. Soft saturation lift
            float postLuma = dot(col, vec3(0.2126, 0.7152, 0.0722));
            col = max(vec3(0.0), mix(vec3(postLuma), col, uSaturation));

            // 5. Delicate edge vignette (<= 0.14)
            vec2 centered = vUv - 0.5;
            float vig = 1.0 - smoothstep(0.24, 0.72, dot(centered, centered)) * min(uVignette, 0.14);
            col *= vig;

            gl_FragColor = vec4(col, texel.a);
        }
    `
};

export const REALISM_MOOD_TINTS = Object.freeze({
    midday: Object.freeze([1.0, 1.0, 1.0]),
    dawn: Object.freeze([1.022, 0.994, 0.968]),
    kataware: Object.freeze([1.035, 0.996, 0.948]),
    night: Object.freeze([0.972, 0.992, 1.028]),
    sky_shrine_storm: Object.freeze([0.978, 0.995, 1.022]),
    sky_shrine_sun: Object.freeze([1.015, 1.004, 0.982]),
    ever_after: Object.freeze([1.028, 0.982, 0.978])
});

/**
 * AAA Racing-Game Realism Optical Pass (Linear HDR, placed directly before OutputPass / AgX).
 * Combines:
 * - 4-tap Contrast Adaptive Sharpening (CAS, 0.28 strength) with halo clamping
 * - Local micro-contrast clarity & 18%-grey dynamic-range S-curve with HDR peak headroom
 * - Subtle neutral-cool shadow richness (zero cartoon pastel washout)
 * - Physical optical lens vignette (<= 0.14) & temporal-free photographic micro-grain (<= 0.008)
 */
export const RealismOpticalShader = {
    name: 'RealismOpticalShader',
    uniforms: {
        tDiffuse: { value: null },
        resolution: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
        uSharpness: { value: 0.28 },
        uContrast: { value: 1.15 },
        uSaturation: { value: 1.24 },
        uVibrance: { value: 0.24 },
        uExposure: { value: 1.0 },
        uVignette: { value: 0.12 },
        uGrain: { value: 0.0065 },
        uMoodTint: { value: new THREE.Vector3(1.0, 1.0, 1.0) }
    },
    vertexShader: /* glsl */`
        varying vec2 vUv;
        void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
    `,
    fragmentShader: /* glsl */`
        uniform sampler2D tDiffuse;
        uniform vec2 resolution;
        uniform float uSharpness;
        uniform float uContrast;
        uniform float uSaturation;
        uniform float uVibrance;
        uniform float uExposure;
        uniform float uVignette;
        uniform float uGrain;
        uniform vec3 uMoodTint;
        varying vec2 vUv;

        void main() {
            vec4 texel = texture2D(tDiffuse, vUv);
            vec3 c = max(texel.rgb, vec3(0.0));

            // 1. 4-tap Contrast Adaptive Sharpening (CAS) in Linear HDR with Reinhard weighting
            vec3 n = max(texture2D(tDiffuse, vUv + vec2(0.0, resolution.y)).rgb, vec3(0.0));
            vec3 s = max(texture2D(tDiffuse, vUv - vec2(0.0, resolution.y)).rgb, vec3(0.0));
            vec3 e = max(texture2D(tDiffuse, vUv + vec2(resolution.x, 0.0)).rgb, vec3(0.0));
            vec3 w = max(texture2D(tDiffuse, vUv - vec2(resolution.x, 0.0)).rgb, vec3(0.0));

            vec3 mn = min(min(min(n, s), min(e, w)), c);
            vec3 mx = max(max(max(n, s), max(e, w)), c);

            vec3 mnT = mn / (1.0 + mn);
            vec3 mxT = mx / (1.0 + mx);
            vec3 amp = clamp(min(mnT, 1.0 - mxT) / max(mxT, vec3(1e-4)), 0.0, 1.0);
            amp = sqrt(amp);

            float sharp = clamp(uSharpness, 0.0, 1.0);
            float peak = -1.0 / mix(8.0, 5.0, sharp);
            vec3 wCas = amp * peak;
            vec3 sharpened = (c + wCas * (n + s + e + w)) / max(vec3(1.0) + 4.0 * wCas, vec3(1e-4));
            vec3 col = clamp(sharpened, mn * 0.92, mx * 1.08);
            col = max(col, vec3(0.0));

            // 2. Local Micro-Contrast & Dynamic Range S-Curve (deep neutral-cool shadows, punchy AgX highlights)
            float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
            float avgLuma = dot((n + s + e + w) * 0.25, vec3(0.2126, 0.7152, 0.0722));
            float hdrDamp = 1.0 / (1.0 + max(0.0, luma - 0.90) * 0.85);

            // Subtle local clarity enhancement (micro-relief on roads, rails, bark, rivets)
            float localDelta = clamp((luma - avgLuma) * 0.14, -0.06, 0.09) * hdrDamp;
            float safeLuma = max(luma, 1e-5);
            float guidedLuma = max(0.0, luma + localDelta);

            // Dynamic range S-curve pivoted around linear 18% grey with full HDR specular preservation
            float contrastLuma = pow(max(guidedLuma, 1e-5) / 0.18, uContrast) * 0.18;
            float targetLuma = mix(guidedLuma, contrastLuma, hdrDamp);
            col *= targetLuma / safeLuma;

            // Whisper of rich cool-azure shadow depth & warm sunlit highlight kiss without crushing blacks
            float postLuma = dot(col, vec3(0.2126, 0.7152, 0.0722));
            float tLuma = postLuma / (1.0 + postLuma);
            float blackProtect = smoothstep(0.002, 0.055, postLuma);
            float shadowWeight = pow(clamp(1.0 - tLuma * 2.1, 0.0, 1.0), 2.0) * blackProtect;
            col += vec3(0.014, 0.036, 0.072) * shadowWeight * (postLuma + 0.02);

            float highWeight = smoothstep(0.32, 0.86, tLuma);
            col *= mix(vec3(1.0), vec3(1.035, 1.010, 0.955), highWeight * 0.42);

            // AgX-Punchy perceptual vibrance + saturation in Linear HDR (restores greens, skies & timber compressed by AgX)
            float satLuma = dot(col, vec3(0.2126, 0.7152, 0.0722));
            float maxChan = max(col.r, max(col.g, col.b));
            float minChan = min(col.r, min(col.g, col.b));
            float curSat = (maxChan > 1e-4) ? ((maxChan - minChan) / maxChan) : 0.0;
            float vibBoost = 1.0 + uVibrance * (1.0 - curSat) * smoothstep(0.015, 0.14, satLuma) * hdrDamp;
            float totalSat = uSaturation * vibBoost;
            col = max(vec3(0.0), mix(vec3(satLuma), col, totalSat));

            // Restrained physical exposure & mood color temperature response
            col *= max(uExposure, 0.0) * uMoodTint;

            // 3. Subtle Physical Optical Vignette (strictly <= 0.14)
            vec2 centered = vUv - 0.5;
            float vig = 1.0 - smoothstep(0.22, 0.76, dot(centered, centered)) * clamp(uVignette, 0.0, 0.14);
            col *= vig;

            // 4. Ultra-Fine Temporal-Free Filmic Grain (strictly <= 0.008)
            float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
            float grainMask = smoothstep(0.005, 0.08, postLuma) / (1.0 + postLuma * 0.85);
            col += vec3(ign * clamp(uGrain, 0.0, 0.008) * grainMask);

            gl_FragColor = vec4(max(col, vec3(0.0)), texel.a);
        }
    `
};

const FULLSCREEN_VERTEX_SHADER = /* glsl */`
    varying vec2 vUv;
    void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
`;

/**
 * HALF-RES BILATERAL GTAO (Ground-Truth Ambient Occlusion) PASS — Wave 1 Item 17
 * Renders a dedicated non-MSAA half-resolution Z-only prepass into a clean DepthTexture
 * (avoiding WebGL2 ANGLE MSAA depth sampling bugs & feedback loops), computes horizon-based
 * contact occlusion (radius 0.85m, strength 0.50, zero dark halos), runs a separable
 * depth-aware 7-tap bilateral blur, and composites smoothly into Linear HDR.
 */
export class HalfResBilateralGTAOPass extends Pass {
    constructor(scene, camera, width, height, options = {}) {
        super();
        this.scene = scene;
        this.camera = camera;
        this.needsSwap = true;
        this.enabled = false;
        this.strength = options.strength ?? 0.50;
        this.radius = options.radius ?? 0.85;

        const halfW = Math.max(1, Math.floor(width * 0.375));
        const halfH = Math.max(1, Math.floor(height * 0.375));
        this.halfWidth = halfW;
        this.halfHeight = halfH;
        this._traverseStack = [];

        // Dedicated non-MSAA half-res DepthTexture target (100% ANGLE/WebGL2 safe)
        const depthTexture = new THREE.DepthTexture(halfW, halfH);
        depthTexture.format = THREE.DepthFormat;
        depthTexture.type = THREE.UnsignedIntType;
        depthTexture.minFilter = THREE.NearestFilter;
        depthTexture.magFilter = THREE.NearestFilter;
        depthTexture.generateMipmaps = false;

        this.depthTarget = new THREE.WebGLRenderTarget(halfW, halfH, {
            minFilter: THREE.NearestFilter,
            magFilter: THREE.NearestFilter,
            format: THREE.RGBAFormat,
            type: THREE.UnsignedByteType,
            depthBuffer: true,
            stencilBuffer: false,
            generateMipmaps: false,
            samples: 0
        });
        this.depthTarget.depthTexture = depthTexture;

        const halfColorParams = {
            minFilter: THREE.LinearFilter,
            magFilter: THREE.LinearFilter,
            format: THREE.RGBAFormat,
            type: THREE.UnsignedByteType,
            depthBuffer: false,
            stencilBuffer: false,
            generateMipmaps: false,
            samples: 0
        };
        this.gtaoRawTarget = new THREE.WebGLRenderTarget(halfW, halfH, halfColorParams);
        this.gtaoBlurHTarget = new THREE.WebGLRenderTarget(halfW, halfH, halfColorParams);
        this.gtaoBlurVTarget = new THREE.WebGLRenderTarget(halfW, halfH, halfColorParams);

        // Z-only override material (fast GPU depth-only rasterization)
        this._depthMaterial = new THREE.MeshDepthMaterial({
            colorWrite: false,
            depthWrite: true,
            depthTest: true,
            side: THREE.FrontSide
        });
        this._hiddenObjects = [];

        this.gtaoMaterial = new THREE.ShaderMaterial({
            uniforms: {
                tDepth: { value: this.depthTarget.depthTexture },
                uInvResolution: { value: new THREE.Vector2(1 / halfW, 1 / halfH) },
                uProjScale: { value: new THREE.Vector2(1.0, 1.0) },
                uCameraNear: { value: camera?.near || 0.1 },
                uCameraFar: { value: camera?.far || 1000.0 },
                uRadius: { value: this.radius },
                uStrength: { value: this.strength }
            },
            vertexShader: FULLSCREEN_VERTEX_SHADER,
            fragmentShader: /* glsl */`
                precision highp float;
                uniform sampler2D tDepth;
                uniform vec2 uInvResolution;
                uniform vec2 uProjScale;
                uniform float uCameraNear;
                uniform float uCameraFar;
                uniform float uRadius;
                uniform float uStrength;
                varying vec2 vUv;

                float linearizeDepth(float d) {
                    float zNdc = d * 2.0 - 1.0;
                    return (2.0 * uCameraNear * uCameraFar) / max(1e-4, uCameraFar + uCameraNear - zNdc * (uCameraFar - uCameraNear));
                }

                vec3 reconstructViewPos(vec2 uv, float viewZ) {
                    vec2 ndc = uv * 2.0 - 1.0;
                    return vec3(ndc * uProjScale * viewZ, -viewZ);
                }

                float ign(vec2 fragCoord) {
                    return fract(52.9829189 * fract(dot(fragCoord, vec2(0.06711056, 0.00583715))));
                }

                void main() {
                    float rawD = texture2D(tDepth, vUv).r;
                    if (rawD >= 0.9994) {
                        gl_FragColor = vec4(1.0, 1.0, 0.0, 1.0);
                        return;
                    }

                    float centerZ = linearizeDepth(rawD);
                    if (centerZ > 96.0) {
                        gl_FragColor = vec4(1.0, 1.0, 0.0, 1.0);
                        return;
                    }

                    vec3 pC = reconstructViewPos(vUv, centerZ);
                    float dL = linearizeDepth(texture2D(tDepth, vUv - vec2(uInvResolution.x, 0.0)).r);
                    float dR = linearizeDepth(texture2D(tDepth, vUv + vec2(uInvResolution.x, 0.0)).r);
                    float dD = linearizeDepth(texture2D(tDepth, vUv - vec2(0.0, uInvResolution.y)).r);
                    float dU = linearizeDepth(texture2D(tDepth, vUv + vec2(0.0, uInvResolution.y)).r);

                    vec3 pL = reconstructViewPos(vUv - vec2(uInvResolution.x, 0.0), dL);
                    vec3 pR = reconstructViewPos(vUv + vec2(uInvResolution.x, 0.0), dR);
                    vec3 pD = reconstructViewPos(vUv - vec2(0.0, uInvResolution.y), dD);
                    vec3 pU = reconstructViewPos(vUv + vec2(0.0, uInvResolution.y), dU);

                    // Smallest-depth-delta normal reconstruction eliminates silhouette halo edges
                    vec3 dx = (abs(dL - centerZ) < abs(dR - centerZ)) ? (pC - pL) : (pR - pC);
                    vec3 dy = (abs(dD - centerZ) < abs(dU - centerZ)) ? (pC - pD) : (pU - pC);
                    vec3 viewN = normalize(cross(dx, dy));
                    if (viewN.z < 0.0) viewN = -viewN;

                    vec3 viewV = normalize(-pC);
                    float screenRadius = clamp((uRadius / max(centerZ * uProjScale.y, 0.05)) * 0.5, 0.004, 0.062);

                    float noise = ign(gl_FragCoord.xy);
                    float jitter = fract(noise * 7.13);
                    float baseAngle = noise * 3.14159265;
                    float aspectFix = uInvResolution.x / max(uInvResolution.y, 1e-5);

                    float occSum = 0.0;
                    const int NUM_SLICES = 3;
                    const int STEPS = 3;

                    for (int s = 0; s < NUM_SLICES; s++) {
                        float ang = baseAngle + float(s) * (3.14159265 / float(NUM_SLICES));
                        vec2 dir = vec2(cos(ang) * aspectFix, sin(ang));

                        float maxCosPos = -1.0;
                        float maxCosNeg = -1.0;

                        for (int k = 1; k <= STEPS; k++) {
                            float fracStep = (float(k) - 0.5 + 0.35 * jitter) / float(STEPS);
                            vec2 offset = dir * (screenRadius * fracStep * fracStep);

                            vec2 uvPos = vUv + offset;
                            if (uvPos.x > 0.0 && uvPos.x < 1.0 && uvPos.y > 0.0 && uvPos.y < 1.0) {
                                float sRaw = texture2D(tDepth, uvPos).r;
                                if (sRaw < 0.9994) {
                                    float sZ = linearizeDepth(sRaw);
                                    vec3 delta = reconstructViewPos(uvPos, sZ) - pC;
                                    float dist = length(delta);
                                    if (dist > 0.025 && dist < uRadius * 1.48) {
                                        float falloff = 1.0 - smoothstep(uRadius * 0.42, uRadius * 1.48, dist);
                                        float horizon = dot(delta / dist, viewV);
                                        float nDot = dot(delta / dist, viewN);
                                        if (nDot > 0.08) {
                                            maxCosPos = max(maxCosPos, mix(-1.0, horizon, falloff));
                                        }
                                    }
                                }
                            }

                            vec2 uvNeg = vUv - offset;
                            if (uvNeg.x > 0.0 && uvNeg.x < 1.0 && uvNeg.y > 0.0 && uvNeg.y < 1.0) {
                                float sRaw = texture2D(tDepth, uvNeg).r;
                                if (sRaw < 0.9994) {
                                    float sZ = linearizeDepth(sRaw);
                                    vec3 delta = reconstructViewPos(uvNeg, sZ) - pC;
                                    float dist = length(delta);
                                    if (dist > 0.025 && dist < uRadius * 1.48) {
                                        float falloff = 1.0 - smoothstep(uRadius * 0.42, uRadius * 1.48, dist);
                                        float horizon = dot(delta / dist, viewV);
                                        float nDot = dot(delta / dist, viewN);
                                        if (nDot > 0.08) {
                                            maxCosNeg = max(maxCosNeg, mix(-1.0, horizon, falloff));
                                        }
                                    }
                                }
                            }
                        }

                        // Ground-truth horizon arc visibility approximation
                        float hPos = clamp(maxCosPos * 0.5 + 0.5, 0.0, 1.0);
                        float hNeg = clamp(maxCosNeg * 0.5 + 0.5, 0.0, 1.0);
                        occSum += (hPos * hPos + hNeg * hNeg) * 0.5;
                    }

                    float distFade = 1.0 - smoothstep(52.0, 92.0, centerZ);
                    float rawOcc = clamp((occSum / float(NUM_SLICES)) * uStrength * distFade, 0.0, 0.62);
                    float ao = clamp(1.0 - rawOcc, 0.38, 1.0);

                    gl_FragColor = vec4(ao, clamp(centerZ / 100.0, 0.0, 1.0), 0.0, 1.0);
                }
            `,
            depthTest: false,
            depthWrite: false
        });

        this.blurMaterial = new THREE.ShaderMaterial({
            uniforms: {
                tGtao: { value: null },
                uDirection: { value: new THREE.Vector2(1 / halfW, 0) },
                uDepthSharpness: { value: 52.0 }
            },
            vertexShader: FULLSCREEN_VERTEX_SHADER,
            fragmentShader: /* glsl */`
                precision highp float;
                uniform sampler2D tGtao;
                uniform vec2 uDirection;
                uniform float uDepthSharpness;
                varying vec2 vUv;

                void main() {
                    vec2 center = texture2D(tGtao, vUv).rg;
                    float centerAo = center.r;
                    float centerDepth = center.g;

                    float totalAo = centerAo * 0.26;
                    float totalWeight = 0.26;

                    float weights[3];
                    weights[0] = 0.21;
                    weights[1] = 0.11;
                    weights[2] = 0.05;

                    for (int i = 1; i <= 3; i++) {
                        float fi = float(i);
                        float wBase = weights[i - 1];

                        vec2 sPos = texture2D(tGtao, vUv + uDirection * fi).rg;
                        float wPos = wBase * exp(-abs(centerDepth - sPos.g) * uDepthSharpness);
                        totalAo += sPos.r * wPos;
                        totalWeight += wPos;

                        vec2 sNeg = texture2D(tGtao, vUv - uDirection * fi).rg;
                        float wNeg = wBase * exp(-abs(centerDepth - sNeg.g) * uDepthSharpness);
                        totalAo += sNeg.r * wNeg;
                        totalWeight += wNeg;
                    }

                    gl_FragColor = vec4(totalAo / max(totalWeight, 1e-4), centerDepth, 0.0, 1.0);
                }
            `,
            depthTest: false,
            depthWrite: false
        });

        this.compositeMaterial = new THREE.ShaderMaterial({
            uniforms: {
                tDiffuse: { value: null },
                tGtao: { value: this.gtaoBlurVTarget.texture }
            },
            vertexShader: FULLSCREEN_VERTEX_SHADER,
            fragmentShader: /* glsl */`
                precision highp float;
                uniform sampler2D tDiffuse;
                uniform sampler2D tGtao;
                varying vec2 vUv;

                void main() {
                    vec4 texel = texture2D(tDiffuse, vUv);
                    float ao = texture2D(tGtao, vUv).r;
                    vec3 col = max(texel.rgb, vec3(0.0));
                    // Preserve luminous HDR emissives & sunlight highlights while darkening contact crevices
                    float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
                    float hdrProtect = smoothstep(0.92, 2.40, luma);
                    float finalAo = mix(ao, 1.0, hdrProtect * 0.85);
                    gl_FragColor = vec4(col * finalAo, texel.a);
                }
            `,
            depthTest: false,
            depthWrite: false
        });

        this._fsQuad = new FullScreenQuad(this.gtaoMaterial);
    }

    setScene(scene) {
        if (scene) this.scene = scene;
    }

    setCamera(camera) {
        if (camera) this.camera = camera;
    }

    getDepthTexture() {
        return this.enabled ? this.depthTarget.depthTexture : null;
    }

    setSize(width, height) {
        const halfW = Math.max(1, Math.floor(width * 0.375));
        const halfH = Math.max(1, Math.floor(height * 0.375));
        if (halfW === this.halfWidth && halfH === this.halfHeight) return;
        this.halfWidth = halfW;
        this.halfHeight = halfH;

        this.depthTarget.setSize(halfW, halfH);
        this.gtaoRawTarget.setSize(halfW, halfH);
        this.gtaoBlurHTarget.setSize(halfW, halfH);
        this.gtaoBlurVTarget.setSize(halfW, halfH);
        this.gtaoMaterial.uniforms.uInvResolution.value.set(1 / halfW, 1 / halfH);
    }

    _renderHalfResDepthPrepass(renderer) {
        const scene = this.scene;
        const camera = this.camera;
        if (!scene || !camera) return camera?.far || 1000.0;

        const hidden = this._hiddenObjects;
        hidden.length = 0;

        // Iterative subtree-skipping traversal: hides sky/skipGTAO subtrees, particles, sprites, skinned meshes & transparents
        const stack = this._traverseStack;
        stack.length = 0;
        stack.push(scene);
        while (stack.length > 0) {
            const obj = stack.pop();
            if (!obj.visible) continue;
            if (obj.name === 'GhibliSkyDomeGroup' || obj.userData?.skipGTAO) {
                obj.visible = false;
                hidden.push(obj);
                continue;
            }
            if (obj.isPoints || obj.isLine || obj.isSprite || obj.isSkinnedMesh) {
                obj.visible = false;
                hidden.push(obj);
                continue;
            }
            if (obj.isMesh && obj.material && !Array.isArray(obj.material)) {
                const mat = obj.material;
                if (mat.transparent || mat.depthWrite === false || mat.alphaTest > 0) {
                    obj.visible = false;
                    hidden.push(obj);
                    continue;
                }
            }
            const children = obj.children;
            if (children && children.length > 0) {
                for (let i = children.length - 1; i >= 0; i--) {
                    stack.push(children[i]);
                }
            }
        }

        const prevOverride = scene.overrideMaterial;
        const prevBackground = scene.background;
        const prevShadowAuto = renderer.shadowMap ? renderer.shadowMap.autoUpdate : false;
        const prevAutoClear = renderer.autoClear;
        const origFar = camera.far || 1000.0;
        const prepassFar = Math.min(origFar, 98.0);
        const changedFar = prepassFar !== origFar && typeof camera.updateProjectionMatrix === 'function';

        try {
            if (changedFar) {
                camera.far = prepassFar;
                camera.updateProjectionMatrix();
            }
            if (renderer.shadowMap) renderer.shadowMap.autoUpdate = false;
            scene.overrideMaterial = this._depthMaterial;
            scene.background = null;
            renderer.autoClear = true;
            renderer.setRenderTarget(this.depthTarget);
            renderer.clear(false, true, false);
            renderer.render(scene, camera);
        } finally {
            if (changedFar) {
                camera.far = origFar;
                camera.updateProjectionMatrix();
            }
            scene.overrideMaterial = prevOverride;
            scene.background = prevBackground;
            renderer.autoClear = prevAutoClear;
            if (renderer.shadowMap) renderer.shadowMap.autoUpdate = prevShadowAuto;
            for (let i = 0; i < hidden.length; i++) {
                hidden[i].visible = true;
            }
            hidden.length = 0;
        }
        return prepassFar;
    }

    render(renderer, writeBuffer, readBuffer) {
        if (!this.scene || !this.camera) return;

        // 1. 0.375x non-MSAA Z-only depth prepass with tight 98m far-plane frustum cull
        const prepassFar = this._renderHalfResDepthPrepass(renderer);

        // 2. Sync camera projection parameters (matching exact prepassFar for accurate linearization)
        const fovRad = THREE.MathUtils.degToRad(this.camera.fov || 60);
        const tanHalfFov = Math.tan(fovRad * 0.5);
        const aspect = this.camera.aspect || (this.halfWidth / Math.max(1, this.halfHeight));
        const gU = this.gtaoMaterial.uniforms;
        gU.tDepth.value = this.depthTarget.depthTexture;
        gU.uProjScale.value.set(tanHalfFov * aspect, tanHalfFov);
        gU.uCameraNear.value = this.camera.near || 0.1;
        gU.uCameraFar.value = prepassFar;
        gU.uRadius.value = this.radius;
        gU.uStrength.value = this.strength;

        // 3. Evaluate half-res GTAO
        this._fsQuad.material = this.gtaoMaterial;
        renderer.setRenderTarget(this.gtaoRawTarget);
        this._fsQuad.render(renderer);

        // 4. Separable Bilateral Blur (Horizontal -> Vertical)
        this.blurMaterial.uniforms.tGtao.value = this.gtaoRawTarget.texture;
        this.blurMaterial.uniforms.uDirection.value.set(1 / this.halfWidth, 0);
        this._fsQuad.material = this.blurMaterial;
        renderer.setRenderTarget(this.gtaoBlurHTarget);
        this._fsQuad.render(renderer);

        this.blurMaterial.uniforms.tGtao.value = this.gtaoBlurHTarget.texture;
        this.blurMaterial.uniforms.uDirection.value.set(0, 1 / this.halfHeight);
        renderer.setRenderTarget(this.gtaoBlurVTarget);
        this._fsQuad.render(renderer);

        // 5. Composite GTAO into Linear HDR buffer
        this.compositeMaterial.uniforms.tDiffuse.value = readBuffer.texture;
        this.compositeMaterial.uniforms.tGtao.value = this.gtaoBlurVTarget.texture;
        this._fsQuad.material = this.compositeMaterial;

        if (this.renderToScreen) {
            renderer.setRenderTarget(null);
        } else {
            renderer.setRenderTarget(writeBuffer);
        }
        this._fsQuad.render(renderer);
    }

    dispose() {
        this.depthTarget.depthTexture?.dispose();
        this.depthTarget.dispose();
        this.gtaoRawTarget.dispose();
        this.gtaoBlurHTarget.dispose();
        this.gtaoBlurVTarget.dispose();
        this._depthMaterial.dispose();
        this.gtaoMaterial.dispose();
        this.blurMaterial.dispose();
        this.compositeMaterial.dispose();
        this._fsQuad.dispose();
    }
}

/**
 * HALF-RES RADIAL VOLUMETRIC SUN SHAFTS + SUBTLE LENS OPTICAL SHEEN PASS — Wave 1 Item 24
 * Active in Realism & Max/Ultra presets.
 * Projects live sun direction safely into screen space, fades smoothly to zero when the sun
 * is behind the camera or below the horizon, uses hardware depth sky-masking when GTAO is active
 * (with graceful HDR luminance fallback when GTAO is off), and applies a subtle optical lens sheen.
 */
export class HalfResVolumetricSunPass extends Pass {
    constructor(camera, width, height, options = {}) {
        super();
        this.camera = camera;
        this.needsSwap = true;
        this.enabled = false;
        this.depthProvider = options.depthProvider || null;

        const halfW = Math.max(1, Math.floor(width * 0.25));
        const halfH = Math.max(1, Math.floor(height * 0.25));
        this.halfWidth = halfW;
        this.halfHeight = halfH;

        this.sunDirection = new THREE.Vector3(0.35, 0.72, -0.58).normalize();
        this.sunColor = new THREE.Color(0xffe6b8);
        this.shaftIntensity = options.shaftIntensity ?? 0.16;
        this.lensSheenIntensity = options.lensSheenIntensity ?? 0.04;
        this._explicitSunSynced = false;

        // Reusable projection scratch vectors
        this._camForward = new THREE.Vector3();
        this._camPos = new THREE.Vector3();
        this._sunWorld = new THREE.Vector3();
        this._sunProj = new THREE.Vector3();
        this._sunScreenPos = new THREE.Vector2(0.5, 0.75);

        const rtParams = {
            minFilter: THREE.LinearFilter,
            magFilter: THREE.LinearFilter,
            format: THREE.RGBAFormat,
            type: THREE.HalfFloatType,
            depthBuffer: false,
            stencilBuffer: false,
            generateMipmaps: false,
            samples: 0
        };
        if (options.useHalfFloat === false) {
            rtParams.type = THREE.UnsignedByteType;
        }
        this.maskTarget = new THREE.WebGLRenderTarget(halfW, halfH, rtParams);
        this.shaftTarget = new THREE.WebGLRenderTarget(halfW, halfH, rtParams);

        this.maskMaterial = new THREE.ShaderMaterial({
            uniforms: {
                tDiffuse: { value: null },
                tDepth: { value: null },
                uHasDepth: { value: 0.0 },
                uSunScreenPos: { value: new THREE.Vector2(0.5, 0.75) },
                uAspect: { value: width / Math.max(1, height) }
            },
            vertexShader: FULLSCREEN_VERTEX_SHADER,
            fragmentShader: /* glsl */`
                precision highp float;
                uniform sampler2D tDiffuse;
                uniform sampler2D tDepth;
                uniform float uHasDepth;
                uniform vec2 uSunScreenPos;
                uniform float uAspect;
                varying vec2 vUv;

                void main() {
                    vec3 col = max(texture2D(tDiffuse, vUv).rgb, vec3(0.0));
                    vec2 delta = (vUv - uSunScreenPos) * vec2(uAspect, 1.0);
                    float sunDist = length(delta);
                    float sunCone = exp(-sunDist * 2.6);

                    float skyMask = 1.0;
                    if (uHasDepth > 0.5) {
                        float d = texture2D(tDepth, vUv).r;
                        skyMask = smoothstep(0.9965, 0.9992, d);
                    } else {
                        float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
                        skyMask = smoothstep(0.42, 1.15, luma);
                    }

                    vec3 emitter = col * skyMask * sunCone;
                    // Clamp extreme HDR spikes so radial blur stays silky smooth
                    emitter = emitter / (1.0 + emitter * 0.45);
                    gl_FragColor = vec4(emitter, 1.0);
                }
            `,
            depthTest: false,
            depthWrite: false
        });

        this.radialMaterial = new THREE.ShaderMaterial({
            uniforms: {
                tMask: { value: this.maskTarget.texture },
                uSunScreenPos: { value: new THREE.Vector2(0.5, 0.75) },
                uDensity: { value: 0.92 },
                uDecay: { value: 0.925 },
                uWeight: { value: 0.145 }
            },
            vertexShader: FULLSCREEN_VERTEX_SHADER,
            fragmentShader: /* glsl */`
                precision highp float;
                uniform sampler2D tMask;
                uniform vec2 uSunScreenPos;
                uniform float uDensity;
                uniform float uDecay;
                uniform float uWeight;
                varying vec2 vUv;

                float ign(vec2 fragCoord) {
                    return fract(52.9829189 * fract(dot(fragCoord, vec2(0.06711056, 0.00583715))));
                }

                void main() {
                    const int SAMPLES = 12;
                    vec2 deltaUv = (vUv - uSunScreenPos) * (uDensity / float(SAMPLES));
                    float jitter = ign(gl_FragCoord.xy);
                    vec2 coord = vUv - deltaUv * jitter;

                    vec3 accum = vec3(0.0);
                    float illumDecay = 1.0;

                    for (int i = 0; i < SAMPLES; i++) {
                        coord -= deltaUv;
                        if (coord.x >= 0.0 && coord.x <= 1.0 && coord.y >= 0.0 && coord.y <= 1.0) {
                            accum += texture2D(tMask, coord).rgb * illumDecay * uWeight;
                        }
                        illumDecay *= uDecay;
                    }

                    gl_FragColor = vec4(accum, 1.0);
                }
            `,
            depthTest: false,
            depthWrite: false
        });

        this.compositeMaterial = new THREE.ShaderMaterial({
            uniforms: {
                tDiffuse: { value: null },
                tShafts: { value: this.shaftTarget.texture },
                uSunScreenPos: { value: new THREE.Vector2(0.5, 0.75) },
                uSunColor: { value: this.sunColor },
                uShaftStrength: { value: 0.0 },
                uLensSheenStrength: { value: 0.0 },
                uAspect: { value: width / Math.max(1, height) }
            },
            vertexShader: FULLSCREEN_VERTEX_SHADER,
            fragmentShader: /* glsl */`
                precision highp float;
                uniform sampler2D tDiffuse;
                uniform sampler2D tShafts;
                uniform vec2 uSunScreenPos;
                uniform vec3 uSunColor;
                uniform float uShaftStrength;
                uniform float uLensSheenStrength;
                uniform float uAspect;
                varying vec2 vUv;

                void main() {
                    vec4 base = texture2D(tDiffuse, vUv);
                    vec3 col = max(base.rgb, vec3(0.0));

                    if (uShaftStrength > 0.001) {
                        vec3 shafts = max(texture2D(tShafts, vUv).rgb, vec3(0.0));
                        col += shafts * uSunColor * uShaftStrength;
                    }

                    // Subtle cinema glass lens optical sheen & gentle anamorphic whisper toward sun
                    if (uLensSheenStrength > 0.001) {
                        vec2 d = (vUv - uSunScreenPos) * vec2(uAspect, 1.0);
                        float dist = length(d);
                        float softVeil = exp(-dist * 3.8) * 0.45;
                        float anamorphicStreak = exp(-abs(d.y) * 26.0) * exp(-abs(d.x) * 2.2) * 0.24;
                        // Subtle ghost ring mirrored across optical center
                        vec2 ghostPos = vec2(1.0) - uSunScreenPos;
                        float ghostDist = length((vUv - ghostPos) * vec2(uAspect, 1.0));
                        float ghostRing = exp(-pow((ghostDist - 0.14) * 18.0, 2.0)) * 0.14;
                        vec3 sheenTint = mix(uSunColor, vec3(0.82, 0.92, 1.0), 0.25);
                        col += (uSunColor * (softVeil + anamorphicStreak) + sheenTint * ghostRing) * uLensSheenStrength;
                    }

                    gl_FragColor = vec4(col, base.a);
                }
            `,
            depthTest: false,
            depthWrite: false
        });

        this._fsQuad = new FullScreenQuad(this.maskMaterial);
    }

    setCamera(camera) {
        if (camera) this.camera = camera;
    }

    setSunDirection(dir, sunColor = null) {
        if (dir && typeof dir.x === 'number') {
            this.sunDirection.copy(dir).normalize();
            this._explicitSunSynced = true;
        }
        if (sunColor && typeof sunColor.r === 'number') {
            this.sunColor.copy(sunColor);
        }
    }

    _syncGlobalSun() {
        if (this._explicitSunSynced || typeof window === 'undefined') return;
        const globalDir = window.openWorld3D?.dayNightCycle?.sunDirection
            || window.ghibliSkyDome?.skyMaterial?.uniforms?.uSunPosition?.value;
        if (globalDir && (globalDir.x || globalDir.y || globalDir.z)) {
            this.sunDirection.copy(globalDir).normalize();
        }
        const globalColor = window.ghibliSkyDome?.skyMaterial?.uniforms?.uSunGlowColor?.value;
        if (globalColor) {
            this.sunColor.copy(globalColor);
        }
    }

    setSize(width, height) {
        const halfW = Math.max(1, Math.floor(width * 0.25));
        const halfH = Math.max(1, Math.floor(height * 0.25));
        const aspect = width / Math.max(1, height);
        this.maskMaterial.uniforms.uAspect.value = aspect;
        this.compositeMaterial.uniforms.uAspect.value = aspect;
        if (halfW === this.halfWidth && halfH === this.halfHeight) return;
        this.halfWidth = halfW;
        this.halfHeight = halfH;
        this.maskTarget.setSize(halfW, halfH);
        this.shaftTarget.setSize(halfW, halfH);
    }

    render(renderer, writeBuffer, readBuffer) {
        this._syncGlobalSun();

        let effectiveShaft = 0.0;
        let effectiveSheen = 0.0;

        if (this.camera) {
            this.camera.getWorldDirection(this._camForward);
            this.camera.getWorldPosition(this._camPos);

            const facing = this._camForward.dot(this.sunDirection);
            const sunElevFade = THREE.MathUtils.smoothstep(this.sunDirection.y, -0.04, 0.16);
            const frontFade = THREE.MathUtils.smoothstep(facing, 0.08, 0.48);

            if (facing > 0.06 && sunElevFade > 0.001) {
                this._sunWorld.copy(this._camPos).addScaledVector(this.sunDirection, 500);
                this._sunProj.copy(this._sunWorld).project(this.camera);

                if (Number.isFinite(this._sunProj.x) && Number.isFinite(this._sunProj.y) && this._sunProj.z < 1.05) {
                    const sx = this._sunProj.x * 0.5 + 0.5;
                    const sy = this._sunProj.y * 0.5 + 0.5;
                    this._sunScreenPos.set(sx, sy);

                    const offCenter = Math.max(Math.abs(sx - 0.5), Math.abs(sy - 0.5));
                    const screenFade = 1.0 - THREE.MathUtils.smoothstep(offCenter, 0.72, 1.55);

                    // Golden-hour boost when sun is low over the horizon
                    const goldenBoost = 1.0 + (1.0 - THREE.MathUtils.smoothstep(this.sunDirection.y, 0.12, 0.52)) * 0.45;
                    const visibility = frontFade * sunElevFade * screenFade;
                    effectiveShaft = this.shaftIntensity * visibility * goldenBoost * 0.42;
                    effectiveSheen = this.lensSheenIntensity * visibility * Math.pow(Math.max(0, facing), 2.0) * 0.40;
                }
            }
        }

        // Zero-cost bypass when sun is outside view frustum (avoids full-res HalfFloat copy pass)
        if (effectiveShaft <= 0.002 && effectiveSheen <= 0.002 && !this.renderToScreen) {
            this.needsSwap = false;
            return;
        }
        this.needsSwap = true;

        if (effectiveShaft > 0.002) {
            const depthTex = typeof this.depthProvider === 'function' ? this.depthProvider() : null;
            this.maskMaterial.uniforms.tDiffuse.value = readBuffer.texture;
            this.maskMaterial.uniforms.tDepth.value = depthTex;
            this.maskMaterial.uniforms.uHasDepth.value = depthTex ? 1.0 : 0.0;
            this.maskMaterial.uniforms.uSunScreenPos.value.copy(this._sunScreenPos);
            this._fsQuad.material = this.maskMaterial;
            renderer.setRenderTarget(this.maskTarget);
            this._fsQuad.render(renderer);

            this.radialMaterial.uniforms.tMask.value = this.maskTarget.texture;
            this.radialMaterial.uniforms.uSunScreenPos.value.copy(this._sunScreenPos);
            this._fsQuad.material = this.radialMaterial;
            renderer.setRenderTarget(this.shaftTarget);
            this._fsQuad.render(renderer);
        }

        const cU = this.compositeMaterial.uniforms;
        cU.tDiffuse.value = readBuffer.texture;
        cU.tShafts.value = this.shaftTarget.texture;
        cU.uSunScreenPos.value.copy(this._sunScreenPos);
        cU.uSunColor.value.copy(this.sunColor);
        cU.uShaftStrength.value = effectiveShaft;
        cU.uLensSheenStrength.value = effectiveSheen;

        this._fsQuad.material = this.compositeMaterial;
        if (this.renderToScreen) {
            renderer.setRenderTarget(null);
        } else {
            renderer.setRenderTarget(writeBuffer);
        }
        this._fsQuad.render(renderer);
    }

    dispose() {
        this.maskTarget.dispose();
        this.shaftTarget.dispose();
        this.maskMaterial.dispose();
        this.radialMaterial.dispose();
        this.compositeMaterial.dispose();
        this._fsQuad.dispose();
    }
}

/**
 * CinematicPostProcessing - Master Post-Processing Pipeline for TeleTerm 3D
 * Wave 1 Upgrades (Items 03, 17, 24):
 * - WebGL2 Hardware MSAA (samples: 4 clamped by maxSamples, HalfFloatType HDR) skipping software 3-pass SMAA
 *   with automatic SMAA/FXAA fallback when on WebGL1 or samples === 0
 * - Half-Res Bilateral GTAO (Ground-Truth Ambient Occlusion) in Realism mode via clean non-MSAA DepthTexture
 * - Half-Res Radial Volumetric Sun Shafts + subtle lens optical sheen in Realism & Max/Ultra modes
 * - AAA Racing-Sim Realism preset (THREE.AgXToneMapping @ exposure 1.04, calibrated bloom, CAS optical pass)
 * - Clean setScene(scene) propagation across RenderPass and GTAO depth pass
 */
export class CinematicPostProcessing {
    /**
     * @param {THREE.WebGLRenderer} renderer
     * @param {THREE.Scene} scene
     * @param {THREE.Camera} camera
     */
    constructor(renderer, scene, camera) {
        this.renderer = renderer;
        this.scene = scene;
        this.camera = camera;

        this.enabled = true;
        const size = renderer.getSize(new THREE.Vector2());
        this.width = size.x;
        this.height = size.y;
        this.resolutionScale = renderer.getPixelRatio();
        this.currentPreset = null;
        this.msaaSamples = 0;
        this.depthTextureSupported = false;

        // Configure Tone Mapping on renderer
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        if (THREE.SRGBColorSpace) {
            this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        } else if (THREE.sRGBEncoding) {
            this.renderer.outputEncoding = THREE.sRGBEncoding;
        }

        this.composer = null;
        this.renderPass = null;
        this.gtaoPass = null;
        this.volumetricPass = null;
        this.bloomPass = null;
        this.gradePass = null;
        this.realismPass = null;
        this.aaPass = null;
        this.outputPass = null;
        this.currentGradingMood = 'midday';
        this._userGradingEnabled = true;
        this._savedNonRealismExposure = null;

        this._initPipeline();
    }

    _initPipeline() {
        try {
            const pixelRatio = this.renderer.getPixelRatio() || 1;
            const caps = this.renderer.capabilities || {};
            const isWebGL2 = Boolean(caps.isWebGL2);
            const maxSamples = Number(caps.maxSamples) || 0;
            this.msaaSamples = (isWebGL2 && maxSamples >= 2) ? Math.min(4, maxSamples) : 0;
            this.depthTextureSupported = Boolean(isWebGL2 || this.renderer.extensions?.has('WEBGL_depth_texture'));

            // Target buffer with HalfFloatType for HDR precision + WebGL2 Hardware MSAA
            const isHalfFloatSupported = Boolean(
                this.renderer.extensions?.has('EXT_color_buffer_float')
                || this.renderer.extensions?.has('EXT_color_buffer_half_float')
            );
            const renderTargetParams = {
                minFilter: THREE.LinearFilter,
                magFilter: THREE.LinearFilter,
                format: THREE.RGBAFormat,
                type: isHalfFloatSupported ? THREE.HalfFloatType : THREE.UnsignedByteType,
                samples: this.msaaSamples
            };

            const renderTarget = new THREE.WebGLRenderTarget(
                Math.max(1, Math.floor(this.width * pixelRatio)),
                Math.max(1, Math.floor(this.height * pixelRatio)),
                renderTargetParams
            );

            this.composer = new EffectComposer(this.renderer, renderTarget);
            this.composer.setSize(this.width, this.height);

            // 1. Base Scene Render Pass (Linear HDR, Hardware MSAA 4x on WebGL2)
            this.renderPass = new RenderPass(this.scene, this.camera);

            // 1b. Half-Res Bilateral GTAO Pass (Realism mode only; clean non-MSAA DepthTexture)
            if (this.depthTextureSupported) {
                this.gtaoPass = new HalfResBilateralGTAOPass(
                    this.scene,
                    this.camera,
                    this.width * pixelRatio,
                    this.height * pixelRatio,
                    { strength: 0.50, radius: 0.85 }
                );
                this.gtaoPass.enabled = false;
            }

            // 1c. Half-Res Radial Volumetric Sun Shafts + Subtle Lens Optical Sheen (Realism & Max/Ultra)
            this.volumetricPass = new HalfResVolumetricSunPass(
                this.camera,
                this.width * pixelRatio,
                this.height * pixelRatio,
                {
                    depthProvider: () => this.gtaoPass?.getDepthTexture?.() || null,
                    useHalfFloat: isHalfFloatSupported,
                    shaftIntensity: 0.16,
                    lensSheenIntensity: 0.04
                }
            );
            this.volumetricPass.enabled = false;

            // 2. Cinematic Anime Bloom Pass (0.35x resolution cuts bloom fill-rate by ~51% with identical soft glow)
            this.bloomPass = new UnrealBloomPass(
                new THREE.Vector2(Math.max(1, Math.floor(this.width * 0.35)), Math.max(1, Math.floor(this.height * 0.35))),
                0.15,  // strength: restrained soft glow without blinding glare
                0.34,  // radius: crisp optical dispersion
                1.15   // threshold: only true HDR highlights glow gently
            );
            const _origBloomSetSize = this.bloomPass.setSize.bind(this.bloomPass);
            this.bloomPass.setSize = (w, h) => _origBloomSetSize(
                Math.max(1, Math.floor(w * 0.35)),
                Math.max(1, Math.floor(h * 0.35))
            );

            // 2b. Subtle Shinkai Filmic Color Grading Pass (Linear HDR, right before OutputPass)
            this.gradePass = new ShaderPass(ShinkaiFilmicGradeShader);
            this.gradePass.enabled = true;

            // 2c. Dedicated AAA Racing-Game Realism Optical Pass (CAS + Micro-Contrast + Optical Vignette/Grain, Linear HDR)
            this.realismPass = new ShaderPass(RealismOpticalShader);
            this.realismPass.enabled = false;

            this.setGradingMood('midday');

            // 3. Three.js r186 Tone Mapping & Color Space OutputPass
            this.outputPass = new OutputPass();

            // Apply default quality profile and assemble pipeline passes
            this.setQualityPreset(QUALITY_PRESETS.HIGH);
        } catch (err) {
            console.warn('[CinematicPostProcessing] Failed to initialize post-processing pipeline, falling back to direct rendering:', err);
            this.enabled = false;
        }
    }

    /**
     * Set dynamic quality preset (Realism, Ultra/Max, High, Medium, Low)
     * @param {string} presetLevel
     */
    setQualityPreset(presetLevel) {
        if (!this.composer) return;
        const normalized = (presetLevel || '').toLowerCase();
        if (this.currentPreset === normalized) return;
        const wasRealism = this.currentPreset === QUALITY_PRESETS.REALISM;
        this.currentPreset = normalized;

        // Remove active software Anti-Aliasing pass if any
        if (this.aaPass) {
            if (this.aaPass.dispose) this.aaPass.dispose();
            this.aaPass = null;
        }

        if (normalized === QUALITY_PRESETS.REALISM) {
            if (!wasRealism && this._savedNonRealismExposure == null) {
                this._savedNonRealismExposure = this.renderer.toneMappingExposure || 1.25;
            }
            this.renderer.toneMapping = THREE.AgXToneMapping ?? THREE.ACESFilmicToneMapping;
            this.renderer.toneMappingExposure = 0.96;
            if (this.gradePass) this.gradePass.enabled = false;
            if (this.realismPass) this.realismPass.enabled = true;
            if (this.gtaoPass) this.gtaoPass.enabled = true;
            if (this.volumetricPass) this.volumetricPass.enabled = true;
        } else {
            this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
            if (wasRealism && this._savedNonRealismExposure != null) {
                this.renderer.toneMappingExposure = this._savedNonRealismExposure;
                this._savedNonRealismExposure = null;
            }
            if (this.realismPass) this.realismPass.enabled = false;
            if (this.gradePass) this.gradePass.enabled = this._userGradingEnabled;
            if (this.gtaoPass) this.gtaoPass.enabled = false;
            if (this.volumetricPass) {
                this.volumetricPass.enabled = (normalized === QUALITY_PRESETS.ULTRA || normalized === 'max');
            }
        }

        const hasHardwareMsaa = this.msaaSamples > 0;

        switch (normalized) {
            case QUALITY_PRESETS.REALISM:
                this.enabled = true;
                if (this.bloomPass) {
                    this.bloomPass.enabled = true;
                    this.bloomPass.threshold = 1.38;
                    this.bloomPass.strength = 0.08;
                    this.bloomPass.radius = 0.30;
                }
                // Skip software 3-pass SMAAPass when WebGL2 Hardware MSAA is active
                if (!hasHardwareMsaa) {
                    try {
                        this.aaPass = new SMAAPass();
                        this.aaPass.isSMAAPass = true;
                    } catch (e) {
                        this._setupFXAA();
                    }
                }
                break;

            case QUALITY_PRESETS.ULTRA:
            case 'max':
                this.enabled = true;
                if (this.bloomPass) {
                    this.bloomPass.enabled = true;
                    this.bloomPass.strength = 0.16;
                    this.bloomPass.radius = 0.36;
                    this.bloomPass.threshold = 1.18;
                }
                if (!hasHardwareMsaa) {
                    try {
                        this.aaPass = new SMAAPass(this.width, this.height);
                        this.aaPass.isSMAAPass = true;
                    } catch (e) {
                        this._setupFXAA();
                    }
                }
                break;

            case QUALITY_PRESETS.HIGH:
                this.enabled = true;
                if (this.bloomPass) {
                    this.bloomPass.enabled = true;
                    this.bloomPass.strength = 0.15;
                    this.bloomPass.radius = 0.34;
                    this.bloomPass.threshold = 1.15;
                }
                if (!hasHardwareMsaa) {
                    this._setupFXAA();
                }
                break;

            case QUALITY_PRESETS.MEDIUM:
                this.enabled = true;
                if (this.bloomPass) {
                    this.bloomPass.enabled = true;
                    this.bloomPass.strength = 0.12;
                    this.bloomPass.radius = 0.32;
                    this.bloomPass.threshold = 1.18;
                }
                if (!hasHardwareMsaa) {
                    this._setupFXAA();
                }
                break;

            case QUALITY_PRESETS.LOW:
            case 'mobile':
            default:
                // Low / Mobile Profile bypasses post-processing.
                this.enabled = false;
                if (this.bloomPass) this.bloomPass.enabled = false;
                if (this.gtaoPass) this.gtaoPass.enabled = false;
                if (this.volumetricPass) this.volumetricPass.enabled = false;
                break;
        }

        this._rebuildPassChain();
        this.setResolutionScale(this.renderer.getPixelRatio());
    }

    _setupFXAA() {
        try {
            this.aaPass = new ShaderPass(FXAAShader);
            this.aaPass.isSMAAPass = false;
        } catch (e) {
            console.warn('[CinematicPostProcessing] FXAA fallback unavailable:', e);
        }
    }

    _rebuildPassChain() {
        if (!this.composer) return;
        while (this.composer.passes.length > 0) {
            this.composer.passes.pop();
        }

        // Pass 1: Scene Base Render (Linear HDR, WebGL2 Hardware MSAA 4x)
        if (this.renderPass) this.composer.addPass(this.renderPass);

        // Pass 1b: Half-Res Bilateral GTAO (Linear HDR contact occlusion, Realism mode)
        if (this.gtaoPass && this.gtaoPass.enabled) this.composer.addPass(this.gtaoPass);

        // Pass 1c: Half-Res Radial Volumetric Sun Shafts + Subtle Lens Sheen (Linear HDR, Realism & Max/Ultra)
        if (this.volumetricPass && this.volumetricPass.enabled) this.composer.addPass(this.volumetricPass);

        // Pass 2: Bloom (Linear HDR)
        if (this.bloomPass && this.bloomPass.enabled) this.composer.addPass(this.bloomPass);

        // Pass 3: Software SMAA fallback ONLY when Hardware MSAA is unavailable
        if (this.aaPass && this.aaPass.isSMAAPass) this.composer.addPass(this.aaPass);

        // Pass 3b: Shinkai Filmic Color Grading OR Realism Optical Pass (Linear HDR, right before OutputPass)
        if (this.realismPass && this.realismPass.enabled) {
            this.composer.addPass(this.realismPass);
        } else if (this.gradePass && this.gradePass.enabled) {
            this.composer.addPass(this.gradePass);
        }

        // Pass 4: OutputPass (AgX / ACES Tone Mapping + sRGB transfer)
        if (this.outputPass) this.composer.addPass(this.outputPass);

        // Pass 5: Software FXAA fallback ONLY when Hardware MSAA is unavailable (LDR after OutputPass)
        if (this.aaPass && !this.aaPass.isSMAAPass) this.composer.addPass(this.aaPass);
    }

    /**
     * Propagate live sun direction & warm glow color to Volumetric Sun Shafts pass.
     * @param {THREE.Vector3} dir
     * @param {THREE.Color} [sunColor]
     */
    setSunDirection(dir, sunColor = null) {
        if (this.volumetricPass) {
            this.volumetricPass.setSunDirection(dir, sunColor);
        }
    }

    /**
     * Adapt the subtle Shinkai filmic color grading to match active time-of-day or realm mood.
     * @param {'midday'|'dawn'|'kataware'|'night'|'sky_shrine_storm'|'sky_shrine_sun'|'ever_after'} mood
     */
    setGradingMood(mood = 'midday') {
        const key = SHINKAI_GRADING_PRESETS[mood] ? mood : 'midday';
        this.currentGradingMood = key;
        if (this.gradePass?.uniforms) {
            const p = SHINKAI_GRADING_PRESETS[key];
            const u = this.gradePass.uniforms;
            u.uShadowTint.value.set(p.shadowTint[0], p.shadowTint[1], p.shadowTint[2]);
            u.uShadowStrength.value = p.shadowStrength;
            u.uHighlightTint.value.set(p.highlightTint[0], p.highlightTint[1], p.highlightTint[2]);
            u.uHighlightStrength.value = p.highlightStrength;
            u.uContrast.value = p.contrast;
            u.uSaturation.value = p.saturation;
            u.uVignette.value = Math.min(0.14, p.vignette);
        }
        if (this.realismPass?.uniforms?.uMoodTint) {
            const tint = REALISM_MOOD_TINTS[key] || REALISM_MOOD_TINTS.midday;
            this.realismPass.uniforms.uMoodTint.value.set(tint[0], tint[1], tint[2]);
        }
    }

    setGradingEnabled(enabled) {
        this._userGradingEnabled = Boolean(enabled);
        if (!this.gradePass) return;
        const next = this.currentPreset === QUALITY_PRESETS.REALISM ? false : this._userGradingEnabled;
        if (this.gradePass.enabled === next) return;
        this.gradePass.enabled = next;
        this._rebuildPassChain();
    }

    isRealismMode() {
        return this.currentPreset === QUALITY_PRESETS.REALISM;
    }

    _updateScreenUniforms(width, height) {
        const invW = 1 / Math.max(1, width);
        const invH = 1 / Math.max(1, height);
        if (this.aaPass && this.aaPass.material && this.aaPass.material.uniforms['resolution']) {
            this.aaPass.material.uniforms['resolution'].value.x = invW;
            this.aaPass.material.uniforms['resolution'].value.y = invH;
        }
        if (this.realismPass && this.realismPass.material && this.realismPass.material.uniforms['resolution']) {
            this.realismPass.material.uniforms['resolution'].value.set(invW, invH);
        }
        if (this.gtaoPass) {
            this.gtaoPass.setSize(width, height);
        }
        if (this.volumetricPass) {
            this.volumetricPass.setSize(width, height);
        }
    }

    setResolutionScale(dpr) {
        if (!this.composer) return;
        const maxDpr = this.currentPreset === QUALITY_PRESETS.REALISM
            ? 2.0
            : (this.currentPreset === 'max' || this.currentPreset === QUALITY_PRESETS.ULTRA ? 1.5 : 1);
        const ratio = Math.min(maxDpr, dpr) * (this.currentPreset === QUALITY_PRESETS.MEDIUM ? 0.8 : 1);
        if (this.resolutionScale !== ratio) {
            this.resolutionScale = ratio;
            this.composer.setPixelRatio(ratio);
        }
        this._updateScreenUniforms(this.width * ratio, this.height * ratio);
    }

    onResize(width, height) {
        this.width = width;
        this.height = height;

        if (!this.composer) return;
        this.composer.setSize(width, height);
        this._updateScreenUniforms(width * this.resolutionScale, height * this.resolutionScale);
    }

    setEnabled(enabled) {
        this.enabled = !!enabled;
    }

    setScene(scene) {
        if (!scene || this.scene === scene) return;
        this.scene = scene;
        if (this.renderPass) this.renderPass.scene = scene;
        if (this.gtaoPass) this.gtaoPass.setScene(scene);
    }

    setCamera(camera) {
        if (!camera || this.camera === camera) return;
        this.camera = camera;
        if (this.renderPass) this.renderPass.camera = camera;
        if (this.gtaoPass) this.gtaoPass.setCamera(camera);
        if (this.volumetricPass) this.volumetricPass.setCamera(camera);
    }

    /**
     * Primary Render Execution
     * @param {number} delta
     */
    render(delta) {
        if (this.enabled && this.composer) {
            this.composer.render(delta);
        } else {
            this.renderer.render(this.scene, this.camera);
        }
    }

    dispose() {
        if (this.gtaoPass) this.gtaoPass.dispose();
        if (this.volumetricPass) this.volumetricPass.dispose();
        if (this.aaPass?.dispose) this.aaPass.dispose();
        if (this.bloomPass?.dispose) this.bloomPass.dispose();
        if (this.composer?.dispose) this.composer.dispose();
    }
}
