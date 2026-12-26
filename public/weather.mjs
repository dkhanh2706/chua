import * as THREE from 'three';
import {seededRandom} from './garden-layout.mjs';

// A moving window onto a repeating volume of falling rain. The same two
// endpoints stay together when a streak wraps at the edge of the volume.
function makeRain(random,count,uniforms){
  const seeds=[],ends=[];
  for(let i=0;i<count;i++){
    const seed=[random(),random(),random()];
    seeds.push(...seed,...seed);
    ends.push(0,1);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(seeds,3));
  geometry.setAttribute('tip',new THREE.Float32BufferAttribute(ends,1));
  const material=new THREE.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,
    vertexShader:`
      uniform float time;
      attribute float tip;
      varying float alpha;
      void main(){
        vec3 box=vec3(34.,19.,34.);
        vec3 p=position*box+vec3(.88,-9.-position.z*3.,.38)*time;
        p=mod(p-cameraPosition+box*.5,box)-box*.5;
        float d=length(p);
        alpha=(1.-smoothstep(11.,17.,d))*smoothstep(1.,4.,d)*mix(.06,.46,tip);
        p+=cameraPosition;
        if(p.y<14.1 && distance(p.xz,vec2(0.,-13.))<18.5)alpha=0.;
        p+=vec3(.033,-.38,.017)*(tip-.5)*(.7+position.x*.6);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      uniform float rain;
      varying float alpha;
      void main(){gl_FragColor=vec4(.84,.94,1.,rain*alpha);}
    `
  });
  const streaks=new THREE.LineSegments(geometry,material);
  streaks.name='light-rain';streaks.frustumCulled=false;
  return streaks;
}

function makeFireflies(random,lowPoly,uniforms){
  const positions=[];
  // Real positions allow leaves, people and buildings to occlude the lights.
  function swarm(x,z,rx,rz,count){
    const n=lowPoly?Math.ceil(count*.7):count;
    for(let i=0;i<n;i++){
      const a=random()*Math.PI*2,r=Math.sqrt(random());
      positions.push(x+rx*r*Math.cos(a),.6+random()*2.6,z+rz*r*Math.sin(a));
    }
  }
  for(const plots of Object.values(window.GROVES)){
    for(const [x,z] of plots)swarm(x,z,5,5,11);
  }
  swarm(-29,10,15,10,85);swarm(27,8,5,25,70);
  swarm(30,420,15,14,86);swarm(30,394,8,15,42);
  for(const side of [-1,1])swarm(side*9,19,5.2,12,37);
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  const material=new THREE.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    vertexShader:`
      uniform float time,pixelScale;
      varying float light;
      void main(){
        float phase=position.x*4.57+position.z*1.72;
        float t=time*(.65+.34*sin(phase))+phase;
        vec3 p=position+vec3(sin(t)+.32*sin(t*2.5),.43*cos(t*1.42),.9*cos(t*.8));
        vec4 mv=viewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(pixelScale/max(-mv.z,1.),3.,36.);
        float pulse=.5+.5*sin(phase+time*(2.3+.8*cos(phase)));
        light=(.12+.88*pulse*pulse)*(1.-smoothstep(22.,54.,-mv.z))*smoothstep(1.,3.,-mv.z);
      }`,
    fragmentShader:`
      uniform float night,rain;
      varying float light;
      void main(){
        vec2 uv=gl_PointCoord-.5;
        float d=dot(uv,uv);
        float core=1.-smoothstep(.002,.021,d);
        vec3 color=vec3(.86,1.,.21)*exp(-d*19.)*.52+vec3(1.,.98,.61)*core;
        gl_FragColor=vec4(color,light*night*(1.-rain*.43));
      }`
  });
  const points=new THREE.Points(geometry,material);
  points.name='garden-fireflies';
  return points;
}

export class GardenWeather {
  constructor(parent,cycle,lowPoly){
    const random=seededRandom(712);
    this.uniforms={time:{value:0},pixelScale:{value:1},rain:cycle.rain,night:cycle.uniform};
    this.rain=makeRain(random,lowPoly?1450:2500,this.uniforms);
    this.fireflies=makeFireflies(random,lowPoly,this.uniforms);
    parent.add(this.rain,this.fireflies);
  }
  update(time,inside,height){
    const u=this.uniforms;
    u.time.value=time;
    u.pixelScale.value=height*.48;
    this.rain.visible=!inside&&u.rain.value>.01;
    this.fireflies.visible=u.night.value>.04;
  }
}
