'use strict';
/**
 * Full-chain gameplay economy, persistence & action-interrupt E2E test.
 * Isolated loopback server, clean Guest.
 *
 * Chain A: Vending buy tea (120->85) -> walk to bamboo tea mat -> sit -> drink -> qty 1->0 -> stand.
 * Chain B: Rent bike -> ride across river bridge -> ring bell -> dismount (parked bike returns) -> walk.
 * Chain C: Equip rod -> cast -> cancel -> cast -> real bite -> catch -> catchLog>=1 -> campfire cook (5.8s)
 *          -> sell via Cyber Shop -> record coins & inventory -> full page.reload() -> verify persistence.
 * Chain D: VibeDance emote -> Space jump cancels immediately; KeyR auto-run -> KeyS stops cleanly.
 *
 * Usage:
 *   TELETERM_QA_URL=http://127.0.0.1:4200 node test/valley-economy-chain.cjs
 * Optional:
 *   TELETERM_QA_SHOTS=scratch/playtest/economy
 */
const assert = require('node:assert/strict');
const { mkdir } = require('node:fs/promises');
const path = require('node:path');
const { setTimeout: wait } = require('node:timers/promises');
const launch = require('./valley-browser.cjs');

const origin = new URL(process.env.TELETERM_QA_URL || 'http://127.0.0.1:4200');
assert.ok(
    ['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname),
    `TELETERM_QA_URL must be loopback, got ${origin.hostname}`
);
const shots = process.env.TELETERM_QA_SHOTS;

async function walkTo(page, points, stopRadius = 0.65) {
    return page.evaluate(({ points, stopRadius }) => {
        const w = window.openWorld3D;
        const p = w.player.position;
        const origTick = w.updatePlayerMovement;
        const dt = 1 / 30;
        let idx = 0;
        let best = Infinity;
        let stalled = 0;
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => {
                w.updatePlayerMovement = origTick;
                w.clearPlayerInput();
                resolve({ ok: false, reason: 'timeout', at: p.toArray(), target: points[idx] });
            }, 30000);
            w.updatePlayerMovement = function () {
                try {
                    for (let s = 0; s < 5; s++) {
                        if (idx >= points.length) {
                            clearTimeout(timer);
                            w.updatePlayerMovement = origTick;
                            w.clearPlayerInput();
                            return resolve({ ok: true, at: p.toArray() });
                        }
                        const [gx, gz] = points[idx];
                        const dx = gx - p.x;
                        const dz = gz - p.z;
                        const d = Math.hypot(dx, dz);
                        if (d < (idx === points.length - 1 ? stopRadius : 0.7)) {
                            idx++; best = Infinity; stalled = 0;
                            continue;
                        }
                        if (d < best - 0.03) { best = d; stalled = 0; }
                        else if (++stalled > 80) {
                            clearTimeout(timer);
                            w.updatePlayerMovement = origTick;
                            w.clearPlayerInput();
                            return resolve({ ok: false, reason: 'stuck', at: p.toArray(), target: [gx, gz] });
                        }
                        const diff = Math.atan2(-dx, -dz) - w.cameraRotation.yaw;
                        const turn = Math.atan2(Math.sin(diff), Math.cos(diff));
                        w.targetCameraRotation.yaw = w.cameraRotation.yaw += Math.max(-0.28, Math.min(0.28, turn));
                        w.keys.forward = Math.abs(turn) < 0.72;
                        w.keys.sprint = d > 1.8;
                        origTick.call(w, dt);
                        w.updateCamera(dt);
                    }
                } catch (err) {
                    clearTimeout(timer);
                    w.updatePlayerMovement = origTick;
                    w.clearPlayerInput();
                    reject(err);
                }
            };
        });
    }, { points, stopRadius });
}

function snapshotSlots(slots) {
    return (slots || []).map(s => (s ? { id: s.id, qty: s.quantity ?? s.qty ?? 1 } : null));
}

