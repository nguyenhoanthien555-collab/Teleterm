import assert from 'assert';
import * as THREE from 'three';
import { AvatarRetargeter, FIXED_PHYSICS_DT, MAX_PHYSICS_DELTA } from '../public/js/animation/avatar-retargeter.js';

console.log('🧪 Starting Spring Bone Physics Determinism & Stability Test Suite (Argon Task #2)...\n');

// Helper to create a test humanoid model with hair and skirt bones
function createTestModel() {
    const root = new THREE.Group();
    root.name = 'AvatarRoot';

    const hips = new THREE.Bone();
    hips.name = 'J_Bip_C_Hips';
    root.add(hips);

    const spine = new THREE.Bone();
    spine.name = 'J_Bip_C_Spine';
    hips.add(spine);

    const head = new THREE.Bone();
    head.name = 'J_Bip_C_Head';
    spine.add(head);

    // Hair bone
    const hair = new THREE.Bone();
    hair.name = 'J_Sec_Hair_01';
    head.add(hair);
    const ribbon = new THREE.Bone();
    ribbon.name = 'J_Sec_Ribbon_01';
    ribbon.rotation.set(.3, -.47, .15);
    hair.add(ribbon);

    // Left & Right UpperLeg
    const lLeg = new THREE.Bone();
    lLeg.name = 'J_Bip_L_UpperLeg';
    hips.add(lLeg);

    const rLeg = new THREE.Bone();
    rLeg.name = 'J_Bip_R_UpperLeg';
    hips.add(rLeg);

    // Skirt bones
    const skirtBack = new THREE.Bone();
    skirtBack.name = 'J_Sec_SkirtBack0_L';
    lLeg.add(skirtBack);

    const skirtFront = new THREE.Bone();
    skirtFront.name = 'J_Sec_SkirtFront0_L';
    lLeg.add(skirtFront);

    const skirtSide = new THREE.Bone();
    skirtSide.name = 'J_Sec_SkirtSide1_L';
    lLeg.add(skirtSide);

    return root;
}

// --- TEST 1: Constants & State Initialization ---
console.log('--- TEST 1: Constants & State Initialization ---');
assert.strictEqual(FIXED_PHYSICS_DT, 1 / 60, 'FIXED_PHYSICS_DT must be 1/60s (16.666ms)');
assert.strictEqual(MAX_PHYSICS_DELTA, 0.1, 'MAX_PHYSICS_DELTA must clamp to 0.1s (6 substeps max)');

const model1 = createTestModel();
const retargeter1 = new AvatarRetargeter(model1);
assert.strictEqual(retargeter1.physicsAccumulator, 0, 'physicsAccumulator must initialize to 0');
assert.strictEqual(retargeter1.physicsTime, 0, 'physicsTime must initialize to 0');
assert.strictEqual(retargeter1.skirtCloth.panels[0].roll, 0);
assert.strictEqual(retargeter1.skirtCloth.panels[0].rollSpeed, 0);
assert(retargeter1.hairBones.length >= 1, 'Must detect test hair bone');
assert(retargeter1.skirtBones.back.length >= 1, 'Must detect skirt back bone');
console.log('✅ Constants and state correctly initialized.\n');

// --- TEST 2: Multi-Hz Determinism (30 FPS vs 60 FPS vs 120 FPS over 1.0s) ---
console.log('--- TEST 2: Multi-Hz Determinism (30 FPS vs 60 FPS vs 120 FPS) ---');

function runSimulation(fps, totalTime = 1.0) {
    const model = createTestModel();
    const retargeter = new AvatarRetargeter(model);
    const frameDt = 1 / fps;
    const totalFrames = Math.round(totalTime / frameDt);

    for (let f = 0; f < totalFrames; f++) {
        // Supply identical motion to the fixed-step springs at every rate.
        retargeter.time += frameDt;
        retargeter.speedNorm = .45;
        retargeter.secondaryMotion.velocity.z = 1.5;
        retargeter.solveSecondaryMotion(frameDt);
    }

    const hairBone = retargeter.hairBones[0];
    return {
        hairAngle: hairBone.userData.springAngle,
        hairVel: hairBone.userData.springVel,
        skirtAngle: retargeter.skirtCloth.panels[0].roll,
        skirtVel: retargeter.skirtCloth.panels[0].rollSpeed
    };
}

const sim30 = runSimulation(30);
const sim60 = runSimulation(60);
const sim120 = runSimulation(120);

