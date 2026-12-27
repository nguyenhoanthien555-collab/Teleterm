import * as THREE from 'three';

/**
 * CC0 Photographic PBR & HDRI Asset Manifest (sourced from Poly Haven public API).
 * Total on-disk budget under public/textures/ is compact (~9.1 MB <= 16 MB).
 */
export const PBR_MANIFEST = Object.freeze({
    license: 'CC0-1.0',
    source: 'Poly Haven (https://polyhaven.com)',
    pbr: Object.freeze({
        asphalt_wet: Object.freeze({
            assetId: 'asphalt_02',
            albedo: '/textures/pbr/asphalt_wet/diff.jpg',
            normal: '/textures/pbr/asphalt_wet/nor_gl.jpg',
            roughness: '/textures/pbr/asphalt_wet/rough.jpg',
            repeat: [1, 1],
            normalScale: 0.72,
            roughnessScale: 0.88
        }),
        granite_moss: Object.freeze({
            assetId: 'mossy_rock',
            albedo: '/textures/pbr/granite_moss/diff.jpg',
            normal: '/textures/pbr/granite_moss/nor_gl.jpg',
            roughness: '/textures/pbr/granite_moss/rough.jpg',
            repeat: [1, 1],
            normalScale: 0.82,
            roughnessScale: 0.94
        }),
        aged_cedar: Object.freeze({
            assetId: 'weathered_brown_planks',
            albedo: '/textures/pbr/aged_cedar/diff.jpg',
            normal: '/textures/pbr/aged_cedar/nor_gl.jpg',
            roughness: '/textures/pbr/aged_cedar/rough.jpg',
            repeat: [1, 1],
            normalScale: 0.74,
            roughnessScale: 0.90
        }),
        kawara_roof: Object.freeze({
            assetId: 'ceramic_roof_01',
            albedo: '/textures/pbr/kawara_roof/diff.jpg',
            normal: '/textures/pbr/kawara_roof/nor_gl.jpg',
            roughness: '/textures/pbr/kawara_roof/rough.jpg',
            repeat: [1, 1],
            normalScale: 0.88,
            roughnessScale: 0.86
        }),
        meadow_earth: Object.freeze({
            assetId: 'leafy_grass',
            albedo: '/textures/pbr/meadow_earth/diff.jpg',
            normal: '/textures/pbr/meadow_earth/nor_gl.jpg',
            roughness: '/textures/pbr/meadow_earth/rough.jpg',
            repeat: [1, 1],
            normalScale: 0.65,
            roughnessScale: 0.95
        }),
        gravel_path: Object.freeze({
            assetId: 'rocky_trail_02',
            albedo: '/textures/pbr/gravel_path/diff.jpg',
            normal: '/textures/pbr/gravel_path/nor_gl.jpg',
            roughness: '/textures/pbr/gravel_path/rough.jpg',
            repeat: [1, 1],
            normalScale: 0.78,
            roughnessScale: 0.94
        }),
        coastal_sand: Object.freeze({
            assetId: 'sand_01',
            albedo: '/textures/pbr/coastal_sand/diff.jpg',
            normal: '/textures/pbr/coastal_sand/nor_gl.jpg',
            roughness: '/textures/pbr/coastal_sand/rough.jpg',
            repeat: [1, 1],
            normalScale: 0.56,
            roughnessScale: 0.92
        }),
        basalt_cliff: Object.freeze({
            assetId: 'rock_face_03',
            albedo: '/textures/pbr/basalt_cliff/diff.jpg',
            normal: '/textures/pbr/basalt_cliff/nor_gl.jpg',
            roughness: '/textures/pbr/basalt_cliff/rough.jpg',
            repeat: [1, 1],
            normalScale: 0.95,
            roughnessScale: 0.94
        }),
        ancient_bark: Object.freeze({
            assetId: 'bark_brown_02',
            albedo: '/textures/pbr/ancient_bark/diff.jpg',
            normal: '/textures/pbr/ancient_bark/nor_gl.jpg',
            roughness: '/textures/pbr/ancient_bark/rough.jpg',
            repeat: [1, 1],
            normalScale: 1.05,
            roughnessScale: 0.96
        }),
        weathered_concrete: Object.freeze({
            assetId: 'concrete_floor_worn_001',
            albedo: '/textures/pbr/weathered_concrete/diff.jpg',
            normal: '/textures/pbr/weathered_concrete/nor_gl.jpg',
            roughness: '/textures/pbr/weathered_concrete/rough.jpg',
            repeat: [1, 1],
            normalScale: 0.68,
            roughnessScale: 0.90
        }),
        plaster_ceramic: Object.freeze({
            assetId: 'white_plaster_02',
            albedo: '/textures/pbr/plaster_ceramic/diff.jpg',
            normal: '/textures/pbr/plaster_ceramic/nor_gl.jpg',
            roughness: '/textures/pbr/plaster_ceramic/rough.jpg',
            repeat: [1, 1],
            normalScale: 0.54,
            roughnessScale: 0.88
        }),
        painted_enamel_metal: Object.freeze({
            assetId: 'metal_plate',
            albedo: '/textures/pbr/painted_enamel_metal/diff.jpg',
            normal: '/textures/pbr/painted_enamel_metal/nor_gl.jpg',
            roughness: '/textures/pbr/painted_enamel_metal/rough.jpg',
            repeat: [1, 1],
            normalScale: 0.45,
            roughnessScale: 0.72
        })
    }),
    hdri: Object.freeze({
        day_clear: Object.freeze({
            assetId: 'kloofendal_43d_clear_puresky',
            url: '/textures/hdri/day_clear.hdr',
            exposure: 1.0
        }),
        golden_sunset: Object.freeze({
            assetId: 'kloppenheim_06_puresky',
            url: '/textures/hdri/golden_sunset.hdr',
            exposure: 1.0
        }),
        night_sky: Object.freeze({
            assetId: 'qwantani_night_puresky',
            url: '/textures/hdri/night_sky.hdr',
            exposure: 1.0
        })
    })
});

