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
        this.aaPass = null;
        this.outputPass = null;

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

        // Pass 4: OutputPass (Tone Mapping + Color Space sRGB transfer)
        if (this.outputPass) this.composer.addPass(this.outputPass);

        // Pass 5: FXAA (LDR screen-space AA, placed after OutputPass per Three.js r186 guidelines)
        if (this.aaPass && !this.aaPass.isSMAAPass) this.composer.addPass(this.aaPass);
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
