function createCityLandmarks({THREE, mergeGeometries, buildings, names, roofs, project, contains, addCircle, addSegment, stoneSurface, stoneTile=2}) {
  const TAU = Math.PI * 2;
  const group = new THREE.Group();
  group.name = 'Detailed landmarks';
  const stone = new THREE.MeshStandardMaterial({vertexColors: true, roughness: 0.87,
    map:stoneSurface?.color ?? null,normalMap:stoneSurface?.normal ?? null,normalScale:new THREE.Vector2(0.34,0.34)});
  stone.name = 'Landmarks · photographed masonry';
  if(stone.map){
    stone.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`vec3 stoneTint=diffuseColor.rgb;
        #include <map_fragment>
        diffuseColor.rgb=mix(stoneTint,diffuseColor.rgb*1.68,0.72);`);
    };
  }else stone.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 vStonePosition;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvStonePosition=position;');
    shader.fragmentShader='varying vec3 vStonePosition;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 stoneCell=floor(vStonePosition*15.0);
      float stoneGrain=fract(sin(dot(stoneCell,vec3(17.17,51.49,29.71)))*12657.3);
      float stoneDistance=max(length(dFdx(vStonePosition)),length(dFdy(vStonePosition)));
      float mottling=sin(vStonePosition.x*1.7+vStonePosition.z*2.3+sin(vStonePosition.y*0.49));
      diffuseColor.rgb*=1.0+0.018*mottling+(stoneGrain-0.5)*0.047*(1.0-smoothstep(0.03,0.16,stoneDistance));
    `);
  };
  const metal = new THREE.MeshStandardMaterial({vertexColors: true, roughness: 0.44, metalness: 0.38});
  const windows = new THREE.MeshStandardMaterial({vertexColors: true, roughness: 0.35, emissive: 0xe1b883, emissiveIntensity: 0});
  const plaster = new THREE.MeshStandardMaterial({vertexColors: true, roughness: 0.94,
    emissive:0xd8ccbd,emissiveIntensity:0.08});
  plaster.name = 'Landmarks · painted vault plaster';
  const ashlar = new THREE.MeshStandardMaterial({vertexColors: true, roughness: 0.91});
  ashlar.name = 'Landmarks · smooth passage limestone';
  const clockFaces = [], omitted = new Set(), styles = new Map();
  const clockHands = [];
  let fountain, towerFootprint, somersetPassage;

  const limestone = 0xc7bba5, lightStone = 0xd6cbb7, shadeStone = 0x9e9280;
  const towerStone = 0xb8a582, towerTrim = 0xccb590, lead = 0x41494c, gold = 0xaa8a47;
  const darkGlass = 0x333b40, iron = 0x39434a;

  function masonryUV(geometry) {
    const {position,normal}=geometry.attributes;
    const uv=new Float32Array(position.count*2);
    for(let i=0;i<position.count;i+=3){
      const nx=normal.getX(i)+normal.getX(i+1)+normal.getX(i+2);
      const ny=normal.getY(i)+normal.getY(i+1)+normal.getY(i+2);
      const nz=normal.getZ(i)+normal.getZ(i+1)+normal.getZ(i+2);
      const top=Math.abs(ny)>Math.max(Math.abs(nx),Math.abs(nz));
      const side=Math.abs(nx)>Math.abs(nz);
      for(let j=i;j<i+3;j++){
        const u=top?position.getX(j):side?-Math.sign(nx)*position.getZ(j):Math.sign(nz)*position.getX(j);
        const v=top?-Math.sign(ny)*position.getZ(j):position.getY(j);
        uv[j*2]=u/stoneTile;uv[j*2+1]=v/stoneTile;
      }
    }
    geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  }

  function bounds(ring) {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [x,z] of ring) {
      x0 = Math.min(x0,x); x1 = Math.max(x1,x);
      z0 = Math.min(z0,z); z1 = Math.max(z1,z);
    }
    return {x0,x1,z0,z1,x:(x0+x1)/2,z:(z0+z1)/2};
  }

  function within(part, site, margin) {
    return part.x0 >= site.x0-margin && part.x1 <= site.x1+margin &&
      part.z0 >= site.z0-margin && part.z1 <= site.z1+margin;
  }

  // Each landmark shares its materials across merged meshes. Local +Z faces the street.
  function model(name, x, z, yaw = 0) {
    const root = new THREE.Group(), materials = new Map();
    root.name = name;
    root.position.set(x,0,z);
    root.rotation.y = yaw;
    group.add(root);
    function frame(tx=0, tz=0, angle=0) {
      const matrix = new THREE.Matrix4().makeRotationY(angle).setPosition(tx,0,tz);
      function mesh(geometry, color, mat=stone) {
        const geo = geometry.index ? geometry.toNonIndexed() : geometry;
        if (geo !== geometry) geometry.dispose();
        geo.applyMatrix4(matrix);
        if(mat===stone&&(stone.map||stone.normalMap))masonryUV(geo);
        else geo.deleteAttribute('uv');
        const tint = new THREE.Color(color), count = geo.attributes.position.count;
        const values = new Float32Array(count*3);
        for (let i=0; i<count; i++) tint.toArray(values,i*3);
        geo.setAttribute('color',new THREE.BufferAttribute(values,3));
        if (!materials.has(mat)) materials.set(mat,[]);
        materials.get(mat).push(geo);
      }
      const box = (w,h,d,x,y,z,c,mat) => mesh(new THREE.BoxGeometry(w,h,d).translate(x,y,z),c,mat);
      function round(top,base,h,x,y,z,c,mat,segments=24) {
        const geo = new THREE.CylinderGeometry(top,base,h,segments);
        if (segments===4) geo.rotateY(Math.PI/4);
        mesh(geo.translate(x,y,z),c,mat);
      }
      function profile(points,x,z,c,mat,segments=32) {
        mesh(new THREE.LatheGeometry(points.map(p=>new THREE.Vector2(...p)),segments).translate(x,0,z),c,mat);
      }
      function beam(from,to,radius,c,mat,segments=6) {
        const a=new THREE.Vector3(...from), b=new THREE.Vector3(...to), axis=b.clone().sub(a);
        const mid=a.lerp(b,0.5), rot=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),axis.clone().normalize());
        mesh(new THREE.CylinderGeometry(radius,radius,axis.length(),segments).applyQuaternion(rot).translate(mid.x,mid.y,mid.z),c,mat);
      }
      function shape(points,depth,x,y,z,color,mat) {
        const path = new THREE.Shape(points.map(p=>new THREE.Vector2(...p)));
        const geo = depth ? new THREE.ExtrudeGeometry(path,{depth,bevelEnabled:false}) : new THREE.ShapeGeometry(path);
        mesh(geo.translate(x,y,z),color,mat);
      }
      return {mesh,box,round,profile,beam,shape};
    }
    function finish() {
      for (const [mat,parts] of materials) {
        const merged = mergeGeometries(parts);
        parts.forEach(geo=>geo.dispose());
        const mesh = new THREE.Mesh(merged,mat);
        mesh.castShadow = mat!==windows;
        mesh.receiveShadow = true;
        root.add(mesh);
      }
    }
    return {root,frame,finish};
  }

  function archPoints(width, height, rise, pointed) {
    const points=[[-width/2,0],[width/2,0]];
    for (let i=0; i<=16; i++) {
      const t=1-i/8;
      const crown=pointed ? Math.pow(1-Math.abs(t),0.63) : Math.sqrt(1-t*t);
      points.push([t*width/2,height-rise+rise*crown]);
    }
    return points;
  }

  function opening(face,x,y,z,w,h,rise,{pointed=false,frame=lightStone,fill=darkGlass,border=0.20,lit=false}={}) {
    face.shape(archPoints(w+2*border,h+border,rise+border,pointed),0.11,x,y,z,frame);
    face.shape(archPoints(w,h,rise,pointed),0,x,y+0.012,z+0.12,fill,lit?windows:stone);
  }

  function column(face,x,y,z,r,h,color=limestone,material=stone) {
    face.box(r*2.55,0.27,r*2.55,x,y+0.135,z,color,material);
    face.profile([[r*1.22,y+0.27],[r*1.22,y+0.40],[r*1.04,y+0.54],[r,y+0.66],
      [r*0.84,y+h-0.71],[r*0.95,y+h-0.53],[r*1.18,y+h-0.33],[r*1.23,y+h-0.16]],x,z,color,material,12);
    face.box(r*2.6,0.18,r*2.6,x,y+h-0.09,z,color,material);
  }

  function cornice(face,w,y,d,z,color=lightStone) {
    face.box(w,0.25,d,0,y-0.25,z,color);
    face.box(w+0.22,0.20,d+0.22,0,y,z,color);
    face.box(w+0.40,0.13,d+0.35,0,y+0.15,z,color);
  }

  function pediment(face,w,y,z,h,color=lightStone) {
    face.shape([[-w/2,0],[w/2,0],[0,h]],0.30,0,y,z,color);
    face.shape([[-w*0.42,0.25],[w*0.42,0.25],[0,h*0.82]],0,0,y,z+0.31,shadeStone);
    const e=w/2;
    face.beam([-e,y,z+0.30],[0,y+h,z+0.30],0.13,color,stone,5);
    face.beam([0,y+h,z+0.30],[e,y,z+0.30],0.13,color,stone,5);
  }

  function solidColumn(root,x,z,radius) {
    const p = new THREE.Vector3(x,0,z).applyAxisAngle(new THREE.Vector3(0,1,0),root.rotation.y).add(root.position);
    addCircle(p.x,p.z,radius);
  }

  function dialTexture() {
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=512;
    const ctx=canvas.getContext('2d');
    ctx.translate(256,256);
    ctx.fillStyle='#e7dfc9';ctx.fillRect(-256,-256,512,512);
    for (const [r,width,color] of [[241,13,'#273b4c'],[226,3,'#9e834b'],[210,2,'#384651'],[144,4,'#9d824d'],[135,3,'#3b4a54'],[71,3,'#415262']]) {
      ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.arc(0,0,r,0,TAU);ctx.stroke();
    }
    for (let i=0;i<60;i++) {
      ctx.save();ctx.rotate(i*TAU/60);ctx.fillStyle='#354552';
      ctx.fillRect(i%5===0?-3:-1.5,-224,i%5===0?6:3,i%5===0?18:10);ctx.restore();
    }
    ctx.font='bold 36px Georgia,serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#263747';
    const labels=['XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI'];
    for (const [i,label] of labels.entries()) {
      const a=i*TAU/12;
      ctx.fillText(label,178*Math.sin(a),-178*Math.cos(a));
      ctx.strokeStyle='#746d5a';ctx.lineWidth=2;
      ctx.beginPath();ctx.moveTo(72*Math.sin(a),-72*Math.cos(a));ctx.lineTo(133*Math.sin(a),-133*Math.cos(a));ctx.stroke();
    }
    const texture=new THREE.CanvasTexture(canvas);
    texture.colorSpace=THREE.SRGBColorSpace;
    texture.anisotropy=4;
    return texture;
  }

  function elizabethTower(outline) {
    const site=bounds(outline.ring);
    const parts=buildings.filter(b=>b.pt&&within(bounds(b.ring),site,0.32));
    const roof=parts.find(b=>b.m>=57&&b.H>=75&&b.ring.length===4);
    if (!roof) return;
    parts.forEach(b=>omitted.add(b));
    towerFootprint=outline.ring;
    const [a,b]=roof.ring;
    const tower=model('Elizabeth Tower',site.x,site.z,Math.atan2(a[1]-b[1],b[0]-a[0]));
    const core=tower.frame();
    core.box(12.55,5.4,12.55,0,2.7,0,shadeStone);
    core.box(11.7,46.0,11.7,0,25.8,0,towerStone);
    core.box(12.3,12.4,12.3,0,54.0,0,towerStone);
    core.box(9.3,8.1,9.3,0,63.8,0,shadeStone);
    for (const [y,w,height] of [[3.4,12.8,0.55],[11.3,12.0,0.32],[29.8,12.08,0.30],
      [46.9,12.65,0.50],[48.4,12.95,0.68],[59.75,12.95,0.55],[61.2,11.5,0.44],[67.9,10.7,0.65]]) {
      core.box(w,height,w,0,y,0,towerTrim);
    }
    const square = width=>width/Math.SQRT2;
    core.round(square(7.1),square(10.4),5.1,0,70.75,0,lead,metal,4);
    core.round(square(3.7),square(7.1),12.5,0,79.55,0,lead,metal,4);
    core.round(square(2.4),square(3.7),3.4,0,87.5,0,lead,metal,4);
    for (const x of [-1,1]) for (const z of [-1,1]) {
      core.beam([x*5.2,68.25,z*5.2],[x*3.55,73.30,z*3.55],0.095,0x857862,metal);
      core.beam([x*3.55,73.30,z*3.55],[x*1.85,85.80,z*1.85],0.066,0x76716b,metal);
    }
    core.round(0.22,1.68,4.9,0,91.65,0,lead,metal,8);
    core.round(0.12,0.12,2.2,0,94.7,0,gold,metal,8);
    core.mesh(new THREE.SphereGeometry(0.27,10,7).translate(0,95.96,0),gold,metal);
    for (const x of [-5.31,5.31]) for (const z of [-5.31,5.31]) {
      core.box(1.16,43.8,1.16,x,25.9,z,towerTrim);
      core.box(1.02,17.1,1.02,x,57.05,z,towerTrim);
      core.round(0.12,0.91,4.6,x,67.9,z,towerTrim,stone,8);
      core.round(0.09,0.12,1.0,x,70.5,z,gold,metal,6);
    }
    const tex=dialTexture();
    const dial=new THREE.MeshStandardMaterial({map:tex,emissiveMap:tex,emissive:0xf1deb3,emissiveIntensity:0,roughness:0.72});
    clockFaces.push(dial);
    const handMat=new THREE.MeshStandardMaterial({color:0x273d51,roughness:0.42,metalness:0.38});
    for (let side=0;side<4;side++) {
      const yaw=side*Math.PI/2;
      const face=tower.frame(0,0,yaw);
      for (const x of [-4.16,4.16]) {
        face.box(0.35,39.0,0.24,x,26.4,5.92,towerTrim);
        for (const y of [7.4,18.3,31.8,39.7]) face.box(0.65,0.28,0.37,x,y,6.01,shadeStone);
      }
      for (const y of [12.5,20.5,32.5,40.2]) {
        for (const x of [-1.07,1.07]) opening(face,x,y,5.86,0.67,3.2,0.53,{pointed:true,border:0.16,frame:towerTrim});
      }
      for(const y of [13.1,21.1,33.1,40.8]){
        for(const x of [-1.07,1.07])face.box(0.061,2.11,0.12,x,y+0.54,5.99,0x817763);
      }
      for(let i=0;i<12;i++)for(const y of [46.62,60.08]){
        face.box(0.38,0.34,0.27,-4.78+i*0.87,y,6.15,towerTrim);
      }
      for (const x of [-2.85,0,2.85]) {
        opening(face,x,61.5,4.67,1.49,5.7,1.23,{pointed:true,border:0.15,frame:towerTrim,fill:iron});
        for (let i=0;i<7;i++) face.box(1.35,0.11,0.10,x,61.96+i*0.54,4.84,0x79776b);
      }
      face.mesh(new THREE.CircleGeometry(4.01,64).translate(0,55.0,6.19),iron,metal);
      face.mesh(new THREE.TorusGeometry(3.73,0.15,8,64).translate(0,55.0,6.24),gold,metal);
      face.mesh(new THREE.TorusGeometry(3.94,0.07,6,64).translate(0,55.0,6.23),towerTrim);
      for (const x of [-4.62,4.62]) {
        face.box(0.18,7.6,0.12,x,55.0,6.22,gold,metal);
        face.mesh(new THREE.OctahedronGeometry(0.25).translate(x,58.6,6.34),gold,metal);
      }
      for (const y of [50.2,59.8]) face.box(7.6,0.17,0.13,0,y,6.27,gold,metal);
      const layer=new THREE.Group();
      layer.rotation.y=yaw;
      tower.root.add(layer);
      const faceMesh=new THREE.Mesh(new THREE.CircleGeometry(3.55,64),dial);
      faceMesh.position.set(0,55.0,6.26);
      layer.add(faceMesh);
      const hands=[];
      for (const [length,width] of [[1.88,0.19],[2.79,0.135]]) {
        const pivot=new THREE.Group(), hand=new THREE.Shape([new THREE.Vector2(-width/2,-0.29),new THREE.Vector2(width/2,-0.29),
          new THREE.Vector2(width*0.64,length-0.48),new THREE.Vector2(0,length),new THREE.Vector2(-width*0.64,length-0.48)]);
        pivot.position.set(0,55,6.31+hands.length*0.021);
        pivot.add(new THREE.Mesh(new THREE.ShapeGeometry(hand),handMat));
        layer.add(pivot);
        hands.push(pivot);
      }
      const pin=new THREE.Mesh(new THREE.CircleGeometry(0.155,14),handMat);
      pin.position.set(0,55,6.37);layer.add(pin);
      clockHands.push(hands);
    }
    tower.finish();
  }

  function cathedral(outline) {
    const site=bounds(outline.ring);
    const oldDome=buildings.find(b=>b.pt&&(b.m??0)>58&&roofs[b.rs]==='dome'&&
      within(bounds(b.ring),site,0)&&bounds(b.ring).x1-bounds(b.ring).x0>25);
    if (!oldDome) return;
    const {x,z}=bounds(oldDome.ring);
    const domeSite={x0:x-21,x1:x+21,z0:z-21,z1:z+21};
    for (const b of buildings) {
      if (b.pt&&(b.m??0)>=41&&within(bounds(b.ring),domeSite,0)) omitted.add(b);
    }
    const dome=model("St Paul's dome",x,z), core=dome.frame();
    core.round(18.4,19.9,1.20,0,41.3,0,shadeStone);
    core.round(17.6,18.9,1.02,0,42.36,0,lightStone);
    core.round(13.1,15.1,19.7,0,53.15,0,limestone);
    core.round(17.0,17.7,0.84,0,45.35,0,lightStone);
    for (let i=0;i<32;i++) {
      const a=i*TAU/32, nx=Math.sin(a), nz=Math.cos(a);
      column(core,nx*15.8,45.55,nz*15.8,0.56,14.94,lightStone);
      if (i%4===2) {
        const bay=dome.frame(nx*14.52,nz*14.52,a);
        opening(bay,0,48.3,0.02,1.28,6.25,0.67,{border:0.19,fill:0x4b5255});
        bay.box(0.065,4.90,0.09,0,50.93,0.145,shadeStone);
        bay.box(1.37,0.16,0.36,0,48.20,0.14,lightStone);
        for(const y of [49.61,51.44,53.17])bay.box(1.06,0.070,0.062,0,y,0.155,shadeStone);
      }
    }
    for (const [radius,y,h] of [[16.8,60.65,0.48],[17.2,61.20,0.58],[17.75,61.81,0.55],[18.0,62.32,0.36],[17.55,63.56,0.28]]) {
      core.round(radius,radius,h,0,y,0,lightStone);
    }
    for (let i=0;i<64;i++) {
      const a=i*TAU/64;
      core.round(0.105,0.14,1.03,17.1*Math.sin(a),62.94,17.1*Math.cos(a),limestone,stone,8);
    }
    core.round(15.8,16.3,2.36,0,64.65,0,shadeStone);
    const curve=[[15.60,65.5],[15.78,67.4],[15.69,70.0],[15.09,73.2],[14.19,76.5],
      [12.75,79.8],[10.81,82.9],[8.47,85.4],[5.9,87.3],[3.74,88.06]];
    core.profile(curve,0,0,lead,metal,64);
    for (let i=0;i<16;i++) {
      const a=i*TAU/16;
      const pos=([r,y])=>[(r+0.065)*Math.sin(a),y,(r+0.065)*Math.cos(a)];
      for (let k=1;k<curve.length;k++) core.beam(pos(curve[k-1]),pos(curve[k]),0.070,0x687073,metal,5);
    }
    core.round(3.75,4.45,0.80,0,88.51,0,limestone);
    core.round(4.28,4.36,0.28,0,89.15,0,lightStone);
    core.round(2.32,2.65,7.52,0,93.08,0,shadeStone,stone,12);
    for (let i=0;i<8;i++) {
      const a=i*TAU/8;
      column(core,Math.sin(a)*2.91,89.36,Math.cos(a)*2.91,0.29,7.9,lightStone);
    }
    core.round(3.37,3.37,0.45,0,97.43,0,lightStone);
    core.profile([[3.0,97.56],[2.84,98.57],[2.2,99.74],[1.38,100.92],[0.69,102.12]],0,0,limestone,stone,24);
    core.round(0.63,0.86,2.5,0,103.02,0,limestone,stone,12);
    core.mesh(new THREE.SphereGeometry(0.65,16,10).translate(0,104.6,0),gold,metal);
    core.round(0.12,0.15,5.84,0,108.05,0,gold,metal,8);
    core.box(3.1,0.28,0.25,0,108.62,0,gold,metal);
    dome.finish();

    const [wx,wz]=project(51.5137445,-0.0994326);
    const west=model("St Paul's west portico",wx,wz,-Math.PI/2+0.10), face=west.frame();
    for (let i=0;i<4;i++) face.box(22-i*0.33,0.18,3.65-i*0.66,0,0.1+i*0.17,0.98-i*0.29,shadeStone);
    for (const x of [-9.7,-5.8,-1.94,1.94,5.8,9.7]) {
      column(face,x,0.78,1.40,0.65,11.97,lightStone);
      solidColumn(west.root,x,1.40,0.78);
    }
    for (const x of [-5.8,0,5.8]) opening(face,x,1.03,0.36,2.65,6.35,1.38,{border:0.35,fill:0x554a3d});
    cornice(face,22.3,13.02,2.6,1.28);
    for (const x of [-6.0,-2.05,2.05,6.0]) column(face,x,13.19,1.11,0.46,9.8,lightStone);
    cornice(face,15.68,23.25,2.2,1.28);
    pediment(face,15.60,23.4,2.16,4.6,lightStone);
    west.finish();
  }

  function bushHouse() {
    const [x,z]=project(51.5130730,-0.1173640);
    const bush=model('Bush House · Kingsway entrance',x,z,-2.786), face=bush.frame();
    opening(face,0,0.12,0.34,11.55,21.45,5.77,{border:0.42,fill:0x777061,frame:lightStone});
    opening(face,0,0.27,0.47,10.34,20.8,5.17,{border:0.20,fill:0x695f51,frame:shadeStone});
    // Shallow stepped coffers give the giant semi-dome a readable depth from
    // Kingsway. The back remains dark so the recess is visible in daylight.
    for(let row=0;row<4;row++){
      const y=16.27+row*1.05, domeRadius=5.03;
      const reach=Math.sqrt(Math.max(0,domeRadius*domeRadius-(y-15.83)**2));
      const count=Math.max(2,Math.floor(reach*1.4));
      for(let bay=-count;bay<=count;bay++){
        const sx=bay*reach/(count+.35);
        face.box(0.76,0.055,0.07,sx,y,0.78,row%2?shadeStone:lightStone);
        if(bay<count)face.box(0.055,0.82,0.07,sx+reach/(count+.35)*.48,y+.45,0.79,shadeStone);
      }
    }
    for (let row=0;row<3;row++) {
      const r=4.93-row*0.60;
      for (let i=1;i<12;i++) {
        const a=i*Math.PI/12;
        const geo=new THREE.BoxGeometry(0.52,0.36,0.1).rotateZ(a-Math.PI/2).translate(r*Math.cos(a),15.83+r*Math.sin(a),0.52);
        face.mesh(geo,row%2===0?0x908470:0x857968);
      }
    }
    for (const side of [-1,1]) {
      const sx=side*3.98;
      column(face,sx,0.20,0.96,0.67,16.6,lightStone);
      solidColumn(bush.root,sx,0.96,0.83);
      // Acanthus-like leaves and paired volutes distinguish the giant
      // Corinthian capitals from the plain columns used at other landmarks.
      for(let leaf=-2;leaf<=2;leaf++)
        face.shape([[-0.18,0],[0.18,0],[0.31,0.82],[0,0.55],[-0.29,0.82]],
          0.06,sx+leaf*0.24,15.61,1.65,lightStone);
      for(const offset of [-0.51,0.51])
        face.mesh(new THREE.TorusGeometry(0.18,0.052,6,12)
          .translate(sx+offset,16.51,1.71),lightStone);
      face.box(0.92,0.28,0.58,side*2.67,17.41,0.92,shadeStone);
      const figureX=side*2.67;
      face.mesh(new THREE.CylinderGeometry(0.24,0.46,1.21,10).translate(figureX,18.14,0.92),lightStone);
      face.mesh(new THREE.SphereGeometry(0.19,10,7).translate(figureX,18.93,0.93),lightStone);
      face.beam([figureX,18.42,0.93],[figureX-side*0.50,18.03,1.12],0.10,lightStone,stone,7);
      face.beam([figureX,18.42,0.93],[figureX+side*0.35,18.66,0.90],0.09,lightStone,stone,7);
      for(const fold of [-1,0,1])face.beam([figureX+fold*.09,18.15,1.21],
        [figureX+fold*.20,17.56,1.29],0.027,shadeStone,stone,5);
      face.box(0.42,14.04,0.35,side*7.24,7.05,0.31,shadeStone);
    }
    cornice(face,11.15,17.07,1.29,0.85);
    // The listed centre block has three-bay colonnade screens on both sides.
    // Keep the mapped facade behind them and make the screen genuinely open.
    const outer=archPoints(2.90,2.33,0.92,false),inner=archPoints(2.55,2.04,0.75,false);
    const arch=[...outer.slice(1),outer[0],inner[0],...inner.slice(1).reverse()];
    for(const side of [-1,1]){
      for(let post=0;post<=3;post++){
        const sx=side*(8.05+post*3.06);
        column(face,sx,0.13,0.88,0.34,9.85,lightStone);
        solidColumn(bush.root,sx,0.88,0.43);
      }
      for(let bay=0;bay<3;bay++){
        const sx=side*(9.58+bay*3.06);
        face.shape(arch,0.14,sx,7.62,0.96,lightStone);
        face.box(2.65,0.11,0.25,sx,3.08,1.07,shadeStone);
        for(let bar=-2;bar<=2;bar++)
          face.box(0.055,2.62,0.11,sx+bar*.43,1.68,1.11,iron,metal);
      }
      const center=side*12.64;
      face.box(10.35,0.38,1.38,center,10.06,0.85,lightStone);
      face.box(10.57,0.19,1.50,center,10.35,0.85,shadeStone);
    }
    for (const x of [-2.76,0,2.76]) {
      face.box(2.18,3.95,0.10,x,2.02,0.66,0x363f43);
      face.box(0.09,3.85,0.10,x,2.1,0.74,0x716352,metal);
      face.box(2.17,0.11,0.10,x,3.32,0.73,0x716352,metal);
      for(const side of [-1,1]){
        face.box(0.81,1.50,0.055,x+side*0.51,1.01,0.728,0x454e4c);
        face.box(0.074,0.28,0.074,x+side*0.14,1.56,0.79,0x8d7d5b,metal);
      }
    }
    cornice(face,16,24,0.58,0.33);
    // The attic is recessed behind a broken pediment, as on the listed facade.
    for(const side of [-1,1]){
      const foot=side*7.85,peak=side*2.18;
      const left=side<0?foot:peak,right=side<0?peak:foot;
      face.shape([[left,0],[right,0],[peak,3.72]],0.28,0,24.03,0.34,limestone);
      face.beam([foot,24.03,0.70],[peak,27.75,0.70],0.17,lightStone,stone,6);
      face.box(5.70,0.18,0.42,side*5.02,24.12,0.65,lightStone);
    }
    face.box(4.1,2.72,0.30,0,25.51,-0.12,limestone);
    for(const sx of [-1.17,0,1.17])opening(face,sx,24.55,0.06,0.68,1.95,0.48,
      {border:0.10,fill:darkGlass,frame:lightStone});
    bush.finish();
  }

  function somersetCourt() {
    const [x,z]=project(51.5110775,-0.1171475);
    const yaw=0.433,width=54.5,depth=68.5;
    const court=model('Somerset House · Fountain Court',x,z,yaw), face=court.frame();
    face.box(width,0.055,depth,0,0.040,0,0xa29c8f);
    face.box(45.0,0.014,60.0,0,0.066,0,0xb6afa0);
    for (let i=-10;i<=10;i++) face.box(0.045,0.009,59.8,i*2.07,0.078,0,0x989183);
    for (let i=-14;i<=14;i++) face.box(44.8,0.009,0.045,0,0.080,i*2.05,0xa0998a);
    const nozzles=[];
    for (let row=-3;row<=3;row++) for (let col=-2;col<=2;col++) {
      const u=col*2.35,v=row*2.26;
      face.round(0.12,0.12,0.026,u,0.087,v,0x706d66,metal,10);
      face.round(0.061,0.061,0.031,u,0.092,v,0x4d5350,metal,8);
      nozzles.push([u,v]);
    }
    const jets=new THREE.InstancedMesh(new THREE.CylinderGeometry(0.028,0.041,1,7),
      new THREE.MeshStandardMaterial({color:0xaec4c8,emissive:0x7c9094,emissiveIntensity:0.28,metalness:0.13,roughness:0.31,transparent:true,opacity:0.64,depthWrite:false}),nozzles.length);
    jets.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    jets.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,0.9,0),10.2);
    jets.name='Fountain Court jets';
    court.root.add(jets);
    fountain={jets,nozzles,x,z,yaw,width,depth};
    court.finish();

    for (const entrance of [
      [51.5107590,-0.1169093,-2.71,'South Wing'],
      [51.5111683,-0.1167217,-1.14,'East Wing'],
      [51.5109463,-0.1175603,2.00,'West Wing'],
    ]) {
      const [lat,lon,angle,name]=entrance, [px,pz]=project(lat,lon);
      const portico=model('Somerset House · '+name,px,pz,angle), wall=portico.frame();
      const south=name==='South Wing';
      wall.box(15.15,13.3,0.29,0,6.66,0.15,limestone);
      for (const sx of [-4.45,0,4.45]) {
        opening(wall,sx,0.18,0.32,2.73,4.94,1.34,{border:0.24,fill:0x4b4b44});
        opening(wall,sx,6.08,0.32,1.87,3.48,0.51,{border:0.15,fill:darkGlass,lit:true});
        wall.box(2.07,0.12,0.29,sx,6.03,0.43,lightStone);
        wall.box(0.065,2.8,0.105,sx,7.53,0.50,shadeStone);
      }
      for (const sx of [-6.71,-2.25,2.25,6.71]) {
        column(wall,sx,0.22,0.62,south?0.55:0.38,11.95,lightStone);
        solidColumn(portico.root,sx,0.62,south?0.65:0.44);
      }
      cornice(wall,15.2,12.47,0.82,0.63);
      if (south) pediment(wall,15.3,12.64,0.97,3.08);
      portico.finish();
    }
  }

  function somersetStrand() {
    // The Strand block is a separate, unnamed footprint in the map data.
    const north=buildings.find(b=>!names[b.n]&&b.ring.length>35&&contains(-104,-20,b.ring));
    if(!north)return;
    const anchorX=-104.7,anchorZ=-33.9,yaw=-2.79;
    const world=(x,z)=>{
      const c=Math.cos(yaw),s=Math.sin(yaw);
      return [anchorX+c*x+s*z,anchorZ-s*x+c*z];
    };
    const local=(x,z)=>{
      const c=Math.cos(yaw),s=Math.sin(yaw),dx=x-anchorX,dz=z-anchorZ;
      return [c*dx-s*dz,s*dx+c*dz];
    };
    const edgeNear=(x,z,minLength)=>{
      const [px,pz]=world(x,z);
      let best=-1,distance=2;
      for(let i=0;i<north.ring.length;i++){
        const a=north.ring[i],b=north.ring[(i+1)%north.ring.length];
        const vx=b[0]-a[0],vz=b[1]-a[1],length=Math.hypot(vx,vz);
        if(length<minLength)continue;
        const t=Math.max(0,Math.min(1,((px-a[0])*vx+(pz-a[1])*vz)/(length*length)));
        const d=Math.hypot(px-a[0]-vx*t,pz-a[1]-vz*t);
        if(d<distance){distance=d;best=i;}
      }
      return best;
    };
    const frontEdge=edgeNear(0,-2.7,14),backEdge=edgeNear(-1.1,-22,7);
    if(frontEdge<0||backEdge<0||frontEdge===backEdge)return;
    styles.set(north,'somerset');
    // OSM divides the western three bays into two unnamed footprints.
    const westBlocks=[-18,-30].map(x=>{
      const [wx,wz]=world(x,-8);
      return buildings.find(b=>!names[b.n]&&contains(wx,wz,b.ring));
    }).filter((b,i,list)=>b&&list.indexOf(b)===i);
    for(const block of westBlocks)styles.set(block,'somerset');
    const portico=model('Somerset House · Strand entrance',anchorX,anchorZ,yaw);
    const face=portico.frame();
    const portland=0xe2ddd2,portlandShadow=0xbeb6a9,statueStone=0xeee9df;
    const sash=(panel,x,y,z,w,h,pedimented)=>{
      panel.box(w+0.32,h+0.30,0.11,x,y+h/2,z,portland);
      panel.box(w,h,0.09,x,y+h/2,z+0.11,darkGlass,windows);
      panel.box(0.09,h,0.12,x,y+h/2,z+0.19,portland);
      for(let row=1;row<4;row++)
        panel.box(w,0.07,0.12,x,y+h*row/4,z+0.19,portland);
      panel.box(w+0.57,0.17,0.36,x,y-0.07,z+0.09,portlandShadow);
      for(const side of [-1,1])
        panel.box(0.15,h+0.28,0.25,x+side*(w/2+0.18),y+h/2,z+0.11,portland);
      if(pedimented){
        panel.box(w+0.68,0.15,0.38,x,y+h+0.22,z+0.10,portland);
        panel.shape([[-w/2-0.45,0],[w/2+0.45,0],[0,0.54]],0.12,
          x,y+h+0.29,z+0.18,portland);
        panel.shape([[-w/2-0.26,0.10],[w/2+0.26,0.10],[0,0.44]],0,
          x,y+h+0.29,z+0.31,portlandShadow);
      }else panel.box(w+0.42,0.17,0.33,x,y+h+0.16,z+0.08,portland);
    };
    const voussoirs=(panel,x,base,width,height,rise,z)=>{
      const spring=base+height-rise;
      for(let stoneIndex=0;stoneIndex<16;stoneIndex++){
        const point=t=>{
          const dx=width*(t-0.5),u=2*dx/width;
          return [dx,spring+rise*Math.sqrt(Math.max(0,1-u*u))];
        };
        const a=point((stoneIndex+0.035)/16),b=point((stoneIndex+0.965)/16);
        panel.shape([a,b,[b[0]*1.10,b[1]+0.40],
          [a[0]*1.10,a[1]+0.40]],0.08,x,0,z,portland);
      }
    };
    const localPath=[[-9.05,2.7],[9.05,2.7],[9.05,-3.6],[3.3,-20.1],
      [3.3,-23.7],[-5.45,-23.7],[-5.45,-20.1],[-9.05,-3.6]];
    somersetPassage={building:north,frontEdge,backEdge,
      ring:localPath.map(([x,z])=>world(x,z)),world};
    // Preserve actual masonry piers and tunnel sides as collision surfaces.
    for(const sx of [-9.58,-3.2,3.2,9.58]){
      const pier=[[sx-0.63,-0.18],[sx+0.63,-0.18],
        [sx+0.63,0.78],[sx-0.63,0.78]];
      for(let i=0;i<4;i++){
        const a=world(...pier[i]),b=world(...pier[(i+1)%4]);
        addSegment(...a,...b,7.65);
      }
      addSegment(...world(...pier[0]),...world(...pier[2]),7.65);
      addSegment(...world(...pier[1]),...world(...pier[3]),7.65);
    }
    for(const side of [-1,1]){
      const run=side<0?[[-9.05,-2.6],[-9.05,-3.6],[-5.45,-20.1],[-5.45,-22.1]]:
        [[9.05,-2.6],[9.05,-3.6],[3.3,-20.1],[3.3,-22.1]];
      for(let i=0;i<run.length-1;i++){
        const a=run[i],b=run[i+1],wa=world(...a),wb=world(...b);
        addSegment(...wa,...wb,7.65);
        const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
        const wall=portico.frame((a[0]+b[0])/2,(a[1]+b[1])/2,-Math.atan2(dz,dx));
        const inner=side<0?1:-1;
        wall.box(length,7.65,0.32,0,3.825,0,0xd2c6b4,ashlar);
        wall.box(length,0.17,0.40,0,7.56,0,lightStone,ashlar);
        if(length>5){
          const bays=3,bayWidth=length/bays;
          wall.box(length,0.28,0.13,0,0.33,inner*0.20,0xc7b9a5,ashlar);
          for(const [height,y] of [[0.17,5.73],[0.23,6.09],[0.17,6.31]])
            wall.box(length,height,0.12,0,y,inner*0.21,lightStone,ashlar);
          for(let bay=0;bay<bays;bay++){
            const bx=(bay+0.5)*bayWidth-length/2,panelWidth=bayWidth-0.90;
            wall.box(panelWidth,3.90,0.055,bx,3.43,inner*0.19,0xcbbdaa,ashlar);
            for(const edge of [-1,1])
              wall.box(0.11,3.95,0.10,bx+edge*panelWidth/2,3.43,
                inner*0.22,lightStone,ashlar);
            for(const py of [1.47,5.39])
              wall.box(panelWidth+0.12,0.11,0.10,bx,py,inner*0.22,lightStone,ashlar);
            wall.mesh(new THREE.TorusGeometry(0.27,0.055,6,16)
              .translate(bx,4.65,inner*0.27),0xb9ab96,ashlar);
            wall.mesh(new THREE.SphereGeometry(0.18,10,7)
              .scale(0.84,1.10,0.35).translate(bx,4.65,inner*0.28),
              0xddd0bf,ashlar);
            for(const offset of [-0.38,0.38])
              wall.mesh(new THREE.SphereGeometry(0.12,8,5)
                .scale(0.60,1.40,0.30).translate(bx+offset,4.65,inner*0.28),
                0xd9ccb9,ashlar);
          }
          for(let boundary=0;boundary<=bays;boundary++){
            const bx=boundary*bayWidth-length/2;
            wall.box(0.31,5.44,0.14,bx,3.17,inner*0.20,0xe1d5c4,ashlar);
            wall.box(0.58,0.22,0.17,bx,5.95,inner*0.20,lightStone,ashlar);
            wall.box(0.48,0.25,0.16,bx,0.37,inner*0.20,0xbfb09d,ashlar);
          }
        }
      }
    }
    face.box(20.2,12.55,0.55,0,14.375,0.05,portland);
    const archWall=(width,height,openWidth,openHeight,rise,x,z)=>{
      const shape=new THREE.Shape();
      shape.moveTo(-width/2,0);shape.lineTo(width/2,0);
      shape.lineTo(width/2,height);shape.lineTo(-width/2,height);shape.closePath();
      const hole=new THREE.Path();
      archPoints(openWidth,openHeight,rise,false).reverse().forEach(([px,py],i)=>
        i?hole.lineTo(px,py):hole.moveTo(px,py));
      hole.closePath();shape.holes.push(hole);
      face.mesh(new THREE.ExtrudeGeometry(shape,{depth:0.58,bevelEnabled:false})
        .translate(x,0,z),portland);
    };
    for(const sx of [-6.38,0,6.38]){
      archWall(6.38,8.12,5.25,7.36,2.48,sx,0.05);
      voussoirs(face,sx,0,5.25,7.36,2.48,0.72);
      face.box(0.57,0.57,0.25,sx,7.32,0.74,portland);
      for(const side of [-1,1]){
        face.box(0.14,4.9,0.27,sx+side*2.82,2.47,0.68,shadeStone);
        for(let course=1;course<8;course++)
          face.box(0.39,0.055,0.16,sx+side*2.91,course*0.96,0.77,shadeStone);
      }
      sash(face,sx,9.26,0.50,2.35,4.65,true);
      sash(face,sx,16.18,0.50,1.88,2.26,false);
      face.mesh(new THREE.CircleGeometry(0.53,18).translate(sx,22.34,0.62),darkGlass);
      face.mesh(new THREE.TorusGeometry(0.64,0.095,6,20)
        .translate(sx,22.34,0.70),portland);
      face.mesh(new THREE.TorusGeometry(0.19,0.04,6,16)
        .translate(sx,22.34,0.77),portland);
      for(let spoke=0;spoke<8;spoke++){
        const angle=spoke*Math.PI/4;
        face.beam([sx+0.19*Math.cos(angle),22.34+0.19*Math.sin(angle),0.76],
          [sx+0.52*Math.cos(angle),22.34+0.52*Math.sin(angle),0.76],
          0.026,portland,stone,5);
      }
      for(let leaf=0;leaf<16;leaf++){
        const angle=leaf*Math.PI/8;
        const lx=sx+0.78*Math.cos(angle),ly=22.34+0.78*Math.sin(angle);
        face.mesh(new THREE.SphereGeometry(0.075,6,4)
          .scale(0.75,1.55,0.42).rotateZ(angle-Math.PI/2)
          .translate(lx,ly,0.76),portlandShadow);
      }
    }
    for(const sx of [-9.58,-3.2,3.2,9.58])
      for(let course=0;course<9;course++)
        face.box(1.10,0.77,0.15,sx,0.42+course*0.84,0.73,portland);
    archWall(8.8,8.16,6.3,7.4,2.44,-1.1,-22.55);
    face.box(8.8,11.2,0.56,-1.1,13.72,-22.55,lightStone);
    // Three barrel-vaulted aisles follow the tapered footprint of the north wing.
    // The masonry map roof remains above them; these are the visible soffits.
    const vestibuleSpan=z=>{
      const t=Math.max(0,Math.min(1,(-z-3.6)/16.5));
      return {left:-9.05+3.6*t,right:9.05-5.75*t};
    };
    const vaultPoint=(aisle,u,z,drop=0)=>{
      const {left,right}=vestibuleSpan(z),width=(right-left)/3;
      const x=left+(aisle+(u+1)/2)*width;
      const arch=Math.sqrt(Math.max(0,1-u*u));
      return [x,6.45+1.60*arch-drop,z];
    };
    const vaultPatch=(aisle,u0,u1,z0,z1,drop,color)=>{
      const positions=[];
      const steps=4;
      for(let i=0;i<steps;i++){
        const u=u0+(u1-u0)*i/steps,v=u0+(u1-u0)*(i+1)/steps;
        const a=vaultPoint(aisle,u,z0,drop),b=vaultPoint(aisle,v,z0,drop);
        const c=vaultPoint(aisle,u,z1,drop),d=vaultPoint(aisle,v,z1,drop);
        positions.push(...a,...c,...b,...b,...c,...d);
      }
      const geo=new THREE.BufferGeometry();
      geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
      geo.computeVertexNormals();face.mesh(geo,color,plaster);
    };
    for(let aisle=0;aisle<3;aisle++){
      const vaultBands=6;
      for(let z=0;z>-22;z-=2.75){
        const end=Math.max(-22,z-2.75);
        for(let band=0;band<vaultBands;band++){
          const u0=-1+band*2/vaultBands,u1=u0+2/vaultBands;
          vaultPatch(aisle,u0,u1,z,end,0,0xe9e2d8);
          if(band>0&&band<vaultBands-1&&end-z<-1)
            vaultPatch(aisle,u0+0.035,u1-0.035,z-0.22,end+0.22,0.026,0xd9d0c3);
        }
        for(let band=1;band<vaultBands;band++){
          const u=-1+band*2/vaultBands;
          vaultPatch(aisle,u-0.018,u+0.018,z,end,0.060,0xece6dd);
        }
      }
      for(let z=0;z>=-22;z-=2.75){
        for(let band=0;band<vaultBands*2;band++){
          const u0=-1+band/vaultBands;
          vaultPatch(aisle,u0,u0+1/vaultBands,z+0.09,z-0.09,0.065,0xece6dd);
        }
        if(z>-22){
          const [x,y,depth]=vaultPoint(aisle,0,z-0.16,0.11);
          face.mesh(new THREE.SphereGeometry(0.24,10,6)
            .scale(1,0.24,1.35).translate(x,y,depth),0xeee5d8,plaster);
        }
      }
    }
    // Paired columns mark the four longitudinal support rows. The outer rows
    // meet the side walls, while the two inner rows leave a clear central aisle.
    for(const z of [-4.2,-10.0]){
      const {left,right}=vestibuleSpan(z),width=(right-left)/3;
      for(let row=0;row<=3;row++){
        const x=left+row*width;
        for(const offset of [-0.30,0.30]){
          const cz=z+offset;
          column(face,x,0,cz,0.22,6.40,0xd8cbb9,ashlar);
          for(let leaf=0;leaf<8;leaf++){
            const angle=leaf*Math.PI/4;
            face.mesh(new THREE.SphereGeometry(0.13,7,5)
              .scale(0.65,1.65,0.62)
              .translate(x+0.20*Math.cos(angle),5.90,cz+0.20*Math.sin(angle)),
              0xe5d9c8,ashlar);
          }
          const r=0.33;
          for(let side=0;side<8;side++){
            const a=world(x+r*Math.cos(side*Math.PI/4),cz+r*Math.sin(side*Math.PI/4));
            const b=world(x+r*Math.cos((side+1)*Math.PI/4),cz+r*Math.sin((side+1)*Math.PI/4));
            addSegment(...a,...b,6.40);
          }
          addSegment(...world(x-r,cz),...world(x+r,cz),6.40);
          addSegment(...world(x,cz-r),...world(x,cz+r),6.40);
        }
      }
    }
    face.box(20.6,0.34,1.21,0,8.08,0.43,portland);
    for(const sx of [-9.58,-3.2,3.2,9.58]){
      column(face,sx,8.36,0.98,0.44,11.36,portland);
      for(const dx of [-0.32,0,0.32])
        face.shape([[-0.13,0],[0.13,0],[0.21,0.70],[0,0.52],[-0.21,0.70]],
          0.07,sx+dx,18.83,1.53,portland);
    }
    cornice(face,21.0,20.45,1.43,0.48,portland);
    face.box(20.2,3.0,0.44,0,22.1,-0.05,portland);
    face.box(20.9,0.26,1.06,0,23.77,0.19,portland);
    for(const sx of [-9.5,9.5]){
      face.round(0.46,0.62,0.87,sx,24.31,0.30,portland,stone,10);
      face.mesh(new THREE.SphereGeometry(0.35,10,7).translate(sx,25.02,0.30),portland);
    }
    face.shape([[-4.4,0],[4.4,0],[0,1.45]],0.30,0,23.82,0.39,portland);
    // The four standing figures rise above the oculi, as in the Strand view.
    // Drapery gives each silhouette enough depth to read from street level.
    for(const [i,sx] of [-9.58,-3.2,3.2,9.58].entries()){
      const lean=i%2?1:-1;
      face.box(0.96,0.25,0.64,sx,20.82,0.72,portland);
      face.shape([[-0.55,0],[0.56,0],[0.47,0.63],[0.41,1.38],
        [0.18,1.83],[-0.22,1.83],[-0.43,1.38],[-0.50,0.62]],
        0.21,sx,20.95,0.87,statueStone);
      face.round(0.19,0.32,1.40,sx,21.71,0.87,statueStone,stone,10);
      face.mesh(new THREE.SphereGeometry(0.245,12,8)
        .translate(sx,22.84,0.89),statueStone);
      face.mesh(new THREE.SphereGeometry(0.26,10,6)
        .scale(1.03,0.55,0.80).translate(sx,23.02,0.85),portlandShadow);
      face.beam([sx-0.19,22.38,0.94],[sx-0.53,21.25,1.03],0.12,statueStone,stone,7);
      face.beam([sx+0.19,22.36,0.94],[sx+lean*0.48,22.97,1.02],0.11,statueStone,stone,7);
      for(const dx of [-0.26,0.26]){
        face.box(0.19,0.64,0.30,sx+dx,21.06,0.96,statueStone);
        face.beam([sx+dx,21.07,1.10],[sx+dx*0.88,22.34,1.11],0.035,portlandShadow,stone,5);
      }
    }
    face.mesh(new THREE.SphereGeometry(0.48,12,9).scale(0.84,1.18,0.40)
      .translate(0,25.14,0.82),portland);
    face.mesh(new THREE.TorusGeometry(0.43,0.08,7,18).scale(0.87,1.18,1)
      .translate(0,25.14,0.93),portlandShadow);
    face.shape([[-0.25,0.30],[0.25,0.30],[0.22,-0.16],[0,-0.42],[-0.22,-0.16]],
      0.06,0,25.14,1.01,portlandShadow);
    face.shape([[-0.38,0],[0.38,0],[0.26,0.31],[0.16,0.20],[0,0.41],
      [-0.16,0.20],[-0.26,0.31]],0.12,0,25.72,0.94,portland);
    for(const sx of [-0.28,0,0.28])
      face.mesh(new THREE.SphereGeometry(0.07,6,5).translate(sx,26.12,0.99),portland);
    for(const side of [-1,1]){
      face.shape([[-0.45,0],[0.42,0],[0.21,0.60],[-0.13,0.79]],0.18,
        side*1.25,23.96,0.70,statueStone);
      face.mesh(new THREE.SphereGeometry(0.23,9,7)
        .translate(side*1.30,24.85,0.78),statueStone);
      face.beam([side*1.18,24.52,0.80],[side*0.72,24.21,0.88],0.15,statueStone,stone,7);
      face.beam([side*1.42,24.48,0.78],[side*2.02,24.08,0.78],0.12,statueStone,stone,7);
      face.beam([side*1.15,24.08,0.75],[side*2.12,23.88,0.70],0.13,statueStone,stone,7);
    }
    // Six blind monumental arches complete the nine-bay Strand elevation.
    // Position each bay against its own mapped wall because the wings recede
    // and the western wing is split across separate building footprints.
    const frontAt=x=>{
      let front=-Infinity;
      for(const building of [north,...westBlocks]){
        const ring=building.ring;
        for(let i=0;i<ring.length;i++){
          const a=local(...ring[i]),b=local(...ring[(i+1)%ring.length]);
          if(Math.abs(b[0]-a[0])<1e-5||x<Math.min(a[0],b[0])||x>Math.max(a[0],b[0]))continue;
          front=Math.max(front,a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0]));
        }
      }
      return front;
    };
    let wingBayCount=0;
    for(const center of [-25.52,-19.14,-12.76,12.76,19.14,25.52]){
      const [px,pz]=world(center,-8);
      const block=center<0?westBlocks.find(b=>contains(px,pz,b.ring)):north;
      if(!block)continue;
      const left=frontAt(center-3.12),right=frontAt(center+3.12);
      if(!Number.isFinite(left)||!Number.isFinite(right))continue;
      const z=(left+right)/2+0.34,turn=-Math.atan2(right-left,6.24);
      const wing=portico.frame(center,z,turn);
      wing.box(6.36,19.30,0.34,0,9.65,0,portland);
      opening(wing,0,0.38,0.23,4.76,7.18,2.24,
        {border:0.24,frame:portland,fill:portlandShadow});
      voussoirs(wing,0,0.38,4.76,7.18,2.24,0.52);
      for(const side of [-1,1])
        for(let course=0;course<9;course++)
          wing.box(0.57,0.76,0.14,side*2.91,0.41+course*0.84,0.31,portland);
      wing.box(3.12,4.15,0.15,0,2.60,0.41,darkGlass);
      for(const x of [-1.01,0,1.01])wing.box(0.075,4.15,0.12,x,2.60,0.51,portland);
      wing.box(3.35,0.11,0.22,0,4.67,0.52,portland);
      wing.box(6.36,0.28,0.58,0,7.82,0.12,portland);
      wing.box(6.16,0.17,0.40,0,8.12,0.58,portland);
      for(const bx of [-2.32,-1.55,-0.78,0,0.78,1.55,2.32])
        wing.round(0.11,0.16,0.53,bx,8.47,0.61,portland,stone,8);
      wing.box(6.16,0.16,0.42,0,8.79,0.58,portland);
      sash(wing,0,9.14,0.24,2.70,4.55,true);
      sash(wing,0,15.20,0.24,2.04,2.50,false);
      wing.box(6.36,0.32,0.66,0,18.17,0.20,portland);
      cornice(wing,6.36,19.21,0.82,0.18,portland);
      // The giant-order columns continue across the six wing bays. Add only
      // one boundary column per bay: the centre screen already owns the two
      // columns adjoining the open three-arch passage.
      const columnX=center<0?-3.18:3.18;
      column(wing,columnX,8.22,0.72,0.42,10.91,statueStone);
      for(const dx of [-0.25,0,0.25])
        wing.shape([[-0.09,0],[0.09,0],[0.16,0.51],[0,0.38],[-0.16,0.51]],
          0.06,columnX+dx,18.39,1.17,statueStone);
      for(let baluster=-2;baluster<=2;baluster++)
        wing.round(0.11,0.14,0.65,baluster*1.02,19.86,0.18,portland,stone,8);
      wing.box(6.36,0.19,0.67,0,20.23,0.18,portland);
      for(const edge of [-3.18,3.18])
        wing.box(0.28,7.52,0.56,edge,3.76,0.24,portland);
      addSegment(...world(center-3.12,left+0.32),...world(center+3.12,right+0.32),19.3);
      wingBayCount++;
    }
    portico.root.userData.wingBays=wingBayCount;
    portico.finish();
    // The mapped block behind this overlay would otherwise cast its own
    // facade shadow onto the new stone screen.
    for(const mesh of portico.root.children)mesh.receiveShadow=false;
  }

  function stMaryLeStrand(outline) {
    const site=bounds(outline.ring);
    // Replace the generic red-brick render but retain its exact map boundary
    // for vehicle and pedestrian collisions. The building mask stays intact.
    omitted.add(outline);
    for(let i=0;i<outline.ring.length;i++){
      const a=outline.ring[i],b=outline.ring[(i+1)%outline.ring.length];
      addSegment(a[0],a[1],b[0],b[1]);
    }
    const church=model('St Mary le Strand · west front',site.x,site.z,-0.99), face=church.frame();
    face.box(14.4,15.8,25.0,0,7.9,-0.7,limestone);
    face.round(5.82,5.82,15.8,0,7.9,-10.7,limestone,stone,20);
    face.box(15.0,0.55,25.7,0,15.85,-0.7,lightStone);
    face.round(6.08,6.08,0.55,0,15.84,-10.7,lightStone,stone,20);
    face.box(12.3,0.36,23.2,0,16.28,-0.7,lead);
    for(const side of [-1,1]){
      const elevation=church.frame(side*7.18,0,side*Math.PI/2);
      const segmental=[[-1.04,0],[1.04,0]];
      for(let i=0;i<=12;i++){
        const t=1-i/6;
        segmental.push([t*1.04,0.49*Math.sqrt(Math.max(0,1-t*t))]);
      }
      for(let bay=-3;bay<=3;bay++){
        const sx=bay*3.12;
        // The lower order is blind stone: only the clerestory is glazed.
        opening(elevation,sx,1.24,0.08,1.57,3.42,0.55,
          {border:0.19,frame:lightStone,fill:0xaaa08e});
        elevation.box(1.46,0.13,0.32,sx,1.29,0.24,shadeStone);
        elevation.box(2.20,0.16,0.39,sx,4.93,0.25,lightStone);
        if(bay%2===0)
          elevation.shape([[-1.04,0],[1.04,0],[0,0.55]],0.15,sx,5.08,0.24,lightStone);
        else elevation.shape(segmental,0.15,sx,5.08,0.24,lightStone);
        elevation.box(2.25,0.10,0.42,sx,5.65,0.22,shadeStone);

        const narrow=Math.abs(bay)===3;
        opening(elevation,sx,8.12,0.07,narrow?1.15:1.49,narrow?3.87:4.18,0.72,
          {border:0.19,frame:lightStone,fill:darkGlass,lit:true});
        elevation.box(0.064,2.67,0.075,sx,9.49,0.29,lightStone);
        elevation.box(narrow?1.16:1.50,0.085,0.075,sx,10.29,0.29,lightStone);
        if(!narrow){
          // Coupled pilasters frame the broad Venetian clerestory bays.
          for(const offset of [-0.96,0.96]){
            elevation.round(0.11,0.13,3.94,sx+offset,10.20,0.27,lightStone,stone,10);
            elevation.box(0.31,0.22,0.43,sx+offset,12.25,0.27,lightStone);
            elevation.box(0.28,0.16,0.39,sx+offset,8.20,0.27,shadeStone);
          }
        }
        elevation.box(2.22,0.17,0.41,sx,12.64,0.27,lightStone);
        if(bay%2===0)
          elevation.shape([[-1.02,0],[1.02,0],[0,0.56]],0.16,sx,12.78,0.25,lightStone);
        else elevation.shape(segmental,0.16,sx,12.78,0.25,lightStone);
      }
      for(let pier=-3;pier<=4;pier++){
        const sx=(pier-0.5)*3.12;
        elevation.box(0.26,14.7,0.43,sx,7.35,0.20,lightStone);
        for(const [y,w] of [[0.34,0.52],[6.94,0.58],[14.63,0.59]])
          elevation.box(w,0.30,0.66,sx,y,0.23,lightStone);
      }
      elevation.box(24.5,0.30,0.65,0,7.18,0.22,shadeStone);
      elevation.box(24.9,0.33,0.68,0,15.89,0.22,lightStone);
      for(let i=-10;i<=10;i++){
        elevation.round(0.09,0.12,0.75,i*1.13,16.70,0.12,lightStone,stone,8);
        if(i%3===0){
          elevation.box(0.42,0.16,0.43,i*1.13,17.27,0.12,lightStone);
          elevation.round(0.13,0.23,0.42,i*1.13,17.58,0.12,lightStone,stone,10);
          elevation.mesh(new THREE.SphereGeometry(0.13,8,6)
            .translate(i*1.13,17.88,0.12),lightStone);
        }
      }
      elevation.box(24.7,0.17,0.53,0,17.15,0.12,lightStone);
    }
    // The eastern apse repeats the blind lower niches and upper clerestory.
    face.round(6.09,6.09,0.32,0,7.18,-10.7,shadeStone,stone,32);
    for(const offset of [-1.0,-0.5,0,0.5,1.0]){
      const angle=Math.PI+offset,ax=Math.sin(angle)*5.82,az=-10.7+Math.cos(angle)*5.82;
      const panel=church.frame(ax,az,angle);
      opening(panel,0,1.22,0.14,1.43,3.45,0.49,
        {border:0.16,frame:lightStone,fill:0xaaa08e});
      opening(panel,0,8.14,0.14,1.38,4.15,0.76,
        {border:0.18,frame:lightStone,fill:offset===0?0xaaa08e:darkGlass,lit:offset!==0});
      panel.box(1.95,0.17,0.35,0,5.13,0.19,lightStone);
      panel.box(1.95,0.16,0.35,0,12.64,0.19,lightStone);
      for(const edge of [-1.10,1.10]){
        panel.round(0.12,0.14,6.07,edge,4.02,0.09,lightStone,stone,10);
        panel.round(0.11,0.13,6.50,edge,11.42,0.09,lightStone,stone,10);
      }
    }
    for(let i=0;i<=18;i++){
      const angle=Math.PI/2+i*Math.PI/18;
      const x=Math.sin(angle)*6.05,z=-10.7+Math.cos(angle)*6.05;
      face.round(0.085,0.11,0.78,x,16.72,z,lightStone,stone,8);
      if(i%5===0){
        face.box(0.34,0.16,0.34,x,17.24,z,lightStone);
        face.round(0.12,0.20,0.39,x,17.52,z,lightStone,stone,10);
      }
    }
    face.mesh(new THREE.TorusGeometry(6.05,0.10,6,64)
      .rotateX(Math.PI/2).translate(0,17.17,-10.7),lightStone);
    // Gibbs's bowed Ionic porch: a half-dome and four columns facing west.
    face.box(14.1,15.7,0.38,0,7.85,11.93,limestone);
    opening(face,0,0.45,12.19,2.70,5.56,1.45,
      {border:0.26,frame:lightStone,fill:0x49443d});
    for(const angle of [Math.PI/6,Math.PI/3,2*Math.PI/3,5*Math.PI/6]){
      const sx=Math.cos(angle)*3.44,sz=13.13+Math.sin(angle)*3.44;
      column(face,sx,0.28,sz,0.38,8.05,lightStone);
      solidColumn(church.root,sx,sz,0.45);
    }
    face.mesh(new THREE.SphereGeometry(3.93,24,10,0,Math.PI,0,Math.PI/2)
      .translate(0,8.56,13.13),limestone);
    face.round(0.11,0.20,1.05,0,12.95,13.13,lightStone,stone,10);
    face.mesh(new THREE.SphereGeometry(0.22,10,8).translate(0,13.56,13.13),gold,metal);
    face.box(9.26,9.15,0.54,0,16.85,11.66,limestone);
    for(const sx of [-2.55,-1.65,1.65,2.55]){
      column(face,sx,12.21,12.28,0.27,8.85,lightStone);
      face.box(0.35,0.48,0.48,sx,21.22,12.27,shadeStone);
    }
    opening(face,0,13.53,12.01,1.55,4.85,1.10,
      {border:0.18,frame:lightStone,fill:darkGlass,lit:true});
    cornice(face,9.45,21.54,0.79,11.91);
    pediment(face,9.16,21.68,12.21,2.45,lightStone);
    // Three diminishing tower stages and a lead spire make the island church
    // legible above the surrounding Strand buildings.
    for(const [y,h,w] of [[23.75,6.0,6.2],[29.98,5.0,4.86],[35.10,4.3,3.62]]){
      face.box(w,h,w,0,y,10.22,limestone);
      face.box(w+0.42,0.30,w+0.42,0,y+h/2+0.02,10.22,lightStone);
      for(const angle of [0,Math.PI/2,Math.PI,3*Math.PI/2]){
        const side=church.frame(Math.sin(angle)*w/2,10.22+Math.cos(angle)*w/2,angle);
        opening(side,0,y-h*.36,0.08,w*.36,h*.67,h*.14,
          {border:0.13,frame:lightStone,fill:darkGlass});
        side.box(w*.45,0.13,0.26,0,y-h*.37,0.13,shadeStone);
        for(const sx of [-w*.37,w*.37]){
          side.round(0.12,0.14,h*.72,sx,y,0.07,lightStone,stone,10);
          side.box(0.34,0.19,0.35,sx,y+h*.38,0.08,lightStone);
          side.box(0.31,0.15,0.32,sx,y-h*.38,0.08,shadeStone);
        }
        side.box(w+0.21,0.15,0.35,0,y+h*.30,0.08,lightStone);
      }
    }
    face.profile([[0,37.20],[1.35,37.22],[1.90,37.58],[2.08,38.08],
      [2.04,38.75],[1.86,39.30],[1.48,41.15],[1.02,43.47],[0.70,44.90],
      [0.38,46.10],[0,46.30]],0,10.22,lead,metal,20);
    face.round(0.12,0.12,2.1,0,46.77,10.22,gold,metal,8);
    face.mesh(new THREE.SphereGeometry(0.25,10,8).translate(0,47.91,10.22),gold,metal);
    church.finish();
  }

  function courtsPortal() {
    const [x,z]=project(51.5134735,-0.1135462);
    const court=model('Royal Courts of Justice · Strand entrance',x,z,0.321), face=court.frame();
    // The central hall sits behind two stepped Strand wings. These keep the
    // paired lancets, upper arcades and polygonal stair turrets readable from
    // street level without replacing the mapped mass of the courthouse.
    for(const side of [-1,1]){
      const wingX=side*9.35, wingZ=1.10;
      face.box(6.7,14.45,0.64,wingX,7.225,wingZ,limestone);
      face.box(6.9,0.28,0.82,wingX,6.15,wingZ+0.04,shadeStone);
      face.box(7.0,0.24,0.84,wingX,10.68,wingZ+0.04,lightStone);
      face.box(7.15,0.38,0.90,wingX,14.43,wingZ+0.02,lightStone);
      face.box(6.55,1.04,0.52,wingX,15.08,wingZ-0.07,shadeStone);
      for(let bay=-2;bay<=2;bay++)
        opening(face,wingX+bay*1.22,14.61,wingZ+0.24,0.64,0.88,0.31,
          {pointed:true,border:0.075,frame:lightStone,fill:0x514d43});
      face.box(6.9,0.22,0.77,wingX,15.68,wingZ,lightStone);
      for(const level of [1.18,6.53])for(const offset of [-0.94,0.94]){
        const sx=wingX+offset;
        opening(face,sx,level,wingZ+0.37,0.74,3.55,1.26,
          {pointed:true,border:0.13,frame:lightStone,fill:darkGlass,lit:true});
        face.box(0.11,2.45,0.09,sx,level+1.31,wingZ+0.55,shadeStone);
      }
      for(const offset of [-2.27,0,2.27]){
        const sx=wingX+offset;
        opening(face,sx,11.06,wingZ+0.37,0.68,2.48,0.94,
          {pointed:true,border:0.10,frame:lightStone,fill:darkGlass,lit:true});
      }
      for(let bay=-2;bay<=2;bay++){
        const sx=wingX+bay*1.27;
        face.box(0.13,0.60,0.10,sx,5.53,wingZ+0.46,lightStone);
        face.mesh(new THREE.TorusGeometry(0.23,0.045,5,12)
          .translate(sx,5.65,wingZ+0.52),shadeStone);
      }
      // A small eight-sided turret marks each return beside the recessed gate.
      const turretX=side*5.75, turretZ=-0.30;
      face.round(0.84,1.05,15.75,turretX,7.88,turretZ,limestone,stone,8);
      for(const [y,r] of [[0.52,1.10],[6.05,1.00],[10.77,0.98],[15.52,0.95]])
        face.round(r,r,0.20,turretX,y,turretZ,lightStone,stone,8);
      for(const y of [3.25,8.12,12.82])
        opening(face,turretX,y,turretZ+0.82,0.29,1.56,0.58,
          {pointed:true,border:0.08,frame:lightStone,fill:darkGlass});
      face.mesh(new THREE.ConeGeometry(1.16,3.25,8).translate(turretX,17.38,turretZ),lead);
      face.round(0.075,0.075,0.65,turretX,19.25,turretZ,gold,metal,8);
    }
    face.box(10.5,13.9,0.42,0,6.95,0.19,limestone);
    // The Strand portal has nested stone mouldings, paired granite shafts and two inner doors.
    for (const [w,h,z] of [[7.12,10.5,0.44],[6.59,10.1,0.58],[6.05,9.65,0.71],[5.48,9.19,0.83]]) {
      opening(face,0,0.16,z,w,h,h-3.9,{pointed:true,border:0.18,fill:0x423e37,frame:lightStone});
    }
    const shaft=0x867369;
    for (const sign of [-1,1]) {
      for (const [offset,z] of [[2.84,0.96],[3.11,0.83],[3.38,0.70]]) {
        const x=sign*offset;
        face.round(0.095,0.127,3.54,x,2.05,z,shaft,stone,10);
        face.round(0.16,0.11,0.18,x,3.87,z,lightStone,stone,10);
        face.box(0.30,0.20,0.32,x,0.24,z,shadeStone);
      }
      opening(face,sign*1.08,0.18,0.97,1.9,4.64,2.03,{pointed:true,border:0.17,frame:shadeStone,fill:0x494237});
      for (const inset of [-0.46,0.46]) {
        face.box(0.036,2.58,0.028,sign*1.08+inset,1.51,1.10,0x302b27);
      }
      face.box(0.07,0.20,0.06,sign*0.43,1.34,1.12,iron,metal);
    }
    face.mesh(new THREE.CircleGeometry(0.51,24).translate(0,5.48,0.97),0x272626);
    face.mesh(new THREE.TorusGeometry(0.51,0.069,6,24).translate(0,5.48,1.00),shadeStone);

    // The projecting arcade sits in front of the central hall's five upper lights.
    face.box(9.54,2.21,0.026,0,12.12,0.419,0x6a6358);
    for (let bay=-2;bay<=2;bay++) {
      opening(face,bay*0.73,11.11,0.43,0.47,2.08,0.63,{pointed:true,border:0.09,fill:darkGlass,lit:true});
    }
    const galleryOuter=archPoints(1.06,2.42,0.84,true);
    const galleryInner=archPoints(0.87,2.24,0.73,true);
    const galleryArch=[...galleryOuter.slice(1),galleryOuter[0],galleryInner[0],...galleryInner.slice(1).reverse()];
    for (let bay=-4;bay<=4;bay++) {
      const x=bay*1.06;
      face.shape(galleryArch,0.13,x,11.05,0.77,lightStone);
      face.round(0.064,0.082,1.51,x-0.53,11.82,0.94,shaft,stone,8);
      face.box(0.23,0.14,0.27,x-0.53,12.61,0.94,lightStone);
    }
    face.round(0.064,0.082,1.51,4.77,11.82,0.94,shaft,stone,8);
    cornice(face,9.78,10.99,0.33,0.82);
    cornice(face,10.2,13.77,0.35,0.49);

    pediment(face,8.4,13.89,0.42,5.1,lightStone);
    const roseY=15.87, roseZ=0.80;
    face.mesh(new THREE.CircleGeometry(1.29,40).translate(0,roseY,roseZ),darkGlass,windows);
    for (const [radius,tube] of [[1.34,0.12],[1.20,0.048],[0.70,0.036],[0.29,0.048]]) {
      face.mesh(new THREE.TorusGeometry(radius,tube,6,32).translate(0,roseY,roseZ+0.055),lightStone);
    }
    for (let petal=0;petal<12;petal++) {
      const angle=petal*TAU/12, dx=Math.cos(angle), dy=Math.sin(angle);
      face.mesh(new THREE.TorusGeometry(0.20,0.031,5,12).scale(1.19,0.92,1).rotateZ(angle)
        .translate(dx*0.93,roseY+dy*0.93,roseZ+0.065),lightStone);
      face.beam([dx*0.29,roseY+dy*0.29,roseZ+0.05],
        [dx*0.70,roseY+dy*0.70,roseZ+0.05],0.027,lightStone,stone,5);
    }

    for (const x of [-4.37,4.37]) {
      opening(face,x,3.31,0.46,0.86,5.32,1.56,{pointed:true,border:0.17,lit:true});
      face.box(0.084,3.60,0.12,x,5.22,0.61,lightStone);
      face.mesh(new THREE.TorusGeometry(0.27,0.049,6,16).translate(x,7.61,0.63),lightStone);
      face.round(0.35,0.46,3.01,x,15.33,0.67,limestone,stone,8);
      face.round(0.027,0.39,1.38,x,17.47,0.67,shadeStone,stone,8);
    }
    face.round(0.05,0.33,3.40,0,20.17,0.12,shadeStone,stone,8);
    court.finish();
  }

  function markNamedSite(outline, style) {
    styles.set(outline,style);
    const site=bounds(outline.ring);
    for (const b of buildings) {
      if (!b.pt) continue;
      const part=bounds(b.ring);
      if (within(part,site,1)&&contains(part.x,part.z,outline.ring)) styles.set(b,style);
    }
  }

  const named = name => buildings.find(b=>names[b.n]===name);
  const tower=named('Elizabeth Tower'), church=named("St Paul's Cathedral"),
    somerset=named('Somerset House'), law=named('Royal Courts of Justice');
  if (tower) elizabethTower(tower);
  if (church) {markNamedSite(church,'cathedral');cathedral(church);}
  if (somerset) {markNamedSite(somerset,'somerset');somersetCourt();somersetStrand();}
  if (law) {markNamedSite(law,'courts');courtsPortal();}
  const stMary=named('St Mary le Strand');
  if(stMary)stMaryLeStrand(stMary);
  const [bx,bz]=project(51.5129,-0.1174);
  const bush=buildings.find(b=>b.k&&contains(bx,bz,b.ring));
  if (bush) {styles.set(bush,'bush');bushHouse();}

  function coversPedestrianWay(road) {
    if (!fountain||road.kind!=='ped') return false;
    const {x,z,yaw,width,depth}=fountain, c=Math.cos(yaw), s=Math.sin(yaw);
    return road.pts.every(([rx,rz])=>{
      const dx=rx-x,dz=rz-z;
      return Math.abs(dx*c-dz*s)<(width-road.w)/2 && Math.abs(dx*s+dz*c)<(depth-road.w)/2;
    });
  }

  const matrix=new THREE.Matrix4();
  function update(hours,night,time,camera) {
    for (const [hour,minute] of clockHands) {
      hour.rotation.z=-hours*TAU/12;
      minute.rotation.z=-(hours%1)*TAU;
    }
    for (const dial of clockFaces) dial.emissiveIntensity=night*0.82;
    windows.emissiveIntensity=night*0.12;
    if (!fountain) return;
    const {jets,nozzles,x,z}=fountain;
    jets.visible=(camera.x-x)**2+(camera.z-z)**2+camera.y**2<260**2;
    if (!jets.visible) return;
    nozzles.forEach(([u,v],i)=>{
      const h=0.23+1.48*Math.max(0,Math.sin(time*1.46+i*0.32));
      matrix.makeScale(1,h,1).setPosition(u,0.102+h/2,v);
      jets.setMatrixAt(i,matrix);
    });
    jets.instanceMatrix.needsUpdate=true;
  }
  return {group,omitted,styles,towerFootprint,somersetPassage,coversPedestrianWay,update};
}
