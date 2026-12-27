import * as THREE from 'three';
import { loadHdriEnv, preloadRealismPbrAssets, resolveHdriKeyForMood } from './pbr-asset-loader.js';
import { upgradeCraftMaterialsWithPbr } from './kumorin-craft.js';

const ENV_CANVAS_W = 128;
const ENV_CANVAS_H = 64;
const REALISM_ENV_CANVAS_W = 256;
const REALISM_ENV_CANVAS_H = 128;
const REALISM_ENV_INTENSITY_BOOST = 0.02;
const REALISM_ENV_INTENSITY_MAX = 0.74;
const REALISM_HDRI_INTENSITY_SCALE = 0.56;

/**
 * Strict positive allowlist for selective physical clearcoat in Realism mode.
 * ONLY genuinely lacquered, wet, glass, ceramic-glazed, or painted-metal surfaces receive clearcoat.
 */
const REALISM_CLEARCOAT_ALLOWLIST_RE = /EnodenTrain|TwilightTrain|Glass|Water|Puddle|Brass|Bike|AburayaBridge|AburayaRoofs|ceramic|enamel/i;

/**
 * Strict negative blocklist ensuring ZERO plastic clearcoat ever touches matte/organic surfaces.
 */
const REALISM_MATTE_BLOCKLIST_RE = /grass|bark|stone|soil|sand|fabric|skin|wood|concrete|moss|leaf|leaves|foliage|needle|plaster/i;

const REALISM_HIGH_GLOSS_RE = /EnodenTrain|TwilightTrain|Glass|Water|Puddle|Bike/i;
const REALISM_PHOTOMETRIC_SKIP_RE = /Sky|Sun|Moon|Star|Cloud|Halo|Glow|Beam|Emissive|LanternPaper|Water|Ocean|River|Pond|Glass|Window|Neon|Portal/i;
const ANISOTROPY_TEXTURE_SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'bumpMap', 'aoMap', 'emissiveMap'];

export const PHOTOMETRIC_ALBEDO_MIN = 0.04;
export const PHOTOMETRIC_ALBEDO_MAX = 0.88;

/**
 * Photometric Albedo Calibration for Realism mode:
 * Gently reins in extreme synthetic neon tints (sat > 0.92) while preserving
 * vibrant anime foliage, vermilion Torii, warm timber, and out-of-range linear reflectance
 * into natural dielectric physical linear bounds [0.04, 0.88].
 *
 * @param {THREE.Color} color - Input linear RGB color
 * @param {THREE.Color} [target] - Optional output color (mutates input if omitted)
 * @returns {THREE.Color}
 */
