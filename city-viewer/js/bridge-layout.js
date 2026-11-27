// Parallel road, cycleway and sidewalk records describe one bridge deck.
// Only the boundary of their combined deck receives parapets and collisions.
export const bridgeHalfWidth = road => road.w / 2 + (road.kind === 'car' ? 3 : .6);

export function createBridgeBoundary(roads) {
  const cellSize = 40, cells = new Map();
  roads.forEach((road, owner) => {
    if (!road.bridge && !road.raisedBridge) return;
    const half = bridgeHalfWidth(road);
    for (let i = 1; i < road.pts.length; i++) {
      const [ax,az] = road.pts[i-1], [bx,bz] = road.pts[i];
      const length = Math.hypot(bx-ax,bz-az);
      if (length < .01) continue;
      const segment = { road,owner,ax,az,tx:(bx-ax)/length,tz:(bz-az)/length,length,half };
      for (let x = Math.floor((Math.min(ax,bx)-half)/cellSize); x <= Math.floor((Math.max(ax,bx)+half)/cellSize); x++) {
        for (let z = Math.floor((Math.min(az,bz)-half)/cellSize); z <= Math.floor((Math.max(az,bz)+half)/cellSize); z++) {
          const key = `${x},${z}`;
          if (!cells.has(key)) cells.set(key,[]);
          cells.get(key).push(segment);
        }
      }
    }
  });
  const owners = new Map(roads.map((road,index) => [road,index]));
  return (road,x,z,tx,tz) => {
    for (const other of cells.get(`${Math.floor(x/cellSize)},${Math.floor(z/cellSize)}`) ?? []) {
      const level = candidate => candidate.raisedBridge ? 2 : candidate.layer ?? 0;
      if (other.road === road || level(other.road) !== level(road)) continue;
      const sharedDeck=(road.raisedBridge&&other.road.raisedBridge)||(road.name&&road.name===other.road.name);
      if (!sharedDeck && Math.abs(tx*other.tx + tz*other.tz) < .8) continue;
      const dx=x-other.ax,dz=z-other.az;
      const along=dx*other.tx+dz*other.tz;
      if (along < -.05 || along > other.length+.05) continue;
      const across=Math.abs(dx*other.tz-dz*other.tx);
      if (across < other.half-.08) return false;
      // Coincident duplicate edges keep one owner rather than deleting both.
      if (across <= other.half+.08 && other.owner < owners.get(road)) return false;
    }
    return true;
  };
}

// The BFI footprint lies beneath Waterloo Bridge. This game-space clearance
// profile preserves that building and gives the bridge continuous land ramps.
// Elevation is inferred for the scene, not a surveyed bridge-height dataset.
export function createWaterlooElevation(roads) {
  const members = new Set(roads.filter(road => road.name === 'Waterloo Bridge'));
  const segments=[];
  let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
  for(const road of members)for(let i=1;i<road.pts.length;i++){
    const a=road.pts[i-1],b=road.pts[i],dx=b[0]-a[0],dz=b[1]-a[1],l2=dx*dx+dz*dz;
    if(!l2)continue;
    const half=bridgeHalfWidth(road);
    segments.push({a,dx,dz,l2,half});
    minX=Math.min(minX,a[0]-half,b[0]-half);maxX=Math.max(maxX,a[0]+half,b[0]+half);
    minZ=Math.min(minZ,a[1],b[1]);maxZ=Math.max(maxZ,a[1],b[1]);
  }
  const ease=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
  const profile=z=>8.5*Math.min(ease((z-minZ)/110),ease((maxZ-z)/100));
  return { members, bounds:{minX,maxX,minZ,maxZ}, profile,
    heightAt(x,z){
      if(x<minX||x>maxX||z<minZ||z>maxZ)return 0;
      for(const {a,dx,dz,l2,half} of segments){
        const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/l2));
        if((x-a[0]-t*dx)**2+(z-a[1]-t*dz)**2<=(half+.12)**2)return profile(z);
      }
      return 0;
    },
  };
}
