export const WALK_SPEED = 2.15;
export const JOG_SPEED = 3.8;
export const SPRINT_SPEED = 7.2;
export const STICK_DEAD_ZONE = 0.14;

export function getGaitSpeed(speed) {
    if (speed <= WALK_SPEED) return 0.45 * speed / WALK_SPEED;
    return Math.min(1, 0.45 + 0.55 * (speed - WALK_SPEED) / (SPRINT_SPEED - WALK_SPEED));
}

export class PlayerLocomotion {
    constructor() {
        this.reset();
    }

    reset() {
        this.velocityX = 0;
        this.velocityZ = 0;
        this.distance = 0;
        this.speed = 0;
        this.acceleration = 0;
        this.facing = null;
        this.turnSpeed = 0;
    }

    update(position, keys, stick, cameraYaw, delta, grounded, collision, heading) {
        if (delta <= 0) return;

        let x = Number(keys.right) - Number(keys.left);
        let z = Number(keys.backward) - Number(keys.forward || !!keys.autoRun);
        let magnitude = Math.hypot(x, z);
        let pace = keys.walk ? WALK_SPEED : keys.sprint || keys.autoRun ? SPRINT_SPEED : JOG_SPEED;

        const stickMagnitude = Math.hypot(stick.x, stick.y);
        if (stickMagnitude > STICK_DEAD_ZONE) {
            const pressure = Math.min(1, (stickMagnitude - STICK_DEAD_ZONE) / (1 - STICK_DEAD_ZONE));
            const run = Math.max(0, (pressure - 0.8) * 5);
            x = stick.x;
            z = -stick.y;
            magnitude = stickMagnitude;
            pace = keys.sprint ? SPRINT_SPEED * pressure : JOG_SPEED * pressure + (SPRINT_SPEED - JOG_SPEED) * run * run;
        }

        const sinYaw = Math.sin(cameraYaw);
        const cosYaw = Math.cos(cameraYaw);
        const directionX = magnitude ? (x * cosYaw + z * sinYaw) / magnitude : 0;
        const directionZ = magnitude ? (z * cosYaw - x * sinYaw) / magnitude : 0;
        const intent = magnitude ? Math.atan2(directionX, directionZ) : null;
        const alignment = intent !== null && heading !== undefined ? Math.cos(intent - heading) : 1;
        // Brake into a sharp turn and build speed again as the body faces the exit.
        const steering = grounded ? Math.max(0, Math.min(1, (alignment + 0.35) / 0.89)) : 1;
        const strideScale = steering * steering * (3 - 2 * steering);
        const targetX = directionX * pace * strideScale;
        const targetZ = directionZ * pace * strideScale;
        const reversing = magnitude > 0 && (this.velocityX * directionX + this.velocityZ * directionZ < 0);
        const stopping = !magnitude;
        // Crisp acceleration launch, tactile coast-to-stop deceleration, and ultra-responsive reversal braking
        const response = grounded
            ? (reversing ? 24 : (stopping ? 17.5 : 14 + 9 * (1 - strideScale)))
            : (magnitude ? 4 : 2.1);
        const blend = 1 - Math.exp(-response * delta);

        // Integrate the eased velocity so short taps travel the same distance at different frame rates.
        const dx = targetX * delta + (this.velocityX - targetX) * blend / response;
        const dz = targetZ * delta + (this.velocityZ - targetZ) * blend / response;
        this.velocityX += (targetX - this.velocityX) * blend;
        this.velocityZ += (targetZ - this.velocityZ) * blend;

        const oldX = position.x;
        const oldZ = position.z;
        const prevSpeed = this.speed;
        let slid = false;
        if (Math.hypot(dx, dz) > 0.0001) {
            const nextX = oldX + dx;
            const nextZ = oldZ + dz;
            const resolved = collision ? collision.resolveCollision(oldX, oldZ, nextX, nextZ) : null;
            const bounds = collision?.bounds;
            position.x = Math.max(bounds?.minX ?? -50, Math.min(bounds?.maxX ?? 60, resolved?.x ?? nextX));
            position.z = Math.max(bounds?.minZ ?? -75, Math.min(bounds?.maxZ ?? 100, resolved?.z ?? nextZ));
            if (Math.abs(position.x - nextX) > 0.0001) {
                this.velocityX = 0;
                slid = true;
            }
            if (Math.abs(position.z - nextZ) > 0.0001) {
                this.velocityZ = 0;
                slid = true;
            }
        } else if (!magnitude) {
            this.velocityX = 0;
            this.velocityZ = 0;
        }

        const movedX = position.x - oldX;
        const movedZ = position.z - oldZ;
        this.distance = Math.min(Math.hypot(movedX, movedZ), SPRINT_SPEED * delta);
        this.speed = this.distance / delta;
        this.acceleration = Math.max(-24, Math.min(24, (this.speed - prevSpeed) / delta));
        this.facing = this.speed > 0.12 && (!grounded || slid || intent === null)
            ? Math.atan2(movedX, movedZ) : intent;
    }

    turn(yaw, delta, grounded) {
        const diff = this.facing === null ? 0 : this.facing - yaw;
        const angle = Math.atan2(Math.sin(diff), Math.cos(diff));
        const maxSpeed = grounded ? 8.5 : 5.5;
        const targetSpeed = Math.max(-maxSpeed, Math.min(maxSpeed, angle * 12));
        const blend = 1 - Math.exp(-delta * (grounded ? 18 : 10));
        this.turnSpeed += (targetSpeed - this.turnSpeed) * blend;
        const step = this.turnSpeed * delta;
        if (this.facing !== null && Math.sign(step) === Math.sign(angle) && Math.abs(step) >= Math.abs(angle)) {
            this.turnSpeed = 0;
            return yaw + angle;
        }
        return yaw + step;
    }
}