export function calibratePhotometricAlbedo(color, target = color) {
    if (!color) return target;
    let r = color.r;
    let g = color.g;
    let b = color.b;

    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const sat = maxC > 1e-5 ? (maxC - minC) / maxC : 0;
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;

    // Only gently tame truly synthetic extreme neons (sat > 0.92) to preserve vibrant original colors
    let desat = 0;
    if (sat > 0.92) {
        desat = THREE.MathUtils.clamp((sat - 0.90) * 0.45, 0.0, 0.08);
    }

    if (desat > 0) {
        r = THREE.MathUtils.lerp(r, luma, desat);
        g = THREE.MathUtils.lerp(g, luma, desat);
        b = THREE.MathUtils.lerp(b, luma, desat);
    }

    // Clamp linear RGB channels into realistic PBR dielectric range [0.04, 0.88]
    r = THREE.MathUtils.clamp(r, PHOTOMETRIC_ALBEDO_MIN, PHOTOMETRIC_ALBEDO_MAX);
    g = THREE.MathUtils.clamp(g, PHOTOMETRIC_ALBEDO_MIN, PHOTOMETRIC_ALBEDO_MAX);
    b = THREE.MathUtils.clamp(b, PHOTOMETRIC_ALBEDO_MIN, PHOTOMETRIC_ALBEDO_MAX);

    target.setRGB(r, g, b);
    return target;
}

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
            enhancersByScene: new WeakMap(),
            activeEnhancer: null,
            fallbackManager: null,
            realismMode: false
        };
    } else {
        if (!globalThis.__teletermDynamicEnvRegistry.enhancersByScene) {
            globalThis.__teletermDynamicEnvRegistry.enhancersByScene = new WeakMap();
        }
        if (typeof globalThis.__teletermDynamicEnvRegistry.realismMode !== 'boolean') {
            globalThis.__teletermDynamicEnvRegistry.realismMode = false;
        }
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

function buildRealismEquirectMoodTexture(moodSpec) {
    if (typeof document !== 'undefined') {
        const w = REALISM_ENV_CANVAS_W;
        const h = REALISM_ENV_CANVAS_H;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');

        // 1. Multi-band Rayleigh zenith + base atmospheric gradient
        const grad = ctx.createLinearGradient(0, 0, 0, h);
        for (const [stop, color] of moodSpec.stops) {
            grad.addColorStop(stop, color);
        }
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        // 2. Crisp Rayleigh upper-sky depth & subtle nadir ground bounce contrast (racing-sim reflection horizon)
        const rayleighDepth = ctx.createLinearGradient(0, 0, 0, h * 0.48);
        rayleighDepth.addColorStop(0.0, 'rgba(6, 18, 48, 0.24)');
        rayleighDepth.addColorStop(0.55, 'rgba(20, 56, 118, 0.06)');
        rayleighDepth.addColorStop(1.0, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = rayleighDepth;
        ctx.fillRect(0, 0, w, h * 0.48);

        // 3. Luminous Mie horizon scattering band (crisp sky/ground specular divide on lacquered & metallic panels)
        const horizonColor = moodSpec.stops[2]?.[1] || '#d8eeff';
        const mieBand = ctx.createLinearGradient(0, h * 0.36, 0, h * 0.56);
        mieBand.addColorStop(0.0, 'rgba(255, 255, 255, 0)');
        mieBand.addColorStop(0.48, 'rgba(255, 252, 242, 0.34)');
        mieBand.addColorStop(0.62, horizonColor);
        mieBand.addColorStop(0.76, 'rgba(18, 22, 28, 0.20)');
        mieBand.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
        ctx.globalAlpha = 0.72;
        ctx.fillStyle = mieBand;
        ctx.fillRect(0, h * 0.36, w, h * 0.20);
        ctx.globalAlpha = 1.0;

        // 4. Clean ground bounce darkening toward nadir for high-contrast horizon reflections
        const groundContrast = ctx.createLinearGradient(0, h * 0.52, 0, h);
        groundContrast.addColorStop(0.0, 'rgba(12, 16, 20, 0.08)');
        groundContrast.addColorStop(0.5, 'rgba(14, 18, 22, 0.20)');
        groundContrast.addColorStop(1.0, 'rgba(8, 10, 14, 0.36)');
        ctx.fillStyle = groundContrast;
        ctx.fillRect(0, h * 0.52, w, h * 0.48);

        // 5. Intense solar specular disc + layered Mie atmospheric scatter corona
        if (moodSpec.glow) {
            const gx = moodSpec.glow.x * w;
            const gy = moodSpec.glow.y * h;

            // Broad Mie atmospheric scatter halo
            const outerR = moodSpec.glow.r * w * 1.15;
            const outerGlow = ctx.createRadialGradient(gx, gy, 2.0, gx, gy, outerR);
            outerGlow.addColorStop(0.0, moodSpec.glow.inner);
            outerGlow.addColorStop(0.24, moodSpec.glow.mid);
            outerGlow.addColorStop(1.0, 'rgba(255, 255, 255, 0)');
            ctx.fillStyle = outerGlow;
            ctx.fillRect(0, 0, w, h);

            // Tight blazing solar specular disc for racing-sim paint / glass / brass reflections
            const discR = Math.max(4.5, w * 0.032);
            const sunDisc = ctx.createRadialGradient(gx, gy, 0.6, gx, gy, discR);
            sunDisc.addColorStop(0.0, 'rgba(255, 255, 252, 1.0)');
            sunDisc.addColorStop(0.35, moodSpec.glow.inner);
            sunDisc.addColorStop(1.0, 'rgba(255, 255, 255, 0)');
            ctx.fillStyle = sunDisc;
            ctx.fillRect(0, 0, w, h);
        }

        // 6. Subtle atmospheric sky sheen wisps or crisp starfield
        if (moodSpec.stars) {
            let s = 13379;
            ctx.fillStyle = 'rgba(235, 245, 255, 0.78)';
            for (let i = 0; i < 72; i++) {
                s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
                const sx = (s >>> 24) / 255 * w;
                s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
                const sy = (s >>> 24) / 255 * (h * 0.44);
                ctx.fillRect(sx, sy, 1, 1);
            }
        } else {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
            for (let i = 0; i < 6; i++) {
                const cy = h * (0.24 + i * 0.035);
                const cx = ((i * 53) % w);
                ctx.fillRect(cx, cy, w * 0.22, 1.5);
            }
        }

        const tex = new THREE.CanvasTexture(canvas);
        tex.mapping = THREE.EquirectangularReflectionMapping;
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.needsUpdate = true;
        return tex;
    }

    // Headless Node fallback: 32x16 DataTexture gradient
    const w = 32;
    const h = 16;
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
 * at startup (<40ms total) and lazily bakes high-res 256x128 Rayleigh/Mie PMREM maps
 * when Realism (Ultra+) mode is activated.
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
    const realismTextures = Object.create(null);
    const realismRenderTargets = [];
    const realismTextureSet = new Set();
    const hdriTextures = Object.create(null);
    const hdriTextureSet = new Set();
    const hdriPending = new Set();
    let lastScene = null;
    let lastMoodKey = 'midday';
    let realismBaked = false;

    const ensureRealismTextures = () => {
        if (realismBaked) return;
        realismBaked = true;
        let realismPmrem = null;
        if (canPmrem) {
            try {
                realismPmrem = new THREE.PMREMGenerator(renderer);
                realismPmrem.compileEquirectangularShader();
            } catch {
                realismPmrem = null;
            }
        }
        for (const [moodKey, moodSpec] of Object.entries(ENVIRONMENT_MOOD_PRESETS)) {
            const equirect = buildRealismEquirectMoodTexture(moodSpec);
            if (realismPmrem) {
                const rt = realismPmrem.fromEquirectangular(equirect);
                realismRenderTargets.push(rt);
                realismTextures[moodKey] = rt.texture;
                realismTextureSet.add(rt.texture);
                equirect.dispose();
            } else {
                realismTextures[moodKey] = equirect;
                realismTextureSet.add(equirect);
            }
        }
        if (realismPmrem) {
            realismPmrem.dispose();
        }
    };

    const requestHdriForMood = (moodKey, targetScene = null) => {
        if (!canPmrem) return null;
        const hdriKey = resolveHdriKeyForMood(moodKey);
        if (hdriTextures[hdriKey] || hdriPending.has(hdriKey)) {
            return hdriTextures[hdriKey] || null;
        }
        hdriPending.add(hdriKey);
        loadHdriEnv(hdriKey, renderer).then((hdriTex) => {
            hdriPending.delete(hdriKey);
            if (!hdriTex) return;
            hdriTextures[hdriKey] = hdriTex;
            hdriTextureSet.add(hdriTex);
            const activeScene = targetScene || lastScene;
            if (activeScene && manager.realismMode && resolveHdriKeyForMood(lastMoodKey) === hdriKey) {
                if (activeScene.environment !== hdriTex) {
                    activeScene.environment = hdriTex;
                }
                const scaledHdriIntensity = Number((manager.getDefaultIntensity(lastMoodKey, true) * REALISM_HDRI_INTENSITY_SCALE).toFixed(3));
                if (activeScene.environmentIntensity !== scaledHdriIntensity) {
                    activeScene.environmentIntensity = scaledHdriIntensity;
                }
                if (activeScene.userData) {
                    activeScene.userData.environmentHdri = hdriKey;
                }
            }
        }).catch(() => {
            hdriPending.delete(hdriKey);
        });
        return null;
    };

    const manager = {
        isPmrem: Boolean(pmrem),
        textures,
        realismTextures,
        hdriTextures,
        moods: Object.keys(textures),
        realismMode: Boolean(registry?.realismMode),
        setRealismMode(enabled) {
            const next = Boolean(enabled);
            this.realismMode = next;
            if (registry) registry.realismMode = next;
            if (next) {
                ensureRealismTextures();
                requestHdriForMood(lastMoodKey, lastScene);
            }
        },
        getTexture(moodKey, useRealism = this.realismMode) {
            if (useRealism) {
                const hdriKey = resolveHdriKeyForMood(moodKey);
                if (hdriTextures[hdriKey]) {
                    return hdriTextures[hdriKey];
                }
                ensureRealismTextures();
                return realismTextures[moodKey] || realismTextures.midday;
            }
            return textures[moodKey] || textures.midday;
        },
        loadHdriForMood(moodKey, scene = null) {
            return requestHdriForMood(moodKey, scene);
        },
        getDefaultIntensity(moodKey, useRealism = this.realismMode) {
            const base = (ENVIRONMENT_MOOD_PRESETS[moodKey] || ENVIRONMENT_MOOD_PRESETS.midday).intensity;
            return useRealism
                ? Math.min(REALISM_ENV_INTENSITY_MAX, base + REALISM_ENV_INTENSITY_BOOST)
                : base;
        },
        ownsTexture(tex) {
            return textureSet.has(tex) || realismTextureSet.has(tex) || hdriTextureSet.has(tex);
        },
        apply(scene, moodKey = 'midday', intensityOverride, options = null) {
            if (!scene) return null;
            const resolvedKey = textures[moodKey] ? moodKey : 'midday';
            const useRealism = options && typeof options.realism === 'boolean'
                ? options.realism
                : this.realismMode;
            lastScene = scene;
            lastMoodKey = resolvedKey;

            if (useRealism) {
                requestHdriForMood(resolvedKey, scene);
            }

            const tex = this.getTexture(resolvedKey, useRealism);
            const baseTargetIntensity = this.getDefaultIntensity(resolvedKey, useRealism);
            const targetIntensity = Number.isFinite(intensityOverride)
                ? THREE.MathUtils.clamp(intensityOverride, 0.0, 2.0)
                : ((useRealism && hdriTextureSet.has(tex))
                    ? Number((baseTargetIntensity * REALISM_HDRI_INTENSITY_SCALE).toFixed(3))
                    : baseTargetIntensity);

            if (scene.environment !== tex) {
                scene.environment = tex;
            }
            if (scene.environmentIntensity !== targetIntensity) {
                scene.environmentIntensity = targetIntensity;
            }
            if (scene.userData) {
                scene.userData.environmentMood = resolvedKey;
                scene.userData.environmentRealism = useRealism;
                scene.userData.environmentHdri = useRealism && hdriTextures[resolveHdriKeyForMood(resolvedKey)]
                    ? resolveHdriKeyForMood(resolvedKey)
                    : null;
            }
            return tex;
        },
        dispose() {
            for (const rt of renderTargets) rt.dispose();
            renderTargets.length = 0;
            for (const rt of realismRenderTargets) rt.dispose();
            realismRenderTargets.length = 0;
            if (!this.isPmrem) {
                for (const tex of Object.values(textures)) tex.dispose();
                for (const tex of Object.values(realismTextures)) tex.dispose();
            }
            textureSet.clear();
            realismTextureSet.clear();
            hdriTextureSet.clear();
            hdriPending.clear();
            for (const k of Object.keys(hdriTextures)) delete hdriTextures[k];
            lastScene = null;
            realismBaked = false;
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
 * Enable or disable Racing-Sim Realism PBR enhancements globally or on a specific scene:
 * - Lazily bakes 256x128 Rayleigh/Mie atmospheric PMREM cubemaps with boosted intensity (<= 0.96)
 * - Applies selective physical clearcoat ONLY to lacquered/glass/wet/painted-metal allowlist meshes
 * - Upgrades texture anisotropy up to renderer max (capped at 16x)
 *
 * @param {boolean} enabled
 * @param {THREE.Scene|null} [scene=null]
 */
export function setRealismMode(enabled, scene = null) {
    const next = Boolean(enabled);
    const registry = getGlobalEnvRegistry();
    if (registry) {
        registry.realismMode = next;
    }

    const targetScene = scene || (typeof globalThis !== 'undefined' ? (globalThis.window?.openWorld3D?.scene || null) : null);
    const registeredEnhancer = (targetScene && registry?.enhancersByScene?.get(targetScene))
        || registry?.activeEnhancer
        || null;

    if (registeredEnhancer && (!targetScene || registeredEnhancer.scene === targetScene)) {
        registeredEnhancer.setRealismMode(next);
        return registeredEnhancer;
    }

    const manager = registry?.active || registry?.fallbackManager || null;
    if (manager) {
        manager.setRealismMode(next);
        if (targetScene) {
            const mood = targetScene.userData?.environmentMood || 'midday';
            manager.apply(targetScene, mood, undefined, { realism: next });
        }
    } else if (targetScene) {
        const renderer = typeof globalThis !== 'undefined'
            ? (globalThis.window?.openWorld3D?.renderer || null)
            : null;
        const created = createDynamicEnvironment(renderer);
        created.setRealismMode(next);
        const mood = targetScene.userData?.environmentMood || 'midday';
        created.apply(targetScene, mood, undefined, { realism: next });
    }
    return manager;
}

/**
 * PC Max / High / Realism material & IBL enhancer.
 * Keeps matte/organic surfaces authentically matte (ZERO plastic clearcoat),
 * wires the Dynamic Sky/Realm PMREM Environment Manager, and supports selective
 * Realism (Ultra+) 256x128 Rayleigh/Mie PMREM, lacquered/glass/metal clearcoat, and 16x anisotropy.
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
        this.realismOriginalMaterials = new Map();
        this.realismPhysicalMaterials = new Map();
        this.realismMutatedPhysical = new Map();
        this.realismCalibratedColors = new Map();
        this.originalAnisotropy = new Map();
        this.enabled = false;
        this.enhanceSurfaces = false;
        this.realismMode = false;

        const registry = getGlobalEnvRegistry();
        if (registry) {
            if (scene) registry.enhancersByScene.set(scene, this);
            registry.activeEnhancer = this;
        }
    }

    _ensureLivePmrem() {
        if (!this.envManager.isPmrem) {
            const liveRenderer = this.renderer || (typeof globalThis !== 'undefined' ? (globalThis.window?.openWorld3D?.renderer || null) : null);
            if (liveRenderer) {
                this.renderer = liveRenderer;
                this.envManager = createDynamicEnvironment(liveRenderer);
            }
        }
    }

    setMood(moodKey, intensityOverride) {
        if (!this.scene) return;
        this.environmentMap = this.envManager.apply(this.scene, moodKey, intensityOverride, {
            realism: this.realismMode
        });
    }

    setEnabled(enabled, enhanceSurfaces = enabled) {
        if (this.enabled === enabled && this.enhanceSurfaces === enhanceSurfaces) return;
        if (!enabled && this.realismMode) {
            this.setRealismMode(false);
        }
        this.enabled = enabled;
        this.enhanceSurfaces = enhanceSurfaces;
        if (!enhanceSurfaces) {
            // Temporarily peel realism clearcoat before swapping base materials if active
            const restoreRealism = this.realismMode;
            if (restoreRealism) this._restoreRealismSurfaces();
            for (const [object, originalMaterial] of this.originalMaterials) {
                object.material = originalMaterial;
            }
            this.originalMaterials.clear();
            for (const material of this.enhancedMaterials.values()) material.dispose();
            this.enhancedMaterials.clear();
            if (restoreRealism && enabled) this._applyRealismSurfaces();
        }
        if (!enabled) {
            if (this.scene.environment === this.environmentMap || this.envManager.ownsTexture(this.scene.environment)) {
                this.scene.environment = this.previousEnvironment;
                this.scene.environmentIntensity = this.previousEnvironmentIntensity ?? 1;
            }
            return;
        }

        this._ensureLivePmrem();

        const currentMood = this.scene.userData?.environmentMood || 'midday';
        this.environmentMap = this.envManager.apply(this.scene, currentMood, undefined, {
            realism: this.realismMode
        });
        if (!enhanceSurfaces) return;

        const restoreRealism = this.realismMode;
        if (restoreRealism) this._restoreRealismSurfaces();

        this.scene.traverse((object) => {
            if (!object.isMesh || this.isCharacterOrUi(object)) return;
            const materials = Array.isArray(object.material) ? object.material : [object.material];
            const enhanced = materials.map((material) => this.enhanceMaterial(material));
            if (enhanced.some((material, index) => material !== materials[index])) {
                if (!this.originalMaterials.has(object)) this.originalMaterials.set(object, object.material);
                object.material = Array.isArray(object.material) ? enhanced : enhanced[0];
            }
        });

        if (restoreRealism) this._applyRealismSurfaces();

        // Progressively lazy-load CC0 PBR textures on High/Max presets (skip HDRI until Realism)
        preloadRealismPbrAssets({
            tier: this.realismMode ? 'realism' : 'high',
            renderer: this.renderer,
            loadHdri: this.realismMode
        }).catch(() => {});
    }

    /**
     * Toggle AAA Racing-Sim Realism mode:
     * - Lazily bakes 256x128 Rayleigh/Mie atmospheric PMREM cubemaps & boosts intensity (+0.14, <= 0.96)
     * - Applies selective physical clearcoat ONLY to allowlisted lacquered/wet/glass/glazed/painted-metal meshes
     * - Upgrades scene texture anisotropy up to renderer max (capped at 16x)
     * @param {boolean} enabled
     */
    setRealismMode(enabled) {
        const next = Boolean(enabled);
        if (this.realismMode === next) return;
        this.realismMode = next;

        this._ensureLivePmrem();
        this.envManager.setRealismMode(next);

        if (!next) {
            this._restoreRealismSurfaces();
            this._restoreAnisotropy();
            if (this.enabled && this.scene) {
                const mood = this.scene.userData?.environmentMood || 'midday';
                this.environmentMap = this.envManager.apply(this.scene, mood, undefined, { realism: false });
            } else if (this.scene && (this.scene.environment === this.environmentMap || this.envManager.ownsTexture(this.scene.environment))) {
                this.scene.environment = this.previousEnvironment;
                this.scene.environmentIntensity = this.previousEnvironmentIntensity ?? 1;
            }
            return;
        }

        if (this.scene) {
            const mood = this.scene.userData?.environmentMood || 'midday';
            this.environmentMap = this.envManager.apply(this.scene, mood, undefined, { realism: true });
            this._applyRealismSurfaces();
            this._upgradeAnisotropy();
            // Progressively lazy-load CC0 PBR sets & HDRI skies for Realism mode (Node/offline safe)
            upgradeCraftMaterialsWithPbr(true);
            preloadRealismPbrAssets({
                tier: 'realism',
                renderer: this.renderer
            }).catch(() => {});
        }
    }

    _matchesClearcoatAllowlist(object, material) {
        const meshName = object?.name || '';
        const matName = material?.name || '';

        // Strict blocklist: NEVER apply clearcoat to matte/organic surfaces
        if (REALISM_MATTE_BLOCKLIST_RE.test(meshName) || REALISM_MATTE_BLOCKLIST_RE.test(matName)) {
            return null;
        }

        // Check mesh name, material name, and up to 3 ancestors against strict positive allowlist
        if (REALISM_CLEARCOAT_ALLOWLIST_RE.test(meshName)) return meshName;
        if (REALISM_CLEARCOAT_ALLOWLIST_RE.test(matName)) return matName;
        let parent = object?.parent;
        for (let depth = 0; depth < 3 && parent; depth++, parent = parent.parent) {
            const pName = parent.name || '';
            if (REALISM_CLEARCOAT_ALLOWLIST_RE.test(pName)) {
                return pName;
            }
        }
        return null;
    }

    _toRealismPhysicalMaterial(material, matchTag) {
        if (!material) return material;
        const isHighGloss = REALISM_HIGH_GLOSS_RE.test(matchTag);
        const targetClearcoat = isHighGloss ? 0.78 : 0.66;
        const targetClearcoatRoughness = isHighGloss ? 0.09 : 0.13;

        if (material.isMeshPhysicalMaterial) {
            if (!this.realismMutatedPhysical.has(material)) {
                this.realismMutatedPhysical.set(material, {
                    clearcoat: material.clearcoat ?? 0,
                    clearcoatRoughness: material.clearcoatRoughness ?? 0,
                    envMapIntensity: material.envMapIntensity ?? 1
                });
            }
            material.clearcoat = Math.max(material.clearcoat ?? 0, targetClearcoat);
            material.clearcoatRoughness = Math.min(material.clearcoatRoughness || 1, targetClearcoatRoughness);
            material.envMapIntensity = Math.min(1.35, Math.max(material.envMapIntensity ?? 1, 1.08));
            material.needsUpdate = true;
            return material;
        }

        if (!material.isMeshStandardMaterial || material.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) {
            return material;
        }

        const cacheKey = `${material.uuid}:${isHighGloss ? 'hi' : 'lac'}`;
        if (this.realismPhysicalMaterials.has(cacheKey)) {
            return this.realismPhysicalMaterials.get(cacheKey);
        }

        const phys = new THREE.MeshPhysicalMaterial({
            name: material.name,
            color: material.color ? material.color.clone() : new THREE.Color(0xffffff),
            map: material.map || null,
            normalMap: material.normalMap || null,
            normalScale: material.normalScale ? material.normalScale.clone() : new THREE.Vector2(1, 1),
            roughnessMap: material.roughnessMap || null,
            metalnessMap: material.metalnessMap || null,
            aoMap: material.aoMap || null,
            aoMapIntensity: material.aoMapIntensity ?? 1,
            bumpMap: material.bumpMap || null,
            bumpScale: material.bumpScale ?? 1,
            emissive: material.emissive ? material.emissive.clone() : new THREE.Color(0x000000),
            emissiveMap: material.emissiveMap || null,
            emissiveIntensity: material.emissiveIntensity ?? 1,
            roughness: THREE.MathUtils.clamp(material.roughness ?? 0.45, 0.08, 0.72),
            metalness: material.metalness ?? 0,
            transparent: Boolean(material.transparent),
            opacity: material.opacity ?? 1,
            alphaTest: material.alphaTest ?? 0,
            side: material.side ?? THREE.FrontSide,
            vertexColors: Boolean(material.vertexColors),
            envMapIntensity: Math.min(1.35, Math.max((material.envMapIntensity ?? 1) + 0.12, 1.05)),
            clearcoat: targetClearcoat,
            clearcoatRoughness: targetClearcoatRoughness
        });
        phys.needsUpdate = true;
        this.realismPhysicalMaterials.set(cacheKey, phys);
        return phys;
    }

    _isEmissiveOrSpecialMaterial(object, material) {
        if (!material || !material.color) return true;
        if (material.isMeshBasicMaterial || material.isPointsMaterial || material.isShaderMaterial ||
            material.isLineBasicMaterial || material.isSpriteMaterial || material.toneMapped === false) {
            return true;
        }
        if (material.emissiveMap) return true;
        if (material.emissive && (material.emissiveIntensity ?? 1) > 0.05) {
            const eSum = material.emissive.r + material.emissive.g + material.emissive.b;
            if (eSum > 0.05) return true;
        }
        const meshName = object?.name || '';
        const matName = material?.name || '';
        if (REALISM_PHOTOMETRIC_SKIP_RE.test(meshName) || REALISM_PHOTOMETRIC_SKIP_RE.test(matName)) {
            return true;
        }
        return false;
    }

    _applyPhotometricCalibration(object, material) {
        if (this._isEmissiveOrSpecialMaterial(object, material)) return;
        if (this.realismCalibratedColors.has(material)) return;

        const c = material.color;
        const maxC = Math.max(c.r, c.g, c.b);
        const minC = Math.min(c.r, c.g, c.b);
        const sat = maxC > 1e-5 ? (maxC - minC) / maxC : 0;

        // For textured/vertex-colored materials, preserve neutral white (1,1,1) multipliers
        // and only calibrate over-saturated colored tints; for untextured materials, calibrate directly.
        if (material.map || material.vertexColors) {
            if (sat <= 0.56) return;
        }

        const calibrated = calibratePhotometricAlbedo(c, new THREE.Color());
        const delta = Math.abs(calibrated.r - c.r) + Math.abs(calibrated.g - c.g) + Math.abs(calibrated.b - c.b);
        if (delta < 1e-4) return;

        this.realismCalibratedColors.set(material, c.clone());
        c.copy(calibrated);
    }

    _applyRealismSurfaces() {
        if (!this.scene) return;
        this.scene.traverse((object) => {
            if (!object.isMesh || this.isCharacterOrUi(object)) return;
            const materials = Array.isArray(object.material) ? object.material : [object.material];
            let replaced = false;
            const upgraded = materials.map((material) => {
                const matchTag = this._matchesClearcoatAllowlist(object, material);
                const nextMat = matchTag ? this._toRealismPhysicalMaterial(material, matchTag) : material;
                if (nextMat !== material) replaced = true;
                this._applyPhotometricCalibration(object, nextMat);
                return nextMat;
            });
            if (replaced) {
                if (!this.realismOriginalMaterials.has(object)) {
                    this.realismOriginalMaterials.set(object, object.material);
                }
                object.material = Array.isArray(object.material) ? upgraded : upgraded[0];
            }
        });
    }

    _restoreRealismSurfaces() {
        for (const [material, origColor] of this.realismCalibratedColors) {
            if (material?.color) {
                material.color.copy(origColor);
            }
        }
        this.realismCalibratedColors.clear();

        for (const [object, originalMaterial] of this.realismOriginalMaterials) {
            object.material = originalMaterial;
        }
        this.realismOriginalMaterials.clear();

        for (const material of this.realismPhysicalMaterials.values()) {
            material.dispose();
        }
        this.realismPhysicalMaterials.clear();

        for (const [material, saved] of this.realismMutatedPhysical) {
            material.clearcoat = saved.clearcoat;
            material.clearcoatRoughness = saved.clearcoatRoughness;
            material.envMapIntensity = saved.envMapIntensity;
            material.needsUpdate = true;
        }
        this.realismMutatedPhysical.clear();
    }

    _upgradeAnisotropy() {
        if (!this.scene) return;
        const renderer = this.renderer || (typeof globalThis !== 'undefined' ? (globalThis.window?.openWorld3D?.renderer || null) : null);
        const capAniso = typeof renderer?.capabilities?.getMaxAnisotropy === 'function'
            ? renderer.capabilities.getMaxAnisotropy()
            : 16;
        const targetAniso = Math.max(1, Math.min(16, capAniso || 16));

        this.scene.traverse((object) => {
            if (!object.isMesh || object.userData?.isWorldUi) return;
            const materials = Array.isArray(object.material) ? object.material : [object.material];
            for (const mat of materials) {
                if (!mat) continue;
                for (const slot of ANISOTROPY_TEXTURE_SLOTS) {
                    const tex = mat[slot];
                    if (!tex || !tex.isTexture) continue;
                    const current = tex.anisotropy ?? 1;
                    if (current < targetAniso) {
                        if (!this.originalAnisotropy.has(tex)) {
                            this.originalAnisotropy.set(tex, current);
                        }
                        tex.anisotropy = targetAniso;
                        tex.needsUpdate = true;
                    }
                }
            }
        });
    }

    _restoreAnisotropy() {
        for (const [tex, orig] of this.originalAnisotropy) {
            if (tex.anisotropy !== orig) {
                tex.anisotropy = orig;
                tex.needsUpdate = true;
            }
        }
        this.originalAnisotropy.clear();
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
        this.setRealismMode(false);
        this.setEnabled(false);
        this.bumpMap.dispose();
        this.originalMaterials.clear();
        this.enhancedMaterials.clear();
        const registry = getGlobalEnvRegistry();
        if (registry) {
            if (this.scene) registry.enhancersByScene.delete(this.scene);
            if (registry.activeEnhancer === this) registry.activeEnhancer = null;
        }
    }
}
