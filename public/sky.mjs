import * as THREE from 'three';
import {seededRandom} from './garden-layout.mjs';

// A high cloud layer projected onto the sky. All octaves share one small noise tile.
export function buildSky(parent,cycle,time){
  const random=seededRandom(5907);
  const noise=new THREE.DataTexture(Uint8Array.from({length:128*128},()=>random()*256),128,128,THREE.RedFormat);
  noise.wrapS=noise.wrapT=THREE.RepeatWrapping;
  noise.magFilter=noise.minFilter=THREE.LinearFilter;noise.needsUpdate=true;
  const material=new THREE.ShaderMaterial({
    uniforms:{night:cycle.uniform,sunset:cycle.sunset,rain:cycle.rain,sunDir:{value:cycle.sunDirection},time,grain:{value:noise}},
    side:THREE.BackSide,depthWrite:false,
    vertexShader:`
      varying vec3 direction;
      void main(){
        direction=position;
        vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=clip.xyww;
      }`,
    fragmentShader:`
      varying vec3 direction;
      uniform sampler2D grain;
      uniform float night,sunset,rain,time;
      uniform vec3 sunDir;
      float cloud(vec2 uv){return texture2D(grain,uv/128.).r;}
      void main(){
        vec3 ray=normalize(direction);
        float altitude=max(.0,ray.y);
        float glow=max(0.,dot(ray,normalize(sunDir)));
        vec3 blue=mix(vec3(.98,.896,.735),vec3(.40,.775,.91),smoothstep(-.08,.27,altitude));
        blue=mix(blue,vec3(.15,.45,.81),smoothstep(.22,.9,altitude));
        blue+=vec3(.55,.29,.07)*pow(glow,12.);
        vec3 twilight=mix(vec3(.16,.27,.40),vec3(.026,.061,.175),smoothstep(.0,.59,altitude));
        vec3 dusk=mix(vec3(1.,.56,.37),vec3(.74,.36,.54),smoothstep(.0,.33,altitude));
        dusk=mix(dusk,vec3(.18,.16,.44),smoothstep(.21,.78,altitude));
        dusk+=vec3(.28,.25,.05)*pow(glow,9.)+vec3(.28,.26,.11)*pow(glow,120.);
        vec3 sky=mix(mix(blue,dusk,sunset),twilight,night);
        vec2 p=ray.xz/(altitude+.055)*vec2(1.85,2.5)+vec2(.012*time,0.);
        float f=.55*cloud(p)+.26*cloud(p*2.32)+.13*cloud(p*5.5)+.06*cloud(p*12.);
        vec3 light=mix(vec3(.83,.88,.92),vec3(1.,.99,.91),smoothstep(.52,.67,f));
        light=mix(light,mix(vec3(1.,.72,.49),vec3(.55,.28,.48),smoothstep(.48,.7,f+altitude*.14)),sunset);
        f+=rain*.12;
        sky=mix(sky,mix(light,vec3(.24,.32,.49),night),smoothstep(.48,.68,f)*smoothstep(.015,.15,altitude)*.93);
        vec3 grey=mix(vec3(.51,.62,.71),vec3(.12,.17,.29),night)*(.58+.56*f);
        sky=mix(sky,grey,rain*.56);
        gl_FragColor=vec4(sky+vec3(.16)*pow(glow,90.)*(1.-rain*.8),1.);
      }`
  });
  const sky=new THREE.Mesh(new THREE.SphereGeometry(1,24,12),material);
  sky.name='coastal-sky';sky.frustumCulled=false;sky.renderOrder=100;parent.add(sky);

  // Broken limestone ridges beyond the navigable water, fading into sea mist.
  const geo=new THREE.IcosahedronGeometry(1,1),p=geo.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const k=1.12-y*.22+.09*Math.sin(x*13+z*7)+.06*Math.sin(32*z+4*y);
    p.setXYZ(i,x*k,y+.065*Math.sin(x*10+z*7),z*k);
  }
  geo.computeVertexNormals();
  const peaks=new THREE.InstancedMesh(geo,new THREE.MeshLambertMaterial({flatShading:true}),108);
  const o=new THREE.Object3D();
  for(let i=0;i<peaks.count;i++){
    const a=Math.floor(i/6)*2.4+random()*.32,r=485+random()*230;
    const h=(.25+random()*.75)*(48+30*Math.sin(Math.floor(i/6)*1.73));
    o.position.set(Math.sin(a)*r,-7,190+Math.cos(a)*r*1.4);
    o.rotation.set(0,a,.18*random()-.09);o.scale.set(18+random()*40,h,25+random()*20);
    o.updateMatrix();peaks.setMatrixAt(i,o.matrix);
    peaks.setColorAt(i,new THREE.Color(i%3?'#528581':'#50747c'));
  }
  peaks.name='misty-karsts';parent.add(peaks);
}
