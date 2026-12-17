import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { KUMORIN_FLIGHTS, stairHeight } from './kumorin-layout.js';

// One seamless, seeded granite and lichen field. Local-space projection keeps
// the grain the same size on the 12 m lintel and the smaller lantern plinths.
let mineral;
function granite() {
    if (mineral) return mineral;
    const size = 256, count = size * size;
    const pixels = new Uint8Array(count * 4);
    const values = new Float32Array(count);
    let seed = 4921548;
    for (let i = 0; i < count; i++) {
        seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
        values[i] = seed / 4294967296;
    }
    function sample(x, y, step) {
        const u = x / step, v = y / step, x0 = Math.floor(u), y0 = Math.floor(v);
        const mask = size / step - 1;
        const a = (x0 & mask), b = (x0 + 1) & mask;
        const p = (y0 & mask) * size, q = ((y0 + 1) & mask) * size;
        const t = u - x0;
        return THREE.MathUtils.lerp(values[p+a]*(1-t) + values[p+b]*t,
            values[q+a]*(1-t) + values[q+b]*t, v-y0);
    }
    for (let i = 0; i < count; i++) {
        const x = i % size, y = i >> 8;
        const noise = sample(x,y,32)*.35 + sample(x,y,8)*.28 + sample(x,y,4)*.20 + values[i]*.17;
        const moss = THREE.MathUtils.smoothstep(noise, .57, .71);
        const light = THREE.MathUtils.clamp(169 + (noise-.5)*510 + (values[i]-.5)*66, 44, 255);
        pixels[4*i] = light*(1-.41*moss);
        pixels[4*i+1] = light;
        pixels[4*i+2] = light*(1-.68*moss);
        pixels[4*i+3] = 255;
    }
    mineral = new THREE.DataTexture(pixels, size, size);
    mineral.wrapS = mineral.wrapT = THREE.RepeatWrapping;
    mineral.magFilter = THREE.LinearFilter;
    mineral.minFilter = THREE.LinearMipmapLinearFilter;
    mineral.generateMipmaps = true;
    mineral.anisotropy = 4;
    mineral.needsUpdate = true;
    return mineral;
}

const slate = 0x404546, stone = 0x797c73, moss = 0x617536;
const pine = 0x49352c, brass = 0xc29552, straw = 0x9d754b, glow = 0xffc067;
function masonry(group) {
    const solids = [], lights = [], halos = [];
    function put(g, tint, x, y, z, roll = 0) {
        if (roll) g.rotateZ(roll);
        g.translate(x, y, z);
        const { position: pos, normal, uv } = g.attributes;
        const rgb = new THREE.Color(tint);
        const colors = new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3);
        for (let i = 0; i < pos.count; i++) {
            const top = Math.abs(normal.getY(i)) > .65;
            uv.setXY(i, (top || Math.abs(normal.getZ(i)) > .5 ? pos.getX(i) : pos.getZ(i)) / 2.3,
                (top ? pos.getZ(i) : pos.getY(i)) / 2.3);
            colors.setXYZ(i, rgb.r, rgb.g, rgb.b);
        }
        g.setAttribute('color', colors);
        (tint === glow ? lights : solids).push(g);
    }
    const box = (color,w,h,d,...args) => put(new THREE.BoxGeometry(w,h,d),color,...args);
    const column = (color,r1,r2,h,x,y,z,n=12,roll=0) =>
        put(new THREE.CylinderGeometry(r1,r2,h,n),color,x,y,z,roll);
    function finish() {
        for (const parts of [solids, lights]) {
            if (!parts.length) continue;
            const material = parts === lights
                ? new THREE.MeshBasicMaterial({vertexColors:true, toneMapped:false})
                : new THREE.MeshStandardMaterial({vertexColors:true, map:granite(), roughness:.74});
            const mesh = new THREE.Mesh(mergeGeometries(parts), material);
            mesh.castShadow = mesh.receiveShadow = parts === solids;
            group.add(mesh);
        }
        if (halos.length) {
            const geometry = new THREE.BufferGeometry();
            geometry.setAttribute('position',new THREE.Float32BufferAttribute(halos,3));
            const material = new THREE.PointsMaterial({
                color:0xffaf48, size:2.2, transparent:true, opacity:.38,
                depthWrite:false, blending:THREE.AdditiveBlending
            });
            material.onBeforeCompile = shader => {
                shader.fragmentShader = shader.fragmentShader.replace('#include <map_particle_fragment>',
                    'diffuseColor.a *= pow(max(0.,1.-2.*length(gl_PointCoord-.5)),3.);');
            };
            const points = new THREE.Points(geometry,material);
            group.add(points);
        }
    }
    return { box, column, put, finish, halos };
}

