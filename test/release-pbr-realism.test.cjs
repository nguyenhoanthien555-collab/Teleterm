'use strict';

const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const PUBLIC_ROOT = path.resolve(__dirname, '../public');
const MAX_TOTAL_TEXTURE_BYTES = 16 * 1024 * 1024; // 16 MB hard budget

function resolvePublicAsset(urlPath) {
    const clean = String(urlPath || '').replace(/^\/+/, '');
    return path.join(PUBLIC_ROOT, clean);
}

function readHeaderBytes(filePath, count = 16) {
    const fd = fs.openSync(filePath, 'r');
    try {
        const buf = Buffer.alloc(count);
        const bytesRead = fs.readSync(fd, buf, 0, count, 0);
        return buf.subarray(0, bytesRead);
    } finally {
        fs.closeSync(fd);
    }
}

function createMockWebGLRenderer(THREE, { isWebGL2 = true, maxSamples = 4, halfFloat = true } = {}) {
    return {
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.25,
        outputColorSpace: THREE.SRGBColorSpace,
        capabilities: { isWebGL2, maxSamples },
        extensions: {
            has(name) {
                if (name === 'EXT_color_buffer_float' || name === 'EXT_color_buffer_half_float') return halfFloat;
                if (name === 'WEBGL_depth_texture') return true;
                return false;
            }
        },
        getSize(target) {
            target.set(1280, 720);
            return target;
        },
        getDrawingBufferSize(target) {
            target.set(1280, 720);
            return target;
        },
        getPixelRatio() {
            return 1.5;
        },
        setRenderTarget() {},
        getRenderTarget() { return null; },
        clear() {},
        render() {}
    };
}

describe('Item 59b: PBR_MANIFEST disk assets, headers & 16 MB budget', () => {
    test('has 12 PBR surfaces + 3 HDRIs, all files exist with valid JPEG/RADIANCE headers and <= 16 MB total', async () => {
        const { PBR_MANIFEST } = await import('../public/js/world/pbr-asset-loader.js');

        const pbrKeys = Object.keys(PBR_MANIFEST.pbr);
        const hdriKeys = Object.keys(PBR_MANIFEST.hdri);
        assert.equal(pbrKeys.length, 12, `Expected 12 PBR surfaces, got ${pbrKeys.length}`);
        assert.equal(hdriKeys.length, 3, `Expected 3 HDRIs, got ${hdriKeys.length}`);

        let totalBytes = 0;

        for (const key of pbrKeys) {
            const entry = PBR_MANIFEST.pbr[key];
            for (const mapName of ['albedo', 'normal', 'roughness']) {
                const url = entry[mapName];
                assert.ok(url.startsWith('/textures/'), `${key}.${mapName} must live inside /textures/`);
                const filePath = resolvePublicAsset(url);
                assert.ok(fs.existsSync(filePath), `Missing PBR map on disk: ${filePath}`);
                const stat = fs.statSync(filePath);
                assert.ok(stat.size > 128, `PBR map unexpectedly tiny: ${filePath}`);
                totalBytes += stat.size;

                const hdr = readHeaderBytes(filePath, 4);
                assert.equal(hdr[0], 0xFF, `Invalid JPEG SOI byte 0 for ${url}`);
                assert.equal(hdr[1], 0xD8, `Invalid JPEG SOI byte 1 for ${url}`);
                assert.equal(hdr[2], 0xFF, `Invalid JPEG marker byte 2 for ${url}`);
            }
        }

        for (const key of hdriKeys) {
            const entry = PBR_MANIFEST.hdri[key];
            assert.ok(entry.url.startsWith('/textures/'), `HDRI ${key} must live inside /textures/`);
            const filePath = resolvePublicAsset(entry.url);
            assert.ok(fs.existsSync(filePath), `Missing HDRI on disk: ${filePath}`);
            const stat = fs.statSync(filePath);
            assert.ok(stat.size > 1024, `HDRI unexpectedly tiny: ${filePath}`);
            totalBytes += stat.size;

            const magic = readHeaderBytes(filePath, 11).toString('ascii');
            assert.ok(
                magic.startsWith('#?RADIANCE') || magic.startsWith('#?RGBE'),
                `Invalid RADIANCE HDR header for ${entry.url}: ${JSON.stringify(magic)}`
            );
        }

        assert.ok(
            totalBytes <= MAX_TOTAL_TEXTURE_BYTES,
            `Total PBR + HDRI budget exceeded: ${(totalBytes / (1024 * 1024)).toFixed(2)} MB > 16 MB`
        );
    });

    test('pbr-asset-loader.js Node-safe fallbacks never throw in Node', async () => {
        const {
            loadPbrSet,
            loadHdriEnv,
            preloadRealismPbrAssets,
            resolveHdriKeyForMood
        } = await import('../public/js/world/pbr-asset-loader.js');

        const pbrSet = await loadPbrSet('asphalt_wet');
        assert.ok(pbrSet && pbrSet.fallback === true);
        assert.ok(pbrSet.albedo && pbrSet.albedo.isDataTexture);
        assert.ok(pbrSet.normal && pbrSet.normal.isDataTexture);
        assert.ok(pbrSet.roughness && pbrSet.roughness.isDataTexture);

        const unknownSet = await loadPbrSet('nonexistent_surface');
        assert.ok(unknownSet && unknownSet.fallback === true);

        const hdri = await loadHdriEnv('kataware', null);
        assert.equal(hdri, null);
        assert.equal(resolveHdriKeyForMood('kataware'), 'golden_sunset');
        assert.equal(resolveHdriKeyForMood('night'), 'night_sky');
        assert.equal(resolveHdriKeyForMood('midday'), 'day_clear');

        const pre = await preloadRealismPbrAssets({ tier: 'realism' });
        assert.equal(pre.skipped, true);
        assert.deepEqual(pre.loaded, []);
        assert.deepEqual(pre.hdris, []);
    });
});

