import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { placeLimbEnd } from '../animation/foot-contact.js';

const prototypes = new WeakMap();
const target = new THREE.Vector3();
const pole = new THREE.Vector3();
const turn = Math.PI * 2;

// Head-tube steering pivot in template bike-local space (+X forward, +Y up)
const STEER_PIVOT_X = 0.40;
const STEER_PIVOT_Y = 0.58;
const BIKE_OFFSET_Z = 0.16;
// Steer pivot in rider local space (+Z forward, +Y up): z = STEER_PIVOT_X + BIKE_OFFSET_Z
const RIDER_STEER_Z = STEER_PIVOT_X + BIKE_OFFSET_Z;
const RIDER_STEER_Y = STEER_PIVOT_Y;
const MAX_LEAN_RAD = 0.24;
const MAX_STEER_RAD = 0.36;

// Pre-allocated blend snapshots for zero-GC 0.22s mount/dismount transitions
const BLEND_BONES = [
    'Hips', 'Spine', 'Chest', 'UpperChest', 'Neck', 'Head',
    'LeftUpperLeg', 'LeftLowerLeg', 'LeftFoot',
    'RightUpperLeg', 'RightLowerLeg', 'RightFoot',
    'LeftUpperArm', 'LeftLowerArm', 'LeftHand',
    'RightUpperArm', 'RightLowerArm', 'RightHand'
];
const _savedQuats = BLEND_BONES.map(() => new THREE.Quaternion());
const _savedHipsPos = new THREE.Vector3();

function applyLeanRoll(vec, sinLean, cosLean) {
    const x = vec.x;
    const y = vec.y;
    vec.x = x * cosLean - y * sinLean;
    vec.y = x * sinLean + y * cosLean;
    return vec;
}

// Bake static parts once, leaving wheels, steerable front fork, and pedals independent of the frame.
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
    // Outer lean container sits at tire contact patch (0,0,0) in rider space (+Z forward)
    const bikeRoot = new THREE.Group();
    bikeRoot.name = 'riding-bike';

    const bikeInner = new THREE.Group();
    bikeInner.name = 'bike-inner';
    bikeInner.rotation.y = -Math.PI / 2;
    bikeInner.position.z = BIKE_OFFSET_Z;
    bikeRoot.add(bikeInner);

    // Steerable front assembly pivot aligned with head tube
    const steerPivot = new THREE.Group();
    steerPivot.name = 'steer-pivot';
    steerPivot.position.set(STEER_PIVOT_X, STEER_PIVOT_Y, 0);
    bikeInner.add(steerPivot);

    const drive = parts.find(part => part.name === 'drive');
    if (drive) {
        const crank = new THREE.Group();
        crank.name = 'crank';
        crank.position.copy(drive.position);
        const [, , right, pedalR, left, pedalL] = drive.children;
        if (right && pedalR && left && pedalL) {
            crank.add(right, pedalR, left, pedalL);
            pedalR.matrixAutoUpdate = pedalL.matrixAutoUpdate = true;
            pedalR.name = 'pedalR';
            pedalL.name = 'pedalL';
        }
        bikeInner.add(crank);
    }

    const frameParts = [];
    const frontSteerParts = [];

    for (const part of parts) {
        if (part.name === 'stand') continue;
        if (part.name === 'wheel') {
            const center = part.position.clone();
            const isFrontWheel = center.x > 0.20;
            part.position.set(0, 0, 0);
            // Parked landmark transforms are frozen. Bake around the axle only.
            part.updateMatrix();
            const wheel = batch([part]);
            if (isFrontWheel) {
                wheel.position.set(center.x - STEER_PIVOT_X, center.y - STEER_PIVOT_Y, center.z);
                wheel.name = 'front-wheel';
                steerPivot.add(wheel);
            } else {
                wheel.position.copy(center);
                wheel.name = 'wheel';
                bikeInner.add(wheel);
            }
            continue;
        }

        // Front fork blades, front fender, quill stem, handlebars, lamp, basket all sit at x > 0.415
        if (part.position.x > 0.415) {
            part.position.x -= STEER_PIVOT_X;
            part.position.y -= STEER_PIVOT_Y;
            part.updateMatrix();
            frontSteerParts.push(part);
        } else {
            frameParts.push(part);
        }
    }

    if (frameParts.length > 0) {
        bikeInner.add(batch(frameParts));
    }
    if (frontSteerParts.length > 0) {
        const steerMesh = batch(frontSteerParts);
        steerMesh.name = 'steer-assembly';
        steerPivot.add(steerMesh);
    }

    return bikeRoot;
}

