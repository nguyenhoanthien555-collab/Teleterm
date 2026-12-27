import * as THREE from 'three';
import { COTTAGES } from './landmark-layout.js';
import { HUB_DECK, CHERRY_GROVE_BENCH } from './hub-layout.js';
import { CAMPFIRE, TEA_PAVILION, VILLAGE_BOARD } from './landmark-layout.js';

// A single linear multiplier map for all quality levels, including devices
// without realtime shadows. Canvas rows run south, along positive world Z.
export function bakeLandscapeTint(world) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1024;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, 1024, 1024);
    ctx.scale(1024 / 160, 1024 / 200);
    ctx.translate(80, 90);
    function wash(x, z, rx, rz, color, opacity) {
        ctx.save();
        ctx.translate(x, z);
        ctx.scale(rx, rz);
        const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
        gradient.addColorStop(0, color);
        gradient.addColorStop(0.55, color + '91');
        gradient.addColorStop(1, color + '00');
        ctx.globalAlpha = opacity;
        ctx.fillStyle = gradient;
        ctx.fillRect(-1, -1, 2, 2);
        ctx.restore();
    }
    wash(-28, -30, 31, 35, '#358fc5', 0.68);
    wash(39, -32, 24, 30, '#ff7332', 0.64);
    wash(1, -64, 54, 29, '#5886cd', 0.75);
    wash(14, -12, 22, 17, '#ffd797', 0.42);
    wash(-22, 7, 18, 17, '#84cfa2', 0.62);
    wash(CAMPFIRE.x, CAMPFIRE.z, 3.8, 3.5, '#f08c4b', 0.85);
    // Aperiodic pockets of clover and dry grass break up the repeating detail texture.
    const noise = n => { const v = Math.sin(17.74 * n + 4.9) * 8563.78; return v - Math.floor(v); };
    for (let i = 0; i < 780; i++) {
        const x = 148 * noise(i) - 74, z = 123 * noise(i + 810) - 77;
        const radius = 1.2 + noise(i + 1700) * 5.8;
        wash(x, z, radius, radius * .67, i % 3 ? '#3c8f90' : '#ffb445', .12 + .29 * noise(i + 2600));
    }
    const contact = (x, z, radius) => wash(x, z, radius, radius * 0.86, '#18223c', 0.86);
    function tree(x, z, scale) {
        wash(x + scale * 0.55, z, 4.1 * scale, 3.6 * scale, '#264569', 0.54);
        for (let i = 0; i < 18; i++) {
            const theta = i * 2.4 + x;
            const d = Math.sqrt(i / 18) * scale * 3.05;
            wash(x + scale * .6 + Math.cos(theta) * d, z + Math.sin(theta) * d * .77,
                scale * .94, scale * .69, '#253852', .31);
        }
        contact(x, z, 1.14 * scale);
    }
    for (const { position, scale } of world.trees.trees) tree(position.x, position.z, scale);
    const matrix = new THREE.Matrix4();
    const point = new THREE.Vector3();
    for (const [mesh, scale] of [[world.mapleForest.trunkMesh, 0.84],
        [world.pineForest.trunkMesh, 0.75], [world.bambooForest.stalkMesh, 0.23]]) {
        if (!mesh) continue;
        for (let i = 0; i < mesh.count; i++) {
            mesh.getMatrixAt(i, matrix);
            point.setFromMatrixPosition(matrix);
            tree(point.x, point.z, scale);
        }
    }
    for (const gate of world.toriiWarp.group.children) {
        for (const dx of [-1.8, 1.8]) {
            point.set(dx, 0, 0).applyQuaternion(gate.quaternion).add(gate.position);
            contact(point.x, point.z, 0.9);
        }
    }
    wash(HUB_DECK.x, HUB_DECK.z, HUB_DECK.width, HUB_DECK.depth, '#172642', 0.65);
    contact(TEA_PAVILION.x, TEA_PAVILION.z, 5);
    contact(VILLAGE_BOARD.x, VILLAGE_BOARD.z, 1.5);
    for (const h of COTTAGES) wash(h.x, h.z, h.maxX-h.minX, h.maxZ-h.minZ, '#162439', .92);
    contact(CHERRY_GROVE_BENCH.x, CHERRY_GROVE_BENCH.z, 1.5);
    for (const [x, z] of [[5.5,-6], [8.5,19.2], [34,-48], [38.8,-31.45], [22,67.2],
        [11.75,18.2], [14,16.15], [16.25,18.2]]) wash(x, z, 1.57, .78, '#1a273d', .78);
    contact(42, -32, 1.45);
    for (let i = 0; i < 4; i++) contact(42 + 1.25 * Math.cos(i * Math.PI / 2), -32 + 1.25 * Math.sin(i * Math.PI / 2), .56);
    const texture = new THREE.CanvasTexture(canvas);
    texture.flipY = false;
    return texture;
}
