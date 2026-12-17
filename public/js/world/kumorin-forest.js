import * as THREE from 'three';
import { forestResources, randomStream } from './kumorin-flora.js';
import { forestHeight, KUMORIN_BOUNDS, lakeRadius, LAKE_Y, trailDistance } from './kumorin-layout.js';

const CELL = 64;
const clamp = (v,a,b) => Math.max(a, Math.min(b,v));
const matrix = new THREE.Matrix4();
const color = new THREE.Color();

// Approximate the reflection of the treeline in rippled water with a view-
// dependent silhouette. No second render of the forest or depth buffer.
function lakeSurface() {
    const material = new THREE.ShaderMaterial({
        fog:true,
        uniforms:{...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),clock:{value:0}},
        vertexShader:`
            #include <fog_pars_vertex>
            varying vec3 world;
            void main(){
                world=(modelMatrix*vec4(position,1.)).xyz;
                vec4 mvPosition=viewMatrix*vec4(world,1.);
                gl_Position=projectionMatrix*mvPosition;
                #include <fog_vertex>
            }`,
        fragmentShader:`
            #include <fog_pars_fragment>
            varying vec3 world;
            uniform float clock;
            float hash(vec2 p){
                vec3 q=fract(p.xyx*.1031);
                q+=dot(q,q.yzx+33.33);
                return fract((q.x+q.y)*q.z);
            }
            float noise(vec2 p){
                vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
                return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                           mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
            }
            void main(){
                vec2 p=world.xz;
                vec3 v=normalize(cameraPosition-world);
                float edge=length((p+vec2(294.,30.))/vec2(83.,65.));
                float wave=noise(p*vec2(1.65,2.7)+clock*.38)
                    +noise(p*vec2(4.6,2.2)-clock*.29)-1.;
                vec2 sky=v.xz*37.+wave*2.;
                float reflection=noise(sky*.27)*.68+noise(sky*1.45)*.32;
                float horizon=smoothstep(.02,.29,v.y+.15*wave+.2*reflection);
                vec3 water=mix(vec3(.014,.039,.042),vec3(.17,.25,.28),horizon*reflection);
                water=mix(water,vec3(.047,.097,.085),smoothstep(.91,1.,edge));
                water+=.038*wave+.13*smoothstep(.54,.85,wave);
                gl_FragColor=vec4(max(water,vec3(.003)),1.);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
                #include <fog_fragment>
            }`
    });
    const lake=new THREE.Mesh(new THREE.CircleGeometry(1,96),material);
    lake.rotation.x=-Math.PI/2;
    lake.scale.set(103,80,1);
    lake.position.set(-294,LAKE_Y,-30);
    return lake;
}

function batch(group, geometry, material, rows) {
    if (!rows.length) return;
    const mesh = new THREE.InstancedMesh(geometry,material,rows.length);
    rows.forEach(([x,y,z,sx,sy,sz,yaw,tint],i) => {
        matrix.makeRotationY(yaw);
        matrix.scale({x:sx,y:sy,z:sz});
        matrix.setPosition(x,y,z);
        mesh.setMatrixAt(i,matrix);
        mesh.setColorAt(i,color.setScalar(tint));
    });
    mesh.computeBoundingSphere();
    group.add(mesh);
}

// Force coincident tile boundaries (including at the LOD transition).
function floorMesh(cx,cz,material) {
    const aisle = cx===0 && cz>=6 && cz<=8;
    const step = aisle ? 1 : 2;
    const n = CELL / step;
    const geo = new THREE.PlaneGeometry(CELL,CELL,n,n);
    geo.rotateX(-Math.PI/2);
    geo.translate(cx*CELL,0,cz*CELL);
    const p=geo.attributes.position, uv=geo.attributes.uv;
    const colors = new Float32Array(p.count*3);
    const dark = new THREE.Color(0x261e1a), green = new THREE.Color(0x5c742c);
    const trail = new THREE.Color(0x80705a);
    for (let i=0;i<p.count;i++) {
        const x=p.getX(i), z=p.getZ(i);
        // At the finer aisle perimeter interpolate the same coarse edge as its neighbour.
        const y=aisle && Math.abs(x)===32 && z%2!==0 ?
            .5*(forestHeight(x,z-1,false)+forestHeight(x,z+1,false)) :
            aisle && Math.abs(z-cz*CELL)===32 && x%2!==0 && (z===352 || z===544) ?
            .5*(forestHeight(x-1,z,false)+forestHeight(x+1,z,false)) : forestHeight(x,z,false);
        const patch=.5+.18*Math.sin(x*.55+Math.sin(z*.67))+.16*Math.sin(z*.65+x*.27)+.09*Math.cos(x*.32-z*.13);
        color.copy(dark).lerp(green,patch).lerp(trail,clamp((3.3-trailDistance(x,z))*.68,0,1));
        if (Math.abs(x)<7 && z>401 && z<520) color.copy(green).multiplyScalar(.44 + patch);
        if (lakeRadius(x,z)<1.1) color.setHex(0x31443e);
        color.toArray(colors,3*i);
        p.setY(i,y);
        uv.setXY(i,x*.22,z*.22);
    }
    geo.setAttribute('color',new THREE.BufferAttribute(colors,3));
    geo.computeVertexNormals();
    const floor = new THREE.Mesh(geo,material);
    floor.name='Kumorin floor';
    return floor;
}