describe('Item 59b: StreamingGrassSystem geometry, draw call & exclusion integrity', () => {
    test('builds finite 3-blade tuft (9 tris, 1 InstancedMesh draw call) and respects exclusions', async () => {
        const THREE = await import('three');
        const { StreamingGrassSystem } = await import('../public/js/world/streaming-grass-system.js');
        const scene = new THREE.Scene();
        const terrain = {
            getTerrainHeight: (x, z) => (z > 65 ? -0.8 : 0.25 + Math.sin(x * 0.05) * 0.1),
            getTerrainNormal: () => new THREE.Vector3(0, 1, 0)
        };

        const grass = new StreamingGrassSystem(scene, terrain);
        const mesh = grass.build();

        assert.ok(mesh && mesh.isInstancedMesh, 'Grass must render as a single InstancedMesh');
        assert.equal(scene.children.filter(c => c.isInstancedMesh).length, 1, 'Must add exactly 1 InstancedMesh draw call');
        assert.equal(mesh.castShadow, false);
        assert.equal(mesh.receiveShadow, true);

        // Verify 3-blade tuft geometry: finite positions/normals/aTip, 9 triangles (27 indices)
        const geo = grass.geometry;
        const pos = geo.getAttribute('position');
        const nor = geo.getAttribute('normal');
        const tip = geo.getAttribute('aTip');
        const index = geo.getIndex();

        assert.ok(pos.count >= 15 && pos.count <= 18, `Expected 3-blade tuft vertex count (15-18), got ${pos.count}`);
        assert.equal(index.count / 3, 9, '3-blade tuft must have exactly 9 triangles');
        assert.equal(nor.count, pos.count);
        assert.equal(tip.count, pos.count);

        for (let i = 0; i < pos.array.length; i++) {
            assert.ok(Number.isFinite(pos.array[i]), 'Grass position contains non-finite value');
        }
        for (let i = 0; i < nor.array.length; i++) {
            assert.ok(Number.isFinite(nor.array[i]), 'Grass normal contains non-finite value');
        }
        for (let i = 0; i < tip.array.length; i++) {
            assert.ok(tip.array[i] >= 0 && tip.array[i] <= 1, 'aTip must stay within [0, 1]');
        }

        // Exclusion checks: hub deck, beach ocean, rice paddies, Zen pond, river channel
        assert.equal(grass.isGrassAllowed(22, -11), false, 'Hub deck must exclude grass');
        assert.equal(grass.isGrassAllowed(10, 70), false, 'Beach/ocean must exclude grass');
        assert.equal(grass.isGrassAllowed(-16, 5), false, 'Rice paddies must exclude grass');
        assert.equal(grass.isGrassAllowed(38, -26), false, 'Zen koi pond must exclude grass');
        assert.equal(grass.isGrassAllowed(NaN, 0), false, 'NaN coordinates must be rejected');
        assert.equal(grass.isGrassAllowed(2, 6), true, 'Open valley meadow must allow grass');

        // Streaming update tracks player position cleanly
        grass.update(0.016, new THREE.Vector3(2, 0.25, 6), 1.2, 5.0);
        assert.equal(grass.shaderUniforms.uPlayerPos.value.x, 2);
        assert.equal(grass.shaderUniforms.uPlayerPos.value.z, 6);
        assert.ok(grass._activeCount > 0, 'Expected active meadow grass tufts after streaming');

        grass.dispose();
    });
});

