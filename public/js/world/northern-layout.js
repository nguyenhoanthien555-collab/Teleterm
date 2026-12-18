import { SUMMIT, CEDAR_WOODS } from './landmark-layout.js';

export const SUMMIT_SHRINE = { x: SUMMIT.x, z: SUMMIT.z - 1.42, radius: .93 };
export const SUMMIT_LAMPS = [
    { x: -1.46, z: -66.18 }, { x: 1.46, z: -66.18 },
    { x: 3.04, z: -61.8 }, { x: .58, z: -57.7 }
];
export const CEDAR_LAMPS = [
    { x: -26.68, z: -52.4 }, { x: -23.22, z: -55.5 },
    { x: -25.48, z: -60 }, { x: -22.52, z: -60 },
    { x: CEDAR_WOODS.x - 1.24, z: CEDAR_WOODS.z },
    { x: CEDAR_WOODS.x + 1.24, z: CEDAR_WOODS.z },
    { x: -27.34, z: -41.6 }, { x: -25.33, z: -36.8 }
];
