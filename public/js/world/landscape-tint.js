import * as THREE from 'three';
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
    const contact = (x, z, radius) => wash(x, z, radius, radius * 0.86, '#18223c', 0.86);
    function tree(x, z, scale) {
        wash(x + scale * 0.55, z, 3.9 * scale, 3.4 * scale, '#23345e', 0.4);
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
    contact(CHERRY_GROVE_BENCH.x, CHERRY_GROVE_BENCH.z, 1.5);
    const texture = new THREE.CanvasTexture(canvas);
    texture.flipY = false;
    return texture;
}
