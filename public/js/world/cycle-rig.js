import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { placeLimbEnd } from '../animation/foot-contact.js';

const prototypes = new WeakMap();
const target = new THREE.Vector3();
const pole = new THREE.Vector3();
const turn = Math.PI * 2;

// Bake static parts once, leaving wheels and pedals independent of the frame.
function batch(parts) {
    const geometries = [];
    for (const part of parts) {
        part.updateMatrixWorld(true);
        part.traverse(mesh => {
            if (!mesh.isMesh) return;
            const geo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
            geo.applyMatrix4(mesh.matrixWorld);
            const colors = new Float32Array(geo.attributes.position.count * 3);
            for (let i = 0; i < colors.length; i += 3) mesh.material.color.toArray(colors, i);
            geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
            geometries.push(geo);
        });
    }
    const mesh = new THREE.Mesh(mergeGeometries(geometries), new THREE.MeshStandardMaterial({
        vertexColors: true, roughness: 0.54, metalness: 0.21
    }));
    mesh.castShadow = true;
    return mesh;
}

function makeBike(template) {
    const parts = template.children.map(part => part.clone());
    const bike = new THREE.Group();
    bike.name = 'riding-bike';
    bike.rotation.y = -Math.PI / 2;
    bike.position.z = 0.16;
    const drive = parts.find(part => part.name === 'drive');
    const crank = new THREE.Group();
    crank.name = 'crank';
    crank.position.copy(drive.position);
    const [, , right, pedalR, left, pedalL] = drive.children;
    crank.add(right, pedalR, left, pedalL);
    pedalR.matrixAutoUpdate = pedalL.matrixAutoUpdate = true;
    pedalR.name = 'pedalR';
    pedalL.name = 'pedalL';
    bike.add(crank);
    const frame = [];
    for (const part of parts) {
        if (part.name === 'stand') continue;
        if (part.name !== 'wheel') {
            frame.push(part);
            continue;
        }
        const center = part.position.clone();
        part.position.set(0, 0, 0);
        // Parked landmark transforms are frozen. Bake around the axle only.
        part.updateMatrix();
        const wheel = batch([part]);
        wheel.position.copy(center);
        wheel.name = 'wheel';
        bike.add(wheel);
    }
    bike.add(batch(frame));
    return bike;
}

export function updateCycleRig(owner, parent, rig, template, riding, distance, delta) {
    let state = owner.cycleVisual;
    if (!riding || !template || !parent) {
        if (state) {
            // All geometry and materials belong to the shared prototype.
            state.bike.removeFromParent();
            owner.cycleVisual = null;
            if (rig) rig.cyclePhase = 0;
        }
        return;
    }
    if (!state) {
        if (!prototypes.has(template)) prototypes.set(template, makeBike(template));
        const bike = prototypes.get(template).clone();
        state = owner.cycleVisual = {
            bike, wheels: bike.children.filter(part => part.name === 'wheel'),
            crank: bike.getObjectByName('crank'),
            pedals: [bike.getObjectByName('pedalR'), bike.getObjectByName('pedalL')],
            phase: 0, rotation: 0
        };
    }
    if (state.bike.parent !== parent) parent.add(state.bike);
    // Use the phase sampled by the avatar earlier in this frame.
    state.crank.rotation.z = -state.phase;
    for (const pedal of state.pedals) pedal.rotation.z = state.phase;
    const step = Math.min(Math.max(0, distance || 0), 16 * delta);
    state.rotation = (state.rotation + step / 0.325) % turn;
    for (const wheel of state.wheels) wheel.rotation.z = -state.rotation;
    state.phase = (state.phase + step / 0.84) % turn;
    if (rig) rig.cyclePhase = state.phase;
}

// Solve in the rider's local +Z forward basis before the skirt compensation pass.
export function solveCyclePose(rig, root) {
    const bones = rig.mappedBones;
    if (!bones.Hips) return;
    const phase = rig.cyclePhase || 0;
    const c = Math.cos(phase), s = Math.sin(phase);
    bones.Hips.position.y = 0.768 / rig.model.scale.y + 0.112;
    bones.Hips.rotation.x = 0.24;
    bones.Hips.rotation.z = 0.023 * s;
    if (bones.Spine) bones.Spine.rotation.x = 0.36;
    if (bones.Head) bones.Head.rotation.x = -0.4;
    root.updateWorldMatrix(true, false);
    for (const side of ['Left', 'Right']) {
        const thigh = bones[side + 'UpperLeg'], shin = bones[side + 'LowerLeg'], foot = bones[side + 'Foot'];
        if (!thigh || !shin || !foot) continue;
        const sign = root.worldToLocal(thigh.getWorldPosition(target)).x > 0 ? 1 : -1;
        const forward = 0.07 * c + 0.09 * s;
        const up = 0.09 * c - 0.07 * s;
        root.localToWorld(target.set(sign * 0.08, 0.365 - sign * up, 0.015 - sign * forward));
        pole.set(sign * 0.14, 0, 1).transformDirection(root.matrixWorld);
        placeLimbEnd(thigh, shin, foot, target, true, pole);
        const arm = bones[side + 'UpperArm'], elbow = bones[side + 'LowerArm'], hand = bones[side + 'Hand'];
        if (!arm || !elbow || !hand) continue;
        root.localToWorld(target.set(sign * 0.19, 0.854, 0.486));
        pole.set(sign * 0.52, -1, -0.55).transformDirection(root.matrixWorld);
        placeLimbEnd(arm, elbow, hand, target, false, pole);
    }
}