describe('Item 59b: Interior Parallax 3D room shader', () => {
    test('supports all 5 architectural styles, valid GLSL shaders & uniforms, and is Node-safe', async () => {
        const THREE = await import('three');
        const {
            INTERIOR_PARALLAX_STYLES,
            createInteriorParallaxMaterial,
            applyInteriorParallaxWindows
        } = await import('../public/js/world/interior-parallax.js');

        const expectedStyles = ['aburaya', 'cafe', 'coastal', 'machiya', 'train'];
        assert.deepEqual(Object.keys(INTERIOR_PARALLAX_STYLES).sort(), expectedStyles);

        for (const style of expectedStyles) {
            const mat = createInteriorParallaxMaterial(style);
            assert.ok(mat.isShaderMaterial);
            assert.equal(mat.userData.isInteriorParallax, true);
            assert.equal(mat.userData.interiorParallaxStyle, style);

            assert.ok(mat.vertexShader.includes('void main()'));
            assert.ok(mat.fragmentShader.includes('void main()'));
            assert.ok(mat.fragmentShader.includes('uRoomDepth'));
            assert.ok(mat.fragmentShader.includes('uNightGlow'));

            for (const uName of [
                'uStyleIndex', 'uRoomDepth', 'uRoomTiling', 'uFrameWidth', 'uMullions',
                'uWallColor', 'uFloorColor', 'uCeilingColor', 'uLampColor', 'uAccentColor',
                'uFrameColor', 'uGlassTint', 'uSkyColor', 'uLampIntensity', 'uShojiParallax',
                'uNightGlow', 'uTime'
            ]) {
                assert.ok(Object.hasOwn(mat.uniforms, uName), `Missing uniform ${uName} on ${style}`);
            }
            mat.dispose();
        }

        // applyInteriorParallaxWindows upgrades only matching window meshes
        const building = new THREE.Group();
        const winMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ name: 'shoji_window' }));
        winMesh.name = 'machiya_window_01';
        const wallMesh = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.MeshStandardMaterial({ name: 'cedar_wall' }));
        wallMesh.name = 'cedar_wall';
        building.add(winMesh, wallMesh);

        const res = applyInteriorParallaxWindows(building, 'machiya', { cache: false });
        assert.equal(res.count, 1);
        assert.equal(winMesh.material.userData.isInteriorParallax, true);
        assert.equal(wallMesh.material.userData?.isInteriorParallax, undefined);
        res.material.dispose();
    });
});

describe('Item 59b: PlanarReflectionLite presets, 256x256 RT & 70m gate', () => {
    test('supports itomori & aburaya presets, 256x256 resolution, 70m distance gate & Node-safe no-op', async () => {
        const THREE = await import('three');
        const {
            PLANAR_WATER_PRESETS,
            PlanarReflectionLite
        } = await import('../public/js/world/planar-reflection-lite.js');

        assert.ok(PLANAR_WATER_PRESETS.itomori, 'itomori preset must exist');
        assert.ok(PLANAR_WATER_PRESETS.aburaya, 'aburaya preset must exist');

        for (const presetName of ['itomori', 'aburaya']) {
            const preset = PLANAR_WATER_PRESETS[presetName];
            assert.equal(preset.size, 256);
            assert.equal(preset.maxDistance, 70);
            assert.equal(preset.updateInterval, 2);

            const planar = new PlanarReflectionLite({ preset: presetName });
            assert.equal(planar.size, 256);
            assert.equal(planar.maxDistance, 70);
            assert.equal(planar.renderTarget.width, 256);
            assert.equal(planar.renderTarget.height, 256);

            const cam = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 500);
            // Inside 70m & above water -> active
            cam.position.set(preset.center[0] + 10, preset.waterHeight + 3.0, preset.center[2] + 10);
            cam.updateMatrixWorld();
            assert.equal(planar.isWithinRange(cam), true);

            // Below water -> gated off
            cam.position.set(preset.center[0], preset.waterHeight - 0.5, preset.center[2]);
            cam.updateMatrixWorld();
            assert.equal(planar.isWithinRange(cam), false);

            // Beyond 70m -> gated off
            cam.position.set(preset.center[0] + 95, preset.waterHeight + 10, preset.center[2]);
            cam.updateMatrixWorld();
            assert.equal(planar.isWithinRange(cam), false);

            // Node-safe attach & update with null renderer
            const waterMat = new THREE.ShaderMaterial({ uniforms: {} });
            planar.attachToMaterial(waterMat, 0.7);
            assert.equal(waterMat.uniforms.uPlanarReflectionMap.value, planar.getTexture());
            assert.equal(planar.update(null, new THREE.Scene(), cam), false);

            planar.detachMaterial(waterMat);
            assert.equal(waterMat.uniforms.uPlanarReflectionStrength.value, 0);
            planar.dispose();
            waterMat.dispose();
        }
    });
});