function lantern(m, x, y, z) {
    m.column(slate,.46,.55,.24,x,y+.10,z,8);
    m.column(stone,.2,.27,.85,x,y+.61,z,8);
    m.column(stone,.49,.22,.19,x,y+1.12,z,8);
    m.box(slate,.8,.09,.8,x,y+1.25,z);
    m.box(glow,.53,.51,.53,x,y+1.54,z);
    m.halos.push(x,y+1.54,z+.32,x,y+1.54,z-.32);
    for (const i of [-1,1]) for (const j of [-1,1]) {
        m.box(slate,.085,.55,.085,x+i*.27,y+1.54,z+j*.27);
        m.box(slate,.024,.53,.026,x+i*.09,y+1.54,z+j*.27);
    }
    m.column(slate,.62,.68,.11,x,y+1.83,z,8);
    m.column(0x45574b,.12,.65,.33,x,y+2.05,z,8);
    m.column(brass,.05,.13,.16,x,y+2.29,z,8);
}

export function buildGate(scene, x, y, z, scale = 1) {
    const gate = new THREE.Group();
    gate.name = 'KumorinTorii';
    gate.position.set(x,y,z);
    gate.scale.setScalar(scale);
    const m = masonry(gate);
    for (const sign of [-1,1]) {
        const px = 3.6*sign;
        m.column(slate,.79,.88,1.1,px,-.27,0,8);
        m.column(moss,.73,.78,.08,px,.30,0,8);
        m.column(0x535949,.59,.68,.60,px,.61,0,12);
        m.column(stone,.37,.52,7.27,px-.13*sign,4.23,0,20,sign*.038);
        m.column(slate,.55,.4,.28,px-.26*sign,7.74,0,12);
        m.box(slate,.94,.13,.97,px-.26*sign,7.9,0);
        m.box(0x505c48,.13,.18,.68,sign*3.95,6.21,0);
        lantern(m,sign*4.53,0,1.44);
    }
    m.box(stone,10.7,.48,.54,0,5.95,0);
    m.box(0x555c53,.49,2.1,.44,0,6.94,0);
    for (const [width,h,d,cy,color] of [[11.9,.49,.76,8.12,stone],[12.36,.22,1.02,8.46,slate],[12.4,.069,1.04,8.6,moss]]) {
        const lintel = new THREE.BoxGeometry(width,h,d,24);
        const p = lintel.attributes.position;
        for (let i=0;i<p.count;i++) {
            const u = p.getX(i)/6.2;
            p.setY(i,p.getY(i)+.54*u**4);
        }
        lintel.computeVertexNormals();
        m.put(lintel,color,0,cy,0);
    }
    // A braided shimenawa sags between the posts. Each tassel and folded
    // paper streamer hangs directly from the same catenary.
    const sag = x => 5.02 + .77*(x/3.4)**2;
    for (let strand=0;strand<3;strand++) {
        const points = [];
        for (let i=0;i<=144;i++) {
            const x = i/144*6.8-3.4, a = x*13+strand*2*Math.PI/3;
            points.push(new THREE.Vector3(x,sag(x)+.061*Math.cos(a),.45+.061*Math.sin(a)));
        }
        m.put(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),144,.064,5),strand ? straw : 0xc49d64,0,0,0);
    }
    for (const x of [-2.36,0,2.36]) {
        m.column(straw,.055,.19,.58,x,sag(x)-.33,.46,12);
        m.column(pine,.095,.11,.075,x,sag(x)-.18,.46,12);
    }
    for (const x of [-1.26,1.26]) for (let i=0;i<5;i++) {
        m.box(0xfffcef,.19,.352,.038,x+(i%2)*.014,sag(x)-.135-i*.219,.47,i%2 ? -.73 : .73);
    }
    m.finish();
    scene.add(gate);
    return gate;
}