function clearing(x,z) {
    return (Math.abs(x)<(z<425 ? 11 : 7.5) && z>395 && z<525) || lakeRadius(x,z)<1.12 ||
        Math.hypot(x,z+470)<31 || Math.hypot(x-356,z+30)<48 ||
        Math.hypot(x,z-235)<35;
}

export class KumorinForest {
    constructor(scene) {
        this.scene=scene;
        this.bounds=KUMORIN_BOUNDS;
        this.solids=[];
        this.cells=new Map();
        this.resources=forestResources();
        this.lastCell='';
        this.pending=[];
        this.lake=lakeSurface();
        scene.add(this.lake);
        const shore=[], rand=randomStream(18957);
        for(let i=0;i<215;i++) {
            const angle=rand()*Math.PI*2;
            const radius=.92+rand()*.104, size=.16+rand()**3*1.7;
            const x=-294+Math.cos(angle)*83*radius, z=-30+Math.sin(angle)*65*radius;
            if(Math.abs(z+30)<7) continue;
            shore.push([x,forestHeight(x,z)-.08,z,size,size*.52,size*.6,angle,.5+rand()*.54]);
        }
        batch(scene,this.resources.rock,this.resources.stone,shore);
    }

    getWalkableHeight(x,z) {
        if (x >= -223 && x <= -207 && Math.abs(z+30) <= 2) return 18.42;
        return forestHeight(x,z);
    }
    getTerrainHeight(x,z) { return this.getWalkableHeight(x,z); }
    addSolid(x,z,halfX,halfZ) { this.solids.push({x,z,halfX,halfZ}); }

    buildCell(cx,cz,near) {
        const group = new THREE.Group();
        group.name = 'Cedar grove '+cx+','+cz;
        const rand = randomStream(Math.imul(cx+23,32452843)^Math.imul(cz+13,49979687));
        const trunks=[], crowns=[], rocks=[], ferns=[], colliders=[];
        const r=this.resources;
        const addFern = (x,z,size) => {
            if (Math.abs(x)<5.15 && z>=400 && z<=521 || trailDistance(x,z)<2 || lakeRadius(x,z)<1.09) return;
            ferns.push([x,forestHeight(x,z)-.055,z,size,size,size,rand()*6.28,.75+rand()*.6]);
        };
        const addRock = (x,z,size) => {
            if (Math.abs(x)<5.15 && z>=400 && z<=521 || trailDistance(x,z)<2 || lakeRadius(x,z)<1.08) return;
            rocks.push([x,forestHeight(x,z)-size*.1,z,size,size*(.45+.28*rand()),size*.83,rand()*6.28,.67+rand()*.52]);
        };
        group.add(floorMesh(cx,cz,r.ground));
        // Same RNG stream for the trunk positions on every device and LOD.
        const count=11;
        for(let i=0;i<count*count;i++) {
            const x=(cx-.5+(i%count+.12+rand()*.76)/count)*CELL;
            const z=(cz-.5+(Math.floor(i/count)+.12+rand()*.76)/count)*CELL;
            const width=.32+rand()**2*.63;
            const scale=.91+rand()*.58;
            if(clearing(x,z) || trailDistance(x,z)<4.3 || rand()<.085) continue;
            const y=forestHeight(x,z);
            const yaw=rand()*Math.PI*2;
            trunks.push([x,y,z,width,scale,width,yaw,.64+rand()*.61]);
            crowns.push([x,y,z,1,scale,1,yaw,.6+rand()*.69]);
            colliders.push({x,z,radius:width*1.27});
        }
        for(const [x,,z,w] of trunks) {
            if (!near) continue;
            addRock(x+w,z-w,w*1.17);
            addFern(x-w,z+w,.65+rand());
            addFern(x+w,z+w,1+rand()*.8);
        }
        if(near) {
            for(let i=0;i<180;i++) {
                const x=(cx-.5+rand())*CELL, z=(cz-.5+rand())*CELL;
                addFern(x,z,.46+rand()*.77);
                if(i%4===0) addRock(x+.4,z,.21+rand()*.53);
            }
            // Let the moss creep up to the walkway, never into the clear lane.
            if(cx===0 && cz>=6 && cz<=8) {
                for(let i=0;i<160;i++) {
                    const z=(cz-.5+rand())*CELL;
                    if(z<401 || z>520) continue;
                    const x=(i%2 ? 1 : -1)*(5.32+rand()*4.5);
                    addFern(x,z,.6+rand());
                    if(i%3===0) addRock(x,z,.3+rand()*.6);
                }
            }
        }
        batch(group,r.trunk[+near],r.wood,trunks);
        batch(group,r.crown[+near],r.needles,crowns);
        batch(group,r.rock,r.stone,rocks);
        batch(group,r.fern,r.needles,ferns);
        this.scene.add(group);
        return {group,near,colliders,x:cx*CELL,z:cz*CELL};
    }

