import * as THREE from 'three';

const hipPosition = new THREE.Vector3();
const kneePosition = new THREE.Vector3();
const anklePosition = new THREE.Vector3();
const upper = new THREE.Vector3();
const lower = new THREE.Vector3();
const targetDirection = new THREE.Vector3();
const kneePlane = new THREE.Vector3();
const kneeTarget = new THREE.Vector3();
const ankleTarget = new THREE.Vector3();
const parentRotation = new THREE.Quaternion();
const worldRotation = new THREE.Quaternion();
const rotationDelta = new THREE.Quaternion();
const ankleRotation = new THREE.Quaternion();

export function aimBone(bone, from, to) {
    if (from.lengthSq() < 1e-8 || to.lengthSq() < 1e-8) return;
    rotationDelta.setFromUnitVectors(from.normalize(), to.normalize());
    bone.getWorldQuaternion(worldRotation).premultiply(rotationDelta);
    bone.parent.getWorldQuaternion(parentRotation).invert();
    bone.quaternion.copy(parentRotation).multiply(worldRotation);
}

export function placeLimbEnd(first, second, end, target, keepOrientation = true, poleDirection = null) {
    end.getWorldPosition(anklePosition);
    first.getWorldPosition(hipPosition);
    second.getWorldPosition(kneePosition);
    upper.subVectors(kneePosition, hipPosition);
    lower.subVectors(anklePosition, kneePosition);
    const a = upper.length();
    const b = lower.length();
    if (a < 0.01 || b < 0.01) return;

    targetDirection.subVectors(target, hipPosition);
    const reach = THREE.MathUtils.clamp(targetDirection.length(), Math.abs(a - b) + 0.002, a + b - 0.002);
    targetDirection.normalize();
    const pole = poleDirection || upper;
    kneePlane.copy(pole).addScaledVector(targetDirection, -pole.dot(targetDirection));
    if (kneePlane.lengthSq() < 1e-8) return;
    const along = (a * a - b * b + reach * reach) / (2 * reach);
    const bend = Math.sqrt(Math.max(0, a * a - along * along));
    kneeTarget.copy(hipPosition).addScaledVector(targetDirection, along).addScaledVector(kneePlane.normalize(), bend);
    ankleTarget.copy(hipPosition).addScaledVector(targetDirection, reach);

    if (keepOrientation) end.getWorldQuaternion(ankleRotation);
    aimBone(first, upper, kneeTarget.sub(hipPosition));
    second.getWorldPosition(kneePosition);
    end.getWorldPosition(anklePosition);
    aimBone(second, lower.subVectors(anklePosition, kneePosition), ankleTarget.sub(kneePosition));
    if (keepOrientation) {
        end.parent.getWorldQuaternion(parentRotation).invert();
        end.quaternion.copy(parentRotation).multiply(ankleRotation);
    }
}

export class FootContact {
    constructor(bones) {
        this.feet = ['Left', 'Right'].map(side => ({
            thigh: bones[`${side}UpperLeg`], shin: bones[`${side}LowerLeg`], foot: bones[`${side}Foot`],
            anchor: new THREE.Vector3(), phase: -1, heading: 0
        })).filter(leg => leg.thigh && leg.shin && leg.foot);
        if (this.feet.length !== 2) this.feet.length = 0;
    }

    reset() {
        for (const leg of this.feet) leg.phase = -1;
    }

    apply(cycle, stance, heading) {
        for (let i = 0; i < this.feet.length; i++) {
            const leg = this.feet[i];
            const t = ((cycle + i * 0.5) % 1) / stance;
            if (t < 0.12 || t >= 0.92) {
                leg.phase = -1;
                continue;
            }
            leg.foot.getWorldPosition(anklePosition);
            if (leg.phase < 0 || t < leg.phase) {
                leg.anchor.copy(anklePosition);
                leg.heading = heading;
            }
            leg.phase = t;
            const angle = heading - leg.heading;
            const turn = Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle)));
            const { smoothstep } = THREE.MathUtils;
            const weight = smoothstep(t, 0.12, 0.28) * (1 - smoothstep(t, 0.72, 0.92)) * (1 - smoothstep(turn, 0.25, 0.82));
            if (weight <= 0.001) continue;

            // Keep the existing terrain and heel/toe heights. Stabilize the contact point in the horizontal plane.
            ankleTarget.set(leg.anchor.x - anklePosition.x, 0, leg.anchor.z - anklePosition.z).clampLength(0, 0.16);
            ankleTarget.multiplyScalar(weight).add(anklePosition);
            placeLimbEnd(leg.thigh, leg.shin, leg.foot, ankleTarget);
        }
    }
}