console.log('Simulation Results at t = 1.0s:');
console.log('  30 FPS  -> Hair Angle:', sim30.hairAngle.toFixed(8), 'Skirt Angle:', sim30.skirtAngle.toFixed(8));
console.log('  60 FPS  -> Hair Angle:', sim60.hairAngle.toFixed(8), 'Skirt Angle:', sim60.skirtAngle.toFixed(8));
console.log('  120 FPS -> Hair Angle:', sim120.hairAngle.toFixed(8), 'Skirt Angle:', sim120.skirtAngle.toFixed(8));

const diffHair30_60 = Math.abs(sim30.hairAngle - sim60.hairAngle);
const diffHair60_120 = Math.abs(sim60.hairAngle - sim120.hairAngle);
const diffSkirt30_60 = Math.abs(sim30.skirtAngle - sim60.skirtAngle);
const diffSkirt60_120 = Math.abs(sim60.skirtAngle - sim120.skirtAngle);

console.log('\nAngular Errors:');
console.log('  |Hair 30 vs 60|   =', diffHair30_60.toExponential(4), 'rad (Threshold: < 1e-4)');
console.log('  |Hair 60 vs 120|  =', diffHair60_120.toExponential(4), 'rad (Threshold: < 1e-4)');
console.log('  |Skirt 30 vs 60|  =', diffSkirt30_60.toExponential(4), 'rad (Threshold: < 1e-4)');
console.log('  |Skirt 60 vs 120| =', diffSkirt60_120.toExponential(4), 'rad (Threshold: < 1e-4)');

assert(diffHair30_60 < 1e-4, 'Hair angular error between 30 and 60 FPS must be < 1e-4 rad');
assert(diffHair60_120 < 1e-4, 'Hair angular error between 60 and 120 FPS must be < 1e-4 rad');
assert(diffSkirt30_60 < 1e-4, 'Skirt angular error between 30 and 60 FPS must be < 1e-4 rad');
assert(diffSkirt60_120 < 1e-4, 'Skirt angular error between 60 and 120 FPS must be < 1e-4 rad');

// Also exercise the full locomotion path. Its smoothed pelvis samples vary
// with the render rate, unlike the identical inputs in the spring test above.
const walking = [30,60,120].map(fps => {
    const rig = new AvatarRetargeter(createTestModel());
    for (let frame = 0; frame < fps; frame++) rig.update(1 / fps, true, false);
    return { hair: rig.hairBones[0].userData.springAngle, roll: rig.skirtCloth.panels[0].roll };
});
console.log('Walking at 30/60/120 FPS', walking);
for (const {hair,roll} of walking) {
    assert(Math.abs(hair - walking[1].hair) < 1e-4);
    assert(Number.isFinite(roll) && Math.abs(roll) < 1);
}

console.log('Fixed-input springs and walking hair agree within 1e-4 rad across all target framerates.\n');

// --- TEST 3: Alt-Tab Hitch / Lag Spike Anti-Death-Spiral Test ---
console.log('--- TEST 3: Alt-Tab Lag Spike Test (delta = 2.5s) ---');
const spikeModel = createTestModel();
const spikeRetargeter = new AvatarRetargeter(spikeModel);

// Warm up for 1 second at 60 FPS
for (let i = 0; i < 60; i++) {
    spikeRetargeter.update(1 / 60, true, false);
}

const preSpikeHair = spikeRetargeter.hairBones[0].userData.springAngle;
const preSpikeSkirt = spikeRetargeter.skirtCloth.panels[0].roll;

// Simulate massive lag spike (2.5 seconds alt-tab)
const spikeDelta = 2.5;
spikeRetargeter.update(spikeDelta, true, false);

const postSpikeHair = spikeRetargeter.hairBones[0].userData.springAngle;
const postSpikeHairVel = spikeRetargeter.hairBones[0].userData.springVel;
const postSpikeSkirt = spikeRetargeter.skirtCloth.panels[0].roll;
const postSpikeSkirtVel = spikeRetargeter.skirtCloth.panels[0].rollSpeed;

console.log('Pre-spike  Hair:', preSpikeHair.toFixed(6), 'Skirt:', preSpikeSkirt.toFixed(6));
console.log('Post-spike Hair:', postSpikeHair.toFixed(6), 'Skirt:', postSpikeSkirt.toFixed(6));
console.log('Remaining Accumulator:', spikeRetargeter.physicsAccumulator.toFixed(6));