    removeCell(key) {
        const cell=this.cells.get(key);
        if(!cell) return;
        cell.group.removeFromParent();
        for(const mesh of cell.group.children) {
            if(mesh.isInstancedMesh) mesh.dispose();
            else mesh.geometry.dispose();
        }
        this.cells.delete(key);
    }

    update(delta, position) {
        this.resources.wind.value+=delta;
        this.lake.material.uniforms.clock.value+=delta;
        const x=Math.round(position.x/CELL), z=Math.round(position.z/CELL);
        const center=x+','+z;
        const firstLoad=!this.lastCell || !this.cells.has(center);
        if(center!==this.lastCell) {
            this.lastCell=center;
            const keep=new Set();
            this.pending.length=0;
            for(let i=-3;i<=3;i++) for(let j=-3;j<=3;j++) {
                const d=i*i+j*j;
                if(d>13) continue;
                const near=d<=2;
                const key=(x+i)+','+(z+j);
                keep.add(key);
                if(this.cells.get(key)?.near===near) continue;
                this.pending.push({cx:x+i,cz:z+j,key,d,near});
            }
            for(const key of this.cells.keys()) if(!keep.has(key)) this.removeCell(key);
            this.pending.sort((a,b)=>b.d-a.d);
        }
        let budget=firstLoad ? 9 : 2;
        while(this.pending.length) {
            if (--budget<0) break;
            const {cx,cz,key,near}=this.pending.pop();
            this.removeCell(key);
            this.cells.set(key,this.buildCell(cx,cz,near));
        }
        // Beyond the fog horizon, skip issuing draw calls even on wide camera angles.
        for (const cell of this.cells.values()) {
            const dx = Math.max(0, Math.abs(position.x-cell.x)-32);
            const dz = Math.max(0, Math.abs(position.z-cell.z)-32);
            cell.group.visible = dx*dx+dz*dz < 186*186;
        }
    }

    resolveCollision(oldX,oldZ,x,z,radius=.28) {
        const cx=Math.round(x/CELL), cz=Math.round(z/CELL);
        for(let i=cx-1;i<=cx+1;i++) for(let j=cz-1;j<=cz+1;j++) {
            if(Math.abs(x-CELL*i)>35 || Math.abs(z-CELL*j)>35) continue;
            const cell=this.cells.get(i+','+j);
            if(!cell) continue;
            for(const tree of cell.colliders) {
                const dx=x-tree.x, dz=z-tree.z, r=tree.radius+radius;
                const sq=dx*dx+dz*dz;
                if(sq<r*r) {
                    const f=r/Math.sqrt(sq || 1);
                    x=tree.x+(sq ? dx*f : r);
                    z=tree.z+dz*f;
                }
            }
        }
        for(const solid of this.solids) {
            const dx=x-solid.x,dz=z-solid.z;
            const rx=solid.halfX+radius,rz=solid.halfZ+radius;
            if(Math.abs(dx)>=rx || Math.abs(dz)>=rz) continue;
            if (rx-Math.abs(dx)<rz-Math.abs(dz)) x=solid.x+(Math.sign(oldX-solid.x)||1)*rx;
            else z=solid.z+(Math.sign(oldZ-solid.z)||1)*rz;
        }
        const d=lakeRadius(x,z);
        if (oldX < -208 && oldX >= -223 && Math.abs(oldZ+30) <= 2 && d < 1.016) {
            x=Math.max(-223+radius,x);
            z=clamp(z,-32+radius,-28-radius);
        } else if(d<1.016 && !(x>=-223+radius && Math.abs(z+30)<=2-radius)) {
            x=-294+(d ? (x+294)*1.016/d : 83*1.016);
            z=-30+(d ? (z+30)*1.016/d : 0);
        }
        return {x:clamp(x,-600,600),z:clamp(z,-600,600)};
    }

    cameraClearance(focus,direction,distance) {
        for(let t=.25;t<distance;t+=.27) {
            const x=focus.x+direction.x*t,z=focus.z+direction.z*t;
            if(focus.y+direction.y*t < forestHeight(x,z)+.21) return t-.2;
            const hit=this.resolveCollision(x,z,x,z,.18);
            if(lakeRadius(x,z)>1.016 && (x!==hit.x || z!==hit.z)) return Math.max(.16,t-.16);
        }
        return distance;
    }
}
