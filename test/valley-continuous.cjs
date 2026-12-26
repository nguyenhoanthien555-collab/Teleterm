'use strict';
/**
 * Continuous non-teleport E2E reachability & world-systems regression test.
 * Walks from real spawn using production locomotion, steering, sprint, jump &
 * collision (NO teleportPlayer, NO disabling colliders) to every registered
 * interaction anchor, plus Onsen soak, 5/5 Torii UI warps, and Kumorin in/out.
 *
 * Usage:
 *   TELETERM_QA_URL=http://127.0.0.1:4200 node test/valley-continuous.cjs
 * Optional:
 *   TELETERM_QA_SHOTS=scratch/playtest/continuous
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

// Reusable Valley navigable waypoint graph along real roads, stairs, bridges & clearings.
const NAV_NODES = {
    spawn: [2.8, 4.2],
    road_n1: [2.6, -3.0],
    road_n2: [2.56, 1.0],
    road_s1: [3.0, 9.0],
    wayside: [4.6, -6.0],
    hub_west: [8.5, -6.5],
    hub_approach: [11.2, -11.5],
    hub_torii: [11.6, -12.4],
    hub_stairs_foot: [13.0, -12.0],
    hub_deck_entry: [17.75, -12.0],
    hub_deck_mid: [21.5, -12.0],
    hub_desk_1: [17.75, -12.6],
    hub_desk_2: [19.88, -12.6],
    hub_desk_3: [22.01, -12.6],
    hub_desk_4: [24.14, -12.6],
    hub_deck_center: [21.5, -10.2],
    hub_kiosk: [17.8, -9.1],
    hub_terrace_e: [22.6, -7.45],
    hub_terrace: [21.2, -7.45],
    hub_cafe_n: [23.3, -10.8],
    hub_cafe_m: [23.3, -9.1],
    hub_cafe_s: [23.3, -7.4],
    hub_barista: [24.0, -9.6],
    cherry_bench: [13.1, -18.4],
    village_east: [6.0, -23.4],
    village_n_clear: [2.5, -23.4],
    village_south: [2.0, -17.5],
    village_court_w: [-0.9, -22.0],
    village_court_sw: [-0.9, -18.8],
    village_torii: [-3.5, -15.2],
    vending_front: [2.5, -21.5],
    bike_front: [2.6, -19.5],
    village_mid_w: [-8.0, -23.0],
    bamboo_e: [-17.0, -20.65],
    bamboo_mid: [-22.0, -20.5],
    bamboo_tea_s: [-22.0, -22.2],
    bamboo_tea_w: [-23.7, -24.8],
    bamboo_tea_e: [-20.3, -24.8],
    bamboo_w: [-26.5, -23.4],
    kumorin_gate: [-31.5, -21.5],
    onsen_s: [-26.0, -28.0],
    onsen_torii: [-31.0, -33.5],
    onsen_deck: [-36.0, -33.65],
    cedar_1: [-26.9, -34.0],
    cedar_2: [-26.2, -40.0],
    cedar_3: [-25.0, -47.0],
    maple_entry: [14.5, -21.5],
    maple_torii: [22.0, -23.5],
    maple_w: [26.0, -22.0],
    maple_turn: [29.0, -28.7],
    maple_bridge_w: [29.8, -31.5],
    maple_bridge_e: [36.45, -31.5],
    maple_bench_s: [38.5, -32.7],
    maple_picnic_s: [41.2, -34.3],
    maple_picnic_w: [39.9, -32.0],
    maple_picnic_e: [44.2, -32.0],
    maple_picnic_n: [42.0, -29.8],
    alpine_base: [31.5, -35.0],
    alpine_mid: [33.0, -44.0],
    alpine_overlook: [33.2, -46.8],
    alpine_torii: [25.8, -44.4],
    river_road_n: [3.2, 14.0],
    river_bench: [7.6, 18.7],
    campfire_w: [10.6, 18.2],
    campfire_n: [14.0, 15.0],
    campfire_e: [17.4, 18.2],
    campfire_s: [14.0, 20.6],
    bridge_n: [4.0, 20.81],
    bridge_mid: [4.0, 27.91],
    bridge_s: [4.0, 35.01],
    south_road_1: [5.5, 45.0],
    south_road_2: [7.5, 56.0],
    beach_split: [10.5, 65.0],
    beach_torii: [10.5, 68.0],
    beach_shore: [20.5, 55.2],
    pier_ramp: [10.5, 74.5],
    pier_end: [10.5, 98.0],
};

const NAV_EDGES = [
    ['spawn', 'road_n2'], ['road_n2', 'road_n1'], ['road_n1', 'wayside'], ['road_n1', 'village_south'],
    ['spawn', 'road_s1'], ['road_s1', 'river_road_n'],
    ['wayside', 'hub_west'], ['hub_west', 'hub_approach'], ['hub_approach', 'hub_torii'],
    ['hub_approach', 'hub_stairs_foot'], ['hub_stairs_foot', 'hub_deck_entry'],
    ['hub_deck_entry', 'hub_desk_1'], ['hub_desk_1', 'hub_desk_2'], ['hub_desk_2', 'hub_desk_3'], ['hub_desk_3', 'hub_desk_4'],
    ['hub_deck_entry', 'hub_deck_mid'], ['hub_deck_mid', 'hub_deck_center'],
    ['hub_deck_entry', 'hub_kiosk'], ['hub_kiosk', 'hub_deck_center'],
    ['hub_deck_center', 'hub_cafe_n'],
    ['hub_cafe_n', 'hub_cafe_m'], ['hub_cafe_m', 'hub_cafe_s'], ['hub_cafe_n', 'hub_barista'],
    ['hub_cafe_s', 'hub_terrace_e'], ['hub_terrace_e', 'hub_terrace'], ['hub_deck_mid', 'hub_cafe_n'],
    ['hub_torii', 'cherry_bench'], ['cherry_bench', 'maple_entry'], ['hub_west', 'cherry_bench'],
    ['village_south', 'village_court_sw'], ['village_south', 'bike_front'], ['bike_front', 'vending_front'],
    ['village_court_sw', 'village_court_w'], ['village_court_sw', 'village_torii'],
    ['village_court_w', 'village_mid_w'], ['village_court_w', 'vending_front'],
    ['village_east', 'village_n_clear'], ['village_n_clear', 'vending_front'], ['village_east', 'maple_entry'],
    ['maple_entry', 'maple_torii'], ['maple_torii', 'maple_w'], ['maple_w', 'maple_turn'],
    ['maple_turn', 'maple_bridge_w'], ['maple_bridge_w', 'maple_bridge_e'],
    ['maple_bridge_e', 'maple_bench_s'], ['maple_bench_s', 'maple_picnic_s'],
    ['maple_picnic_s', 'maple_picnic_w'], ['maple_picnic_s', 'maple_picnic_e'],
    ['maple_picnic_e', 'maple_picnic_n'], ['maple_picnic_w', 'maple_picnic_n'],
    ['maple_picnic_w', 'maple_bench_s'],
    ['maple_bridge_w', 'alpine_base'], ['alpine_base', 'alpine_mid'],
    ['alpine_mid', 'alpine_overlook'], ['alpine_mid', 'alpine_torii'],
    ['village_mid_w', 'bamboo_e'], ['bamboo_e', 'bamboo_mid'],
    ['bamboo_mid', 'bamboo_tea_s'], ['bamboo_tea_s', 'bamboo_tea_w'], ['bamboo_tea_s', 'bamboo_tea_e'],
    ['bamboo_mid', 'bamboo_w'], ['bamboo_w', 'kumorin_gate'],
    ['bamboo_w', 'onsen_s'], ['onsen_s', 'onsen_torii'], ['onsen_torii', 'onsen_deck'],
    ['onsen_torii', 'cedar_1'], ['cedar_1', 'cedar_2'], ['cedar_2', 'cedar_3'],
    ['river_road_n', 'bridge_n'], ['river_road_n', 'river_bench'],
    ['river_bench', 'campfire_w'], ['campfire_w', 'campfire_n'], ['campfire_n', 'campfire_e'],
    ['campfire_e', 'campfire_s'], ['campfire_s', 'campfire_w'],
    ['bridge_n', 'bridge_mid'], ['bridge_mid', 'bridge_s'],
    ['bridge_s', 'south_road_1'], ['south_road_1', 'south_road_2'],
    ['south_road_2', 'beach_split'], ['south_road_2', 'beach_shore'],
    ['beach_split', 'beach_torii'], ['beach_split', 'pier_ramp'], ['pier_ramp', 'pier_end'],
];

const ADJ = new Map();
for (const k of Object.keys(NAV_NODES)) ADJ.set(k, []);
for (const [a, b] of NAV_EDGES) {
    ADJ.get(a).push(b);
    ADJ.get(b).push(a);
}

function nearestNode(x, z) {
    let best = null;
    let bestDist = Infinity;
    for (const [id, [nx, nz]] of Object.entries(NAV_NODES)) {
        const d = Math.hypot(nx - x, nz - z);
        if (d < bestDist) {
            bestDist = d;
            best = id;
        }
    }
    return best;
}

function findGraphPath(fromId, toId) {
    if (fromId === toId) return [NAV_NODES[fromId]];
    // Weighted shortest path (Dijkstra) along actual road lengths
    const dist = new Map([[fromId, 0]]);
    const prev = new Map();
    const unvisited = new Set(Object.keys(NAV_NODES));
    while (unvisited.size) {
        let u = null;
        let uDist = Infinity;
        for (const id of unvisited) {
            const d = dist.get(id) ?? Infinity;
            if (d < uDist) { u = id; uDist = d; }
        }
        if (!u || uDist === Infinity || u === toId) break;
        unvisited.delete(u);
        const [ux, uz] = NAV_NODES[u];
        for (const v of ADJ.get(u)) {
            if (!unvisited.has(v)) continue;
            const [vx, vz] = NAV_NODES[v];
            const alt = uDist + Math.hypot(vx - ux, vz - uz);
            if (alt < (dist.get(v) ?? Infinity)) {
                dist.set(v, alt);
                prev.set(v, u);
            }
        }
    }
    const chain = [];
    for (let cur = toId; cur; cur = prev.get(cur)) chain.push(cur);
    if (chain.at(-1) !== fromId) return [NAV_NODES[toId]];
    return chain.reverse().map(id => NAV_NODES[id]);
}

async function walkWaypoints(page, points, { stopRadius = 0.55, maxStallSteps = 80, label = 'walk' } = {}) {
    return page.evaluate(({ points, stopRadius, maxStallSteps, label }) => {
        const w = window.openWorld3D;
        const player = w.player.position;
        const origTick = w.updatePlayerMovement;
        const dt = 1 / 30;
        const startPos = player.toArray();
        const t0 = performance.now();
        let idx = 0;
        let best = Infinity;
        let stalled = 0;
        let jumps = 0;
        let totalDist = 0;
        let lastX = player.x;
        let lastZ = player.z;
        let steps = 0;

        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => finish({ ok: false, reason: 'timeout', at: player.toArray(), target: points[idx], idx }), 30000);
            function finish(out) {
                clearTimeout(timer);
                w.updatePlayerMovement = origTick;
                w.clearPlayerInput();
                resolve({
                    label,
                    startPos,
                    endPos: player.toArray(),
                    distance: Math.round(totalDist * 100) / 100,
                    elapsedMs: Math.round(performance.now() - t0),
                    steps,
                    jumps,
                    ...out
                });
            }
            w.updatePlayerMovement = function () {
                try {
                    for (let s = 0; s < 5; s++) {
                        if (idx >= points.length) return finish({ ok: true });
                        const [gx, gz] = points[idx];
                        const isLast = idx === points.length - 1;
                        const dx = gx - player.x;
                        const dz = gz - player.z;
                        const d = Math.hypot(dx, dz);
                        if (d < (isLast ? stopRadius : 0.65)) {
                            idx++;
                            best = Infinity;
                            stalled = 0;
                            continue;
                        }
                        if (d < best - 0.03) {
                            best = d;
                            stalled = 0;
                        } else if (++stalled > maxStallSteps) {
                            return finish({ ok: false, reason: 'stuck', at: player.toArray(), target: [gx, gz], idx, rem: Math.round(d * 100) / 100 });
                        } else if (stalled === 35 && w.isGrounded) {
                            // Gentle single jump retry over curbs/steps without disabling collisions
                            w.requestJump();
                            jumps++;
                        }
                        const diff = Math.atan2(-dx, -dz) - w.cameraRotation.yaw;
                        const turn = Math.atan2(Math.sin(diff), Math.cos(diff));
                        w.targetCameraRotation.yaw = w.cameraRotation.yaw += Math.max(-0.28, Math.min(0.28, turn));
                        w.keys.forward = Math.abs(turn) < 0.72;
                        w.keys.sprint = d > 1.8;
                        origTick.call(w, dt);
                        w.updateCamera(dt);
                        totalDist += Math.hypot(player.x - lastX, player.z - lastZ);
                        lastX = player.x;
                        lastZ = player.z;
                        steps++;
                    }
                } catch (err) {
                    clearTimeout(timer);
                    w.updatePlayerMovement = origTick;
                    w.clearPlayerInput();
                    reject(err);
                }
            };
        });
    }, { points, stopRadius, maxStallSteps, label });
}

async function dismissAnyOverlay(page) {
    await page.evaluate(() => {
        for (const d of document.querySelectorAll('dialog[open]')) d.close();
        for (const id of ['modal-torii-warp', 'modal-campfire-cooking', 'modal-cyber-shop', 'modal-fish-dex', 'modal-photo-studio']) {
            const el = document.getElementById(id);
            if (el && !el.classList.contains('hidden')) {
                const closeBtn = el.querySelector('.modal-close-btn, .cooking-close-btn, [id*="close"], [id*="cancel"]');
                if (closeBtn) closeBtn.click();
                else el.classList.add('hidden');
            }
        }
        window.campfireCookingSystem?.close?.();
        window.cyberShopSystem?.close?.();
        window.spatialBoomboxManager?.closeControlPanel?.();
        window.zenGardenPomodoro?.close?.();
        window.diegeticKiosk?.close?.();
        window.noticeBoardModal?.close?.();
        document.getElementById('btn-close-dialogue')?.click?.();
        const w = window.openWorld3D;
        if (w?.isSitting) w.standUp();
        if (w?.isCycling) w.setCycling(false);
        w?.canvas?.focus?.({ preventScroll: true });
    });
    await page.keyboard.press('Escape').catch(() => {});
}

async function run() {
    if (shots) await mkdir(shots, { recursive: true });
    const browser = await launch();
    const pageErrors = [];
    try {
        const page = await browser.newPage();
        page.setDefaultTimeout(10000);
        page.on('pageerror', e => pageErrors.push(e.message));
        await page.setViewport({ width: 1280, height: 720 });

        const capture = async name => {
            if (shots) await page.screenshot({ path: path.join(shots, name + '.jpg'), type: 'jpeg', quality: 75 });
        };

        // 1. Clean Guest cold-start timing
        const tStart = Date.now();
        await page.goto(new URL('/launcher.html?login=1', origin).href);
        await page.type('#input-guest-username', 'ContinuousQA');
        await page.click('#btn-login-guest');
        await page.waitForFunction(
            () => Boolean(window.openWorld3D?.canControlPlayer?.() && window.multiplayerClient?.myUserId),
            { timeout: 90000 }
        );
        const coldStartMs = Date.now() - tStart;
        const spawnState = await page.evaluate(() => ({
            pos: window.openWorld3D.player.position.toArray(),
            userId: window.multiplayerClient.myUserId,
            worldId: window.multiplayerClient.worldId || 'valley'
        }));
        await capture('01-spawn');

        // 2. Discover all anchors dynamically (expecting all 42)
        const anchors = await page.evaluate(() => {
            const w = window.openWorld3D;
            return w.interactionManager.getAllAnchors().map(a => ({
                id: a.id,
                type: a.type,
                category: a.category || null,
                x: a.position.x,
                y: a.position.y,
                z: a.position.z,
                radius: a.interactionRadius || 2.0
            }));
        });

        // Sort anchors greedily by nearest-neighbor travel distance from current spawn
        const pending = [...anchors];
        const orderedAnchors = [];
        let curX = spawnState.pos[0];
        let curZ = spawnState.pos[2];
        while (pending.length) {
            let bestI = 0;
            let bestD = Infinity;
            for (let i = 0; i < pending.length; i++) {
                const d = Math.hypot(pending[i].x - curX, pending[i].z - curZ);
                if (d < bestD) { bestD = d; bestI = i; }
            }
            const next = pending.splice(bestI, 1)[0];
            orderedAnchors.push(next);
            curX = next.x;
            curZ = next.z;
        }

        const anchorResults = [];
        for (const anchor of orderedAnchors) {
            const pos = await page.evaluate(() => window.openWorld3D.player.position.toArray());
            const fromNode = nearestNode(pos[0], pos[2]);
            const toNode = nearestNode(anchor.x, anchor.z);
            const route = findGraphPath(fromNode, toNode);
            // Append final approach slightly inside interactionRadius without walking into solid furniture center
            const approachR = Math.min(0.95, Math.max(0.55, anchor.radius * 0.5));
            const lastWp = route.at(-1);
            const dx = lastWp[0] - anchor.x;
            const dz = lastWp[1] - anchor.z;
            const dLen = Math.hypot(dx, dz);
            const targetPt = dLen > approachR
                ? [anchor.x + (dx / dLen) * approachR, anchor.z + (dz / dLen) * approachR]
                : [anchor.x, anchor.z];
            route.push(targetPt);

            const walkRes = await walkWaypoints(page, route, {
                stopRadius: Math.max(0.5, anchor.radius * 0.7),
                label: anchor.id
            });

            // Capture interaction prompt & install temporary toast spy before pressing [E]
            const probe = await page.evaluate((anchorId) => {
                const w = window.openWorld3D;
                w.checkInteractions();
                const occ = w.interactionManager.isOccupied(anchorId);
                const occupants = w.interactionManager.getOccupants(anchorId);
                window.__qaToasts = [];
                if (!window.__qaOrigToast && typeof w.onToast === 'function') {
                    window.__qaOrigToast = w.onToast;
                    w.onToast = (msg, type) => {
                        window.__qaToasts.push({ msg: String(msg), type });
                        return window.__qaOrigToast(msg, type);
                    };
                }
                const targetKey = w.interactTargetKey;
                const promptVisible = Boolean(w.interactPromptEl?.getClientRects?.().length);
                const promptText = w.interactPromptEl?.textContent?.trim() || '';
                const beforeSit = w.isSitting;
                const beforeCycle = w.isCycling;
                return { occ, occupants, targetKey, promptVisible, promptText, beforeSit, beforeCycle };
            }, anchor.id);

            let status = 'PASS';
            let occupiedToastShown = false;
            if (!walkRes.ok) {
                status = 'STUCK';
            } else {
                await page.keyboard.press('KeyE');
                await wait(260);
                const post = await page.evaluate((anchorId) => {
                    const w = window.openWorld3D;
                    const overlay = Boolean(w.getGameplayOverlay?.() || document.querySelector('dialog[open]'));
                    const domToasts = Array.from(document.querySelectorAll('.toast, .world-toast, [role="status"], [role="alert"]'))
                        .map(el => el.textContent?.trim() || '').filter(Boolean);
                    const spyToasts = (window.__qaToasts || []).map(t => t.msg);
                    return {
                        isSitting: Boolean(w.isSitting),
                        currentSeat: w.currentSeatAnchor?.id || null,
                        isCycling: Boolean(w.isCycling),
                        overlay,
                        toasts: [...spyToasts, ...domToasts],
                        occupied: w.interactionManager.isOccupied(anchorId),
                        occupants: w.interactionManager.getOccupants(anchorId),
                    };
                }, anchor.id);

                if (anchor.id === 'hub_desk_chair_1' && post.occupied && !post.isSitting) {
                    // Occupied by Lumina — verify occupied hint/toast is shown gracefully
                    occupiedToastShown = post.toasts.some(t => /occup|đang có|đã có|ngồi|lumina/i.test(t)) ||
                        /occup|lumina|ngồi|talk/i.test(probe.promptText);
                    status = occupiedToastShown ? 'OCCUPIED_OK' : 'OCCUPIED_NO_TOAST';
                    await capture('hub-desk-chair-1-occupied');
                } else if (anchor.type === 'seat' && !post.isSitting && !probe.occ) {
                    status = 'INTERACT_FAIL';
                } else if (anchor.type === 'bicycle' && !post.isCycling) {
                    status = 'INTERACT_FAIL';
                } else if (!probe.promptVisible && !post.overlay && !post.isSitting && !post.isCycling) {
                    status = 'NO_PROMPT';
                }

                await dismissAnyOverlay(page);
                await wait(160);
            }

            const postExit = await page.evaluate(() => ({
                isSitting: Boolean(window.openWorld3D.isSitting),
                isCycling: Boolean(window.openWorld3D.isCycling),
                pos: window.openWorld3D.player.position.toArray()
            }));

            anchorResults.push({
                id: anchor.id,
                status,
                distance: walkRes.distance,
                elapsedMs: walkRes.elapsedMs,
                prompt: probe.promptText,
                occupied: probe.occ,
                occupiedToastShown,
                stuck: walkRes.ok ? null : { at: walkRes.at, target: walkRes.target, rem: walkRes.rem },
                postExitClean: !postExit.isSitting && !postExit.isCycling
            });
            if (!['PASS', 'OCCUPIED_OK'].includes(status)) {
                console.log(`[ANCHOR ${status}] ${anchor.id}`, JSON.stringify(anchorResults.at(-1)));
            }
        }

        // 3. Onsen soak IN & OUT
        const onsenPos = await page.evaluate(() => window.openWorld3D.player.position.toArray());
        const onsenRoute = findGraphPath(nearestNode(onsenPos[0], onsenPos[2]), 'onsen_deck');
        const onsenWalk = await walkWaypoints(page, onsenRoute, { stopRadius: 0.9, label: 'onsen_soak_approach' });
        if (!onsenWalk.ok) console.log('[ONSEN WALK FAIL]', JSON.stringify(onsenWalk));
        await page.evaluate(() => window.openWorld3D.checkInteractions());
        await page.keyboard.press('KeyE');
        await wait(300);
        const onsenIn = await page.evaluate(() => Boolean(window.openWorld3D.worldComposition?.bambooOnsen?.isPlayerSoaking));
        await capture('02-onsen-soak');
        await page.keyboard.press('KeyE');
        await wait(300);
        const onsenOut = await page.evaluate(() => !window.openWorld3D.worldComposition?.bambooOnsen?.isPlayerSoaking);
        const onsenResult = { in: onsenIn, out: onsenOut, walkOk: onsenWalk.ok };

        // 4. Torii Fast-Travel Warps (5/5) via REAL [E] + clicking UI destination cards
        const startToriiPos = await page.evaluate(() => window.openWorld3D.player.position.toArray());
        await walkWaypoints(page, findGraphPath(nearestNode(startToriiPos[0], startToriiPos[2]), 'onsen_torii'), {
            stopRadius: 1.5,
            label: 'torii_start'
        });

        const toriiWarps = [];
        const targets = ['village', 'alpine_summit', 'south_pier', 'zen_pond', 'hub'];
        let currentShrineId = 'arashiyama_onsen';
        for (const destId of targets) {
            // Walk gently into shrine interaction radius (< 3.2m) before pressing [E]
            const shrinePos = await page.evaluate((id) => {
                const s = window.openWorld3D.toriiWarp?.shrines?.find(sh => sh.destination.id === id);
                return s ? [s.destination.pos.x, s.destination.pos.z] : null;
            }, currentShrineId);
            if (shrinePos) {
                await walkWaypoints(page, [shrinePos], { stopRadius: 2.0, label: `torii_approach_${currentShrineId}` });
            }
            await page.evaluate(() => window.openWorld3D.checkInteractions());
            await page.keyboard.press('KeyE');
            await page.waitForSelector('#modal-torii-warp:not(.hidden)', { timeout: 6000 });
            const clicked = await page.evaluate((targetId) => {
                const dest = window.openWorld3D.toriiWarp?.shrines?.find(s => s.destination.id === targetId)?.destination;
                const cards = Array.from(document.querySelectorAll('#torii-destinations-list .torii-dest-card:not(:disabled)'));
                const match = cards.find(c => dest && (c.textContent.includes(dest.title) || c.textContent.includes(dest.vi)));
                if (match) { match.click(); return { ok: true, x: dest.pos.x + (dest.spawnOffset?.x ?? 0), z: dest.pos.z + (dest.spawnOffset?.z ?? 2.5) }; }
                return { ok: false };
            }, destId);
            assert.ok(clicked.ok, `Could not find Torii card for ${destId}`);
            await page.waitForFunction(
                (t) => Math.hypot(window.openWorld3D.player.position.x - t.x, window.openWorld3D.player.position.z - t.z) < 1.2,
                { timeout: 6000 },
                clicked
            );
            await wait(350);
            const landed = await page.evaluate(() => ({
                pos: window.openWorld3D.player.position.toArray(),
                grounded: Boolean(window.openWorld3D.isGrounded)
            }));
            toriiWarps.push({ destId, landed, diff: Math.round(Math.hypot(landed.pos[0] - clicked.x, landed.pos[2] - clicked.z) * 100) / 100 });
            currentShrineId = destId;
        }
        await capture('03-torii-hub');

        // 5. Kumorin Warp IN & OUT (equip fishing rod first to verify it is stowed!)
        const kStartPos = await page.evaluate(() => window.openWorld3D.player.position.toArray());
        const kWalk = await walkWaypoints(page, findGraphPath(nearestNode(kStartPos[0], kStartPos[2]), 'kumorin_gate'), {
            stopRadius: 1.8,
            label: 'kumorin_approach'
        });
        if (!kWalk.ok) console.log('[KUMORIN WALK FAIL]', JSON.stringify(kWalk));
        await page.evaluate(() => window.playerInventory?.equipSlot?.(0));
        await wait(150);
        await page.evaluate(() => window.openWorld3D.checkInteractions());
        await page.keyboard.press('KeyE');
        await page.waitForSelector('#kumorin-dialog[open] #kumorin-cross', { timeout: 6000 });
        await page.click('#kumorin-cross');
        await page.waitForFunction(() => window.openWorld3D.kumorin?.active === true, { timeout: 25000 });
        await wait(450);
        const kumorinIn = await page.evaluate(() => ({
            active: Boolean(window.openWorld3D.kumorin?.active),
            worldId: window.multiplayerClient?.worldId || null,
            rodStowed: !window.openWorld3D.rodTipObject || !window.openWorld3D.handheldItemMesh?.visible,
            pos: window.openWorld3D.player.position.toArray()
        }));
        await capture('04-kumorin-in');

        // Return from Kumorin via guide UI
        await page.click('#kumorin-guide');
        await page.waitForSelector('#kumorin-rescue', { timeout: 5000 });
        await page.click('#kumorin-rescue');
        await page.waitForSelector('#kumorin-cross', { timeout: 5000 });
        await page.click('#kumorin-cross');
        await page.waitForFunction(() => window.openWorld3D.kumorin?.active === false, { timeout: 15000 });
        await wait(400);
        const kumorinOut = await page.evaluate(() => ({
            active: Boolean(window.openWorld3D.kumorin?.active),
            worldId: window.multiplayerClient?.worldId || 'valley',
            pos: window.openWorld3D.player.position.toArray()
        }));

        const passedCount = anchorResults.filter(r => r.status === 'PASS').length;
        const occupiedOkCount = anchorResults.filter(r => r.status === 'OCCUPIED_OK').length;
        const failed = anchorResults.filter(r => !['PASS', 'OCCUPIED_OK'].includes(r.status));
        const summary = {
            coldStartMs,
            totalAnchors: anchors.length,
            passedCount,
            occupiedOkCount,
            failedCount: failed.length,
            failed,
            onsenResult,
            toriiWarps,
            kumorinIn,
            kumorinOut,
            pageErrors
        };
        console.log(JSON.stringify(summary, null, 2));

        assert.deepEqual(pageErrors, [], `Unexpected pageerror(s): ${pageErrors.join(' | ')}`);
        assert.equal(failed.length, 0, `Anchor failures: ${JSON.stringify(failed)}`);
        assert.ok(passedCount + occupiedOkCount >= anchors.length, 'Not all anchors passed');
        assert.ok(onsenResult.in && onsenResult.out, `Onsen soak failed: ${JSON.stringify(onsenResult)}`);
        assert.equal(toriiWarps.length, 5, 'Expected 5 Torii warps');
        assert.ok(kumorinIn.active && kumorinIn.rodStowed, `Kumorin entry/rod stow failed: ${JSON.stringify(kumorinIn)}`);
        assert.ok(!kumorinOut.active, `Kumorin return failed: ${JSON.stringify(kumorinOut)}`);
    } finally {
        await browser.close();
    }
}

run().catch(err => {
    console.error(err);
    process.exitCode = 1;
});