const MOOD_TO_HDRI = Object.freeze({
    day_clear: 'day_clear',
    golden_sunset: 'golden_sunset',
    night_sky: 'night_sky',
    midday: 'day_clear',
    sky_shrine_sun: 'day_clear',
    sky_shrine_storm: 'day_clear',
    dawn: 'golden_sunset',
    kataware: 'golden_sunset',
    ever_after: 'golden_sunset',
    night: 'night_sky'
});

const PRIORITY_PBR_KEYS = Object.freeze([
    'meadow_earth',
    'basalt_cliff',
    'coastal_sand',
    'gravel_path',
    'asphalt_wet',
    'granite_moss',
    'aged_cedar',
    'kawara_roof',
    'ancient_bark',
    'weathered_concrete',
    'plaster_ceramic',
    'painted_enamel_metal'
]);

const HIGH_TIERS = new Set(['high', 'max', 'ultra', 'realism', 'ultra+']);

export function resolveHdriKeyForMood(moodKey = 'midday') {
    if (!moodKey || typeof moodKey !== 'string') return 'day_clear';
    return MOOD_TO_HDRI[moodKey.toLowerCase()] || 'day_clear';
}

function isBrowserImageRuntime() {
    return typeof window !== 'undefined'
        && typeof document !== 'undefined'
        && typeof Image !== 'undefined';
}

function makeFlatDataTexture(r, g, b, colorSpace) {
    const pixels = new Uint8Array([
        r, g, b, 255, r, g, b, 255,
        r, g, b, 255, r, g, b, 255
    ]);
    const tex = new THREE.DataTexture(pixels, 2, 2);
    tex.colorSpace = colorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    return tex;
}

function configureTexture(tex, colorSpace, anisotropy = 8) {
    tex.colorSpace = colorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = Math.max(1, Math.min(16, anisotropy || 8));
    tex.needsUpdate = true;
    return tex;
}

class PbrAssetLoader {
    constructor() {
        this.manifest = PBR_MANIFEST;
        this._pbrCache = new Map();
        this._pbrPromises = new Map();
        this._hdriByRenderer = new WeakMap();
        this._hdriPromisesByRenderer = new WeakMap();
        this._fallbackTextures = null;
        this._textureLoader = null;
        this._rgbeLoaderPromise = null;
        this._listeners = new Set();
        this._preloadPromise = null;
        this._activeTier = 'medium';
    }

    isBrowserRuntime() {
        return isBrowserImageRuntime();
    }

    _getFallbackTextures() {
        if (!this._fallbackTextures) {
            this._fallbackTextures = Object.freeze({
                albedo: makeFlatDataTexture(204, 204, 204, THREE.SRGBColorSpace),
                normal: makeFlatDataTexture(128, 128, 255, THREE.NoColorSpace),
                roughness: makeFlatDataTexture(216, 216, 216, THREE.NoColorSpace)
            });
        }
        return this._fallbackTextures;
    }

