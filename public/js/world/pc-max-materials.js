import * as THREE from 'three';

const ENV_CANVAS_W = 128;
const ENV_CANVAS_H = 64;

/**
 * 7 atmospheric sky/realm IBL presets pre-baked at startup into lightweight PMREM cubemaps.
 * Intensities stay balanced (0.55–0.85) so shadows stay deep and sculptural, never washed out.
 */
export const ENVIRONMENT_MOOD_PRESETS = Object.freeze({
    midday: Object.freeze({
        intensity: 0.68,
        stops: [
            [0.00, '#1a62c8'], // crisp azure zenith
            [0.28, '#4e9be8'], // clear Shinkai upper sky
            [0.48, '#cce9ff'], // bright sky-blue horizon
            [0.52, '#7d9ab8'], // cool blue shadow bounce band
            [0.68, '#586d4c'], // sunlit pastoral meadow ground
            [1.00, '#323f31']  // deep earthy ground
        ],
        glow: { x: 0.72, y: 0.25, r: 0.22, inner: 'rgba(255,250,232,0.92)', mid: 'rgba(255,238,198,0.34)' }
    }),
    dawn: Object.freeze({
        intensity: 0.65,
        stops: [
            [0.00, '#222b86'], // deep indigo zenith
            [0.28, '#7c5d9e'], // soft violet-lavender sky
            [0.47, '#ffaa82'], // luminous rose-peach horizon
            [0.52, '#c88c7b'], // warm misty horizon floor
            [0.72, '#6b5349'], // soft apricot-earth ground bounce
            [1.00, '#2d2428']
        ],
        glow: { x: 0.25, y: 0.44, r: 0.26, inner: 'rgba(255,222,175,0.88)', mid: 'rgba(255,152,118,0.34)' }
    }),
    kataware: Object.freeze({
        intensity: 0.78,
        stops: [
            [0.00, '#1b2d7a'], // Makoto Shinkai cobalt zenith
            [0.27, '#7c3480'], // violet-magenta mid-sky
            [0.46, '#ff7d36'], // burning amber-gold horizon
            [0.51, '#e8964c'], // radiant dusk bounce
            [0.70, '#5a3a4a'], // dusky violet-amber ground
            [1.00, '#24182a']
        ],
        glow: { x: 0.76, y: 0.45, r: 0.28, inner: 'rgba(255,230,152,0.95)', mid: 'rgba(255,122,58,0.40)' }
    }),
    night: Object.freeze({
        intensity: 0.58,
        stops: [
            [0.00, '#050a1a'], // deep navy-indigo zenith
            [0.32, '#0e1d3a'], // night sky mid
            [0.48, '#1e3558'], // muted moonlight horizon
            [0.53, '#252638'], // cool dusk ground edge
            [0.74, '#36271f'], // warm lantern ground bounce
            [1.00, '#191416']
        ],
        glow: { x: 0.30, y: 0.24, r: 0.16, inner: 'rgba(182,226,255,0.70)', mid: 'rgba(110,165,230,0.20)' },
        stars: true
    }),
    sky_shrine_storm: Object.freeze({
        intensity: 0.72,
        stops: [
            [0.00, '#1b2740'], // bruised indigo-slate storm zenith
            [0.30, '#415573'], // heavy raincloud deck
            [0.48, '#9cb6d0'], // luminous silver-blue mist horizon
            [0.53, '#58697e'], // wet cloud reflection
            [0.74, '#293340'], // wet dark slate ground
            [1.00, '#171e28']
        ],
        glow: { x: 0.58, y: 0.36, r: 0.26, inner: 'rgba(195,220,245,0.52)', mid: 'rgba(140,175,215,0.18)' }
    }),
    sky_shrine_sun: Object.freeze({
        intensity: 0.82,
        stops: [
            [0.00, '#1162d4'], // radiant clear azure zenith
            [0.26, '#5cb4ff'], // crystalline upper blue
            [0.46, '#fff0c8'], // glowing sunlit cloud horizon
            [0.53, '#b8d1ea'], // crisp bright cloud-sea bounce
            [0.76, '#7e9ec2'], // luminous cloud floor
            [1.00, '#4c6788']
        ],
        glow: { x: 0.62, y: 0.22, r: 0.30, inner: 'rgba(255,248,214,0.98)', mid: 'rgba(255,224,148,0.44)' }
    }),
    ever_after: Object.freeze({
        intensity: 0.76,
        stops: [
            [0.00, '#0a0722'], // deep velvet indigo starry zenith
            [0.28, '#69225c'], // rose-magenta mid
            [0.47, '#ff5936'], // burning crimson-orange twilight horizon
            [0.52, '#a83344'], // glowing crimson reflection
            [0.74, '#38162c'], // velvet plum ground
            [1.00, '#180a19']
        ],
        glow: { x: 0.50, y: 0.46, r: 0.30, inner: 'rgba(255,196,134,0.86)', mid: 'rgba(255,86,74,0.34)' },
        stars: true
    })
});

