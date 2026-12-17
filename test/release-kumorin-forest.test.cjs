const test = require('node:test');
const assert = require('node:assert/strict');
const { KumorinForest } = require('../public/js/world/kumorin-forest.js');
const { forestHeight, KUMORIN_FLIGHTS, stairHeight, trailX, lakeRadius, LAKE_Y } = require('../public/js/world/kumorin-layout.js');

test('Kumorin has level landings, 48 shallow treads, accessible trails and a lake matching the fishing ellipse', () => {
    assert.equal(forestHeight(0,500),0);
    for (const [j,start] of KUMORIN_FLIGHTS.entries()) {
        for(let i=0;i<16;i++) {
            const z=start-(i+.5)*.65;
            assert.equal(forestHeight(4.9,z),.15*(16*j+i+1));
            assert.ok(forestHeight(0,z,false)<stairHeight(z));
        }
    }
    for(const sign of [-1,1]) {
        for(let z=401;z>=-470;z--) {
            const h=forestHeight(trailX(z,sign),z);
            const next=forestHeight(trailX(z-1,sign),z-1);
            assert.ok(Math.abs(next-h)<1, 'trail elevation jump at '+z);
            assert.ok(h>=0 && h<150);
        }
        assert.equal(forestHeight(-294+83*sign,-30),LAKE_Y);
        assert.equal(forestHeight(-294,-30+65*sign),LAKE_Y);
    }
});

test('cedars stream deterministically, release old cells and admit the camera along the main aisle', async () => {
    const { Scene }=await import('three');
    const forest=new KumorinForest(new Scene());
    const arrive=position=>{
        forest.update(0,position);
        while(forest.pending.length) forest.update(.016,position);
        assert.ok(forest.cells.size<=45);
    };
    arrive({x:0,z:500});
    const first=forest.cells.get('0,8');
    assert.ok(first.colliders.length>60);
    assert.ok(first.colliders.every(t=>t.z>525 || Math.abs(t.x)>7));
    const tree=first.colliders[0];
    const p=forest.resolveCollision(tree.x+1,tree.z,tree.x,tree.z);
    assert.ok(p.x-tree.x>tree.radius);
    assert.equal(forest.cameraClearance({x:0,y:1.6,z:500},{x:0,y:0,z:1},7),7);
    const shore=forest.resolveCollision(-202,-30,-294,-30);
    assert.ok(lakeRadius(shore.x,shore.z)>1);
    assert.equal(forest.getWalkableHeight(-219,-30),18.42);
    assert.equal(forest.resolveCollision(-220,-30,-220.1,-30).x,-220.1);
    assert.ok(forest.resolveCollision(-220,-31.7,-220,-32.1).z>-32);
    assert.ok(forest.resolveCollision(-222.7,-30,-223.2,-30).x>-223);
    forest.addSolid(2,494,.7,.7);
    assert.ok(forest.resolveCollision(2,495,2,494).z>494.7);
    arrive({x:-440,z:-410});
    assert.equal(first.group.parent,null);
    arrive({x:0,z:500});
    assert.deepEqual(forest.cells.get('0,8').colliders,first.colliders);
});
