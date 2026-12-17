import { ALPINE_CRAGS, ALPINE_OVERLOOK, CAMPFIRE, CEDAR_WOODS, SUMMIT, MAPLE_BRIDGE, ONSEN_POOL, PIER,
    RICE_BRIDGE, RICE_PADDIES, RIVER_BRIDGE, RIVER_HALF_WIDTH, TEA_PAVILION,
    VILLAGE_BOARD, ZEN_POND, mapleStreamX, riverCenterZ } from '../world/landmark-layout.js';
import { CHERRY_GROVE_BENCH, HUB_DECK } from '../world/hub-layout.js';

// Pin the walkable side of each landmark.
export const destinations = [
    ['Kumorin gate', 'Cổng Kumorin', -31.5, -21.5],
    ['Sakura Hub', 'Sakura Hub', HUB_DECK.stairs.minX, HUB_DECK.stairs.minZ + 1.2],
    ['Village plaza', 'Quảng trường', VILLAGE_BOARD.x, VILLAGE_BOARD.z + 1.5],
    ['Tea house', 'Trà đình', TEA_PAVILION.x, TEA_PAVILION.z + 3.65],
    ['Hot spring', 'Suối nước nóng', ONSEN_POOL.x, ONSEN_POOL.exitZ],
    ['Cedar woods', 'Rừng tuyết tùng', CEDAR_WOODS.x, CEDAR_WOODS.z],
    ['Summit', 'Đỉnh núi', SUMMIT.x, SUMMIT.z],
    ['Cherry grove', 'Vườn anh đào', CHERRY_GROVE_BENCH.x, CHERRY_GROVE_BENCH.z],
    ['Koi garden', 'Vườn cá Koi', MAPLE_BRIDGE.x + 2, MAPLE_BRIDGE.z],
    ['Lookout', 'Đài quan sát', ALPINE_OVERLOOK.gravelPad.x, ALPINE_OVERLOOK.gravelPad.z],
    ['Rice terraces', 'Ruộng bậc thang', RICE_PADDIES[3].x, RICE_BRIDGE.z],
    ['Campfire', 'Lửa trại', CAMPFIRE.x, CAMPFIRE.z - 1],
    ['River bridge', 'Cầu gỗ', RIVER_BRIDGE.x, RIVER_BRIDGE.z],
    ['Coast', 'Bãi biển', PIER.x, PIER.start - 5],
    ['Fishing pier', 'Bến câu cá', PIER.x, PIER.start + PIER.length - 4]
];
const lang = () => window.TeleTermI18n?.getLanguage?.() === 'vi' ? 1 : 0;
function el(tag, text = '') {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
}

// Keep the map labels clear of the player. Navigation still targets the original anchors.
export function atlasPins(player) {
    const pins = [];
    for (const [, , x, z] of destinations) {
        let pin;
        for (let radius = 0; radius <= 48 && !pin; radius += 2) {
            for (let i = 0; i < 24; i++) {
                const a = i * Math.PI / 12;
                const px = x + radius * Math.cos(a), pz = z + radius * Math.sin(a);
                if (Math.abs(px) > 68 || Math.abs(pz - 15) > 93 || Math.hypot(px - player.x, pz - player.z) < 10) continue;
                if (pins.every(p => Math.hypot(p.x - px, p.z - pz) >= 13)) {
                    pin = { x: px, z: pz };
                    break;
                }
            }
        }
        pins.push(pin || { x, z });
    }
    return pins;
}