async function run() {
    if (shots) await mkdir(shots, { recursive: true });
    const browser = await launch();
    const pageErrors = [];
    try {
        const page = await browser.newPage();
        page.setDefaultTimeout(12000);
        page.on('pageerror', e => pageErrors.push(e.message));
        await page.setViewport({ width: 1280, height: 720 });
        const capture = async name => {
            if (shots) await page.screenshot({ path: path.join(shots, name + '.jpg'), type: 'jpeg', quality: 75 });
        };

        await page.goto(new URL('/launcher.html?login=1', origin).href);
        await page.type('#input-guest-username', 'EcoChainQA');
        await page.click('#btn-login-guest');
        await page.waitForFunction(
            () => Boolean(window.openWorld3D?.canControlPlayer?.() && window.multiplayerClient?.myUserId && window.playerInventory),
            { timeout: 90000 }
        );

        const userId = await page.evaluate(() => window.multiplayerClient.myUserId);
        const startCoins = await page.evaluate(() => window.playerInventory.getTeleCoins());
        assert.equal(startCoins, 120, `Expected fresh guest balance 120, got ${startCoins}`);

        // ---- CHAIN A: Buy tea (120->85) -> Bamboo tea mat -> sit -> drink -> qty 1->0 -> stand ----
        const walkVending = await walkTo(page, [[2.56, 1.0], [2.6, -3.0], [2.0, -17.5], [2.5, -21.5]], 0.75);
        assert.ok(walkVending.ok, `Walk to vending failed: ${JSON.stringify(walkVending)}`);
        await page.evaluate(() => window.openWorld3D.checkInteractions());
        await page.keyboard.press('KeyE');
        await page.waitForSelector('#valley-vending[open]');
        await page.click('[data-drink="item_onsen_herbal_tea"]');
        await page.click('#valley-vending .buy');
        await page.waitForSelector('#valley-vending', { hidden: true });
        await wait(250);
        const afterBuy = await page.evaluate(() => ({
            coins: window.playerInventory.getTeleCoins(),
            equipped: window.playerInventory.getEquippedItem()?.id,
            teaQty: (window.playerInventory.slots || [])
                .filter(s => s?.id === 'item_onsen_herbal_tea')
                .reduce((n, s) => n + (s.quantity ?? s.qty ?? 1), 0)
        }));
        assert.equal(afterBuy.coins, 85, `Expected 85 coins after buying tea, got ${afterBuy.coins}`);
        assert.equal(afterBuy.equipped, 'item_onsen_herbal_tea');
        assert.equal(afterBuy.teaQty, 1);

        const walkMat = await walkTo(page, [[-0.9, -22.0], [-8.0, -23.0], [-17.0, -20.65], [-22.0, -20.5], [-22.0, -22.2], [-23.1, -24.6]], 0.9);
        assert.ok(walkMat.ok, `Walk to bamboo tea mat failed: ${JSON.stringify(walkMat)}`);
        await page.evaluate(() => window.openWorld3D.checkInteractions());
        await page.keyboard.press('KeyE');
        await page.waitForFunction(() => window.openWorld3D.isSitting === true, { timeout: 6000 });
        await capture('chain-a-tea-mat-sit');

        // Drink tea while seated
        const startedDrink = await page.evaluate(() => window.openWorld3D.useEquippedItem?.() ?? window.openWorld3D.useEquippedDrink?.());
        assert.ok(startedDrink !== false, 'Failed to start drinking tea');
        await page.waitForFunction(() => {
            const qty = (window.playerInventory.slots || [])
                .filter(s => s?.id === 'item_onsen_herbal_tea')
                .reduce((n, s) => n + (s.quantity ?? s.qty ?? 1), 0);
            return qty === 0 && !window.openWorld3D.isDrinkingHolding;
        }, { timeout: 8000 });

        await page.keyboard.press('KeyE');
        await page.waitForFunction(() => window.openWorld3D.isSitting === false, { timeout: 5000 });
        const chainA = { afterBuy, teaRemaining: 0, stoodUp: true };

        // ---- CHAIN B: Rent bike -> cross river bridge -> bell -> dismount -> walk ----
        const walkBike = await walkTo(page, [[-22.0, -20.5], [-17.0, -20.65], [-8.0, -23.0], [-0.9, -22.0], [-0.9, -18.8], [3.1, -19.5]], 0.55);
        assert.ok(walkBike.ok, `Walk to bike failed: ${JSON.stringify(walkBike)}`);
        await page.evaluate(() => window.openWorld3D.checkInteractions());
        await page.keyboard.press('KeyE');
        await page.waitForFunction(() => window.openWorld3D.isCycling === true, { timeout: 6000 });

        const rideBridge = await walkTo(page, [[2.0, -17.5], [2.6, -3.0], [2.56, 1.0], [3.2, 14.0], [4.0, 20.81], [4.0, 27.91], [4.0, 35.01]], 1.0);
        assert.ok(rideBridge.ok, `Bike ride across bridge failed: ${JSON.stringify(rideBridge)}`);
        await capture('chain-b-bike-bridge');

        // Ring bell via Space while cycling
        await page.keyboard.press('Space');
        await wait(150);
        assert.equal(await page.evaluate(() => window.openWorld3D.isCycling), true, 'Space should ring bell, not dismount');

        // Dismount via [E]
        await page.evaluate(() => window.openWorld3D.checkInteractions());
        await page.keyboard.press('KeyE');
        await page.waitForFunction(() => window.openWorld3D.isCycling === false, { timeout: 5000 });
        const walkAfterDismount = await walkTo(page, [[4.0, 37.5]], 0.7);
        assert.ok(walkAfterDismount.ok, 'Failed to walk after dismounting bike');
        const chainB = { crossedBridge: true, dismounted: true, walkedAfter: true };

        // ---- CHAIN C: Fish -> cancel -> bite -> catch -> catchLog>=1 -> cook -> sell -> reload persist ----
        const walkPier = await walkTo(page, [[5.5, 45.0], [7.5, 56.0], [10.5, 65.0], [10.5, 74.5], [10.1, 99.2]], 0.9);
        assert.ok(walkPier.ok, `Walk to South Pier failed: ${JSON.stringify(walkPier)}`);
        await page.evaluate(() => {
            const w = window.openWorld3D;
            w.player.rotation.y = 0;
            w.cameraRotation.yaw = w.targetCameraRotation.yaw = Math.PI;
            window.playerInventory.equipSlot(0);
            window.catchAcks = [];
            const origWs = window.multiplayerClient.ws;
            origWs.addEventListener('message', ev => {
                if (typeof ev.data !== 'string') return;
                const pkt = JSON.parse(ev.data);
                if (pkt.type === 'fish_catch_ack') window.catchAcks.push(pkt);
            });
        });
        await wait(400);

        // Cast -> verify FLOATING -> cancel -> verify IDLE
        await page.evaluate(() => window.openWorld3D.useHeldItem());
        await page.waitForFunction(() => window.openWorld3D.zenFishing.state === 'FLOATING', { timeout: 6000 });
        await page.evaluate(() => window.openWorld3D.zenFishing.cancelFishing());
        await page.waitForFunction(() => window.openWorld3D.zenFishing.state === 'IDLE', { timeout: 3000 });

        // Cast again -> wait for real bite -> catch
        await page.evaluate(() => window.openWorld3D.useHeldItem());
        await page.waitForFunction(() => window.openWorld3D.zenFishing.state === 'BITE', { timeout: 25000 });
        await page.evaluate(() => window.openWorld3D.zenFishing.reelFish(true));
        await page.waitForFunction(() => window.catchAcks.length >= 1 && window.openWorld3D.zenFishing.state === 'IDLE', { timeout: 8000 });
        await wait(250);
        const catchInfo = await page.evaluate(() => ({
            acks: window.catchAcks.length,
            catchLogKeys: Object.keys(window.openWorld3D.zenFishing.catchLog || {}),
            rawFishCount: (window.playerInventory.slots || []).filter(s => s?.type === 'raw_fish').length
        }));
        assert.ok(catchInfo.rawFishCount >= 1, `Expected raw fish after catch, got ${JSON.stringify(catchInfo)}`);
        assert.ok(catchInfo.catchLogKeys.length >= 1, `Fish Dex catchLog should sync after server catch, got ${JSON.stringify(catchInfo)}`);
        await capture('chain-c-caught-fish');

        // Walk back to Campfire hearth & cook (5.8s perfect roast window: 4s-12s)
        const walkCampfire = await walkTo(page, [[10.5, 74.5], [10.5, 65.0], [7.5, 56.0], [5.5, 45.0], [4.0, 35.01], [4.0, 27.91], [4.0, 20.81], [10.6, 18.2], [14.0, 20.1]], 1.2);
        assert.ok(walkCampfire.ok, `Walk to campfire failed: ${JSON.stringify(walkCampfire)}`);
        await page.evaluate(() => window.openWorld3D.checkInteractions());
        await page.keyboard.press('KeyE');
        await page.waitForSelector('#modal-campfire-cooking:not(.hidden)', { timeout: 6000 });
        await page.waitForFunction(() => window.campfireCookingSystem?.isCooking === true, { timeout: 6000 });
        await wait(5800);
        await capture('chain-c-campfire-roast');
        await page.keyboard.press('Space');
        await page.waitForSelector('#cooking-result-card:not(.hidden)', { timeout: 6000 });
        const cookResult = await page.evaluate(() => ({
            heading: document.querySelector('#result-heading')?.textContent?.trim(),
            item: document.querySelector('#result-item-pill')?.textContent?.trim()
        }));
        await page.keyboard.press('Enter');
        await wait(250);

        // Sell via Cyber Shop
        await page.evaluate(() => {
            window.sellAcks = [];
            window.multiplayerClient.ws.addEventListener('message', ev => {
                if (typeof ev.data !== 'string') return;
                const pkt = JSON.parse(ev.data);
                if (pkt.type === 'trade_sell_ack') window.sellAcks.push(pkt);
            });
            window.cyberShopSystem.open();
            window.cyberShopSystem.switchTab('sell');
        });
        await page.waitForSelector('.btn-sell-single', { timeout: 6000 });
        const coinsBeforeSell = await page.evaluate(() => window.playerInventory.getTeleCoins());
        await page.click('.btn-sell-single');
        await page.waitForFunction(() => window.sellAcks.length >= 1, { timeout: 6000 });
        await wait(250);
        await page.evaluate(() => window.cyberShopSystem.close());

        const beforeReload = await page.evaluate(() => ({
            userId: window.multiplayerClient.myUserId,
            coins: window.playerInventory.getTeleCoins(),
            slots: (window.playerInventory.slots || []).map(s => (s ? { id: s.id, qty: s.quantity ?? s.qty ?? 1 } : null))
        }));
        assert.ok(beforeReload.coins > coinsBeforeSell, `Coins should increase after selling fish: ${coinsBeforeSell} -> ${beforeReload.coins}`);

        // Full page.reload() persistence verification
        await page.reload({ waitUntil: 'domcontentloaded' });
        await page.waitForFunction(
            () => Boolean(window.openWorld3D?.canControlPlayer?.() && window.multiplayerClient?.myUserId && Number.isInteger(window.playerInventory?.inventoryRevision)),
            { timeout: 90000 }
        );
        await wait(400);
        const afterReload = await page.evaluate(() => ({
            userId: window.multiplayerClient.myUserId,
            coins: window.playerInventory.getTeleCoins(),
            slots: (window.playerInventory.slots || []).map(s => (s ? { id: s.id, qty: s.quantity ?? s.qty ?? 1 } : null))
        }));
        assert.equal(afterReload.userId, userId, 'userId should persist across reload');
        assert.equal(afterReload.coins, beforeReload.coins, 'coins should persist across reload');
        assert.deepEqual(afterReload.slots, beforeReload.slots, 'inventory slots should persist across reload');

        // ---- CHAIN D: Emote + Space jump cancel, Auto-Run KeyR + KeyS stop ----
        const startedEmote = await page.evaluate(() => window.openWorld3D.playPlayerEmote('VibeDance'));
        assert.ok(startedEmote, 'VibeDance emote should start');
        const yBeforeJump = await page.evaluate(() => window.openWorld3D.player.position.y);
        await page.keyboard.press('Space');
        await wait(200);
        const jumpState = await page.evaluate(() => ({
            emote: window.openWorld3D.playerEmote,
            y: window.openWorld3D.player.position.y,
            grounded: window.openWorld3D.isGrounded
        }));
        assert.equal(jumpState.emote, null, 'Space should cancel VibeDance immediately');
        assert.ok(!jumpState.grounded || jumpState.y > yBeforeJump + 0.03, 'Player should jump on Space');

        const posBeforeAutoRun = await page.evaluate(() => window.openWorld3D.player.position.toArray());
        await page.keyboard.press('KeyR');
        await wait(450);
        const autoRunActive = await page.evaluate(() => ({
            autoRun: window.openWorld3D.keys.autoRun,
            pos: window.openWorld3D.player.position.toArray()
        }));
        assert.equal(autoRunActive.autoRun, true, 'KeyR should start auto-run');
        assert.ok(
            Math.hypot(autoRunActive.pos[0] - posBeforeAutoRun[0], autoRunActive.pos[2] - posBeforeAutoRun[2]) > 0.25,
            'Auto-run should move player'
        );
        await page.keyboard.press('KeyS');
        await wait(150);
        assert.equal(await page.evaluate(() => window.openWorld3D.keys.autoRun), false, 'KeyS should stop auto-run');

        console.log(JSON.stringify({
            userId,
            chainA,
            chainB,
            chainC: { catchInfo, cookResult, coinsBeforeSell, coinsAfterSell: beforeReload.coins, reloadedOk: true },
            chainD: { emoteCancelled: true, autoRunStopped: true },
            pageErrors
        }, null, 2));

        assert.deepEqual(pageErrors, [], `Unexpected pageerror(s): ${pageErrors.join(' | ')}`);
    } finally {
        await browser.close();
    }
}

run().catch(err => {
    console.error(err);
    process.exitCode = 1;
});
