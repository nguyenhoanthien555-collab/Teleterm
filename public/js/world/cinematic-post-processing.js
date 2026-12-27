import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export const QUALITY_PRESETS = {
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

/**
 * CinematicPostProcessing - Master Post-Processing Pipeline for TeleTerm 3D
 * Architected by Lead Architect Gemini 4 Argon.
 * Features:
 * - Selective, soft anime bloom (UnrealBloomPass, threshold 0.83, strength 0.30, radius 0.44)
 * - Three.js r186 OutputPass with ACES Filmic Tone Mapping and sRGB color space conversion
 * - Enforces Linear HDR input for Bloom and SMAA, placing OutputPass before LDR passes (FXAA)
 * - Subpixel Morphological Anti-Aliasing (SMAA) on Ultra, FXAA on High/Medium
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
        this.aaPass = null;
        this.outputPass = null;
        this.currentGradingMood = 'midday';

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
     * Set dynamic quality preset (Ultra, High, Medium, Low)
     * @param {string} presetLevel
     */
    setQualityPreset(presetLevel) {
        if (!this.composer) return;
        const normalized = (presetLevel || '').toLowerCase();
        if (this.currentPreset === normalized) return;
        this.currentPreset = normalized;

        // Remove active Anti-Aliasing pass if any
        if (this.aaPass) {
            if (this.aaPass.dispose) this.aaPass.dispose();
            this.aaPass = null;
        }

        switch (normalized) {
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

        // Pass 3b: Shinkai Filmic Color Grading (Linear HDR, right before OutputPass)
        if (this.gradePass && this.gradePass.enabled) this.composer.addPass(this.gradePass);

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
        if (!this.gradePass?.uniforms) return;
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

    setGradingEnabled(enabled) {
        if (!this.gradePass) return;
        const next = Boolean(enabled);
        if (this.gradePass.enabled === next) return;
        this.gradePass.enabled = next;
        this._rebuildPassChain();
    }

    _updateFXAAUniforms(width, height) {
        if (this.aaPass && this.aaPass.material && this.aaPass.material.uniforms['resolution']) {
            this.aaPass.material.uniforms['resolution'].value.x = 1 / Math.max(1, width);
            this.aaPass.material.uniforms['resolution'].value.y = 1 / Math.max(1, height);
        }
    }

    setResolutionScale(dpr) {
        if (!this.composer) return;
        const maxDpr = this.currentPreset === 'max' || this.currentPreset === QUALITY_PRESETS.ULTRA ? 1.5 : 1;
        const ratio = Math.min(maxDpr, dpr) * (this.currentPreset === QUALITY_PRESETS.MEDIUM ? 0.8 : 1);
        if (this.resolutionScale !== ratio) {
            this.resolutionScale = ratio;
            this.composer.setPixelRatio(ratio);
        }
        this._updateFXAAUniforms(this.width * ratio, this.height * ratio);
    }

    onResize(width, height) {
        this.width = width;
        this.height = height;

        if (!this.composer) return;
        this.composer.setSize(width, height);
        this._updateFXAAUniforms(width * this.resolutionScale, height * this.resolutionScale);
    }

    setEnabled(enabled) {
        this.enabled = !!enabled;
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