describe('Item 59b: CinematicPostProcessing setScene, WebGL2 MSAA & AgX preset', () => {
    test('propagates setScene to renderPass & gtaoPass, enables 4x MSAA on WebGL2 and configures Realism AgX preset', async () => {
        const THREE = await import('three');
        const {
            CinematicPostProcessing,
            QUALITY_PRESETS
        } = await import('../public/js/world/cinematic-post-processing.js');

        const renderer = createMockWebGLRenderer(THREE, { isWebGL2: true, maxSamples: 4, halfFloat: true });
        const sceneA = new THREE.Scene();
        const sceneB = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 500);

        const pp = new CinematicPostProcessing(renderer, sceneA, camera);
        assert.equal(pp.msaaSamples, 4, 'WebGL2 renderer with maxSamples=4 should enable 4x hardware MSAA');
        assert.ok(pp.renderPass, 'renderPass must be initialized');
        assert.ok(pp.gtaoPass, 'gtaoPass must be initialized on WebGL2');

        // setScene propagation
        pp.setScene(sceneB);
        assert.equal(pp.scene, sceneB);
        assert.equal(pp.renderPass.scene, sceneB);
        assert.equal(pp.gtaoPass.scene, sceneB);

        // Realism preset integrity: AgX @ 1.04, bloom 1.14 / 0.14, GTAO + Volumetrics + RealismOptical (AgX-Punchy) ON, SMAA skipped
        pp.setQualityPreset(QUALITY_PRESETS.REALISM);
        assert.equal(pp.isRealismMode(), true);
        assert.equal(renderer.toneMapping, THREE.AgXToneMapping ?? THREE.ACESFilmicToneMapping);
        assert.equal(renderer.toneMappingExposure, 1.04);
        assert.equal(pp.bloomPass.threshold, 1.14);
        assert.equal(pp.bloomPass.strength, 0.14);
        assert.equal(pp.gtaoPass.enabled, true);
        assert.equal(pp.volumetricPass.enabled, true);
        assert.equal(pp.realismPass.enabled, true);
        assert.ok(pp.realismPass.uniforms.uSaturation.value > 1.0, 'AgX-Punchy uSaturation must exceed 1.0');
        assert.ok(pp.realismPass.uniforms.uVibrance.value > 0.0, 'AgX-Punchy uVibrance must be positive');
        assert.equal(pp.gradePass.enabled, false);
        assert.equal(pp.aaPass, null, 'Hardware MSAA must skip redundant software SMAA/FXAA pass');

        // Switching back to Max restores ACESFilmicToneMapping & saved exposure
        pp.setQualityPreset('max');
        assert.equal(pp.isRealismMode(), false);
        assert.equal(renderer.toneMapping, THREE.ACESFilmicToneMapping);
        assert.equal(renderer.toneMappingExposure, 1.25);
        assert.equal(pp.gtaoPass.enabled, false);
        assert.equal(pp.realismPass.enabled, false);

        pp.dispose();
    });
});

describe('Item 59b: GraphicsSettingsManager pc.realism defaults & setExtreme4k', () => {
    test('pc.realism defaults to dpr 1.5 / 2048 shadows / realism shader / extreme4k false and setExtreme4k toggles 2.0 DPR', async t => {
        const {
            GraphicsSettingsManager,
            GRAPHICS_PRESETS
        } = await import('../public/js/ui/graphics-settings-manager.js');

        const realism = GRAPHICS_PRESETS.pc.realism;
        assert.equal(realism.dpr, 1.5);
        assert.equal(realism.shadowQuality, '2048');
        assert.equal(realism.shaderMode, 'realism');
        assert.equal(realism.extreme4k, false);

        const savedWindow = global.window;
        t.after(() => { global.window = savedWindow; });
        const applied = [];
        global.window = {
            openWorld3D: { applyGraphicsSettings: s => applied.push({ ...s }) },
            dispatchEvent() {}
        };

        const mgr = Object.assign(Object.create(GraphicsSettingsManager.prototype), {
            isMobileDevice: false,
            settings: { ...GRAPHICS_PRESETS.pc.high, platform: 'pc', preset: 'high', displayMode: 'window' },
            saveSettings() {},
            renderUIState() {},
            onToast() {},
            onApply: s => applied.push({ ...s })
        });

        mgr.applyPreset('realism');
        assert.equal(mgr.settings.dpr, 1.5);
        assert.equal(mgr.settings.shadowQuality, '2048');
        assert.equal(mgr.settings.shaderMode, 'realism');
        assert.equal(mgr.settings.extreme4k, false);

        mgr.setExtreme4k(true);
        assert.equal(mgr.settings.extreme4k, true);
        assert.equal(mgr.settings.dpr, 2.0);
        assert.equal(applied[applied.length - 1].dpr, 2.0);

        mgr.setExtreme4k(false);
        assert.equal(mgr.settings.extreme4k, false);
        assert.equal(mgr.settings.dpr, 1.5);
        assert.equal(applied[applied.length - 1].dpr, 1.5);
    });
});
