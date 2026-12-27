/* UOVO VERO (Valerio 25/12/2026: «voglio vedere l'uovo in tutte le sue dinamiche, come se fosse un uovo vero»).
   Motore fisico Rapier: rotola e dondola, urta davvero muri e rocce, si incrina dove prende il colpo,
   si spezza in cocci (piccoli vicino al colpo, grandi lontano), il tuorlo si schiaccia e tremola, l'albume cola. */
window.UovoVero=({THREE,RAPIER,MarchingCubes,scena,guscio_mat,dentro_mat,rosso_mat,bianco_mat})=>{
 const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z),clamp=THREE.MathUtils.clamp;
 const G=-20,PASSO=1/120;
 let api=null,mondo,statici,corpi,uova,liquidi,resto=0,quadri=0,fermo_liq=false,pelle=null;
 const radici=new THREE.Group();scena.add(radici);
 /* gruppi: 1 mondo, 2 uovo, 4 cocci, 8 albume, 16 protezioni */
 const GR=(sono,tocco)=>(sono<<16)|tocco;
 function azzera(){if(api)api.recinto=null;radici.clear();mondo?.free?.();mondo=new RAPIER.World({x:0,y:G,z:0});mondo.timestep=PASSO;statici=new Map();corpi=[];uova=[];liquidi=[];resto=0;fermo_liq=false;quadri=0;if(pelle)pelle.visible=false}
 /* cose ferme: la forma vera, triangolo per triangolo */
 function solido(oggetto,{attrito=.7,rimbalzo=.05}={},figli=true){oggetto.updateWorldMatrix(true,figli);const uno=m=>{if(!m.isMesh||m.userData.aria)return;const p=m.geometry.attributes.position,v=new Float32Array(p.count*3),a=V();
   for(let i=0;i<p.count;i++){a.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld);v.set([a.x,a.y,a.z],i*3)}
   const idx=m.geometry.index?Uint32Array.from(m.geometry.index.array):Uint32Array.from({length:p.count},(_,i)=>i);
   mondo.createCollider(RAPIER.ColliderDesc.trimesh(v,idx).setFriction(attrito).setRestitution(rimbalzo).setCollisionGroups(GR(1,0xffff)))};figli?oggetto.traverse(uno):uno(oggetto)}
 /* scatola ferma invisibile (pavimenti, sponde) */
 function lastra(x,y,z,w,h,d,{attrito=.8,rimbalzo=.05}={}){mondo.createCollider(RAPIER.ColliderDesc.cuboid(w/2,h/2,d/2).setTranslation(x,y,z).setFriction(attrito).setRestitution(rimbalzo).setCollisionGroups(GR(1,0xffff)))}
 function palla(x,y,z,r){mondo.createCollider(RAPIER.ColliderDesc.ball(r).setTranslation(x,y,z).setFriction(.8).setCollisionGroups(GR(1,0xffff)))}
 /* un corpo che si muove con la sua figura */
 function corpo(figura,forme,{pos=V(),vel=V(),giro=V(),quat,massa,attrito=.6,rimbalzo=.2,gruppo=16,tocco=1|16,aria=0,aria_giro=.4,ccd=true}={}){
  const d=RAPIER.RigidBodyDesc.dynamic().setTranslation(pos.x,pos.y,pos.z).setLinvel(vel.x,vel.y,vel.z).setAngvel(giro).setLinearDamping(aria).setAngularDamping(aria_giro).setCcdEnabled(ccd);
  if(quat)d.setRotation(quat);const b=mondo.createRigidBody(d),n=forme.length;
  for(const f of forme){f.setFriction(attrito).setRestitution(rimbalzo).setCollisionGroups(GR(gruppo,tocco));if(massa)f.setMass(massa/n);mondo.createCollider(f,b)}
  if(figura){figura.position.copy(pos);if(quat)figura.quaternion.copy(quat);if(!figura.parent)radici.add(figura)}
  const c={b,figura,gruppo,prima:vel.clone(),su_urto:null};corpi.push(c);return c}
 function togli(c){mondo.removeRigidBody(c.b);corpi.splice(corpi.indexOf(c),1);c.figura&&radici.remove(c.figura)}

 /* ---------- la forma dell'uovo ---------- */
 const punto=(phi,a,r=1)=>{const y=-Math.cos(a),q=Math.sin(a)*(.82-.1*y)*r;return V(Math.sin(phi)*q,y*1.08*r,Math.cos(phi)*q)};
 const RIGHE=64,SPICCHI=96;
 function geo_uovo(){const pos=[],uv=[],idx=[];for(let j=0;j<=RIGHE;j++)for(let i=0;i<=SPICCHI;i++){const a=j/RIGHE*Math.PI,f=i/SPICCHI*6.2832-Math.PI,p=punto(f,a);pos.push(p.x,p.y,p.z);uv.push(i/SPICCHI,j/RIGHE)}
  for(let j=0;j<RIGHE;j++)for(let i=0;i<SPICCHI;i++){const q=j*(SPICCHI+1)+i,r=q+SPICCHI+1;idx.push(q,q+1,r,q+1,r+1,r)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g}
 const scafo=(()=>{const v=[];for(let j=0;j<=16;j++)for(let i=0;i<24;i++){const p=punto(i/24*6.2832,j/16*Math.PI);v.push(p.x,p.y,p.z)}return new Float32Array(v)})();
 let seme=11;const caso=()=>(seme=(seme*16807)%2147483647)/2147483647;

 /* uovo: {c (corpo), mesh, crepa(punto,forza), rompi()} */
 function uovo({pos=V(),vel=V(),giro=V(),quat,massa=1,figura_extra}={}){
  const mat=guscio_mat(),tela=mat.map.image,copia=document.createElement('canvas');copia.width=tela.width;copia.height=tela.height;const x=copia.getContext('2d');x.drawImage(tela,0,0);
  mat.map=new THREE.CanvasTexture(copia);mat.map.colorSpace=THREE.SRGBColorSpace;mat.map.flipY=true;
  const g=new THREE.Group(),m=new THREE.Mesh(geo_uovo(),mat);m.castShadow=m.receiveShadow=true;g.add(m);if(figura_extra)g.add(figura_extra);
  const forma=RAPIER.ColliderDesc.convexHull(scafo);
  const c=corpo(g,[forma],{pos,vel,giro,quat,massa,attrito:.55,rimbalzo:.28,gruppo:2,tocco:1,aria_giro:.25});
  const u={c,mesh:m,figura:g,rotto:false,
   crepa(dir,forza=1){if(!u.rotto)crepa(m,dir,forza)},
   rompi(dir,spinta=1){if(u.rotto)return;u.rotto=true;const t=c.b.translation(),q=new THREE.Quaternion().copy(c.b.rotation()),vel=c.prima.clone();togli(c);esplodi(V().copy(t),q,vel,dir,mat,spinta)}};
  c.uovo=u;uova.push(u);return u}

 /* crepe che partono dal punto del colpo (direzione nel mondo), disegnate sul guscio vero */
 function crepa(m,dir,forza=1){const mat=m.material;if(!mat.userData.tela){const t=mat.map.image,c=document.createElement('canvas');c.width=t.width;c.height=t.height;c.getContext('2d').drawImage(t,0,0);const n=new THREE.CanvasTexture(c);n.colorSpace=THREE.SRGBColorSpace;n.wrapS=THREE.RepeatWrapping;mat.map=n;mat.userData.tela=c;mat.needsUpdate=true}
  const tela=mat.userData.tela,x=tela.getContext('2d'),W=tela.width,H=tela.height,q=m.getWorldQuaternion(new THREE.Quaternion()),d=dir.clone().normalize().applyQuaternion(q.clone().invert());
  const a=Math.acos(clamp(-d.y,-1,1)),f=Math.atan2(d.x,d.z),giro=m.geometry.parameters?.phiStart??-Math.PI,u0=(((f-giro)/6.2832)%1+1)%1*W,v0=(1-a/Math.PI)*H;x.lineCap='round';
  const ramo=(px,py,ang,n,sp,o)=>{for(let i=0;i<n;i++){ang+=(caso()-.5)*1.4;const l=W/55*(.6+caso()),nx=px+Math.cos(ang)*l,ny=py+Math.sin(ang)*l*.8;
    for(const[col,w,sc]of[['#fff6e0',sp*(1-i/n)+4,3],['#2e1d0c',sp*(1-i/n)+2,0]]){x.strokeStyle=col;x.lineWidth=w;x.beginPath();x.moveTo(px+o+sc,py+sc);x.lineTo(nx+o+sc,ny+sc);x.stroke()}px=nx;py=ny;if(i===2&&sp>3)ramo(px,py,ang+(caso()<.5?-1:1),n-3,sp*.6,o)}};
  for(let i=0,n=5+Math.round(forza*4);i<n;i++){const s0=seme,ang=i/n*6.2832+caso(),s1=seme;for(const o of[-W,0,W]){seme=s1;ramo(u0,v0,ang,4+Math.round(forza*6),W/190*(.8+forza*.6),o)}}
  x.fillStyle='#3a260f';x.beginPath();x.arc(u0,v0,W/110*forza,0,7);x.fill();mat.map.needsUpdate=true}
 /* il guscio va in pezzi: cocci, albume che schizza, tuorlo molle */
 function esplodi(p,q,vel,dir,mat,spinta=1){const d=dir.clone().normalize();cocci(p,q,vel,d.clone().applyQuaternion(q.clone().invert()),mat,spinta);
  cola(p.clone().addScaledVector(d,.25),140,vel.clone().multiplyScalar(.25),.34,spinta);tuorlo(p,vel.clone().multiplyScalar(.3).addScaledVector(d,-1.5*spinta).add(V(0,2.5,0)))}

 /* ---------- cocci: il guscio si divide attorno a semi, fitti vicino al colpo ---------- */
 function cocci(p0,q0,vel,colpo,mat,spinta){
  const semi=[];for(let i=0;i<28;i++){let d=V(caso()*2-1,caso()*2-1,caso()*2-1).normalize();if(i<16)d=colpo.clone().addScaledVector(d,.25+i*.055).normalize();semi.push(d)}
  const geo=geo_uovo(),P=geo.attributes.position,UV=geo.attributes.uv,I=geo.index.array,pezzi=semi.map(()=>[]);
  const a=V();for(let t=0;t<I.length;t+=3){a.set(0,0,0);for(let k=0;k<3;k++)a.add(V().fromBufferAttribute(P,I[t+k]));a.divideScalar(3).normalize();
   /* bordo a denti */
   a.x+=.03*Math.sin(a.y*13+a.z*7);a.y+=.03*Math.sin(a.z*11+a.x*9);a.z+=.03*Math.sin(a.x*15+a.y*5);
   let m=0,v=-9;semi.forEach((s,i)=>{const k=s.dot(a)/a.length();if(k>v){v=k;m=i}});pezzi[m].push(I[t],I[t+1],I[t+2])}
  /* le linee di rottura si lisciano: la griglia del guscio non si vede come una scaletta */
  {const di=new Map();for(const tri of pezzi){const lati=new Map();for(let t=0;t<tri.length;t+=3)for(const[s,e]of[[tri[t],tri[t+1]],[tri[t+1],tri[t+2]],[tri[t+2],tri[t]]]){const k=s<e?s+'_'+e:e+'_'+s;lati.has(k)?lati.delete(k):lati.set(k,[s,e])}
    for(const[s,e]of lati.values())for(const[x,y]of[[s,e],[e,s]])(di.get(x)||di.set(x,new Set()).get(x)).add(y)}
   for(let giro=0;giro<3;giro++){const nuovi=[...di].map(([i,n])=>{const v=V().fromBufferAttribute(P,i),media=V();for(const j of n)media.add(V().fromBufferAttribute(P,j));return[i,v.lerp(media.divideScalar(n.size),.5)]});for(const[i,v]of nuovi)P.setXYZ(i,v.x,v.y,v.z)}}
  for(const tri of pezzi){if(tri.length<6)continue;const centro=V();for(const i of tri)centro.add(V().fromBufferAttribute(P,i));centro.divideScalar(tri.length);
   const fuori=[],dentro=[],uv=[],orlo=[],lati=new Map();
   for(const i of tri){const v=V().fromBufferAttribute(P,i);fuori.push(v.x-centro.x,v.y-centro.y,v.z-centro.z);uv.push(UV.getX(i),UV.getY(i))}
   for(let t=0;t<tri.length;t+=3){const [i,j,k]=[tri[t],tri[t+1],tri[t+2]];for(const i2 of[i,k,j]){const v=V().fromBufferAttribute(P,i2).multiplyScalar(.95).sub(centro);dentro.push(v.x,v.y,v.z)}
    for(const[s,e]of[[i,j],[j,k],[k,i]]){const key=s<e?s+'_'+e:e+'_'+s;lati.has(key)?lati.delete(key):lati.set(key,[s,e])}}
   for(const[s,e]of lati.values()){const A=V().fromBufferAttribute(P,s),B=V().fromBufferAttribute(P,e),A2=A.clone().multiplyScalar(.95),B2=B.clone().multiplyScalar(.95);for(const v of[A,B,A2,B,B2,A2]){orlo.push(v.x-centro.x,v.y-centro.y,v.z-centro.z)}}
   const fa=(pos,u)=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));if(u)g.setAttribute('uv',new THREE.Float32BufferAttribute(u,2));else g.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(pos.length/3*2),2));g.computeVertexNormals();return g};
   const gruppo=new THREE.Group();for(const[g,m]of[[fa(fuori,uv),mat],[fa(dentro),dentro_mat],[fa(orlo),dentro_mat]]){const o=new THREE.Mesh(g,m);o.castShadow=o.receiveShadow=true;gruppo.add(o)}
   const nube=new Float32Array([...fuori,...dentro]),forma=RAPIER.ColliderDesc.convexHull(nube)||RAPIER.ColliderDesc.ball(.12);
   const pos=centro.clone().applyQuaternion(q0).add(p0),via=centro.clone().normalize().applyQuaternion(q0);
   const vicino=Math.max(0,centro.clone().normalize().dot(colpo));
   const v=vel.clone().multiplyScalar(.3+.25*caso()).addScaledVector(via,(1.6+vicino*4)*spinta*(.5+caso())).add(V(0,2.5*caso()*spinta,0));v.y=Math.min(v.y,3.5);
   gruppo.userData.fuori=centro.clone().normalize();corpo(gruppo,[forma],{pos,quat:q0,vel:v,giro:V(caso()-.5,caso()-.5,caso()-.5).multiplyScalar(18),massa:.04,attrito:.8,rimbalzo:.25,gruppo:4,tocco:1|16,aria:.15,aria_giro:1.2})}}

 /* ---------- tuorlo: molle, si schiaccia quando atterra e tremola ---------- */
 function tuorlo(p,vel){const o=new THREE.Mesh(new THREE.SphereGeometry(.3,40,28).scale(1.15,.65,1.15),rosso_mat);o.castShadow=true;
  const c=corpo(o,[RAPIER.ColliderDesc.ball(.2)],{pos:p,vel,massa:.3,attrito:1,rimbalzo:0,gruppo:4,tocco:1,aria:.6,aria_giro:8});
  c.tuorlo={s:1,v:0}}

 /* ---------- albume: tante gocce che si tengono tra loro, disegnate come un liquido solo ---------- */
 function cola(p,n,vel,raggio=.3,spinta=1){const gocce=[];for(let i=0;i<n&&liquidi.length<300;i++){const d=V(caso()-.5,caso()-.5,caso()-.5).multiplyScalar(2*raggio);
   const q=p.clone().add(d),v=vel.clone().addScaledVector(d,raggio>.3?8*spinta:1).add(V(0,caso()*(raggio>.3?3:.5),0));
   const b=mondo.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(q.x,q.y,q.z).setLinvel(v.x,v.y,v.z).setLinearDamping(.8).lockRotations());
   mondo.createCollider(RAPIER.ColliderDesc.ball(.075).setFriction(.45).setRestitution(0).setMass(.004).setCollisionGroups(GR(8,1)),b);liquidi.push({b})}}
 function disegna_liquido(){if(!liquidi.length){if(pelle)pelle.visible=false;return}
  if(!pelle){pelle=new MarchingCubes(40,bianco_mat,false,false,24000);pelle.frustumCulled=false;pelle.renderOrder=2}
  if(!pelle.parent)radici.add(pelle);pelle.visible=true;
  const l=liquidi.map(g=>g.b.translation()),m=V(),min=V(1e9,1e9,1e9),max=V(-1e9,-1e9,-1e9);for(const t of l){m.add(t)}m.divideScalar(l.length);
  const vicine=l.filter(t=>{if(V().copy(t).distanceTo(m)>=4.5)return false;let n=0;for(const u of l){if(u!==t&&Math.abs(u.x-t.x)<.3&&Math.abs(u.y-t.y)<.3&&Math.abs(u.z-t.z)<.3&&++n>=7)return true}return false});if(!vicine.length){pelle.visible=false;return}for(const t of vicine){min.min(t);max.max(t)}
  const centro=min.clone().add(max).multiplyScalar(.5),lato=clamp(Math.max(max.x-min.x,max.y-min.y,max.z-min.z)+.9,2.2,8);
  pelle.position.copy(centro);pelle.scale.setScalar(lato/2);const piatto=clamp((max.y-min.y)*.5,.42,1);pelle.scale.y*=piatto;pelle.position.y=min.y+(centro.y-min.y)*piatto;pelle.reset();pelle.isolation=60;
  const sott=9,r=.205/lato,forza=(pelle.isolation+sott)*r*r;
  for(const t of vicine)pelle.addBall((t.x-centro.x)/lato+.5,(t.y-.035-centro.y)/lato+.5,(t.z-centro.z)/lato+.5,forza,sott);
  pelle.update()}
 /* le gocce vicine si tirano: non e' sabbia */
 function coesione(){const celle=new Map(),K=.3,chiave=(x,y,z)=>x+','+y+','+z;for(const g of liquidi){g.p=g.b.translation();g.k=[Math.floor(g.p.x/K),Math.floor(g.p.y/K),Math.floor(g.p.z/K)];const k=chiave(...g.k);(celle.get(k)||celle.set(k,[]).get(k)).push(g)}
  for(const g of liquidi){let fx=0,fy=0,fz=0,n=0;for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++)for(const h of celle.get(chiave(g.k[0]+i,g.k[1]+j,g.k[2]+k))||[]){if(h===g)continue;const dx=h.p.x-g.p.x,dy=h.p.y-g.p.y,dz=h.p.z-g.p.z,d=Math.hypot(dx,dy,dz);if(d>.34||d<1e-4)continue;const f=(d-.15)/d;fx+=dx*f;fy+=dy*f;fz+=dz*f;if(++n>9)break}
    if(n)g.b.applyImpulse({x:fx*.0022,y:fy*.0012,z:fz*.0022},true)}}

 /* dentro la gabbia: cocci, tuorlo e albume non escono */
 function dentro(t,largo){const r=api.recinto;if(!r)return false;const dx=t.x-r.x,dz=t.z-r.z,d=Math.hypot(dx,dz),m=r.r*largo;if(d<=m)return false;t.x=r.x+dx/d*m;t.z=r.z+dz/d*m;return true}
 function stringi(b,largo){const t=b.translation();if(!dentro(t,largo))return;b.setTranslation(t,true);const v=b.linvel();b.setLinvel({x:0,y:v.y,z:0},true)}
 /* ---------- il tempo ---------- */
 let giri=0;
 function avanza(dt){resto=Math.min(resto+dt,.06);let n=Math.floor(resto/PASSO);
  /* la slitta va al suo posto un passettino alla volta: tutta nel primo, sui computer lenti sparava l'uovo fuori scena (27/12) */
  const guidati=[];mondo.forEachRigidBody(b=>b.isKinematic()&&guidati.push([b,b.nextTranslation(),b.nextRotation()]));
  while(resto>=PASSO){resto-=PASSO;const k=1/Math.max(1,n--);for(const[b,p,q]of guidati){const c=b.translation(),r=b.rotation(),s=r.x*q.x+r.y*q.y+r.z*q.z+r.w*q.w<0?-1:1,m={x:r.x+(q.x*s-r.x)*k,y:r.y+(q.y*s-r.y)*k,z:r.z+(q.z*s-r.z)*k,w:r.w+(q.w*s-r.w)*k},l=Math.hypot(m.x,m.y,m.z,m.w);b.setNextKinematicTranslation({x:c.x+(p.x-c.x)*k,y:c.y+(p.y-c.y)*k,z:c.z+(p.z-c.z)*k});b.setNextKinematicRotation({x:m.x/l,y:m.y/l,z:m.z/l,w:m.w/l})}
   for(const c of corpi)c.prima.copy(c.b.linvel());
   if(liquidi.length&&!(giri%4)&&!fermo_liq)coesione();giri++;
   mondo.step();
   if(api.recinto){for(const c of corpi)if(c.gruppo===4)stringi(c.b,1);for(const g of liquidi)stringi(g.b,1.6)}
   for(const c of[...corpi]){if(!c.su_urto)continue;const v=V().copy(c.b.linvel()),d=v.clone().sub(c.prima);d.y-=G*PASSO;const forza=d.length();if(forza>2.2)c.su_urto(forza,d.clone().negate())}}
  for(const c of corpi){const t=c.b.translation();if(!c.figura)continue;c.figura.position.copy(t);c.figura.quaternion.copy(c.b.rotation());
   const y=c.tuorlo;if(y){const v=c.b.linvel(),urto=Math.hypot(v.x-c.prima.x,v.y-c.prima.y,v.z-c.prima.z),fermo=Math.hypot(v.x,v.y,v.z)<1.5;if(urto>2)y.v-=urto*.5;
     y.v+=((fermo?.6:.8)-y.s)*140*dt-y.v*7*dt;y.s=clamp(y.s+y.v*dt,.35,1.5);c.figura.quaternion.identity();c.figura.scale.set(1/Math.sqrt(y.s),y.s,1/Math.sqrt(y.s));c.figura.position.y=t.y-.2+.195*y.s}}
  if(liquidi.length&&!(++quadri%2)&&!fermo_liq){if(quadri>40)disegna_liquido();if(quadri>150&&liquidi.every(g=>{const v=g.b.linvel();return Math.abs(v.x)+Math.abs(v.y)+Math.abs(v.z)<.35})){fermo_liq=true;for(const g of liquidi)g.b.setEnabled(false)}}}
 azzera();
 /* scorza: l'involucro di un sasso, un punto ogni tanti */
 function scorza(m){const p=m.geometry.attributes.position,passo=Math.max(1,Math.floor(p.count/400)),v=[],a=V();for(let i=0;i<p.count;i+=passo){a.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld);v.push(a.x,a.y,a.z)}
   const f=RAPIER.ColliderDesc.convexHull(new Float32Array(v));if(f)mondo.createCollider(f.setFriction(.8).setCollisionGroups(GR(1,0xffff)))}
 return api={recinto:null,dentro,velo(v){if(pelle)pelle.visible=v;if(!v)fermo_liq=true},azzera,solido,lastra,palla,scorza,corpo,togli,uovo,crepa,esplodi,cola,avanza,radici,punto,geo_uovo,get mondo(){return mondo},get uova(){return uova},get corpi(){return corpi},get gocce(){return liquidi.length},RAPIER,GR}};