export function updateCycleRig(owner, parent, rig, template, riding, distance, delta) {
    let state = owner.cycleVisual;
    if (!riding || !template || !parent) {
        if (state) {
            // All geometry and materials belong to the shared prototype.
            state.bike.removeFromParent();
            owner.cycleVisual = null;
            if (rig) {
                rig.cyclePhase = 0;
                rig.cycleLean = 0;
                rig.cycleSteer = 0;
                rig.cycleSpeed = 0;
                rig.cycleTurnRate = 0;
            }
        }
        return;
    }
    if (!state) {
        if (!prototypes.has(template)) prototypes.set(template, makeBike(template));
        const bike = prototypes.get(template).clone();
        const wheels = [];
        bike.traverse(part => {
            if (part.name === 'wheel' || part.name === 'front-wheel') wheels.push(part);
        });
        state = owner.cycleVisual = {
            bike,
            wheels,
            steerPivot: bike.getObjectByName('steer-pivot') || null,
            crank: bike.getObjectByName('crank'),
            pedals: [bike.getObjectByName('pedalR'), bike.getObjectByName('pedalL')].filter(Boolean),
            phase: 0,
            rotation: 0,
            speed: 0,
            turnRate: 0,
            lean: 0,
            steer: 0,
            prevYaw: parent.rotation?.y || 0,
            hasYaw: true
        };
    }
    if (state.bike.parent !== parent) parent.add(state.bike);

    // Use the phase sampled by the avatar earlier in this frame.
    if (state.crank) state.crank.rotation.z = -state.phase;
    for (const pedal of state.pedals) pedal.rotation.z = state.phase;

    const dt = Number.isFinite(delta) && delta > 0 ? delta : 0;
    const step = dt > 0 ? Math.min(Math.max(0, distance || 0), 16 * dt) : 0;
    state.rotation = (state.rotation + step / 0.325) % turn;
    for (const wheel of state.wheels) wheel.rotation.z = -state.rotation;
    state.phase = (state.phase + step / 0.84) % turn;

    // Estimate smoothed linear speed and angular yaw turn rate
    const rawSpeed = dt > 0.0001 ? step / dt : 0;
    state.speed = dt > 0 ? THREE.MathUtils.damp(state.speed, rawSpeed, 10, dt) : 0;

    const currentYaw = parent.rotation?.y || 0;
    if (state.hasYaw && dt > 0.0001) {
        let dYaw = currentYaw - state.prevYaw;
        while (dYaw > Math.PI) dYaw -= turn;
        while (dYaw < -Math.PI) dYaw += turn;
        const rawTurnRate = THREE.MathUtils.clamp(dYaw / dt, -8.0, 8.0);
        state.turnRate = THREE.MathUtils.damp(state.turnRate, rawTurnRate, 11, dt);
    } else if (dt > 0.0001) {
        state.turnRate = THREE.MathUtils.damp(state.turnRate, 0, 10, dt);
    }
    state.prevYaw = currentYaw;
    state.hasYaw = true;

    // Dynamic cornering lean/banking proportional to speed * turnRate, clamped safely to +/-0.24 rad
    const speedFactor = THREE.MathUtils.clamp(state.speed / 6.0, 0, 1.4);
    const targetLean = THREE.MathUtils.clamp(-state.turnRate * speedFactor * 0.095, -MAX_LEAN_RAD, MAX_LEAN_RAD);
    state.lean = dt > 0 ? THREE.MathUtils.damp(state.lean, targetLean, 9.5, dt) : 0;
    state.bike.rotation.z = state.lean;

    // Animated handlebar & front-wheel steering yaw tracking turn velocity
    const steerGain = THREE.MathUtils.lerp(0.17, 0.085, THREE.MathUtils.clamp(state.speed / 11.0, 0, 1));
    const targetSteer = THREE.MathUtils.clamp(state.turnRate * steerGain, -MAX_STEER_RAD, MAX_STEER_RAD);
    state.steer = dt > 0 ? THREE.MathUtils.damp(state.steer, targetSteer, 12.5, dt) : 0;
    if (state.steerPivot) {
        state.steerPivot.rotation.y = state.steer;
    }

    if (rig) {
        rig.cyclePhase = state.phase;
        rig.cycleLean = state.lean;
        rig.cycleSteer = state.steer;
        rig.cycleSpeed = state.speed;
        rig.cycleTurnRate = state.turnRate;
    }
}

