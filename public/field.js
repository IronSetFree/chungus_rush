const TAU=2*Math.PI;
const loadArt=name=>{const img=new Image();img.src='art/'+name+'.webp';return img};
const art={bg:loadArt('chicago'),back:loadArt('runner'),red:loadArt('defense')};
const assets=Promise.all(Object.values(art).map(img=>img.decode())).then(()=>true,()=>false);
class Stadium {
  constructor(el){
    this.el=el;
    this.ctx=el.getContext("2d",{alpha:false});
    this.dust=[];this.badges=[];this.flash=0;this.last=0;
    this.reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.resize();
    this.grain=[];
    let seed=5219;
    for(let i=0;i<1200;i++){
      const rand=()=>((seed=seed*16807%2147483647)/2147483647);
      this.grain.push([rand()*44-22,rand()*19,rand()>.5,rand()-.5]);
    }
  }
  resize(){
    let W=this.w=innerWidth,H=this.h=innerHeight;
    const q=Math.min(devicePixelRatio||1,1.8,2200/W,1700/H);
    this.el.width=W*q;this.el.height=H*q;this.ctx.setTransform(q,0,0,q,0,0);
    this.scale=Math.min(H*.067,W/12.9);
    this.sz=Math.min(H*.35,W*.38);
    this.base=H*(W<H?.805:.88);this.sky=H*(W<H?.25:.215);
    this.depth=W<H?12:10;this.limit=69;
    this.mid=W*.5;
  }
  s(z){return this.depth/(this.depth+z)}
  py(z){return this.sky+(this.base-this.sky)*this.s(z)}
  px(x,z){return this.mid+(x-this.cam)*this.scale*this.s(z)}
  box(a,b,z1,z2,c){
    const k=this.ctx,y1=this.py(z1),y2=this.py(z2);
    k.fillStyle=c;k.beginPath();k.moveTo(this.px(a,z1),y1);k.lineTo(this.px(b,z1),y1);
    k.lineTo(this.px(b,z2),y2);k.lineTo(this.px(a,z2),y2);k.closePath();k.fill();
  }
  backdrop(r){
    const k=this.ctx,W=this.w,H=this.h,end=this.py(this.limit);
    k.fillStyle='#112346';k.fillRect(0,0,W,H);
    const sw=Math.max(W*1.055,end*2.52);
    k.drawImage(art.bg,(W-sw)/2-this.cam*W*.002,0,sw,end+1);
    k.fillStyle='#19533d';k.fillRect(0,end,W,H-end);
    // Five-yard mowing bands, sideline lanes, and an end zone every 100 yards.
    const y=r.yards, a=Math.floor((y-6)/5)*5;
    for(let q=a;q<y+this.limit;q+=5){
      const z=Math.max(-5,q-y),far=Math.min(this.limit,q+5-y);
      if(far<=z)continue;
      const stripe=q>=95&&(q+5)%100===0;
      this.box(-90,90,z,far,q%10===0?'#197649':'#1b8050');
      this.box(-13.8,13.8,z,far,'#b9d9b9');
      this.box(-12.75,12.75,z,far,'#157040');
      this.box(-11.8,11.8,z,far,'#ebf6e2');
      this.box(-11.35,11.35,z,far,stripe?'#152c55':q%10===0?'#288e4a':'#2d9b51');
      if(stripe){
        this.box(-11.35,11.35,z,z+.28,'#ff6718');
        this.box(-11.35,11.35,far-.28,far,'#ff6718');
        const yy=(this.py(far)+this.py(z))*.5;
        k.save();k.translate(this.px(0,(far+z)/2),yy);
        k.scale(this.s((z+far)/2)*this.scale/46,(this.py(z)-this.py(far))/165);
        k.fillStyle='#fff9e6';k.font='700 136px Oswald,sans-serif';k.textAlign='center';k.textBaseline='middle';k.fillText('C H I C A G O',0,0,885);k.restore()
      }
    }
    // Field texture is locked to world coordinates and moves under the runner.
    for(const [x,seed,lit,d] of this.grain){
      let z=seed+Math.floor((y+5)/19)*19-y;
      if(z>14)z-=19;
      if(z < -4.8||((z+y+100)%100)>95)continue;
      const sy=this.py(z);
      if(sy>H)continue;
      k.fillStyle=lit?'rgba(231,255,137,.15)':'rgba(3,57,43,.18)';
      const m=this.s(z)*this.scale;
      k.fillRect(this.px(x,z),sy,Math.max(1,(.09+d*.1)*m),Math.max(1,.027*m))
    }
    for(let j=Math.floor(y)-4;j<=y+this.limit;j++){
      const z=j-y;
      if(z<-4.7||this.py(z)>H+40)continue;
      const side=(j%10===0);
      if(j%5===0){
        if (side && j%100!==0 && z<40) {
          for(const [left,right] of [[-11.35,-9.77],[-7.13,7.13],[9.77,11.35]])this.box(left,right,z,z+.17,'#e6f4dc');
        } else this.box(-11.35,11.35,z,z+(side?.17:.097),side?'#e6f4dc':'#bce8bdbc');
        if(side&&j%100!==0&&z<40){
          const n=Math.min(j%100,100-j%100),fs=this.scale*this.s(z);
          for(const dir of [-1,1]){
            k.save();k.translate(this.px(dir*8.45,z),this.py(z)+1);
            k.scale(fs/48,Math.min(1.07,this.s(z)*1.12)*fs/71);
            k.fillStyle='#e3f3dac9';k.font='700 84px Oswald,sans-serif';k.textAlign='center';k.textBaseline='middle';
            k.fillText((''+n)[0],-31,-6);k.fillText('0',31,-6);k.restore()
          }
        }
      }else if(j%100<95){
        for(const x of [-10.8,-3.1,3.1,10.8])
          this.box(x-.235,x+.235,z,z+.098,'#e6f7dabc')
      }
    }
    let shade=k.createLinearGradient(0,end,0,H);
    shade.addColorStop(0,'#08383b6e');shade.addColorStop(.4,'#a9fbb20d');shade.addColorStop(.75,'#00a54208');shade.addColorStop(1,'#04182b88');
    k.fillStyle=shade;k.fillRect(0,end,W,H-end);
    // Side boards have vanishing points aligned with the sidelines.
    for(let side of [-1,1]){
      for(let j=Math.ceil((y-4)/8)*8;j<y+this.limit;j+=8){
        const z=j-y,z2=Math.min(z+8,this.limit),x=side*16.4,x0=this.px(x,z),x1=this.px(x,z2);
        if((x1<0&&x0<0)||(x1>W&&x0>W))continue;
        const y0=this.py(z),y1=this.py(z2),h0=this.s(z)*this.scale*1.65,h1=this.s(z2)*this.scale*1.65;
        for(const [f,color] of [[1,'#071634'],[.94,j%24?'#0e2e53':'#f45b1b'],[.14,'#081831']]){
          k.beginPath();k.moveTo(x0,y0);k.lineTo(x1,y1);k.lineTo(x1,y1-f*h1);k.lineTo(x0,y0-f*h0);k.closePath();k.fillStyle=color;k.fill()
        }
        for(let n=1;n<=3;n++){
          const t=n*.17+.33;
          k.fillStyle='#ffeedd';k.beginPath();k.moveTo(x0+(x1-x0)*t,y0+(y1-y0)*t-h0*.22);
          k.lineTo(x0+(x1-x0)*(t+.09),y0+(y1-y0)*(t+.09)-h0*.22);
          k.lineTo(x0+(x1-x0)*(t+.22),y0+(y1-y0)*(t+.22)-h0*.6);
          k.lineTo(x0+(x1-x0)*(t+.13),y0+(y1-y0)*(t+.13)-h0*.6);k.fill()
        }
      }
    }
    const dist=100-y%100;
    if(dist<70){
      for(const s of [-1,1]){
        const x=this.px(s*11.24,dist),sz=this.scale*this.s(dist);
        k.fillStyle='#ff6d19';k.fillRect(x-.22*sz,this.py(dist)-1.3*sz,.44*sz,1.35*sz)
      }
    }
    // Goal stays beyond the playable path as the next drive comes into view.
    const z=clamp(dist+10,16,70),gx=this.px(0,z),gy=this.py(z);
    const u=Math.min(this.scale*.46, this.s(z)*this.scale);
    k.save();k.globalAlpha=clamp((dist-3)/9,0,1);
    k.strokeStyle='#ffcf25';k.lineWidth=Math.max(2,u*.33);k.lineJoin='round';k.beginPath();
    k.moveTo(gx,gy);k.lineTo(gx,gy-5.1*u);k.moveTo(gx-4.7*u,gy-u*12);k.lineTo(gx-4.7*u,gy-5.1*u);k.lineTo(gx+4.7*u,gy-5.1*u);k.lineTo(gx+4.7*u,gy-12*u);k.stroke();
    k.fillStyle='#0d1931';k.fillRect(gx-.42*u,gy-3*u,.84*u,3*u);k.restore()
  }
  shadow(x,y,w){
    const k=this.ctx;k.fillStyle='#05232277';k.beginPath();k.ellipse(x,y,w,w*.25,0,0,TAU);k.fill()
  }
  pickup(o,r,x,y,sz){
    const k=this.ctx,b=o.type==='bolt',t=r.t;
    const radius=sz*.23,col=b?'#59f7ff':'#ffcb33';
    this.shadow(x,y,radius*.92);k.save();k.translate(x,y-radius*(1.64+.14*Math.cos(t*4.7+o.phase)));
    k.scale(radius/40,radius/40);k.shadowColor=col;k.shadowBlur=Math.min(22,radius);
    k.lineWidth=4;k.strokeStyle='#fffddd';k.fillStyle=col;k.beginPath();k.arc(0,0,38,0,TAU);k.fill();k.stroke();k.shadowBlur=0;
    k.fillStyle=k.strokeStyle='#061838';k.lineWidth=5;k.lineCap='round';
    k.beginPath();
    if(b){
      k.moveTo(5,-28);k.lineTo(-18,4);k.lineTo(-4,4);k.lineTo(-10,28);k.lineTo(20,-6);k.lineTo(5,-6);k.lineTo(12,-28);k.fill()
    }else{
      k.arc(0,1.5,21,0,TAU);k.stroke();k.beginPath();k.moveTo(0,-9);k.lineTo(0,2);k.lineTo(9,7);k.moveTo(-5,-26);k.lineTo(5,-26);k.stroke()
    }
    k.restore()
  }
  actor(o,r){
    const k=this.ctx,isPlayer=!o,z=o?o.z-r.yards:0;
    const x=this.px(isPlayer?r.x:o.x,z),y=this.py(z),scale=this.s(z);
    const h=this.sz*scale*(isPlayer?1:.91),w=h*(isPlayer?.75:288/336);
    if(x<-w||x>this.w+w)return;
    if(o&&o.type!=='red'){if(!o.done)this.pickup(o,r,x,y,h);return}
    if(y>this.h+h)return;
    k.save();k.translate(x,y);
    if(o?.out){
      k.translate(o.dir*o.out*h*4,-h*Math.sin(o.out*5.3)*.81);k.rotate(o.out*o.dir*8);
      k.globalAlpha=clamp(1.7-o.out*3,0,1)
    }else{
      this.shadow(0,0,w*(isPlayer?.42:.32));
      if(isPlayer){
        if(r.rush>0){
          k.fillStyle='#54f6ff8a';k.beginPath();k.ellipse(0,-h*.03,w*.5,w*.15,0,0,TAU);k.fill();
          for(let s of [-1,1]){
            k.fillStyle='#87ffffab';k.beginPath();k.moveTo(s*.29*w,-h*.49);k.lineTo(s*.64*w,h*.3);k.lineTo(s*.38*w,-h*.06);k.fill()
          }
        }
        if(r.immune&&Math.floor(r.t*12)%2)k.globalAlpha=.55;
        k.rotate(r.vx*.009+r.hit*.25*Math.cos(25*r.hit));
      }else{
        k.rotate(clamp((o.x-o.home)*.15,-.18,.18));
      }
    }
    const fw=isPlayer?324:288,fh=isPlayer?432:336;
    const frame=isPlayer?Math.floor(r.legs*16)%16:Math.floor((r.t*1.9+o.phase)*12)%12;
    k.drawImage(isPlayer?art.back:art.red,(frame%4)*fw,Math.floor(frame/4)*fh,fw,fh,-w/2,-h*(isPlayer?.922:.89),w,h);
    k.restore()
  }
  effect(kind,r,item){
    let cx=this.px(r.x,0),cy=this.base-this.sz*.58;
    
    if(kind==='hit'){this.flash=.44}
    const words={juke:'JUKE +'+100*r.streak,smash:'SMASH +150',bolt:'+50 RUSH',clock:'+3 SEC',hit:'TACKLED  -4 SEC'};
    if(words[kind]){
      this.badges.push({x:cx,y:cy,age:0,text:words[kind],color:kind==='hit'?'#ff7249':kind==='bolt'?'#63f6ff':'#ffdc48'})
    }
    if(this.reduce)return;
    for(let i=0;i<(kind==='td'?95:20);i++){
      const conf=kind==='td';
      this.dust.push({x:conf?Math.random()*this.w:cx,y:conf?Math.random()*this.h*.26:cy,
        vx:(Math.random()-.5)*this.h*(conf?.6:.86),vy:(Math.random()-.7)*this.h*.68,
        life:conf?1.65:.47,col:['#fff9e1','#ff6611','#ffdc22','#5deaff'][i%4],size:conf?8:4})
    }
  }
  draw(r,dt){
    const k=this.ctx,W=this.w,H=this.h;
    this.cam=r.camX*clamp(.69-(W/H-1)*.18,.38,.78);
    k.save();
    if(this.flash>0&&!this.reduce)k.translate(Math.sin(r.t*69)*this.flash*14,Math.cos(r.t*61)*this.flash*12);
    this.backdrop(r);
    if(r.rush>0&&!this.reduce){
      k.save();k.strokeStyle='#b9faffcf';k.lineWidth=2;
      for(let j=0;j<38;j++){
        let angle=j*TAU/38,l=.33+(j*13.63+r.t*2)%.55;
        k.beginPath();k.moveTo(W*(.5+l*Math.sin(angle)),H*(.4+l*Math.cos(angle)));k.lineTo(W*(.5+1.49*l*Math.sin(angle)),H*(.4+1.49*l*Math.cos(angle)));k.stroke()
      }
      k.restore()
    }
    let list=r.items.filter(o=>o.z-r.yards<this.limit).sort((a,b)=>b.z-a.z);
    for(const o of list)if(o.z>=r.yards)this.actor(o,r);
    const px=this.px(r.x,0);
    if(!this.reduce&&dt&&r.speed>1){
      for(let i=0;i<2;i++){
        this.dust.push({x:px+(Math.random()-.5)*this.sz*.44,y:this.base-3,vx:(Math.random()-.5)*160,vy:-Math.random()*95,life:.27,col:r.rush?'#82ecff':i?'#d3db76':'#246b28',size:3.7})
      }
    }
    this.actor(null,r);
    for(const o of list)if(o.z<r.yards)this.actor(o,r);
    k.restore();
    for(const p of this.dust){
      p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=dt*H*.91;p.life-=dt;
      k.fillStyle=p.col;k.globalAlpha=clamp(p.life*4,0,1);
      k.fillRect(p.x,p.y,p.size*.7,p.size*(1+Math.sin(p.life*15)*.55))
    }
    k.globalAlpha=1;this.dust=this.dust.filter(p=>p.life>0&&p.y<H+10);
    if(this.flash>0||r.rush>0){
      this.flash=Math.max(0,this.flash-dt);
      const g=k.createRadialGradient(W*.5,H*.51,H*.17,W*.5,H*.5,Math.max(W,H)*.59);
      g.addColorStop(0,'transparent');g.addColorStop(1,this.flash>0?'rgba(246,33,18,'+this.flash*1.65+')':'#22d7ff88');k.fillStyle=g;k.fillRect(0,0,W,H)
    }
    let i=0;
    for(const o of this.badges){
      o.age+=dt;k.save();k.globalAlpha=clamp((.88-o.age)*5,0,1);
      const font=clamp(H*.042,21,46);
      k.font='700 '+font+'px Barlow';k.lineWidth=font*.26;k.lineJoin='round';k.textAlign='center';
      let half=k.measureText(o.text).width/2+16;
      k.translate(clamp(o.x,half,W-half),o.y-H*.13*o.age-i*font*1.15);
      k.rotate(-.07);k.strokeStyle='#06132f';k.fillStyle=o.color;k.strokeText(o.text,0,0);k.fillText(o.text,0,0);
      k.restore();i++
    }
    this.badges=this.badges.filter(p=>p.age<.87)
  }
}