function drawAtlas(canvas, world, player, target) {
    const ctx = canvas.getContext('2d');
    ctx.setTransform(4, 0, 0, 4, 300, 340);
    function box(x, z, w, d, color) {
        ctx.fillStyle = color;
        ctx.fillRect(x - w / 2, z - d / 2, w, d);
    }
    function oval(x, z, w, h, color) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.ellipse(x, z, w, h, 0, 0, Math.PI * 2);
        ctx.fill();
    }
    function stroke(points, color, width) {
        ctx.beginPath();
        for (const p of points) ctx.lineTo(p.x, p.z);
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.stroke();
    }
    ctx.lineCap = 'round';
    box(0, 15, 150, 200, '#cdd5ab');
    box(0, 69, 150, 42, '#edd7a6');
    box(0, 103, 150, 42, '#63a9ab');
    for (let z = 82; z < 116; z += 4) {
        stroke(Array.from({length: 151}, (_, i) => ({ x: i - 75, z: z + Math.sin(i * .32 + z) * .46 })),
            z === 82 ? '#fff7dc' : '#daede453', z === 82 ? 1.2 : .4);
    }
    for (const [x, z, color] of [[-27, -39, '#77a584'], [28, -16, '#e6b0a5'], [48, -35, '#db9a65']]) {
        for (let i = 4; i > 0; i--) oval(x, z, 7 * i, 8 * i, color + '72');
    }
    for (const c of ALPINE_CRAGS) {
        oval(c.x, c.z, c.sx, c.sz, '#657d72');
        oval(c.x, c.z - c.sz * .16, c.sx * .71, c.sz * .72, '#91a294');
        oval(c.x, c.z - c.sz * .32, c.sx * .38, c.sz * .38, '#e3e6cf');
    }
    for (const { position, type } of world.trees.trees) {
        oval(position.x, position.z, 2.1, 1.9, type === 'sakura' ? '#d88484' : '#447665');
    }
    for (const p of RICE_PADDIES) box(p.x, p.z, p.w - 0.7, p.d - 0.7, '#6d9959');
    stroke(Array.from({ length: 151 }, (_, i) => ({ x: i - 75, z: riverCenterZ(i - 75) })), '#559fae', RIVER_HALF_WIDTH * 2);
    stroke(Array.from({ length: 37 }, (_, i) => ({ x: mapleStreamX(i - 50), z: i - 50 })), '#559fae', 2);
    for (const p of [ZEN_POND, ONSEN_POOL]) oval(p.x, p.z, p.radiusX, p.radiusZ, '#388999');
    for (const curve of [world.path.pathCurve, ...world.path.branchCurves]) {
        const points = curve.getSpacedPoints(90);
        stroke(points, '#a98c63', 2.4);
        stroke(points, '#fff1c8', 1.65);
    }
    box(HUB_DECK.x, HUB_DECK.z, HUB_DECK.width, HUB_DECK.depth, '#946447');
    box(PIER.x, PIER.start + PIER.length / 2, PIER.width, PIER.length, '#875b40');
    box(RIVER_BRIDGE.x, RIVER_BRIDGE.z, RIVER_BRIDGE.width, RIVER_BRIDGE.span, '#875b40');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 6px sans-serif';
    ctx.fillStyle = '#23493d';
    ctx.fillText('↑ N', 60, -72);
    const pins = atlasPins(player);
    pins.forEach((pin, i) => {
        const [, , x, z] = destinations[i];
        stroke([{ x, z }, pin], '#fff5dc', 1.7);
        stroke([{ x, z }, pin], '#50352c', .68);
        oval(x, z, 1, 1, '#50352c');
    });
    pins.forEach(({ x, z }, i) => {
        oval(x, z + .65, 5.8, 5.8, '#38200955');
        oval(x, z, 5.8, 5.8, '#ffefcf');
        oval(x, z, 5, 5, destinations[i] === target ? '#a43e2f' : '#263f39');
        ctx.fillStyle = '#fff7df';
        ctx.fillText(String(i + 1), x, z + 0.36);
    });
    oval(player.x, player.z, 3.4, 3.4, '#fff');
    oval(player.x, player.z, 2.4, 2.4, '#e04b2b');
    return pins;
}