function getGlobalEnvRegistry() {
    if (typeof globalThis === 'undefined') return null;
    if (!globalThis.__teletermDynamicEnvRegistry) {
        globalThis.__teletermDynamicEnvRegistry = {
            active: null,
            byRenderer: new WeakMap(),
            fallbackManager: null
        };
    }
    return globalThis.__teletermDynamicEnvRegistry;
}

function makeSurfaceMaps() {
    const size = 128;
    if (typeof document !== 'undefined') {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        const image = context.createImageData(size, size);
        let seed = 821;

        for (let i = 0; i < image.data.length; i += 4) {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            const grain = 112 + (seed >>> 27);
            image.data[i] = grain;
            image.data[i + 1] = grain;
            image.data[i + 2] = grain;
            image.data[i + 3] = 255;
        }
        context.putImageData(image, 0, 0);

        const bump = new THREE.CanvasTexture(canvas);
        bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
        bump.repeat.set(3, 3);
        bump.colorSpace = THREE.NoColorSpace;
        bump.needsUpdate = true;
        return bump;
    }

    const pixels = new Uint8Array(size * size * 4);
    let seed = 821;
    for (let i = 0; i < pixels.length; i += 4) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const grain = 112 + (seed >>> 27);
        pixels[i] = grain;
        pixels[i + 1] = grain;
        pixels[i + 2] = grain;
        pixels[i + 3] = 255;
    }
    const bump = new THREE.DataTexture(pixels, size, size);
    bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
    bump.repeat.set(3, 3);
    bump.colorSpace = THREE.NoColorSpace;
    bump.needsUpdate = true;
    return bump;
}

function buildEquirectMoodTexture(moodSpec) {
    if (typeof document !== 'undefined') {
        const canvas = document.createElement('canvas');
        canvas.width = ENV_CANVAS_W;
        canvas.height = ENV_CANVAS_H;
        const ctx = canvas.getContext('2d');
        const grad = ctx.createLinearGradient(0, 0, 0, ENV_CANVAS_H);
        for (const [stop, color] of moodSpec.stops) {
            grad.addColorStop(stop, color);
        }
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, ENV_CANVAS_W, ENV_CANVAS_H);

        if (moodSpec.glow) {
            const gx = moodSpec.glow.x * ENV_CANVAS_W;
            const gy = moodSpec.glow.y * ENV_CANVAS_H;
            const gr = moodSpec.glow.r * ENV_CANVAS_W;
            const radial = ctx.createRadialGradient(gx, gy, 1.5, gx, gy, gr);
            radial.addColorStop(0.0, moodSpec.glow.inner);
            radial.addColorStop(0.28, moodSpec.glow.mid);
            radial.addColorStop(1.0, 'rgba(255,255,255,0)');
            ctx.fillStyle = radial;
            ctx.fillRect(0, 0, ENV_CANVAS_W, ENV_CANVAS_H);
        }

        if (moodSpec.stars) {
            let s = 13379;
            ctx.fillStyle = 'rgba(235,244,255,0.65)';
            for (let i = 0; i < 38; i++) {
                s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
                const sx = (s >>> 24) / 255 * ENV_CANVAS_W;
                s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
                const sy = (s >>> 24) / 255 * (ENV_CANVAS_H * 0.42);
                ctx.fillRect(sx, sy, 1, 1);
            }
        }

        const tex = new THREE.CanvasTexture(canvas);
        tex.mapping = THREE.EquirectangularReflectionMapping;
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.needsUpdate = true;
        return tex;
    }

    // Headless Node fallback: lightweight 16x8 DataTexture gradient
    const w = 16;
    const h = 8;
    const pixels = new Uint8Array(w * h * 4);
    const cTop = new THREE.Color(moodSpec.stops[0][1]);
    const cMid = new THREE.Color(moodSpec.stops[Math.min(2, moodSpec.stops.length - 1)][1]);
    const cBot = new THREE.Color(moodSpec.stops[moodSpec.stops.length - 1][1]);
    const tmp = new THREE.Color();
    for (let y = 0; y < h; y++) {
        const v = y / (h - 1);
        if (v <= 0.5) tmp.lerpColors(cTop, cMid, v * 2);
        else tmp.lerpColors(cMid, cBot, (v - 0.5) * 2);
        for (let x = 0; x < w; x++) {
            const p4 = (y * w + x) * 4;
            pixels[p4] = Math.round(tmp.r * 255);
            pixels[p4 + 1] = Math.round(tmp.g * 255);
            pixels[p4 + 2] = Math.round(tmp.b * 255);
            pixels[p4 + 3] = 255;
        }
    }
    const tex = new THREE.DataTexture(pixels, w, h);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
}

