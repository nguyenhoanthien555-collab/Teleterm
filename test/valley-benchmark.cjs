'use strict';

// Run against an isolated local game. Creates a guest and drives the real canvas.
const assert = require('node:assert/strict');
const { setTimeout: wait } = require('node:timers/promises');
const puppeteer = require('puppeteer-core');
const mobile = process.argv.includes('--mobile');
const preset = mobile ? 'low' : process.argv.includes('--high') ? 'high' : 'max';
const route = [
    ['hub', 12.55, -12, -Math.PI / 2],
    ['maple', 28, -22.2, -Math.PI / 4],
    ['coast', 10.5, 65, Math.PI]
];

async function run() {
    const port = Number(process.env.TELETERM_QA_PORT || 4200);
    assert.ok(Number.isInteger(port) && port > 0 && port < 65536);
    const browser = await puppeteer.launch({
        executablePath: process.env.TELETERM_QA_BROWSER || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
        args: ['--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=default']
    });
    try {
        const page = await browser.newPage();
        const errors = [];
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
        await page.click('#btn-login-guest');
        await page.waitForFunction(() => window.openWorld3D?.retargeter && window.multiplayerClient?.myUserId, { timeout: 90000 });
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
                    const [stats] = window.openWorld3D.performanceManager.stopBenchmark(false).summary;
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
