import * as THREE from 'three';

export function randomStream(seed) {
    let s = seed >>> 0;
    return () => {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 4294967296;
    };
}

// Shared, tileable grain. Bark has long vertical fissures. Ground has a softer
// aggregate with scattered chips and patches of lighter lichen.
function grain(bark) {
    const n = 256, data = new Uint8Array(n*n*4);
    const random = randomStream(513);
    const noise = Float32Array.from({length:n*n}, random);
    const at = (x,y) => noise[(x & 255) + (y & 255) * n];
    const sample = (x,y) => {
        const i = Math.floor(x), j = Math.floor(y), u = x-i, v = y-j;
        return (at(i,j)*(1-u) + at(i+1,j)*u)*(1-v) + (at(i,j+1)*(1-u) + at(i+1,j+1)*u)*v;
    };
    for(let y=0;y<n;y++) for(let x=0;x<n;x++) {
        const u = x + (bark ? 1.7*Math.sin(y*Math.PI/128 + x*.049087) : 0);
        const v = bark ? y/14 : y;
        const value = sample(u*.5,v*.5)*.38 + sample(u*.1,v*.09)*.32 +
            sample(u,v)*.18 + random()*.12;
        const intensity = Math.min(255, (bark ? 42 : 96) + value * (bark ? 240 : 166));
        const i = (x+y*n)*4;
        data[i] = data[i+1] = data[i+2] = intensity;
        data[i+3] = 255;
    }
    const map = new THREE.DataTexture(data,n,n);
    map.generateMipmaps = true;
    map.minFilter = THREE.LinearMipMapLinearFilter;
    map.magFilter = THREE.LinearFilter;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.needsUpdate = true;
    return map;
}

// A small number of hand-shaped needle sprays become a full crown when
// arranged on angled, overlapping planes. Alpha testing writes depth.
function needleMap() {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 512;
    const ctx = canvas.getContext('2d');
    const rand = randomStream(892);
    function spray(x,y,angle,len,width,depth) {
        const dx = Math.sin(angle)*len, dy = -Math.cos(angle)*len;
        ctx.strokeStyle = depth ? '#777976' : ['#adc2a3','#d0d6c1','#98b399','#7f9d86'][Math.floor(rand()*4)];
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(x,y);
        ctx.lineTo(x+dx,y+dy);
        ctx.stroke();
        if (!depth) return;
        const count = depth === 3 ? 22 : 8;
        for (let i=0;i<count;i++) {
            const f = .08 + .89*(i+rand())/count;
            const side = i%2 ? 1 : -1;
            spray(x+dx*f,y+dy*f,angle+side*(.65+rand()*.65),
                len*(.29+rand()*.25)*(1-.78*f), Math.max(2,width*.55),depth-1);
        }
    }
    spray(256,512,0,464,14,3);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return map;
}

function cedar(near) {
    const n = near ? 12 : 6;
    const pos=[], colors=[], uv=[], indices=[];
    const profile = near ? [[-.85,1.6],[.02,1.55],[.46,1.2],[1.8,1],[11,.84],[23,.47],[32,.16]] :
        [[-1,1.12],[12,.83],[32,.16]];
    for (const [j,[y,r]] of profile.entries()) {
        for (let i=0;i<=n;i++) {
            const a = i/n*2*Math.PI;
            const k = r * (1 + .05*Math.sin(3*a) + (y<.5 ? .29*Math.cos(6*a) : 0));
            pos.push(k*Math.sin(a)+y*.019,y,k*Math.cos(a));
            const col = new THREE.Color(y<.2 ? 0x44502a : y<.9 && i%2 ? 0x5b5939 : 0x67534a);
            colors.push(...col.multiplyScalar(.83+.19*Math.sin(a*5)).toArray());
            uv.push(i/n*2,y*.18);
            const p = j*(n+1)+i;
            if (i && j) indices.push(p-n-2,p-n-1,p,p-n-2,p,p-1);
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
}

function sprays(count,fern) {
    const pos=[],uv=[],colors=[],indices=[];
    const rand = randomStream(363);
    for (let i=0;i<count;i++) {
        const f=i/count, angle=i*2.39996;
        const length = fern ? .35+rand()*.43 : (6.8+rand()*2)*(1-f*.56);
        const wing = length*(fern ? .31 : .57);
        const y = fern ? 0 : 12+f*18;
        const lift = fern ? .15+f*.66 : -1.5+f*5.8;
        const s=Math.sin(angle), c=Math.cos(angle);
        for(const t of [0,1]) for(const k of [-1,1]) {
            const r=t*length;
            pos.push(r*s+c*k*wing,y+t*lift+k*wing*.18,r*c-s*k*wing);
            uv.push((k+1)/2,t);
            const color = new THREE.Color(fern ? (t ? 0xc8d965 : 0x493f17) : (t ? 0x488157 : 0x132e2b));
            colors.push(...color.multiplyScalar(.78+rand()*.45).toArray());
        }
        const p=4*i;
        indices.push(p,p+1,p+3,p,p+3,p+2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
}

export function forestResources() {
    const bark = grain(true), floor = grain(false), leaves = needleMap();
    const surface = map => new THREE.MeshLambertMaterial({map,vertexColors:true});
    const rock = new THREE.IcosahedronGeometry(1,1);
    const rgb=[];
    const p=rock.attributes.position;
    for(let i=0;i<p.count;i++) {
        rgb.push(...new THREE.Color(p.getY(i)>.25 ? 0x64743c : 0x3a4037).toArray());
    }
    rock.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
    const needles = new THREE.MeshLambertMaterial({map:leaves,alphaTest:.31,vertexColors:true,side:THREE.DoubleSide});
    const wind = { value: 0 };
    needles.onBeforeCompile = shader => {
        shader.uniforms.windClock = wind;
        shader.vertexShader = 'uniform float windClock;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
            #include <begin_vertex>
            float phase = dot(instanceMatrix[3].xz, vec2(.07,.14));
            float sway = sin(phase+windClock*.96)+.42*sin(phase*.7+windClock*2.1);
            transformed.x += uv.y * sway * (position.y > 5. ? .25 : .045);
        `);
    };
    return {
        ground: surface(floor), stone:surface(floor), wood:surface(bark),
        needles, wind,
        rock, fern:sprays(10,true), trunk:[cedar(false),cedar(true)],
        crown:[sprays(11,false),sprays(32,false)]
    };
}
