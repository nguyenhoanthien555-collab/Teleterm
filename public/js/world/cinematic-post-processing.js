import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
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
        saturation: 1.06,
        vignette: 0.10
    }),
    dawn: Object.freeze({
        shadowTint: [0.07, 0.08, 0.20],
        shadowStrength: 0.18,
        highlightTint: [1.055, 0.995, 0.945],
        highlightStrength: 0.52,
        contrast: 1.035,
        saturation: 1.07,
        vignette: 0.11
    }),
    kataware: Object.freeze({
        shadowTint: [0.08, 0.07, 0.22],
        shadowStrength: 0.22,
        highlightTint: [1.075, 1.005, 0.915],
        highlightStrength: 0.58,
        contrast: 1.045,
        saturation: 1.08,
        vignette: 0.13
    }),
    night: Object.freeze({
        shadowTint: [0.03, 0.08, 0.18],
        shadowStrength: 0.20,
        highlightTint: [1.04, 1.01, 0.95],
        highlightStrength: 0.44,
        contrast: 1.04,
        saturation: 1.05,
        vignette: 0.13
    }),
    sky_shrine_storm: Object.freeze({
        shadowTint: [0.04, 0.09, 0.18],
        shadowStrength: 0.20,
        highlightTint: [0.99, 1.015, 1.035],
        highlightStrength: 0.36,
        contrast: 1.035,
        saturation: 1.03,
        vignette: 0.12
    }),
    sky_shrine_sun: Object.freeze({
        shadowTint: [0.04, 0.11, 0.22],
        shadowStrength: 0.15,
        highlightTint: [1.05, 1.02, 0.955],
        highlightStrength: 0.52,
        contrast: 1.035,
        saturation: 1.07,
        vignette: 0.09
    }),
    ever_after: Object.freeze({
        shadowTint: [0.08, 0.05, 0.19],
        shadowStrength: 0.22,
        highlightTint: [1.07, 0.975, 0.94],
        highlightStrength: 0.54,
        contrast: 1.045,
        saturation: 1.08,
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
        uSaturation: { value: 1.06 },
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
        uContrast: { value: 1.07 },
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

            // Whisper of neutral-cool ambient shadow depth without crushing blacks or cartoon tinting
            float postLuma = dot(col, vec3(0.2126, 0.7152, 0.0722));
            float tLuma = postLuma / (1.0 + postLuma);
            float blackProtect = smoothstep(0.002, 0.055, postLuma);
            float shadowWeight = pow(clamp(1.0 - tLuma * 2.1, 0.0, 1.0), 2.0) * blackProtect;
            col += vec3(0.012, 0.026, 0.048) * shadowWeight * (postLuma + 0.02);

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

/**
 * CinematicPostProcessing - Master Post-Processing Pipeline for TeleTerm 3D
 * Architected by Lead Architect Gemini 4 Argon.
 * Features:
 * - AAA Racing-Sim Realism preset (AgX HDR, calibrated bloom, full-res SMAA, CAS + micro-contrast optical pass)
 * - Selective, soft anime bloom (UnrealBloomPass, threshold 0.83, strength 0.30, radius 0.44)
 * - Three.js r186 OutputPass with ACES / AgX Filmic Tone Mapping and sRGB color space conversion
 * - Enforces Linear HDR input for Bloom and SMAA, placing OutputPass before LDR passes (FXAA)
 * - Subpixel Morphological Anti-Aliasing (SMAA) on Realism/Ultra, FXAA on High/Medium
 * - Direct rendering on the low/mobile preset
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

        // Configure Tone Mapping on renderer
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        if (THREE.SRGBColorSpace) {
            this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        } else if (THREE.sRGBEncoding) {
            this.renderer.outputEncoding = THREE.sRGBEncoding;
        }

        this.composer = null;
        this.renderPass = null;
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

            // Target buffer with HalfFloatType for high dynamic range precision if supported
            const isHalfFloatSupported = this.renderer.extensions.has('EXT_color_buffer_float');
            const renderTargetParams = {
                minFilter: THREE.LinearFilter,
                magFilter: THREE.LinearFilter,
                format: THREE.RGBAFormat,
                type: isHalfFloatSupported ? THREE.HalfFloatType : THREE.UnsignedByteType
            };

            const renderTarget = new THREE.WebGLRenderTarget(
                Math.max(1, Math.floor(this.width * pixelRatio)),
                Math.max(1, Math.floor(this.height * pixelRatio)),
                renderTargetParams
            );

            this.composer = new EffectComposer(this.renderer, renderTarget);
            this.composer.setSize(this.width, this.height);

            // 1. Base Scene Render Pass (Linear HDR)
            this.renderPass = new RenderPass(this.scene, this.camera);

            // 2. Cinematic Anime Bloom Pass (Kawase pyramid, half-resolution 0.5x for 75% GPU blur fill-rate saving)
            this.bloomPass = new UnrealBloomPass(
                new THREE.Vector2(Math.max(1, Math.floor(this.width * 0.5)), Math.max(1, Math.floor(this.height * 0.5))),
                0.30,  // strength: radiant anime glow without blinding whiteout
                0.44,  // radius: soft cinematic light dispersion
                0.83   // threshold: emissive cyber items, fireflies & sun flare bloom beautifully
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

        // Remove active Anti-Aliasing pass if any
        if (this.aaPass) {
            if (this.aaPass.dispose) this.aaPass.dispose();
            this.aaPass = null;
        }

        if (normalized === QUALITY_PRESETS.REALISM) {
            if (!wasRealism && this._savedNonRealismExposure == null) {
                this._savedNonRealismExposure = this.renderer.toneMappingExposure || 1.25;
            }
            this.renderer.toneMapping = THREE.AgXToneMapping ?? THREE.ACESFilmicToneMapping;
            this.renderer.toneMappingExposure = 1.04;
            if (this.gradePass) this.gradePass.enabled = false;
            if (this.realismPass) this.realismPass.enabled = true;
        } else {
            this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
            if (wasRealism && this._savedNonRealismExposure != null) {
                this.renderer.toneMappingExposure = this._savedNonRealismExposure;
                this._savedNonRealismExposure = null;
            }
            if (this.realismPass) this.realismPass.enabled = false;
            if (this.gradePass) this.gradePass.enabled = this._userGradingEnabled;
        }

        switch (normalized) {
            case QUALITY_PRESETS.REALISM:
                this.enabled = true;
                if (this.bloomPass) {
                    this.bloomPass.enabled = true;
                    this.bloomPass.threshold = 0.90;
                    this.bloomPass.strength = 0.24;
                    this.bloomPass.radius = 0.42;
                }
                // Full-resolution Subpixel Morphological Anti-Aliasing in Linear HDR
                try {
                    this.aaPass = new SMAAPass();
                    this.aaPass.isSMAAPass = true;
                } catch (e) {
                    this._setupFXAA();
                }
                break;

            case QUALITY_PRESETS.ULTRA:
            case 'max':
                this.enabled = true;
                if (this.bloomPass) {
                    this.bloomPass.enabled = true;
                    this.bloomPass.strength = 0.34;
                    this.bloomPass.radius = 0.48;
                    this.bloomPass.threshold = 0.84;
                }

                // Subpixel Morphological Anti-Aliasing for crisp anime outlines (HDR linear)
                try {
                    this.aaPass = new SMAAPass(
                        this.width, this.height
                    );
                    this.aaPass.isSMAAPass = true;
                } catch (e) {
                    this._setupFXAA();
                }
                break;

            case QUALITY_PRESETS.HIGH:
                this.enabled = true;
                if (this.bloomPass) {
                    this.bloomPass.enabled = true;
                    this.bloomPass.strength = 0.30;
                    this.bloomPass.radius = 0.44;
                    this.bloomPass.threshold = 0.84;
                }
                this._setupFXAA();
                break;

            case QUALITY_PRESETS.MEDIUM:
                this.enabled = true;
                if (this.bloomPass) {
                    this.bloomPass.enabled = true;
                    this.bloomPass.strength = 0.26;
                    this.bloomPass.radius = 0.40;
                    this.bloomPass.threshold = 0.86;
                }
                this._setupFXAA();
                break;

            case QUALITY_PRESETS.LOW:
            case 'mobile':
            default:
                // Low / Mobile Profile bypasses post-processing.
                this.enabled = false;
                if (this.bloomPass) this.bloomPass.enabled = false;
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

        // Pass 1: Scene Base Render (Linear HDR)
        if (this.renderPass) this.composer.addPass(this.renderPass);

        // Pass 2: Bloom (Linear HDR)
        if (this.bloomPass && this.bloomPass.enabled) this.composer.addPass(this.bloomPass);

        // Pass 3: SMAA (Linear HDR subpixel AA, before color space compression)
        if (this.aaPass && this.aaPass.isSMAAPass) this.composer.addPass(this.aaPass);

        // Pass 3b: Shinkai Filmic Color Grading OR Realism Optical Pass (Linear HDR, right before OutputPass)
        if (this.realismPass && this.realismPass.enabled) {
            this.composer.addPass(this.realismPass);
        } else if (this.gradePass && this.gradePass.enabled) {
            this.composer.addPass(this.gradePass);
        }

        // Pass 4: OutputPass (Tone Mapping + Color Space sRGB transfer)
        if (this.outputPass) this.composer.addPass(this.outputPass);

        // Pass 5: FXAA (LDR screen-space AA, placed after OutputPass per Three.js r186 guidelines)
        if (this.aaPass && !this.aaPass.isSMAAPass) this.composer.addPass(this.aaPass);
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
}