    _createFallbackSet(key) {
        const entry = this.manifest.pbr[key] || null;
        const fb = this._getFallbackTextures();
        return {
            key,
            assetId: entry?.assetId || null,
            ready: false,
            fallback: true,
            albedo: fb.albedo,
            normal: fb.normal,
            roughness: fb.roughness,
            normalScale: entry?.normalScale ?? 0.7,
            roughnessScale: entry?.roughnessScale ?? 0.9
        };
    }

    _getTextureLoader() {
        if (!this._textureLoader) {
            this._textureLoader = new THREE.TextureLoader();
        }
        return this._textureLoader;
    }

    async _getRgbeLoader() {
        if (!this._rgbeLoaderPromise) {
            this._rgbeLoaderPromise = import('three/addons/loaders/RGBELoader.js')
                .then(({ RGBELoader }) => {
                    const loader = new RGBELoader();
                    if (typeof loader.setDataType === 'function' && THREE.HalfFloatType) {
                        loader.setDataType(THREE.HalfFloatType);
                    }
                    return loader;
                })
                .catch(() => null);
        }
        return this._rgbeLoaderPromise;
    }

    subscribe(listener) {
        if (typeof listener !== 'function') return () => {};
        this._listeners.add(listener);
        return () => this._listeners.delete(listener);
    }

    _notify(key, set) {
        for (const listener of this._listeners) {
            try {
                listener(key, set);
            } catch {
                // Keep listener isolation so one material callback never blocks others.
            }
        }
    }

    getPbrSetSync(key) {
        return this._pbrCache.get(key) || null;
    }

    _loadSingleTexture(url, colorSpace, anisotropy) {
        const loader = this._getTextureLoader();
        return new Promise((resolve, reject) => {
            loader.load(
                url,
                (tex) => resolve(configureTexture(tex, colorSpace, anisotropy)),
                undefined,
                (err) => reject(err || new Error(`Failed to load texture: ${url}`))
            );
        });
    }

    async loadPbrSet(key, options = {}) {
        const entry = this.manifest.pbr[key];
        if (!entry) {
            return this._createFallbackSet(key);
        }

        const cached = this._pbrCache.get(key);
        if (cached && cached.ready) {
            return cached;
        }

        if (options.fallbackOnly || !this.isBrowserRuntime()) {
            const fbSet = this._createFallbackSet(key);
            if (!cached) this._pbrCache.set(key, fbSet);
            return fbSet;
        }

        if (this._pbrPromises.has(key)) {
            return this._pbrPromises.get(key);
        }

        const anisotropy = options.anisotropy || 8;
        const promise = Promise.all([
            this._loadSingleTexture(entry.albedo, THREE.SRGBColorSpace, anisotropy),
            this._loadSingleTexture(entry.normal, THREE.NoColorSpace, anisotropy),
            this._loadSingleTexture(entry.roughness, THREE.NoColorSpace, anisotropy)
        ]).then(([albedo, normal, roughness]) => {
            albedo.userData.pbrKey = key;
            albedo.userData.assetId = entry.assetId;
            normal.userData.pbrKey = key;
            roughness.userData.pbrKey = key;
            const set = {
                key,
                assetId: entry.assetId,
                ready: true,
                fallback: false,
                albedo,
                normal,
                roughness,
                normalScale: entry.normalScale,
                roughnessScale: entry.roughnessScale
            };
            this._pbrCache.set(key, set);
            this._pbrPromises.delete(key);
            this._notify(key, set);
            return set;
        }).catch(() => {
            this._pbrPromises.delete(key);
            const fbSet = this._createFallbackSet(key);
            if (!this._pbrCache.has(key)) {
                this._pbrCache.set(key, fbSet);
            }
            return fbSet;
        });

        this._pbrPromises.set(key, promise);
        return promise;
    }

    getHdriEnvSync(moodKey, renderer) {
        if (!renderer) return null;
        const hdriKey = resolveHdriKeyForMood(moodKey);
        return this._hdriByRenderer.get(renderer)?.get(hdriKey)?.texture || null;
    }

