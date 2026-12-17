import * as THREE from 'three';
import { WaterTextureGenerator } from './water-texture-generator.js?v=37';

// Build each kind of bank detail in one draw per region.
export function instances(group, name, geometry, entries, material = new THREE.MeshStandardMaterial({ roughness: 0.92 })) {
    if (!entries.length) return;
    const mesh = new THREE.InstancedMesh(geometry, material, entries.length);
    const transform = new THREE.Object3D();
    const tint = new THREE.Color();
    entries.forEach(([x, y, z, sx, sy, sz, color, yaw = 0, tilt = 0], i) => {
        transform.position.set(x, y, z);
        transform.rotation.set(0, yaw, tilt);
        transform.scale.set(sx, sy, sz);
        transform.updateMatrix();
        mesh.setMatrixAt(i, transform.matrix);
        mesh.setColorAt(i, tint.set(color));
    });
    mesh.name = name;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
}

export function dressBank(group, points, name, hot = false) {
    const palette = hot ? [0x605c55, 0x776a5b, 0x474649, 0x857866] : [0x6a715e, 0x696659, 0x575c57, 0x868476];
    const rocks = [], reeds = [];
    points.forEach(([x, y, z, radius], i) => {
        const yaw = i * 2.399;
        const height = radius * (0.56 + 0.31 * Math.sin(i * 1.24));
        rocks.push([x, y + height * 0.19, z, radius * 1.27, height, radius * 0.81, palette[i % 4], yaw, 0.19 * Math.cos(i)]);
        rocks.push([x + radius * 0.74, y, z + radius * 0.43, radius * 0.56, radius * 0.32, radius * 0.54, palette[(i + 1) % 4], -yaw]);
        if (i % 3 === 1) return;
        for (let j = 0; j < (radius < .2 ? 5 : 10); j++) {
            const angle = j * 2.4;
            const length = radius * (0.83 + 0.61 * Math.sin(i + j * 1.67));
            const spread = radius * 0.34;
            reeds.push([x - radius * 0.72 + spread * Math.cos(angle), y + length * 0.36,
                z + radius * 0.34 + spread * Math.sin(angle), 0.043, length, 0.025,
                [0x687e36, 0x9cae53, 0xc0b466, 0x48734b][j % 4], angle, 0.69 * Math.sin(j + yaw)]);
        }
    });
    instances(group, name, new THREE.IcosahedronGeometry(1, 0), rocks);
    instances(group, name + 'Reeds', new THREE.ConeGeometry(1, 1, 4, 1, true), reeds);
}

export function poolBank(pool, hot) {
    const points = [];
    for (let i = 0; i < 36; i++) {
        const a = i * Math.PI / 18;
        const offset = 0.13 * Math.sin(5 * a);
        const x = pool.center.x + Math.cos(a) * (pool.radiusX + offset);
        const z = pool.center.z + Math.sin(a) * (pool.radiusZ + offset);
        // Leave the onsen entrance, drum bridge, and cascade unobstructed.
        if (hot ? Math.sin(a) > 0.965 || Math.cos(a) > 0.96 : Math.abs(x - 40.55) < 0.7 && z < -29) continue;
        const y = Math.max(pool.center.y - 0.035, pool.terrain.getTerrainHeight(x, z));
        points.push([x, y, z, 0.49 + 0.14 * Math.sin(3 * a) + 0.09 * Math.cos(i * 1.58)]);
    }
    dressBank(pool.group, points, hot ? 'OnsenBasaltStones' : 'KoiMossStones', hot);
}

// CircleGeometry UVs stay radial after the mesh is stretched to match the carved basin.
export function poolMaterial(hot) {
    const { normalMap } = WaterTextureGenerator.getSharedTextures(THREE);
    return new THREE.ShaderMaterial({
        uniforms: {
            clock: { value: 0 }, daylight: { value: 1 }, ripples: { value: normalMap },
            deep: { value: new THREE.Color(hot ? 0x2b837e : 0x15535e) },
            edge: { value: new THREE.Color(hot ? 0x86c6ad : 0x68a898) }
        },
        vertexShader: `
            varying vec2 radial;
            varying vec3 eye;
            void main(){
                radial = uv * 2.0 - 1.0;
                vec4 world = modelMatrix * vec4(position, 1.);
                eye = cameraPosition - world.xyz;
                gl_Position = projectionMatrix * viewMatrix * world;
            }`,
        fragmentShader: `
            varying vec2 radial;
            varying vec3 eye;
            uniform sampler2D ripples;
            uniform vec3 deep, edge;
            uniform float clock, daylight;
            void main(){
                vec2 scroll = clock * vec2(.024, .013);
                vec2 wave = texture2D(ripples, radial * 1.2 + scroll).rg
                    + texture2D(ripples, radial.yx * 1.75 - scroll).gr - 1.;
                float rim = smoothstep(.52, 1.03, length(radial) + wave.x * .06);
                vec3 normal = normalize(vec3(wave.x * .16, 1., wave.y * .16));
                float reflection = pow(1. - clamp(dot(normal,normalize(eye)), 0., 1.), 3.);
                vec3 tint = mix(deep, edge, rim);
                tint += vec3(.45,.75,.79) * (.28 * reflection + .09 * smoothstep(.55,.88,wave.y));
                gl_FragColor = vec4(tint * daylight, .72 + .12 * rim);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
            }`,
        transparent: true, depthWrite: false
    });
}

export function updatePool(mesh, time, hour) {
    const uniforms = mesh.material.uniforms;
    uniforms.clock.value = time % 3600;
    const sun = Math.cos(((hour ?? 12) - 12) * Math.PI / 12);
    uniforms.daylight.value = 0.27 + 0.73 * THREE.MathUtils.smoothstep(sun, -0.24, 0.27);
}