export class TrailGuide {
    constructor(game) {
        this.game = game;
        this.dialog = el('dialog');
        this.dialog.id = 'trail-atlas';
        this.dialog.setAttribute('aria-labelledby', 'trail-title');
        this.dialog.addEventListener('close', () => {
            clearInterval(this.refreshTimer);
            if (this.whisper) {
                window.mmoChat?.setWhisperTarget(...this.whisper);
                this.whisper = null;
            } else game.canvas.focus();
        });
        this.chip = el('button');
        this.chip.id = 'trail-bearing';
        this.chip.hidden = true;
        this.arrow = el('span', '↑');
        this.label = el('span');
        this.label.className = 'trail-name';
        this.distance = el('span');
        this.distance.className = 'trail-distance';
        this.chip.append(this.arrow, this.label, this.distance, el('span', '×'));
        this.chip.onclick = () => this.stop();
        document.body.append(this.dialog, this.chip);
        game.scene.children.filter(o => o.name === 'TrailSign').forEach((sign, i) => {
            game.interactionManager.registerAnchor({
                id: 'trail-sign-' + i, type: 'trail_sign', position: sign.position,
                interactionRadius: 1.85, action: () => this.open()
            });
        });
    }

    open() {
        if (this.game.kumorin?.active) return this.game.kumorin.guide();
        if (this.dialog.open || !this.game.player) return;
        this.game.clearPlayerInput();
        const vi = lang();
        const player = this.game.player.position;
        const header = el('header');
        const title = el('strong', vi ? 'Bản đồ thung lũng' : 'Valley guide');
        title.id = 'trail-title';
        const close = el('button', '×');
        close.setAttribute('aria-label', vi ? 'Đóng' : 'Close');
        close.onclick = () => this.dialog.close();
        const toggle = el('button');
        toggle.className = 'trail-toggle';
        header.append(title, toggle, close);
        const canvas = el('canvas');
        canvas.width = 600;
        canvas.height = 800;
        const pins = drawAtlas(canvas, this.game.worldComposition, player, this.target);
        const list = el('div');
        canvas.onclick = event => {
            // Account for object-fit letterboxing in both orientations.
            const bounds = canvas.getBoundingClientRect();
            const scale = Math.min(bounds.width / 150, bounds.height / 200);
            const x = (event.clientX - bounds.left - bounds.width / 2) / scale;
            const z = (event.clientY - bounds.top - bounds.height / 2) / scale + 15;
            let best = Math.max(6, 14 / scale), selected;
            pins.forEach((pin, i) => {
                const d = Math.hypot(pin.x - x, pin.z - z);
                if (d < best) { selected = i; best = d; }
            });
            if (selected !== undefined) places.querySelectorAll('button')[selected].click();
        };
        list.className = 'trail-list';
        const places = el('section');
        places.append(el('p', vi ? 'Chọn nơi muốn đến' : 'Pick a destination'));
        destinations.forEach((place, i) => {
            const distance = Math.hypot(place[2] - player.x, place[3] - player.z);
            const row = el('button');
            row.append(el('b', String(i + 1)), el('span', place[vi]), el('small', Math.round(distance) + ' m'));
            row.setAttribute('aria-pressed', String(place === this.target));
            row.onclick = () => {
                if (this.target === place) this.stop();
                else this.target = place;
                this.dialog.close();
            };
            places.append(row);
        });
        const people = el('section');
        people.className = 'trail-people';
        people.hidden = true;
        const status = el('p');
        const empty = el('p', vi ? 'Hiện chưa có người chơi khác.' : 'No other players online yet.');
        people.append(status, empty);
        list.append(places, people);
        const rows = new Map();
        const refresh = () => {
            const net = window.multiplayerClient;
            const connected = net?.isConnected && net.myUserId;
            const count = connected ? net.roster.size + 1 : 0;
            toggle.textContent = people.hidden
                ? (vi ? 'Người chơi ' : 'Players ') + '(' + count + ')'
                : (vi ? 'Địa điểm' : 'Places');
            if (people.hidden) return;
            status.textContent = connected
                ? count + (vi ? ' trực tuyến' : ' online') + (net.rttMs == null ? '' : '  ·  ' + net.rttMs + ' ms')
                : (vi ? 'Đang mất kết nối' : 'Disconnected');
            empty.hidden = count !== 1;
            for (const [id, row] of rows) {
                if (!net?.roster.has(id)) {
                    row.card.remove();
                    rows.delete(id);
                }
            }
            if (!connected) return;
            for (const [id, name] of net.roster) {
                let row = rows.get(id);
                if (!row) {
                    const card = el('article');
                    const who = el('strong');
                    const range = el('small');
                    const track = el('button', vi ? 'Tìm bạn' : 'Find');
                    const chat = el('button', vi ? 'Nhắn riêng' : 'Whisper');
                    const share = el('button', vi ? 'Gửi vị trí' : 'Share pin');
                    share.title = vi ? 'Gửi riêng vị trí hiện tại của bạn' : 'Send your current location privately';
                    track.onclick = () => {
                        if (!net.remotePlayers.has(id)) return;
                        this.target = { peer: id, 0: who.textContent, 1: who.textContent };
                        this.dialog.close();
                    };
                    chat.onclick = () => {
                        this.whisper = [id, who.textContent];
                        this.dialog.close();
                    };
                    share.onclick = () => {
                        net.sendMovementTick();
                        if (net.send({ type: 'whisper', recipientId: id, sharePin: true })) this.dialog.close();
                    };
                    card.append(who, range, track, chat, share);
                    people.append(card);
                    row = { card, who, range, track };
                    rows.set(id, row);
                }
                row.who.textContent = name;
                const pos = net.remotePlayers.get(id)?.group.position;
                row.track.disabled = !pos;
                row.range.textContent = pos ? Math.round(Math.hypot(player.x - pos.x, player.z - pos.z)) + ' m'
                    : (vi ? 'Ở xa' : 'Far away');
            }
        };
        toggle.onclick = () => {
            people.hidden = !people.hidden;
            places.hidden = !people.hidden;
            toggle.setAttribute('aria-pressed', String(!people.hidden));
            list.scrollTop = 0;
            refresh();
        };
        refresh();
        this.refreshTimer = setInterval(refresh, 600);
        const legend = el('footer', vi ? '●  Vị trí của bạn' : '●  Your location');
        this.dialog.replaceChildren(header, canvas, list, legend);
        this.dialog.showModal();
    }