// Keep every tread seam on the height field boundary. The darker backing
// closes joints while leaving an uneven ribbon of moss along the shoulders.
function paving(scene) {
    const rows = [];
    function run(a,b) {
        const n = Math.ceil((a-b)/.95);
        for (let i=0;i<n;i++) rows.push([a-(i+.5)*(a-b)/n,(a-b)/n,false]);
    }
    let end = 520;
    for (const start of KUMORIN_FLIGHTS) {
        run(end,start);
        for (let i=0;i<16;i++) rows.push([start-(i+.5)*.65,.65,true]);
        end = start-16*.65;
    }
    run(end,401);
    const rock = granite();
    const material = new THREE.MeshStandardMaterial({
        map:rock, bumpMap:rock, bumpScale:.024, roughness:.38
    });
    const slab = new THREE.BoxGeometry();
    const matrix = new THREE.Matrix4(), tint = new THREE.Color();
    const mesh = new THREE.InstancedMesh(slab,material,rows.length*12);
    mesh.name = 'CedarCauseway';
    let cursor = 0;
    function add(x,y,z,w,h,d,color,brightness=1) {
        mesh.setMatrixAt(cursor,matrix.makeScale(w,h,d).setPosition(x,y-h/2,z));
        mesh.setColorAt(cursor++,tint.setHex(color).multiplyScalar(brightness));
    }
    rows.forEach(([z,depth,step],i) => {
        const top = stairHeight(z);
        add(0,top-.027,z,10,.43,depth,0x303a2c);
        let start = -5;
        for (let j=0;j<9;j++) {
            const next = j===8 ? 5 : -5+(j+1)*10/9+.275*Math.sin(i*37+j*81);
            const x = (start+next)/2;
            const shoulder = Math.abs(x)>4;
            let dark = .88+.14*Math.cos(i*3+j*71)+.1*Math.cos(x*.86+i*.76);
            // Soft pools of light reflected in the damp stones at the waypoints.
            for (const lz of [471.44,454,440,425,417.3]) {
                const falloff = Math.max(0, 1-Math.hypot(z-lz,Math.abs(x)-4.5)/3.8);
                dark += .44*falloff;
            }
            const color = shoulder ? 0x526038 : Math.abs(x)>3 ? 0x717967 : 0x828785;
            add(x,top,z,next-start-.021,.24,depth-.015,color,dark);
            start = next;
        }
        for (const side of [-1,1]) {
            const width = .48+.29*Math.cos(i*8+side);
            add(side*(5-width/2),top+.017,z,width,.05,depth-.014,step ? moss : 0x475d30);
        }
    });
    mesh.receiveShadow = true;
    scene.add(mesh);
    const leaf = new THREE.PlaneGeometry(1.4,1.4).rotateX(-Math.PI/2).rotateY(Math.PI/4);
    const litter = new THREE.InstancedMesh(leaf,new THREE.MeshStandardMaterial({roughness:.63}),1900);
    let state = 796;
    const rand = () => (state=(1664525*state+1013904223)>>>0)/4294967296;
    for (let i=0;i<litter.count;i++) {
        const x = (i%2 ? 1 : -1)*(5-4.8*rand()**4), z = 401+rand()*119;
        matrix.makeRotationY(rand()*6.28).scale({x:.025+rand()*.043,y:1,z:.05+rand()*.08});
        matrix.setPosition(x,stairHeight(z)+.009+(Math.abs(x)>4.7 ? .017 : 0),z);
        litter.setMatrixAt(i,matrix);
        litter.setColorAt(i,tint.setHex([0x6c4b31,0x91623a,0x87904e,0x454628][i%4]));
    }
    scene.add(litter);
}