/**
 * Dynamic Sky/Realm PMREM Environment Manager.
 * Pre-bakes all 7 atmospheric moods from lightweight 128x64 equirectangular canvases
 * at startup (<40ms total) so runtime switching is instant with zero reallocation.
 */
export function createDynamicEnvironment(renderer = null) {
    const registry = getGlobalEnvRegistry();
    if (renderer && registry?.byRenderer.has(renderer)) {
        const cached = registry.byRenderer.get(renderer);
        registry.active = cached;
        return cached;
    }
    if (!renderer && registry?.active) {
        return registry.active;
    }
    if (!renderer && registry?.fallbackManager) {
        return registry.fallbackManager;
    }

    const canPmrem = Boolean(
        renderer &&
        typeof renderer.getContext === 'function' &&
        typeof THREE.PMREMGenerator === 'function'
    );

    const textures = Object.create(null);
    const renderTargets = [];
    let pmrem = null;
    if (canPmrem) {
        try {
            pmrem = new THREE.PMREMGenerator(renderer);
            pmrem.compileEquirectangularShader();
        } catch {
            pmrem = null;
        }
    }

    for (const [moodKey, moodSpec] of Object.entries(ENVIRONMENT_MOOD_PRESETS)) {
        const equirect = buildEquirectMoodTexture(moodSpec);
        if (pmrem) {
            const rt = pmrem.fromEquirectangular(equirect);
            renderTargets.push(rt);
            textures[moodKey] = rt.texture;
            equirect.dispose();
        } else {
            textures[moodKey] = equirect;
        }
    }
    if (pmrem) {
        pmrem.dispose();
    }

    const textureSet = new Set(Object.values(textures));
    const manager = {
        isPmrem: Boolean(pmrem),
        textures,
        moods: Object.keys(textures),
        getTexture(moodKey) {
            return textures[moodKey] || textures.midday;
        },
        getDefaultIntensity(moodKey) {
            return (ENVIRONMENT_MOOD_PRESETS[moodKey] || ENVIRONMENT_MOOD_PRESETS.midday).intensity;
        },
        ownsTexture(tex) {
            return textureSet.has(tex);
        },
        apply(scene, moodKey = 'midday', intensityOverride) {
            if (!scene) return null;
            const resolvedKey = textures[moodKey] ? moodKey : 'midday';
            const tex = textures[resolvedKey];
            const targetIntensity = Number.isFinite(intensityOverride)
                ? THREE.MathUtils.clamp(intensityOverride, 0.0, 2.0)
                : ENVIRONMENT_MOOD_PRESETS[resolvedKey].intensity;

            if (scene.environment !== tex) {
                scene.environment = tex;
            }
            if (scene.environmentIntensity !== targetIntensity) {
                scene.environmentIntensity = targetIntensity;
            }
            if (scene.userData) {
                scene.userData.environmentMood = resolvedKey;
            }
            return tex;
        },
        dispose() {
            for (const rt of renderTargets) rt.dispose();
            renderTargets.length = 0;
            if (!this.isPmrem) {
                for (const tex of Object.values(textures)) tex.dispose();
            }
            textureSet.clear();
            if (registry) {
                if (renderer) registry.byRenderer.delete(renderer);
                if (registry.active === manager) registry.active = null;
                if (registry.fallbackManager === manager) registry.fallbackManager = null;
            }
        }
    };

    if (registry) {
        if (renderer) {
            registry.byRenderer.set(renderer, manager);
            registry.active = manager;
        } else {
            registry.fallbackManager = manager;
        }
    }

    return manager;
}

export function getDynamicEnvironment() {
    const registry = getGlobalEnvRegistry();
    return registry?.active || registry?.fallbackManager || null;
}

/**
 * Switch `scene.environment` smoothly across pre-baked PMREM moods with zero reallocation
 * or shader recompilation. Automatically upgrades to PMREM cubemaps if a renderer is present.
 *
 * @param {THREE.Scene} scene
 * @param {'midday'|'dawn'|'kataware'|'night'|'sky_shrine_storm'|'sky_shrine_sun'|'ever_after'} moodKey
 * @param {number} [intensityOverride]
 */
export function setEnvironmentMood(scene, moodKey = 'midday', intensityOverride) {
    if (!scene) return null;
    const registry = getGlobalEnvRegistry();
    let manager = registry?.active || null;
    if (!manager) {
        const renderer = typeof globalThis !== 'undefined'
            ? (globalThis.window?.openWorld3D?.renderer || null)
            : null;
        manager = createDynamicEnvironment(renderer);
    }
    return manager.apply(scene, moodKey, intensityOverride);
}