// Solve in the rider's local +Z forward basis before the skirt compensation pass.
// Supports smooth 0.22s mount/dismount blendWeight (default 1 for full backward compatibility).
export function solveCyclePose(rig, root, blendWeight = 1) {
    const bones = rig?.mappedBones;
    if (!bones?.Hips) return;

    const rawW = Number.isFinite(blendWeight) ? THREE.MathUtils.clamp(blendWeight, 0, 1) : 1;
    if (rawW <= 0.001) return;
    const w = rawW >= 0.999 ? 1 : rawW * rawW * (3 - 2 * rawW);

    // Snapshot pre-cycle pose when smoothly blending mount or dismount
    if (w < 1) {
        _savedHipsPos.copy(bones.Hips.position);
        for (let i = 0; i < BLEND_BONES.length; i++) {
            const b = bones[BLEND_BONES[i]];
            if (b) _savedQuats[i].copy(b.quaternion);
        }
    }

    const phase = rig.cyclePhase || 0;
    const lean = rig.cycleLean || 0;
    const steer = rig.cycleSteer || 0;
    const speed = rig.cycleSpeed || 0;
    const turnRate = rig.cycleTurnRate || 0;
    const time = rig.time || 0;

    const c = Math.cos(phase);
    const s = Math.sin(phase);
    const sinLean = Math.sin(lean);
    const cosLean = Math.cos(lean);
    const sinSteer = Math.sin(steer);
    const cosSteer = Math.cos(steer);

    const scaleY = Math.abs(rig.model?.scale?.y) || 1;
    const effort = THREE.MathUtils.clamp(speed / 9.0, 0, 1);
    const breath = Math.sin(time * (2.1 + effort * 1.1)) * (0.014 + effort * 0.008);
    const cadenceBob = Math.cos(phase * 2) * (0.004 + effort * 0.005);

    // Keep rider pelvis seated directly over the leaned saddle arc around ground contact
    const saddleY = 0.768;
    bones.Hips.position.x = (-sinLean * saddleY) / scaleY;
    bones.Hips.position.y = (cosLean * saddleY) / scaleY + 0.112 + cadenceBob;
    bones.Hips.rotation.x = 0.24 + breath * 0.25;
    bones.Hips.rotation.y = 0;
    bones.Hips.rotation.z = lean + 0.023 * s;

    // Rider torso breathing, subtle cadence counter-sway, and gentle cornering counter-balance
    if (bones.Spine) {
        bones.Spine.rotation.set(0.30 + breath * 0.45, 0, -lean * 0.14 - 0.015 * s);
    }
    if (bones.Chest) {
        bones.Chest.rotation.set(0.06 + breath * 0.85, 0, -lean * 0.10);
    }
    if (bones.UpperChest) {
        bones.UpperChest.rotation.set(breath, 0, -lean * 0.06);
    }

    // Subtle head & neck look-into-turn plus horizon-leveling roll compensation
    const lookYaw = THREE.MathUtils.clamp(turnRate * 0.11, -0.32, 0.32);
    if (bones.Neck) {
        bones.Neck.rotation.set(-0.10 - breath * 0.2, lookYaw * 0.35, -lean * 0.22);
    }
    if (bones.Head) {
        bones.Head.rotation.set(-0.30 - breath * 0.25, lookYaw * 0.65, -lean * 0.45);
    }

    root.updateWorldMatrix(true, false);

    const anklingScale = THREE.MathUtils.clamp(speed / 3.0 + 0.3, 0.3, 1.0);
    for (const side of ['Left', 'Right']) {
        const thigh = bones[side + 'UpperLeg'];
        const shin = bones[side + 'LowerLeg'];
        const foot = bones[side + 'Foot'];
        if (!thigh || !shin || !foot) continue;

        const sign = root.worldToLocal(thigh.getWorldPosition(target)).x > 0 ? 1 : -1;
        const forward = 0.07 * c + 0.09 * s;
        const up = 0.09 * c - 0.07 * s;

        // Pedal target in leaned bike frame
        target.set(sign * 0.08, 0.365 - sign * up, 0.015 - sign * forward);
        applyLeanRoll(target, sinLean, cosLean);
        root.localToWorld(target);

        pole.set(sign * 0.14, 0, 1);
        applyLeanRoll(pole, sinLean, cosLean);
        pole.transformDirection(root.matrixWorld);

        placeLimbEnd(thigh, shin, foot, target, true, pole);

        // Biomechanical ankle-pitch ("ankling") through the pedal stroke
        const legPhase = sign > 0 ? phase : phase + Math.PI;
        const anklePitch = (Math.sin(legPhase - 0.55) * 0.16 + 0.04) * anklingScale;
        foot.rotateX(anklePitch);

        // Lock IK hands onto the steered and leaned handlebar grips
        const arm = bones[side + 'UpperArm'];
        const elbow = bones[side + 'LowerArm'];
        const hand = bones[side + 'Hand'];
        if (!arm || !elbow || !hand) continue;

        const relX = sign * 0.19;
        const relY = 0.854 - RIDER_STEER_Y;
        const relZ = 0.486 - RIDER_STEER_Z;
        const steeredX = relX * cosSteer + relZ * sinSteer;
        const steeredZ = -relX * sinSteer + relZ * cosSteer;

        target.set(steeredX, RIDER_STEER_Y + relY, RIDER_STEER_Z + steeredZ);
        applyLeanRoll(target, sinLean, cosLean);
        root.localToWorld(target);

        pole.set(sign * 0.52, -1, -0.55);
        applyLeanRoll(pole, sinLean, cosLean);
        pole.transformDirection(root.matrixWorld);

        placeLimbEnd(arm, elbow, hand, target, false, pole);
    }

    // Smoothly slerp mount/dismount blend over 0.22s
    if (w < 1) {
        bones.Hips.position.lerpVectors(_savedHipsPos, bones.Hips.position, w);
        for (let i = 0; i < BLEND_BONES.length; i++) {
            const b = bones[BLEND_BONES[i]];
            if (b) b.quaternion.slerpQuaternions(_savedQuats[i], b.quaternion, w);
        }
    }
}