function sanctuaryHall(scene,forest) {
    const hall = new THREE.Group();
    hall.position.set(0,stairHeight(410),410);
    const m = masonry(hall);
    m.box(stone,12.6,.56,8.6,0,.25,0);
    m.box(pine,13,.26,9,0,.64,0);
    m.box(0x291d19,10.5,4,6.5,0,2.74,-.65);
    for (let i=-3;i<=3;i++) {
        m.box(pine,.34,4.8,.34,i*1.8,2.55,4.14);
        m.box(brass,.39,.135,.39,i*1.8,4.32,4.14);
        if (Math.abs(i) === 3) continue;
        m.box(i ? glow : pine,1.58,2.6,.095,i*1.8,2.45,2.64);
        for (let j=-4;j<=4;j++) m.box(pine,.065,2.8,.08,i*1.8+j*.19,2.45,2.71);
        for (let j=-3;j<=3;j++) m.box(pine,1.65,.065,.08,i*1.8,2.45+j*.38,2.72);
    }
    for (let i=0;i<4;i++) {
        m.box(i%2 ? pine : 0x714326,13.4+i*.42,.18,10+i*.32,0,4.48+i*.18,0);
    }
    // Flared eaves and copper ridge caps, silhouetted above the trees.
    for (const side of [-1,1]) {
        for (let i=0;i<15;i++) {
            const t = i/14;
            const roof = new THREE.BoxGeometry(17-t*6,.42,.56,18);
            const p = roof.attributes.position;
            for (let j=0;j<p.count;j++) p.setY(j,p.getY(j)+.88*(p.getX(j)/8.5)**4);
            roof.computeVertexNormals();
            m.put(roof,i%2 ? 0x39424a : 0x333d44,0,5.1+3.4*t*t,side*6*(1-t));
        }
        m.box(brass,.16,.17,1.12,side*5.56,8.87,0);
        m.box(pine,.23,2.9,.26,side*4.92,8.7,0,-.73*side);
        m.column(glow,.28,.28,.78,side*2.78,3.84,4.75);
        for (const y of [3.4,4.28]) m.column(slate,.32,.32,.11,side*2.78,y,4.75);
        lantern(m,side*3.85,0,7.3);
        forest.addSolid(side*3.85,417.3,.38,.38);
    }
    m.box(slate,11.2,.37,.97,0,8.69,0);
    m.box(pine,1.5,.2,1.9,0,4.42,5.21);
    m.column(brass,.26,.46,.58,0,4.06,6);
    m.column(0x65533a,.49,.48,.1,0,3.75,6);
    m.column(straw,.043,.053,2.54,0,2.53,6);
    m.column(straw,.07,.19,.4,0,1.16,6);
    m.box(pine,2.6,.85,.89,0,.425,5.19);
    for (let i=-5;i<=5;i++) m.box(brass,.065,.05,.91,i*.22,.86,5.19);
    m.finish();
    scene.add(hall);
    forest.addSolid(0,410,6.5,4.5);
    forest.addSolid(0,415.19,1.31,.46);
}

export function buildSanctuary(scene,forest) {
    paving(scene);
    for (const [z,scale] of [[508,.45],[470,1],[-470,.78]]) {
        buildGate(scene,0,forest.getWalkableHeight(0,z),z,scale);
        for (const side of [-1,1]) {
            forest.addSolid(side*3.6*scale,z,.74*scale,.74*scale);
            forest.addSolid(side*4.53*scale,z+1.44*scale,.39*scale,.39*scale);
        }
    }
    const lamps = masonry(scene);
    for (const z of [454,440,425]) {
        for (const x of [-4.55,4.55]) {
            lantern(lamps,x,stairHeight(z),z);
            forest.addSolid(x,z,.38,.38);
        }
    }
    lamps.finish();
    sanctuaryHall(scene,forest);
}
