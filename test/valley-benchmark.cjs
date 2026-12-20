'use strict';

// Run against an isolated local game. Creates a guest and drives the real canvas.
const assert = require('node:assert/strict');
const { setTimeout: wait } = require('node:timers/promises');
const launchValleyBrowser = require('./valley-browser.cjs');
const endurance = process.argv.includes('--warps');
const cold = process.argv.includes('--cold');
const mobile = process.argv.includes('--mobile');
const preset = mobile ? 'low' : process.argv.includes('--high') ? 'high' : 'max';
const route = [
    ['hub', 12.55, -12, -Math.PI / 2],
    ['maple', 28, -22.2, -Math.PI / 4],
    ['forest', -25, -48, 0],
    ['coast', 10.5, 65, Math.PI]
];

async function checkWarps(page) {
    const initial = await page.evaluate(() => {
        const w = window.openWorld3D;
        return { ids: [...w.interactionManager.anchors.keys()].sort(), count: w.worldComposition.toriiWarp.shrines.length };
    });
    assert.equal(initial.count, 6);
    assert.ok(initial.ids.length >= 35);
    const samples = [];
    for (let i = 0; i < 20; i++) {
        const expected = await page.evaluate(i => {
            const warp = window.openWorld3D.worldComposition.toriiWarp;
            const d = warp.shrines[i % warp.shrines.length].destination;
            warp.executeWarp(d);
            return { x: d.pos.x + (d.spawnOffset?.x ?? 0), z: d.pos.z + (d.spawnOffset?.z ?? 2.5), region: d.region };
        }, i);
        await page.waitForFunction(() => !window.openWorld3D.worldComposition.toriiWarp.isWarping, { timeout: 5000 });
        const state = await page.evaluate(() => {
            const w = window.openWorld3D, { x, y, z } = w.player.position;
            const clear = w.collisionSystem.resolveCollision(x,z,x,z);
            return { x, z, y, clear: Math.hypot(clear.x-x,clear.z-z), region: w.worldComposition.regions.getRegionAt(x,z).id,
                ids: [...w.interactionManager.anchors.keys()].sort(), ...w.renderer.info.memory };
        });
        assert.equal(state.region, expected.region);
        assert.ok(Number.isFinite(state.y) && Math.hypot(state.x-expected.x,state.z-expected.z) < .1 && state.clear < .1);
        assert.deepEqual(state.ids, initial.ids);
        samples.push({ geometries: state.geometries, textures: state.textures });
    }
    console.log(JSON.stringify({ warps: samples.length, anchors: initial.ids.length, samples }));
    for (const key of ['geometries','textures']) {
        const late = samples.slice(8).map(s => s[key]);
        assert.ok(Math.max(...late) <= Math.min(...late) * 1.1, key + ' drift');
    }
}