    async loadHdriEnv(moodKey = 'midday', renderer = null, options = {}) {
        const hdriKey = resolveHdriKeyForMood(moodKey);
        const spec = this.manifest.hdri[hdriKey];
        if (!spec || options.fallbackOnly || !this.isBrowserRuntime()) {
            return null;
        }

        const liveRenderer = renderer
            || (typeof globalThis !== 'undefined' ? (globalThis.window?.openWorld3D?.renderer || null) : null);
        const canPmrem = Boolean(
            liveRenderer
            && typeof liveRenderer.getContext === 'function'
            && typeof THREE.PMREMGenerator === 'function'
        );
        if (!canPmrem) {
            return null;
        }

        let rendererMap = this._hdriByRenderer.get(liveRenderer);
        if (!rendererMap) {
            rendererMap = new Map();
            this._hdriByRenderer.set(liveRenderer, rendererMap);
        }
        if (rendererMap.has(hdriKey)) {
            return rendererMap.get(hdriKey).texture;
        }

        let promiseMap = this._hdriPromisesByRenderer.get(liveRenderer);
        if (!promiseMap) {
            promiseMap = new Map();
            this._hdriPromisesByRenderer.set(liveRenderer, promiseMap);
        }
        if (promiseMap.has(hdriKey)) {
            return promiseMap.get(hdriKey);
        }

        const promise = (async () => {
            const rgbeLoader = await this._getRgbeLoader();
            if (!rgbeLoader) return null;

            const equirect = await new Promise((resolve, reject) => {
                rgbeLoader.load(
                    spec.url,
                    (tex) => resolve(tex),
                    undefined,
                    (err) => reject(err || new Error(`Failed to load HDRI: ${spec.url}`))
                );
            });

            equirect.mapping = THREE.EquirectangularReflectionMapping;
            const pmrem = new THREE.PMREMGenerator(liveRenderer);
            pmrem.compileEquirectangularShader();
            let rt;
            try {
                rt = pmrem.fromEquirectangular(equirect);
            } finally {
                equirect.dispose();
                pmrem.dispose();
            }

            rt.texture.userData = {
                ...(rt.texture.userData || {}),
                hdriKey,
                assetId: spec.assetId,
                isRealHdri: true
            };
            rendererMap.set(hdriKey, { rt, texture: rt.texture });
            return rt.texture;
        })().catch(() => null).finally(() => {
            promiseMap.delete(hdriKey);
        });

        promiseMap.set(hdriKey, promise);
        return promise;
    }

    async preloadRealismPbrAssets(options = {}) {
        const tier = String(options.tier || 'realism').toLowerCase();
        this._activeTier = tier;
        const shouldLoad = Boolean(options.force) || HIGH_TIERS.has(tier);

        if (!shouldLoad || !this.isBrowserRuntime()) {
            return {
                skipped: true,
                tier,
                loaded: [],
                hdris: []
            };
        }

        const keys = Array.isArray(options.keys) && options.keys.length
            ? options.keys
            : PRIORITY_PBR_KEYS;
        const concurrency = Math.max(1, Math.min(6, options.concurrency || 4));
        const renderer = options.renderer
            || (typeof globalThis !== 'undefined' ? (globalThis.window?.openWorld3D?.renderer || null) : null);
        const anisotropy = options.anisotropy || (tier === 'realism' || tier === 'ultra+' ? 16 : 8);

        const loaded = [];
        let cursor = 0;
        const runWorker = async () => {
            while (cursor < keys.length) {
                const key = keys[cursor++];
                const set = await this.loadPbrSet(key, { anisotropy });
                if (set?.ready) loaded.push(key);
            }
        };
        await Promise.all(Array.from({ length: Math.min(concurrency, keys.length) }, runWorker));

        const hdris = [];
        const wantHdri = options.loadHdri !== false && (tier === 'realism' || tier === 'max' || tier === 'ultra' || tier === 'ultra+');
        if (wantHdri && renderer) {
            const moods = Array.isArray(options.moods) && options.moods.length
                ? options.moods
                : ['day_clear', 'golden_sunset', 'night_sky'];
            for (const mood of moods) {
                const tex = await this.loadHdriEnv(mood, renderer);
                if (tex) hdris.push(resolveHdriKeyForMood(mood));
            }
        }

        return {
            skipped: false,
            tier,
            loaded,
            hdris
        };
    }

    dispose() {
        for (const set of this._pbrCache.values()) {
            if (!set.fallback) {
                set.albedo?.dispose?.();
                set.normal?.dispose?.();
                set.roughness?.dispose?.();
            }
        }
        this._pbrCache.clear();
        this._pbrPromises.clear();
        if (this._fallbackTextures) {
            this._fallbackTextures.albedo.dispose();
            this._fallbackTextures.normal.dispose();
            this._fallbackTextures.roughness.dispose();
            this._fallbackTextures = null;
        }
        this._listeners.clear();
    }
}

export const pbrAssetLoader = new PbrAssetLoader();

export function loadPbrSet(key, options) {
    return pbrAssetLoader.loadPbrSet(key, options);
}

export function loadHdriEnv(moodKey, renderer, options) {
    return pbrAssetLoader.loadHdriEnv(moodKey, renderer, options);
}

export function preloadRealismPbrAssets(options) {
    return pbrAssetLoader.preloadRealismPbrAssets(options);
}