assert(!Number.isNaN(postSpikeHair), 'Hair angle must not be NaN after lag spike');
assert(!Number.isNaN(postSpikeHairVel), 'Hair velocity must not be NaN after lag spike');
assert(!Number.isNaN(postSpikeSkirt), 'Skirt angle must not be NaN after lag spike');
assert(!Number.isNaN(postSpikeSkirtVel), 'Skirt velocity must not be NaN after lag spike');

assert(Number.isFinite(postSpikeHair), 'Hair angle must be finite after lag spike');
assert(Number.isFinite(postSpikeHairVel), 'Hair velocity must be finite after lag spike');
assert(Number.isFinite(postSpikeSkirt), 'Skirt angle must be finite after lag spike');
assert(Number.isFinite(postSpikeSkirtVel), 'Skirt velocity must be finite after lag spike');

// Verify angles stay within physically bounded limits (-1.0 to 1.0 rad)
assert(Math.abs(postSpikeHair) < 1.0, 'Hair angle must remain bounded under lag spike');
assert(Math.abs(postSpikeSkirt) < 1.0, 'Skirt angle must remain bounded under lag spike');
// Verify accumulator was clamped and did not queue 150 substeps
assert(spikeRetargeter.physicsAccumulator < FIXED_PHYSICS_DT, 'Accumulator must be consumed down below dt');

console.log('✅ Anti-death-spiral clamp prevents numerical explosion under 2.5s lag spike.\n');

// --- TEST 4: Sitting Reset & Transition ---
console.log('--- TEST 4: Seated Transition and Distant Physics Reset ---');
const sitModel = createTestModel();
const sitRetargeter = new AvatarRetargeter(sitModel);

// Move first
sitRetargeter.speedNorm = 0.8;
sitRetargeter.update(1 / 60, true, true);
const panel = sitRetargeter.skirtCloth.panels[0];
assert(panel.roll !== 0, 'Skirt inertia should be non-zero while running');

// Sit down
sitRetargeter.currentAnim = 'SitIdle';
sitRetargeter.seatConfig = { isBarStool: false, category: 'bench' };
sitRetargeter.update(1 / 60, false, false);

assert(sitRetargeter.isSeated && Number.isFinite(panel.roll));
sitRetargeter.solveSecondaryMotion(1 / 60, { physicsWeight: 0 });
assert.strictEqual(panel.roll, 0);
assert.strictEqual(panel.rollSpeed, 0);
console.log('Seated transition and distant physics reset passed.\n');

// Compare each local rotation with the original sequential X then Z operations.
const reference = new THREE.Bone();
const rig = new AvatarRetargeter(createTestModel());
assert.strictEqual(rig.hairBones.length, 2);
let pitch = 0, velocity = 0;
for (const weight of [1, .3, 0, 0, .75, 1]) {
    rig.time += FIXED_PHYSICS_DT;
    rig.speedNorm = .62;
    const cloth = rig.skirtCloth.panels[0];
    const before = cloth.bone.quaternion.clone();
    rig.solveSecondaryMotion(FIXED_PHYSICS_DT, { physicsWeight: weight });
    reference.quaternion.copy(before);
    reference.rotateX(cloth.pitch * weight);
    reference.rotateZ(cloth.roll * weight);
    const original = reference.quaternion.toArray();
    assert(cloth.bone.quaternion.toArray().every((v,i)=>Math.abs(v-original[i])<1e-14));
    if (weight) {
        const phase = rig.physicsTime * 2.2;
        const wind = Math.sin(phase) * .05 + Math.cos(phase * 1.7) * .025;
        const target = -rig.speedNorm * .28 + wind + Math.sin(rig.physicsGaitPhase * 2) * (.025 * rig.speedNorm);
        velocity += ((target - pitch) * 42 - velocity * 8.5) * FIXED_PHYSICS_DT;
        pitch += velocity * FIXED_PHYSICS_DT;
    }
    for (const bone of rig.hairBones) {
        assert.strictEqual(bone.userData.springAngle, pitch);
        assert.strictEqual(bone.userData.springVel, velocity);
        reference.quaternion.copy(bone.userData.restQuaternion);
        reference.rotateX(pitch * weight);
        reference.rotateZ(Math.sin(rig.time * 2.2 * 1.3) * .04 * weight);
        const expected = reference.quaternion.toArray();
        assert(bone.quaternion.toArray().every((v,i) => Math.abs(v - expected[i]) < 1e-14), bone.name);
    }
}

console.log('Spring tests passed, including hair and ribbon orientation at changing levels of detail.');
process.exit(0);