async function run() {
    const port = Number(process.env.TELETERM_QA_PORT || 4200);
    assert.ok(Number.isInteger(port) && port > 0 && port < 65536);
    const browser = await launchValleyBrowser();
    try {
        const page = await browser.newPage();
        const errors = [];
        if (cold) {
            await page.evaluateOnNewDocument(() => {
                window.bootTasks = [];
                new PerformanceObserver(list => {
                    window.bootTasks.push(...list.getEntries().map(e => Math.round(e.duration)));
                }).observe({ type: 'longtask', buffered: true });
            });
        }
        page.on('pageerror', error => errors.push(error.message));
        page.on('console', msg => {
            if (/context lost|GL_INVALID|shader error|validation failed/i.test(msg.text())) errors.push(msg.text());
        });
        await page.setViewport(mobile
            ? { width: 430, height: 884, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
            : { width: 1440, height: 900 });
        await page.goto(`http://127.0.0.1:${port}/launcher.html?login=1`);
        // The WebGL context reads anti-aliasing at creation, before the settings UI opens.
        const platform = mobile ? 'mobile' : 'pc';
        const expected = await page.evaluate(async ({ platform, preset }) => {
            const { GRAPHICS_PRESETS } = await import('/js/ui/graphics-settings-manager.js?v=2');
            const config = { ...GRAPHICS_PRESETS[platform][preset], preset };
            localStorage.setItem('teleterm_graphics_settings', JSON.stringify(config));
            return config;
        }, { platform, preset });
        await page.type('#input-guest-username', 'Trail' + Date.now().toString().slice(-6));
        const login = Date.now();
        await page.click('#btn-login-guest');
        await page.waitForFunction(() => window.openWorld3D?.retargeter && window.multiplayerClient?.myUserId, { timeout: 90000 });
        if (cold) {
            const pos = await page.evaluate(() => {
                const w = window.openWorld3D;
                w.canvas.focus();
                return w.player.position.toArray();
            });
            await page.keyboard.down('w');
            await page.waitForFunction(([x,,z]) => {
                const p = window.openWorld3D.player.position;
                return Math.hypot(p.x-x,p.z-z) > .03;
            }, { timeout: 10000 }, pos);
            await page.keyboard.up('w');
            const controlMs = Date.now() - login;
            console.log(JSON.stringify({ controlMs, ...await page.evaluate(() => ({
                tasks: window.bootTasks, resources: performance.getEntriesByType('resource').length,
                bytes: performance.getEntriesByType('resource').reduce((n,r) => n+r.transferSize,0),
                rig: performance.getEntriesByType('resource').filter(r=>r.name.includes('.glb')).map(r=>[r.startTime,r.responseEnd]),
                heap: performance.memory?.usedJSHeapSize
            })) }));
            if (!endurance) return assert.deepEqual(errors, []);
        }
        await page.waitForFunction(() => window.graphicsManager);
        const applied = await page.evaluate(({ platform, preset }) => {
            const w = window.openWorld3D;
            window.graphicsManager.setPlatform(platform);
            window.graphicsManager.applyPreset(preset);
            w.dayNightCycle.lockTime(14);
            w.worldComposition.timeOfDay.lockTime(14);
            const light = (w.worldComposition.weatherSystem || w.worldComposition.weather).sunLight;
            return {
                platform: w.graphicsSettings.platform, preset: w.graphicsSettings.preset,
                fpsCap: w.fpsCap, dpr: w.graphicsSettings.dpr,
                shadowQuality: w.renderer.shadowMap.enabled ? String(light.shadow.mapSize.width) : 'off',
                shaderMode: w.graphicsSettings.shaderMode, modelSmoothing: w.graphicsSettings.modelSmoothing,
                antiAliasing: w.graphicsSettings.antiAliasing
            };
        }, { platform, preset });
        for (const [key, value] of Object.entries(applied)) assert.equal(value, expected[key], key);
        console.log(JSON.stringify({ applied }));
        await wait(5000);
        if (process.argv.includes('--kiosk')) {
            await require('./valley-kiosk.cjs')(page);
            return assert.deepEqual(errors, []);
        }
        if (process.argv.includes('--crowd')) {
            await require('./valley-crowd.cjs')(page);
            return assert.deepEqual(errors, []);
        }
        if (process.argv.includes('--soles')) {
            await require('./valley-soles.cjs')(page);
            return assert.deepEqual(errors, []);
        }
        if (process.argv.includes('--routes')) {
            await require('./valley-routes.cjs')(page);
            return assert.deepEqual(errors, []);
        }
        if (endurance) {
            await checkWarps(page);
            return assert.deepEqual(errors, []);
        }
        for (let pass = 1; pass <= 3; pass++) {
            for (const [name, x, z, yaw] of route) {
                await page.evaluate(({ x, z, yaw }) => {
                    const w = window.openWorld3D;
                    w.cameraRotation.yaw = w.targetCameraRotation.yaw = yaw;
                    w.teleportPlayer(x, z);
                    w.canvas.focus();
                }, { x, z, yaw });
                await wait(1200);
                await page.evaluate(label => {
                    const pm = window.openWorld3D.performanceManager;
                    pm.startBenchmark({ label, durationMs: 10000 });
                    pm.markBenchmarkSegment(label);
                }, name);
                await page.keyboard.down('w');
                await wait(2300);
                await page.keyboard.up('w');
                const result = await page.evaluate(() => {
                    const { summary: [stats], frames } = window.openWorld3D.performanceManager.stopBenchmark(false);
                    const times = frames.map(f => f.frameTimeMs).sort((a,b) => a-b);
                    const mid = Math.floor(times.length / 2);
                    stats.medianFrameMs = (times[mid] + times[Math.floor((times.length-1) / 2)]) / 2;
                    const prompt = document.querySelector('#world-interact-prompt').getBoundingClientRect();
                    const jump = document.querySelector('#btn-mobile-jump').getBoundingClientRect();
                    const overlap = prompt.width && jump.width && prompt.bottom > jump.top &&
                        prompt.top < jump.bottom && prompt.right > jump.left && prompt.left < jump.right;
                    return { stats, overlap: Boolean(overlap), effectiveDpr: window.openWorld3D.renderer.getPixelRatio() };
                });
                console.log(JSON.stringify({ preset, pass, effectiveDpr: result.effectiveDpr, ...result.stats }));
                assert.ok(result.stats.samples > 5 && Number.isFinite(result.stats.p95FrameTimeMs));
                if (mobile) assert.equal(result.overlap, false, name + ' prompt covers jump');
                if (pass === 3 && process.env.TELETERM_QA_SHOTS) {
                    const path = require('node:path').join(process.env.TELETERM_QA_SHOTS, `valley-${preset}-${name}.png`);
                    await page.screenshot({ path });
                }
            }
        }
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
    }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
