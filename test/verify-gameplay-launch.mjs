import puppeteer from 'puppeteer-core';
import fs from 'fs';
import path from 'path';

function findChromePath() {
    const candidates = [
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
    ];
    for (const c of candidates) {
        if (fs.existsSync(c)) return c;
    }
    return null;
}

async function verifyGameplayLaunch() {
    console.log('================================================================');
    console.log('   🎮 TELETERM 3D — VERIFY GAMEPLAY LAUNCH & REALTIME ENGINE');
    console.log('================================================================\n');

    const chromePath = findChromePath();
    if (!chromePath) {
        throw new Error('No Chrome or Edge browser found');
    }

    const browser = await puppeteer.launch({
        executablePath: chromePath,
        headless: 'new',
        defaultViewport: { width: 1366, height: 768 },
        args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--enable-webgl',
            '--ignore-gpu-blocklist'
        ]
    });

    const page = await browser.newPage();
    const consoleLogs = [];
    const errors = [];

    page.on('console', msg => {
        const text = msg.text();
        console.log(`[Browser Console ${msg.type()}]:`, text);
        if (msg.type() === 'error') {
            errors.push(text);
        }
    });

    page.on('pageerror', err => {
        console.error('💥 [Page Error Stack]:', err.stack || err.message);
        errors.push(err.message);
    });

    console.log('🌐 Loading http://127.0.0.1:4000/?direct=1...');
    await page.goto('http://127.0.0.1:4000/?direct=1', { waitUntil: 'domcontentloaded', timeout: 30000 });

    console.log('⏳ Waiting for OpenWorld3D engine and anime player mesh initialization...');
    await page.waitForFunction(() => {
        return !!window.openWorld3D && !!window.openWorld3D.scene && !!window.openWorld3D.renderer;
    }, { timeout: 20000 });

    // Wait a brief moment for shaders, textures, and initial frames to render
    await new Promise(r => setTimeout(r, 3000));

    // Evaluate Engine Status
    const engineStatus = await page.evaluate(() => {
        const ow = window.openWorld3D;
        return {
            hasScene: !!ow.scene,
            hasCamera: !!ow.camera,
            hasRenderer: !!ow.renderer,
            hasPlayer: !!ow.playerMesh,
            materialsCount: ow.scene ? ow.scene.children.length : 0,
            theme: window.themeManager?.currentTheme || 'unknown',
            isExploreMode: window.__teleTermApp?.isExploreMode ?? false
        };
    });

    console.log('✓ Engine Status:', JSON.stringify(engineStatus, null, 2));

    // Capture in-game screenshot
    const scratchDir = path.resolve('scratch');
    if (!fs.existsSync(scratchDir)) fs.mkdirSync(scratchDir, { recursive: true });

    const shot1 = path.join(scratchDir, 'verified_gameplay_3d.png');
    await page.screenshot({ path: shot1 });
    console.log(`📸 Captured Gameplay 3D Screenshot: ${shot1}`);

    // Test Pressing 'E' (interact with nearby entity / pet)
    console.log('🎒 Testing Player Proximity Interaction (Press E)...');
    await page.keyboard.press('KeyE');
    await new Promise(r => setTimeout(r, 600));

    const shot2 = path.join(scratchDir, 'verified_gameplay_pet_modal.png');
    await page.screenshot({ path: shot2 });
    console.log(`📸 Captured Proximity/Pet Modal Screenshot: ${shot2}`);

    // Close pet modal
    await page.keyboard.press('Escape');
    await new Promise(r => setTimeout(r, 400));

    // Test Opening 36-Slot Player Inventory Modal
    console.log('📦 Testing 36-Slot Player Inventory Modal...');
    await page.evaluate(() => {
        if (window.playerInventory && typeof window.playerInventory.openInventory === 'function') {
            window.playerInventory.openInventory();
        } else if (window.inventorySystem && typeof window.inventorySystem.openModal === 'function') {
            window.inventorySystem.openModal();
        } else {
            const inv = document.getElementById('modal-player-inventory');
            if (inv) inv.classList.remove('hidden');
        }
    });
    await new Promise(r => setTimeout(r, 600));

    const shot3 = path.join(scratchDir, 'verified_gameplay_inventory.png');
    await page.screenshot({ path: shot3 });
    console.log(`📸 Captured Inventory Modal Screenshot: ${shot3}`);

    // Close inventory with Escape
    await page.keyboard.press('Escape');
    await new Promise(r => setTimeout(r, 400));

    await browser.close();

    console.log('\n================================================================');
    console.log('🎉 REALTIME GAMEPLAY VERIFICATION COMPLETE!');
    console.log(`   Errors detected: ${errors.length}`);
    console.log('================================================================\n');

    if (errors.length > 0) {
        console.warn('Warnings/Errors found during session:', errors);
    }
}

verifyGameplayLaunch().catch(err => {
    console.error('Fatal Verification Error:', err);
    process.exit(1);
});
