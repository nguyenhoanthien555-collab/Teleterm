export function updateBicycle(motion, position, keys, stick, cameraYaw, dt, collision, yaw) {
    let x = Number(!!keys.right) - Number(!!keys.left);
    let z = Number(!!keys.backward) - Number(keys.forward || !!keys.autoRun);
    let throttle = x || z ? 1 : 0;
    const pressure = Math.hypot(stick.x, stick.y);
    if (pressure > 0.14) {
        x = stick.x;
        z = -stick.y;
        throttle = Math.min(1, (pressure - 0.14) / 0.86);
    }
    if (throttle) {
        const angle = cameraYaw + Math.atan2(x, z) - yaw;
        const error = Math.atan2(Math.sin(angle), Math.cos(angle));
        const turn = dt * (5.8 - 0.3 * motion.speed);
        yaw += Math.max(-turn, Math.min(turn, error));
        throttle *= Math.max(0, Math.cos(error));
    }
    const target = throttle * (keys.walk ? 4 : 11);
    const speed = motion.speed + Math.max(-24 * dt, Math.min(10 * dt, target - motion.speed));
    const steps = Math.max(1, Math.ceil(speed * dt / 0.14));
    const dx = Math.sin(yaw) * speed * dt / steps;
    const dz = Math.cos(yaw) * speed * dt / steps;
    const bounds = collision?.bounds;
    motion.distance = 0;
    for (let i = 0; i < steps && speed > 0; i++) {
        const { x, z } = position;
        const next = collision?.resolveCollision(x, z, x + dx, z + dz, 0.32);
        position.x = Math.max(bounds?.minX ?? -50, Math.min(bounds?.maxX ?? 60, next?.x ?? x + dx));
        position.z = Math.max(bounds?.minZ ?? -75, Math.min(bounds?.maxZ ?? 100, next?.z ?? z + dz));
        motion.distance += Math.hypot(position.x - x, position.z - z);
    }
    motion.speed = Math.min(speed, motion.distance / dt);
    return yaw;
}
