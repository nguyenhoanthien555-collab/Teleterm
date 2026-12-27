import {Euler, Quaternion} from 'three';

const angles = new Euler();
const deltaRotation = new Quaternion();

function clamp(value, limit) {
    return Math.max(-limit, Math.min(limit, value));
}

// The upper fabric and hem are separate joints. The hem has a softer spring and
// follows the upper fabric with a delay when the wearer accelerates or turns.
export class SkirtCloth {
    constructor(skirtBones) {
        this.panels = [];
        for (const [region, bones] of Object.entries(skirtBones)) {
            const direction = region === 'front' ? 1 : region === 'back' ? -1 : 0;
            const segment = new RegExp(`Skirt${region[0].toUpperCase()}${region.slice(1)}([12])(?:_|$)`);
            for (const bone of bones) {
                const match = bone.name.match(segment);
                if (!match || bone.name.includes('_end')) continue;
                const layer = Number(bone.name.slice(bone.name.lastIndexOf('_') + 1)) || 0;
                this.panels.push({ bone, direction, side: bone.name.includes('_L_') ? 1 : -1,
                    isHem: match[1] === '2', phase: layer * 0.37, upper: null,
                    pitch: 0, roll: 0, pitchSpeed: 0, rollSpeed: 0 });
            }
        }
        const byBone = new Map(this.panels.map(panel => [panel.bone, panel]));
        for (const panel of this.panels) panel.upper = byBone.get(panel.bone.parent) ?? null;
    }

    reset() {
        for (const panel of this.panels) {
            panel.pitch = panel.roll = panel.pitchSpeed = panel.rollSpeed = 0;
        }
    }

    step(delta, motion, pelvis, seated, landing, time, windIntensity = 1.0, thighClearance = null) {
        if (this.panels.length === 0) return;
        const yaw = motion.prevRotY;
        const sin = Math.sin(yaw);
        const cos = Math.cos(yaw);
        const { velocity, acceleration } = motion;
        const forward = velocity.x * sin + velocity.z * cos;
        const side = velocity.x * cos - velocity.z * sin;
        const forwardAccel = acceleration.x * sin + acceleration.z * cos;
        const sideAccel = acceleration.x * cos - acceleration.z * sin;
        const rotation = clamp(motion.angularVelocityY, 9);
        const mobility = seated ? 0.12 : 1;
        const wind = Number.isFinite(windIntensity) ? Math.max(0, Math.min(2.5, windIntensity)) : 1.0;
        const pitchLag = clamp((pelvis?.x ?? 0) * 0.26, 0.055);
        const rollLag = clamp((pelvis?.z ?? 0) * 0.50, 0.068);
        const flowPitch = clamp(forward * 0.036 + forwardAccel * 0.009 - pitchLag, 0.26) * mobility;
        const flowRoll = clamp(-side * 0.036 - sideAccel * 0.009 - rollLag, 0.23) * mobility;
        const airDropFlare = clamp(-velocity.y * 0.015, 0.075);
        const flare = (Math.hypot(forward, side) * 0.014 + airDropFlare + landing * 1.15) * mobility;

        const leftThighFwd = thighClearance ? Math.max(0, thighClearance.left || 0) : 0;
        const rightThighFwd = thighClearance ? Math.max(0, thighClearance.right || 0) : 0;

        for (const panel of this.panels) {
            const { direction, isHem, upper } = panel;
            const sidePanel = 1 - Math.abs(direction);
            const wake = Math.sin(time * 3.1 + direction * 1.6 + panel.side * 0.7 + panel.phase) * (isHem ? 0.018 : 0.008) * wind;
            const gustPitch = direction !== 0
                ? Math.cos(time * 2.15 + panel.phase) * (isHem ? 0.012 : 0.005) * Math.max(0, wind - 1.0) * mobility
                : 0;
            const twist = rotation * (isHem ? 0.018 : 0.012) * mobility;
            let pitch = flowPitch - direction * flare - twist * panel.side * sidePanel + gustPitch;
            const roll = flowRoll + panel.side * flare * sidePanel - twist * direction + wake;

            // Proactive front thigh clearance during high-knee sprinting, jump apex tuck, and landing squash
            if (direction === 1 && !seated && thighClearance) {
                const thighFwd = panel.side > 0 ? leftThighFwd : rightThighFwd;
                if (thighFwd > 0.16) {
                    const pushForward = -(thighFwd - 0.16) * (isHem ? 0.24 : 0.34);
                    // Prevent front fabric from lagging backward into the lifting knee/thigh
                    pitch = Math.min(pitch, pushForward);
                }
            }

            const stiffness = isHem ? 36 : 68;
            const damping = isHem ? 7.6 : 10.6;
            const gain = isHem ? 0.94 : 0.68;
            const maxPitch = isHem ? 0.32 : 0.22;
            const maxRoll = isHem ? 0.26 : 0.16;
            const pitchTarget = clamp(pitch * gain + (upper?.pitch ?? 0) * 0.22, maxPitch);
            const rollTarget = clamp(roll * gain + (upper?.roll ?? 0) * 0.22, maxRoll);
            panel.pitchSpeed = clamp(panel.pitchSpeed + ((pitchTarget - panel.pitch) * stiffness - panel.pitchSpeed * damping) * delta, 5.5);
            panel.rollSpeed = clamp(panel.rollSpeed + ((rollTarget - panel.roll) * stiffness - panel.rollSpeed * damping) * delta, 5.5);
            panel.pitch = clamp(panel.pitch + panel.pitchSpeed * delta, maxPitch + 0.08);
            panel.roll = clamp(panel.roll + panel.rollSpeed * delta, maxRoll + 0.08);
        }
    }

    apply(weight) {
        for (const panel of this.panels) {
            // Same local X then Z rotation, with one Euler sync per joint.
            deltaRotation.setFromEuler(angles.set(panel.pitch * weight, 0, panel.roll * weight, 'XYZ'));
            panel.bone.quaternion.multiply(deltaRotation);
        }
    }
}