/**
 * PC Max / High material & IBL enhancer.
 * Replaces plastic clearcoat wrappers with authentic matte/satin PBR response and
 * wires the Dynamic Sky/Realm PMREM Environment Manager.
 */
export class PcMaxMaterialEnhancer {
    constructor(scene, renderer = null) {
        this.scene = scene;
        this.renderer = renderer || (typeof globalThis !== 'undefined' ? (globalThis.window?.openWorld3D?.renderer || null) : null);
        this.bumpMap = makeSurfaceMaps();
        this.envManager = createDynamicEnvironment(this.renderer);
        this.environmentMap = this.envManager.getTexture('midday');
        this.previousEnvironment = scene.environment;
        this.previousEnvironmentIntensity = scene.environmentIntensity;
        this.originalMaterials = new Map();
        this.enhancedMaterials = new Map();
        this.enabled = false;
        this.enhanceSurfaces = false;
    }

    setMood(moodKey, intensityOverride) {
        if (!this.scene) return;
        this.environmentMap = this.envManager.apply(this.scene, moodKey, intensityOverride);
    }

    setEnabled(enabled, enhanceSurfaces = enabled) {
        if (this.enabled === enabled && this.enhanceSurfaces === enhanceSurfaces) return;
        this.enabled = enabled;
        this.enhanceSurfaces = enhanceSurfaces;
        if (!enhanceSurfaces) {
            for (const [object, originalMaterial] of this.originalMaterials) {
                object.material = originalMaterial;
            }
            this.originalMaterials.clear();
            for (const material of this.enhancedMaterials.values()) material.dispose();
            this.enhancedMaterials.clear();
        }
        if (!enabled) {
            if (this.scene.environment === this.environmentMap || this.envManager.ownsTexture(this.scene.environment)) {
                this.scene.environment = this.previousEnvironment;
                this.scene.environmentIntensity = this.previousEnvironmentIntensity ?? 1;
            }
            return;
        }

        // Lazily upgrade fallback equirectangular manager to true PMREM if renderer became ready
        if (!this.envManager.isPmrem) {
            const liveRenderer = this.renderer || (typeof globalThis !== 'undefined' ? (globalThis.window?.openWorld3D?.renderer || null) : null);
            if (liveRenderer) {
                this.renderer = liveRenderer;
                this.envManager = createDynamicEnvironment(liveRenderer);
            }
        }

        const currentMood = this.scene.userData?.environmentMood || 'midday';
        this.environmentMap = this.envManager.apply(this.scene, currentMood);
        if (!enhanceSurfaces) return;

        this.scene.traverse((object) => {
            if (!object.isMesh || this.isCharacterOrUi(object)) return;
            const materials = Array.isArray(object.material) ? object.material : [object.material];
            const enhanced = materials.map((material) => this.enhanceMaterial(material));
            if (enhanced.some((material, index) => material !== materials[index])) {
                if (!this.originalMaterials.has(object)) this.originalMaterials.set(object, object.material);
                object.material = Array.isArray(object.material) ? enhanced : enhanced[0];
            }
        });
    }

    isCharacterOrUi(object) {
        for (let parent = object; parent; parent = parent.parent) {
            if (parent.userData?.isAvatar || parent.userData?.isNpc || parent.userData?.isWorldUi) return true;
        }
        return false;
    }

    /**
     * Enhance untextured opaque MeshStandardMaterials with subtle micro-grain bump
     * and physically grounded matte/satin roughness — NO plastic MeshPhysicalMaterial clearcoat.
     */
    enhanceMaterial(material) {
        if (!material) return material;
        if (!material.isMeshStandardMaterial || material.isMeshPhysicalMaterial || material.transparent ||
            material.alphaTest > 0 || material.map || material.vertexColors ||
            material.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) return material;
        if (this.enhancedMaterials.has(material)) return this.enhancedMaterials.get(material);

        const standard = material.clone();
        const isMetallic = (material.metalness ?? 0) > 0.35;
        const baseRough = material.roughness ?? 0.80;
        // Keep organic/stone/wood/fabric authentically matte (0.72–0.92); keep genuine metals crisp
        standard.roughness = isMetallic
            ? THREE.MathUtils.clamp(baseRough, 0.24, 0.62)
            : THREE.MathUtils.clamp(baseRough, 0.72, 0.92);
        standard.envMapIntensity = isMetallic ? 1.05 : 0.72;
        standard.bumpMap = material.bumpMap || this.bumpMap;
        standard.bumpScale = material.bumpScale || (isMetallic ? 0.006 : 0.011);
        standard.needsUpdate = true;
        this.enhancedMaterials.set(material, standard);
        return standard;
    }

    dispose() {
        this.setEnabled(false);
        this.bumpMap.dispose();
        this.originalMaterials.clear();
        this.enhancedMaterials.clear();
    }
}
