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
const kneeForward = new THREE.Vector3();
const solePoint = new THREE.Vector3();
// Sakura Alice outsole in ankle space, from the heel to the upturned tip.
// Each section stores longitudinal position, height and half-width.
const outsole = [
    [-.046,-.065,.015], [-.039,-.0855,.018], [-.018,-.0855,.026], [.03,-.084,.029],
    [.067,-.084,.035], [.083,-.0835,.035], [.104,-.081,.026], [.121,-.0775,.015],
    [.121,-.054,.012]
];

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

    fitBoots(groundHeight, heading, resting) {
        kneeForward.set(Math.sin(heading),0,Math.cos(heading));
        for (const leg of this.feet) {
            const foot = leg.foot;
            foot.getWorldPosition(ankleTarget);
            const contact = resting ? 1 : THREE.MathUtils.smoothstep(leg.phase,.12,.32) *
                (1-THREE.MathUtils.smoothstep(leg.phase,.64,.92));
            if (contact > 0) {
                solePoint.set(0,-.085,-.02).applyMatrix4(foot.matrixWorld);
                const heel = groundHeight(solePoint.x,solePoint.z);
                const x = solePoint.x, z = solePoint.z;
                solePoint.set(0,-.085,.095).applyMatrix4(foot.matrixWorld);
                const rise = groundHeight(solePoint.x,solePoint.z)-heel;
                const span = Math.hypot(solePoint.x-x,solePoint.z-z);
                // Follow continuous grades while keeping the foot level across stair edges.
                if (Math.abs(rise) < .06 && span > .04 && Math.abs(rise) > .001) {
                    const pitch = Math.atan2(rise,span);
                    foot.rotateX(-THREE.MathUtils.clamp(pitch,-.24,.24)*contact);
                    foot.updateWorldMatrix(false,false);
                }
            }
            let lift = -Infinity, high = -Infinity, low = Infinity, edge = 0;
            for (let i=0;i<outsole.length;i++) {
                const section = outsole[i];
                for (let sign=-1;sign<=1;sign+=2) {
                    solePoint.set(sign*section[2],section[1],section[0]).applyMatrix4(foot.matrixWorld);
                    const y = groundHeight(solePoint.x,solePoint.z);
                    low = Math.min(low,y);
                    high = Math.max(high,y);
                    if (y-solePoint.y > lift) {
                        lift = y-solePoint.y;
                        edge = section[0];
                    }
                }
            }
            // Raise immediately when a toe reaches the next tread. Never pull
            // a swinging boot down or shift the gameplay collider.
            if (!Number.isFinite(lift)) continue;
            let correction = THREE.MathUtils.clamp(lift+.002,-.02*contact,.31);
            if (Math.abs(correction) < .0005) continue;
            // Seat the boot just inside the high tread when only its rounded
            // extremity touches the edge of the riser.
            if (high-low > .08 && correction > 0 && (edge < -.03 || edge > .10)) {
                const inset = edge < 0 ? -.012 : .012;
                ankleTarget.addScaledVector(kneeForward,inset);
                // Moving the rim onto the tread can also bring the lower
                // part of the heel or ball across the vertical face.
                for (let i=0;i<outsole.length;i++) {
                    const section = outsole[i];
                    if (edge < 0 ? section[0] > 0 : section[0] < .06) continue;
                    for (let sign=-1;sign<=1;sign+=2) {
                        solePoint.set(sign*section[2],section[1],section[0]).applyMatrix4(foot.matrixWorld)
                            .addScaledVector(kneeForward,inset);
                        correction = Math.max(correction,groundHeight(solePoint.x,solePoint.z)-solePoint.y+.002);
                    }
                }
            }
            ankleTarget.y += Math.min(.31,correction);
            placeLimbEnd(leg.thigh,leg.shin,foot,ankleTarget,true,kneeForward);
        }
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
