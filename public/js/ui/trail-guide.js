import { ALPINE_CRAGS, ALPINE_OVERLOOK, CAMPFIRE, CEDAR_WOODS, SUMMIT, MAPLE_BRIDGE, ONSEN_POOL, PIER,
    RICE_BRIDGE, RICE_PADDIES, RIVER_BRIDGE, RIVER_HALF_WIDTH, TEA_PAVILION,
    VILLAGE_BOARD, ZEN_POND, mapleStreamX, riverCenterZ } from '../world/landmark-layout.js';
import { CHERRY_GROVE_BENCH, HUB_DECK } from '../world/hub-layout.js';

// Pin the walkable side of each landmark.
export const destinations = [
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

// Render only when opened. The canvas uses the same X/Z coordinates as the scene.
function drawAtlas(canvas, world, player) {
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
    box(0, 15, 150, 200, '#b5cda5');
    box(0, 69, 150, 42, '#ebd6a4');
    box(0, 103, 150, 42, '#65a9b1');
    for (const [x, z, color] of [[-27, -39, '#77a584'], [28, -16, '#e6b0a5'], [48, -35, '#db9a65']]) {
        for (let i = 4; i > 0; i--) oval(x, z, 7 * i, 8 * i, color + '72');
    }
    for (const c of ALPINE_CRAGS) oval(c.x, c.z, c.sx, c.sz, '#657d72');
    for (const { position, type } of world.trees.trees) {
        oval(position.x, position.z, 2.1, 1.9, type === 'sakura' ? '#d88484' : '#447665');
    }
    for (const p of RICE_PADDIES) box(p.x, p.z, p.w - 0.7, p.d - 0.7, '#6d9959');
    stroke(Array.from({ length: 151 }, (_, i) => ({ x: i - 75, z: riverCenterZ(i - 75) })), '#559fae', RIVER_HALF_WIDTH * 2);
    stroke(Array.from({ length: 37 }, (_, i) => ({ x: mapleStreamX(i - 50), z: i - 50 })), '#559fae', 2);
    for (const p of [ZEN_POND, ONSEN_POOL]) oval(p.x, p.z, p.radiusX, p.radiusZ, '#388999');
    for (const curve of [world.path.pathCurve, ...world.path.branchCurves]) stroke(curve.getSpacedPoints(90), '#fff1c8', 1.65);
    box(HUB_DECK.x, HUB_DECK.z, HUB_DECK.width, HUB_DECK.depth, '#946447');
    box(PIER.x, PIER.start + PIER.length / 2, PIER.width, PIER.length, '#875b40');
    box(RIVER_BRIDGE.x, RIVER_BRIDGE.z, RIVER_BRIDGE.width, RIVER_BRIDGE.span, '#875b40');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 6px sans-serif';
    ctx.fillStyle = '#23493d';
    ctx.fillText('↑ N', 60, -72);
    destinations.forEach(([, , x, z], i) => {
        oval(x, z, 5, 5, '#ffefcf');
        oval(x, z, 4.5, 4.5, '#263f39');
        ctx.fillStyle = '#fff7df';
        ctx.fillText(String(i + 1), x, z + 0.36);
    });
    oval(player.x, player.z, 3.4, 3.4, '#fff');
    oval(player.x, player.z, 2.4, 2.4, '#e04b2b');
}

export class TrailGuide {
    constructor(game) {
        this.game = game;
        this.dialog = el('dialog');
        this.dialog.id = 'trail-atlas';
        this.dialog.setAttribute('aria-labelledby', 'trail-title');
        this.dialog.addEventListener('close', () => game.canvas.focus());
        this.chip = el('button');
        this.chip.id = 'trail-bearing';
        this.chip.hidden = true;
        this.arrow = el('span', '↑');
        this.label = el('span');
        this.chip.append(this.arrow, this.label, el('span', '×'));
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
        header.append(title, close);
        const canvas = el('canvas');
        canvas.width = 600;
        canvas.height = 800;
        drawAtlas(canvas, this.game.worldComposition, player);
        const list = el('div');
        canvas.onclick = event => {
            // Account for object-fit letterboxing in both orientations.
            const bounds = canvas.getBoundingClientRect();
            const scale = Math.min(bounds.width / 150, bounds.height / 200);
            const x = (event.clientX - bounds.left - bounds.width / 2) / scale;
            const z = (event.clientY - bounds.top - bounds.height / 2) / scale + 15;
            let best = Math.max(6, 14 / scale), selected;
            destinations.forEach((place, i) => {
                const d = Math.hypot(place[2] - x, place[3] - z);
                if (d < best) { selected = i; best = d; }
            });
            if (selected !== undefined) list.querySelectorAll('button')[selected].click();
        };
        list.className = 'trail-list';
        list.append(el('p', vi ? 'Chọn nơi muốn đến' : 'Pick a destination'));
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
            list.append(row);
        });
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
        const dx = this.target[2] - p.x, dz = this.target[3] - p.z;
        const distance = Math.hypot(dx, dz);
        const vi = lang();
        if (distance < 2.1) {
            this.game.onToast((vi ? 'Đã đến ' : 'Arrived at ') + this.target[vi], 'success');
            this.stop();
            return;
        }
        this.arrow.style.transform = 'rotate(' + (Math.atan2(dx, -dz) + this.game.cameraRotation.yaw) + 'rad)';
        const text = this.target[vi] + ' · ' + Math.round(distance) + ' m';
        if (this.label.textContent !== text) {
            this.label.textContent = text;
            this.chip.title = vi ? 'Dừng chỉ đường' : 'Stop tracking';
        }
    }
}