    stop() {
        this.target = null;
        this.chip.hidden = true;
        this.game.canvas.focus();
    }

    update(blocked) {
        if (!this.target) return;
        this.chip.hidden = blocked;
        if (blocked) return;
        const p = this.game.player.position;
        const vi = lang();
        const peer = this.target.peer;
        const pos = peer && window.multiplayerClient?.remotePlayers.get(peer)?.group.position;
        if (peer && !pos) {
            this.game.onToast(vi ? 'Bạn chơi đã ra khỏi tầm nhìn.' : 'Player out of range.', 'info');
            this.stop();
            return;
        }
        const dx = (pos?.x ?? this.target[2]) - p.x, dz = (pos?.z ?? this.target[3]) - p.z;
        const distance = Math.hypot(dx, dz);
        if (distance < 2.1) {
            this.game.onToast((vi ? 'Đã đến ' : 'Arrived at ') + this.target[vi], 'success');
            this.stop();
            return;
        }
        this.arrow.style.transform = 'rotate(' + (Math.atan2(dx, -dz) + this.game.cameraRotation.yaw) + 'rad)';
        if (this.label.textContent !== this.target[vi]) {
            this.label.textContent = this.target[vi];
            this.chip.title = vi ? 'Dừng chỉ đường' : 'Stop tracking';
        }
        const text = ' · ' + Math.round(distance) + ' m';
        if (this.distance.textContent !== text) this.distance.textContent = text;
    }
}
