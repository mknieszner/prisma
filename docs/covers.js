'use strict';

// Both illustrations use a 1600 × 900 coordinate system. Only the right 1200 px need a bitmap.
function createCover(stage, key) {
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  stage.prepend(canvas);
  const c = canvas.getContext('2d', {alpha:false});
  const pi = Math.PI;
  const {sin, cos} = Math;
  const ease = t => (1 - cos(pi * Math.max(0, Math.min(1, t)))) / 2;
  function gradient(x,y,x1,y1,...colors) {
    const g = c.createLinearGradient(x,y,x1,y1);
    colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));
    return g;
  }
  function light(x,y,w,h,color) {
    c.save();
    c.translate(x,y);
    c.scale(w,h);
    const g = c.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,color);
    g.addColorStop(1,color.slice(0,7)+'00');
    c.fillStyle = g;
    c.fillRect(-1,-1,2,2);
    c.restore();
  }
  function paint(fill,stroke,width) {
    if (fill) { c.fillStyle=fill; c.fill(); }
    if (stroke) { c.lineWidth=width; c.strokeStyle=stroke; c.stroke(); }
  }
  function path(points,fill,stroke,width=1) {
    c.beginPath();
    for (const [x,y] of points) c.lineTo(x,y);
    if (fill) c.closePath();
    paint(fill,stroke,width);
  }
  function dot(x,y,r,fill,stroke,width=1) {
    c.beginPath();
    c.arc(x,y,r,0,2*pi);
    paint(fill,stroke,width);
  }
  function random(seed) {
    return () => (seed = seed * 16807 % 2147483647) / 2147483647;
  }
  // Rasterize the static artwork only on mount and resize. All moving objects
  // are evaluated directly at the requested time, including after a backward seek.
  const background = document.createElement('canvas');
  const scene = key === 'copilot' ? processor() : delivery();
  let time;
  return frame => {
    stage.style.setProperty('--progress', frame.reduced ? 0 : frame.progress.toFixed(5));
    // If Play interrupts the preview, blend into the narration timeline without a jump.
    const t = frame.reduced ? 0 : frame.time + frame.lead * (1 - ease(frame.time/2.5));
    const width = Math.max(4,4*Math.round(Math.min(2400,canvas.clientWidth*devicePixelRatio)/4));
    if (canvas.width !== width || canvas.height !== width * .75) {
      canvas.width = background.width = width;
      canvas.height = background.height = width * .75;
      const scale = width/1200;
      c.setTransform(scale,0,0,scale,-400*scale,0);
      c.lineJoin = c.lineCap = 'round';
      scene.base();
      background.getContext('2d').drawImage(canvas,0,0);
      time = undefined;
    }
    if (time === t) return;
    time = t;
    c.drawImage(background,400,0,1200,900);
    scene.draw(t);
  };

  function processor() {
    const randomNumber = random(5381);
    const sparks = Array.from({length:76},()=>[660+randomNumber()*1000,randomNumber()*965,randomNumber(),randomNumber()*9]);
    const links = [];
    function layer(y,angle,tilt,draw) {
      c.save();
      c.translate(1166,y);
      c.scale(1,tilt);
      c.rotate(angle);
      draw();
      c.restore();
    }
    function panel(size,r,fill,border,width=1) {
      c.beginPath();
      c.roundRect(-size,-size,size*2,size*2,r);
      paint(fill,border,width);
    }
    function base() {
      c.fillStyle = gradient(620,140,1590,900,'#0c0921','#1c1348','#100d29');
      c.fillRect(400,0,1200,900);
      light(1280,260,630,550,'#8244ff4a');
      light(1550,400,320,480,'#0e99ff27');
      light(1175,615,560,285,'#6037ffff');
      light(1124,601,375,180,'#a079ffb0');
      links.length = 0;
      // Circuit traces share the projection of the socket.
      layer(593,-.48,.57,()=>{
        for (let x=-1080;x<=1080;x+=36) {
          for (let y=-1260;y<=1260;y+=36) dot(x,y,1.35,'#c7c3ff30');
        }
        for (let side=0;side<4;side++) {
          const a = side*pi/2;
          c.save();
          c.rotate(a);
          for (let j=-6;j<=6;j++) {
            const y = j*31, sign = j<0?-1:1;
            const x = 440-Math.abs(j)*22+(side%2)*30;
            const bump = 85+(j%3)*15;
            const track = [[202,y],[x,y],[x+bump,y+sign*bump],[((side+j+12)%4===0 ? x+bump+88 : 1200),y+sign*bump]];
            const bright = (side+j)%3===0;
            path(track,null,bright?'#9b93ff96':'#9e94ff35',bright?2.5:1.55);
            if (track[3][0]<1200) dot(...track[3],6,'#261e56','#aaaaffba',2.4);
            else if (bright || j%2===0) links.push({a,track,phase:side+j*.66});
          }
          c.restore();
        }
      });
      // Diffused light on the board, then the dark ceramic socket and its contact pads.
      light(1160,611,400,184,'#0b062cd9');
      layer(607,-.48,.57,()=>{
        panel(256,64,'#21135e','#957bff88',3);
        panel(270,74,null,'#cfaaff5e',2);
        panel(308,88,null,'#938cff56',1);
      });
      for(let d=19;d>=0;d-=1) layer(578+d,-.48,.57,()=>{
        panel(250,65,gradient(-257,0,241,0,'#6854e3','#160b45','#3b2691','#180c53','#846ef2','#271455'),
          d===0?'#ab88ff':'#08052344',d===0?3:1.4);
        if (d) return;
        panel(242,60,'#140c42','#0a0624',4);
        panel(212,44,'#4e26b1','#987aff',2.5);
        for(let i=0;i<4;i++) {
          c.rotate(pi/2);
          for(let j=-10;j<=10;j++){
            const x=17*j;
            path([[x,220],[x,234]],null,(i+j)%3?'#9288ff99':'#bfe5ff',6);
          }
        }
      });
    }
    function trace(t) {
      layer(593,-.48,.57,()=>{
        for(const {a,track,phase} of links) {
          const d = ((t*.215+phase+100)%1)*1000;
          c.save();
          c.rotate(a);
          const x = track[1][0], slope = track[2][1]>track[1][1]?1:-1;
          const dx = Math.min(track[2][0]-x,Math.max(0,d+202-x)/Math.SQRT2);
          const head = [202+d-(Math.SQRT2-1)*dx,track[0][1]+slope*dx];
          const tail = head[0]-128;
          const g = gradient(tail,0,head[0],0,'#6951ff00','#836fff96','#f0f8ff');
          c.save();
          c.beginPath();
          c.rect(tail,-500,128,1000);
          c.clip();
          path(track,null,g,3.8);
          c.restore();
          light(...head,23,36,'#9979ff99');
          dot(...head,4,'#dcfaff');
          c.restore();
        }
      });
    }
    function glass(y,a,tilt,half,r,depth,top) {
      // The glass sides are successive horizontal slices, with highlights on the bevels.
      const sides=gradient(-241,0,242,0,'#5730b2','#daaaff','#733cdd','#321087','#4720a8','#3a2091','#6837de','#4f26aa','#5a2cbc','#7c67ff','#b3e8ff');
      for (let z=depth;z>0;z-=2) layer(y+z,a,tilt,()=>{
        panel(half,r,sides,sides,2.1);
        if (z===depth || z===depth-6 || z===8) panel(half,r,null,z===depth?'#dcbfff':'#c3c0ff80',3.1);
      });
      layer(y,a,tilt,()=>{
        const rim=gradient(-half,-half,half,half,'#f9ffff','#bca7ff','#f6ebff','#9267fb','#7dfcff','#f7f5ff');
        const fill = top ? gradient(-235,-230,210,200,'#c7a6ff','#8654ed','#5723d3','#4216b2','#331692','#615cf9')
          : gradient(-200,0,200,0,'#ae88ff','#5636df','#2f1d8a','#80e3ff');
        panel(half,r,fill,rim,5);
        panel(half-7,r-5,null,'#4b27bc66',4);
        panel(half-14,r-12,null,'#d4cfff99',1.8);
        if (top) {
          panel(half-4,r-3,null,'#f1ffff55',4);
          light(-117,-144,192,125,'#efcbff45');
          light(126,172,140,56,'#9b70ff59');
          panel(half-25,r-20,null,'#eadeff52',1.5);
        }
      });
    }
    function draw(t) {
      trace(t);
      const widen = ease((t+3.45)/1.12) - ease((t-2.95)/.85) + ease((t-5.45)/1.1) - ease((t-12.72)/.8);
      const press = x => Math.exp(-x*x*10);
      const push = press(t+2.72) + press(t-3.42) + press(t-6.1) + press(t-13.25);
      const angle = -.3 + .14*sin(.77*t) - .22*(1-ease((t+4.8)/2.75));
      const tilt = .744+.065*sin(.9*t+.9);
      const top = 338 + 21*sin(1.63*t) + 71*push;
      for(const [x,y,size,phase] of sparks) {
        const height = (y+1860-t*(10+25*size))%930;
        c.globalAlpha=.48+.42*sin(t*1.6+phase);
        if(size>.67) light(x,height,size*15,size*15,'#9762ffba');
        dot(x,height,1.2*size+.55,'#eee8ff');
      }
      c.globalAlpha=1;
      light(1160,520,417,266,'#8851ffc4');
      light(1160,520,310,161,'#e0cfffef');
      glass(503+18*push+7*sin(t*1.6),-.46,.6,227,59,18,false);
      light(1174,510,290,184,'#b980ff');
      glass(top,angle,tilt,218,58,66,true);
      layer(top,angle,tilt,()=>{
        c.save();
        panel(212,56);
        c.clip();
        const x = (t*196+1220)%1070-510;
        c.fillStyle = gradient(x-140,-50,x+80,40,'#ffffff00','#ffffff22','#ffffff00');
        c.fillRect(-220,-220,440,440);
        c.restore();
        // Reveal the guard's strict inequality operator as the key moves.
        const pos=-119*widen;
        const strokes=[[[pos,-90],[pos,16]], [[pos,85],[pos,87]]];
        if (widen>.05) {
          for (const x of [-53,73]) {
            for (const y of [-35,35]) strokes.push([[x*widen,y],[(x+84)*widen,y]]);
          }
        }
        c.shadowColor='#21046d';
        c.shadowBlur=23;
        c.shadowOffsetY=9;
        for(const points of strokes) path(points,null,'#6b4ebc',35);
        c.shadowOffsetY=0;
        c.shadowColor='#e1baff';
        c.shadowBlur=25;
        for(const points of strokes) path(points,null,'#fbfcff',32);
        c.shadowBlur=0;
      });
      for(const [x,y,s] of [[-190,-191,1],[170,199,.61],[205,-166,.5]]) {
        const px=1166+x*cos(angle)-y*sin(angle), py=top+tilt*(x*sin(angle)+y*cos(angle));
        const intensity=s*(.6+.34*sin(2*t+x*.12));
        light(px,py,72*intensity,12,'#e0e9ffe8');
        light(px,py,16,30*intensity,'#f6fcff');
      }
    }
    return {base,draw};
  }
  function delivery() {
    // Orthographic city grid. u and v follow the two perpendicular streets.
    const project = (u,v,z=0)=>[1151+.87*(u-v),445+.48*(u+v)-z];
    const polygon = (vertices,...style) => path(vertices.map(p=>project(...p)),...style);
    function block(u,v,w,d,z,h,roof,front,side,edge) {
      const x=u+w, y=v+d, r=z+h;
      polygon([[u,y,z],[x,y,z],[x,y,r],[u,y,r]],front);
      polygon([[x,y,z],[x,v,z],[x,v,r],[x,y,r]],side);
      polygon([[u,v,r],[x,v,r],[x,y,r],[u,y,r]],roof,edge,1.35);
    }
    function building(u,v,w,d,floors,main=false) {
      const randomNumber=random(90001+u*31-v*7);
      const h=main?244:floors*30, x=u+w, y=v+d;
      const [cx,cy]=project(x,y);
      const dark = gradient(cx,cy-h-50,cx,cy,main?'#407387':'#274f60',main?'#174257':'#123241','#081e2c');
      const east = gradient(cx,cy-h-110,cx,cy,main?'#2d6171':'#163b4b',main?'#0c2d3e':'#071e28');
      light(cx,cy-35,w*1.25,d*.85,'#020a11de');
      block(u-5,v-5,w+10,d+10,1,6,'#406370','#172e36','#0b1c29');
      block(u,v,w,d,7,h-7,'#4e808c',dark,east);
      for (let side=0;side<2;side++) {
        const panel = (a,b,z,height,fill,depth=0)=>{
          const at = (p,l)=>side ? [x+depth,y-p,l] : [u+p,y+depth,l];
          polygon([at(a,z),at(a+b,z),at(a+b,z+height),at(a,z+height)],fill);
        };
        const span=side?d:w, cols=Math.max(2,Math.floor(span/(main?38:29))), unit=span/cols;
        for (let i=0;i<cols;i++) {
          const left=(i+.18)*unit, width=.63*unit;
          if(main) panel(left-4,width+8,24,h-31,'#0315235c');
          for (let level=0;level<floors;level++) {
            const z=15+level*(h-12)/floors;
            const on = randomNumber() < (main ? .52 : .25);
            const glass = on ? (main?(randomNumber()>.46?'#ffcd79':'#ff9640'):'#b99862') :
              (randomNumber()<.5?'#265467':'#0a2836');
            if(main && level===0 && i===2 && !side) {
              panel(left-4,width+8,7,30,'#f5963e');
              panel(left-2,width+4,7,27,'#442d22');
              panel(left+2,width-4,9,23,'#ffc471');
              panel(left+width/2-1,2,9,23,'#675032');
              block(u+left-7,y,width+14,12,37,4,'#64929a','#9cc9cf','#1a3945');
              light(...project(u+left+width/2,y,16),52,54,'#ffaa3a88');
              continue;
            }
            panel(left-1,width+2,z-2,main?23:17,'#011420b3');
            panel(left,width,z,main?18:13,glass);
            if(on) {
              const point=side?project(x,y-left-width/2,z+6):project(u+left+width/2,y,z+6);
              light(...point,27,24,main?'#ffae4abb':'#ffba551f');
              panel(left,width,z+1,2,main?'#ffe5ae':'#c3ab84');
            }
            panel(left+width*.52,1.65,z,main?18:13,'#192e37cc');
            if(main) {
              panel(left-2,width+4,z-3,2,'#83a4aa');
              if((i===0 || i===cols-1) && level>0) {
                if(side) block(x,y-left-width-5,8,width+10,z-4,5,'#558698','#345263','#294e5f');
                else block(u+left-5,y,width+10,8,z-4,5,'#75a5b1','#446878','#294e5f');
                panel(left-5,width+10,z+6,2,'#86b1b8',8);
                for(let k=0;k<4;k++) panel(left-5+(width+9)*k/3,1.5,z,6,'#578695',8);
              }
            }
          }
        }
        if(main) {
          panel(0,3,7,h-7,'#b3d4d69e');
          panel(span-3,3,7,h-7,'#d7efff85');
        }
      }
      block(u-3,v-3,w+6,d+6,h,6,main?'#79a6b0':'#375d69',main?'#a1c9d2':'#4a7888','#325064');
      block(u+3,v+3,w-6,d-6,h+6,1,main?'#376175':'#284756','#1d3947','#1b3744');
      block(u+12,v+12,w*.48,d*.34,h+7,main?23:12,main?'#7197a0':'#3e6775','#2a4957','#112937');
      for (let i=0;i<(main?3:2);i++) {
        const a=u+w-33, b=y-31-i*27;
        block(a,b,21,21,h+7,9,'#68929e','#365667','#0c2b3c');
        c.save();c.translate(...project(a+10,b+10,h+16));c.scale(1,.54);
        dot(0,0,7,'#143340','#90b4b7',1.3);
        dot(0,0,3,'#385566');
        c.restore();
      }
    }
    function tree(u,v,size=1) {
      const [x,y]=project(u,v);
      light(x,y,31*size,12*size,'#000911a8');
      path([[x,y],[x,y-32*size]],null,'#18292a',4);
      c.save();
      c.translate(x,y-38*size);
      c.scale(size,1.3*size);
      const shade=c.createRadialGradient(-7,-12,1,1,2,21);
      shade.addColorStop(0,'#52a491');
      shade.addColorStop(.52,'#206459');
      shade.addColorStop(1,'#0b383e');
      dot(0,0,18,shade);
      c.restore();
    }
    function lamp(u,v) {
      const [x,y]=project(u,v);
      light(x,y,46,24,'#ffb44b47');
      path([[x,y],[x,y-51],[x+10,y-57],[x+16,y-57]],null,'#739399',2.2);
      path([[x+10,y-57],[x+20,y-57]],null,'#ffd9a1',3);
      light(x+15,y-57,26,26,'#ffbf57a0');
      light(x+15,y-57,12,10,'#fff6ca');
    }
    const road = 242, bend = 56, straight = road-bend;
    const quarter = 2*straight+pi*bend/2;
    const stop = straight+106;
    // A rounded rectangular route parameterized by distance keeps speed continuous on turns.
    function at(distance) {
      const side = Math.floor(distance/quarter);
      const d = distance-side*quarter;
      const turn = Math.max(0,d-2*straight)/bend;
      const u = Math.min(d-straight,straight)+bend*sin(turn), v=straight+bend*cos(turn);
      const a = -side*pi/2;
      return [u*cos(a)-v*sin(a),v*cos(a)+u*sin(a),a-turn];
    }
    function route(start,length,color,width) {
      const points=[];
      for(let d=0;d<length;d+=8) points.push(at(start+d).slice(0,2));
      points.push(at(start+length).slice(0,2));
      polygon(points,null,color,width);
    }
    function base() {
      c.fillStyle='#0b2531';
      c.fillRect(400,0,1200,900);
      for(let i=-3;i<=3;i++) {
        const n=i*484+242;
        for(let dir=0;dir<2;dir++) {
          const line=a=>dir ? [[-1600,a],[1600,a]] : [[a,-1600],[a,1600]];
          polygon(line(n),null,'#203c49',74);
          c.setLineDash([17,17]);
          polygon(line(n),null,'#b3ced761',2);
          c.setLineDash([]);
          for(const j of [-44,44]) polygon(line(n+j),null,'#94bfca6b',2);
        }
      }
      // Houses in neighbouring blocks are softened by the evening haze.
      const randomNumber=random(32486);
      for(let n=-8;n<=4;n++) {
        for(let i=-6;i<=4;i++) {
          const j=n-i;
          const u=242*i+30,v=242*j+30;
          if(u>=-212 && u<=30 && v>=-212 && v<=30) continue;
          const x=u+(i%2?40:0), y=v+(j%2?40:0);
          const [sx,sy]=project(x,y);
          if(sx<510||sx>1780||sy>1050||sy<-180) continue;
          if ((i===1 && (j===-1 || j===0)) || (j===1 && (i===-1 || i===0))) {
            const a=x+(i===1?12:0),b=y+(j===1?12:0);
            block(a,b,144,135,0,6,'#1d3b44','#183346','#11293a','#345661');
            block(a+8,b+8,128,119,6,3,'#153f3d','#213d44','#143439');
            for(let k=0;k<6;k++) tree(a+32+(k%3)*40,b+34+64*Math.floor(k/3),.73+randomNumber()*.6);
            continue;
          }
          const floors=n>=0?2:2+Math.floor(randomNumber()*6);
          building(x+8,y+8,96+Math.floor(39*randomNumber()),102+Math.floor(33*randomNumber()),floors);
          tree(x+17,y+143,.84);
          tree(x+139,y+70);
          lamp(x+147,y+137);
        }
      }
      for(const corner of [-242,242]) for(const dir of [-1,1]) {
        for(let i=-3;i<=3;i++) {
          const a=corner+i*11, b=dir*319;
          polygon([[a,b],[a,b+dir*27]],null,'#94bbbe66',5);
          polygon([[b,a],[b+dir*27,a]],null,'#94bbbe66',5);
        }
      }
      c.fillStyle=gradient(0,0,0,900,'#061b24b0','#05253166','#0b233399','#041922ee');
      c.fillRect(400,0,1200,900);
      light(1190,240,480,358,'#5caec354');
      route(0,4*quarter,'#ffb44d1c',31);
      route(0,4*quarter,'#ffae4333',13);
      route(0,4*quarter,'#fdb45b',4);
      block(-186,-186,372,372,0,7,'#3b5f6b','#8ab0b2','#587d85','#9cbabe');
      block(-169,-169,338,338,7,3,'#254953','#274349','#305961');
      for(const [u,v] of [[-145,-63],[-146,4],[-139,82],[-131,136],[-64,-127],[12,-127],[110,-95],[144,-43],[151,16],[149,86]]) tree(u,v,.87+randomNumber()*.6);
      building(-68,-34,188,166,6,true);
      for(const [u,v] of [[-165,150],[157,156],[166,-112],[-352,303],[-239,298],[312,-94],[303,106]]) lamp(u,v);
      tree(-81,146,1.14);
      tree(132,111,.85);
      tree(124,148,.97);
      light(1150,843,680,156,'#03141fb5');
    }
    function marker(t,attempt) {
      const [x,y]=project(26,49,253);
      c.save();
      c.translate(x,y);
      const pulse=(t+6.5)%1.9/1.9;
      c.save();
      c.scale(1,.54);
      for(const d of [0,.5]) {
        const r=(pulse+d)%1;
        c.globalAlpha=1-r;
        dot(0,0,10+66*r,null,'#ffc460',4-2*r);
      }
      c.restore();
      light(0,0,66,33,'#ffae439d');
      dot(0,0,6,'#ffe9b6');
      c.translate(0,-69+5*sin(t*2.7));
      light(0,0,134,119,'#ff972650');
      c.beginPath();
      c.moveTo(0,54);
      c.bezierCurveTo(-7,48,-46,9,-46,-15);
      c.arc(0,-15,46,pi,2*pi);
      c.bezierCurveTo(46,9,7,48,0,54);
      c.closePath();
      paint(gradient(-24,-56,31,43,'#fff6b8','#ffca54','#ff9024','#ef580e'),'#ffe9b9',2.4);
      dot(0,-15,31,'#112732','#ffde89',2);
      c.textAlign='center';
      c.font='bold 43px Arial';
      c.fillStyle='#fff1cd';
      c.fillText(String(attempt),0,0);
      c.restore();
    }
    function draw(t) {
      const preview=t<0;
      const progress=preview ? (t+4.62)/4.3 : (t-5.8)/5.8;
      const ramp=.16;
      const smooth=x=>x*x/(2*ramp*(1-ramp));
      const f=progress<=0?0:progress>=1?1:progress<ramp?smooth(progress):
        progress>1-ramp?1-smooth(1-progress):(progress-ramp/2)/(1-ramp);
      const distance=stop+f*4*quarter;
      const [u,v,yaw]=at(distance);
      c.save();
      // The van and its light trail pass behind the apartment block on the far street.
      if(f>.24 && f<.89) {
        c.beginPath();
        c.rect(400,0,1200,900);
        c.moveTo(...project(-69,135,0));
        for (const p of [[-69,135,252],[-69,-37,252],[123,-37,252],[123,-37,0],[123,135,0]]) {
          c.lineTo(...project(...p));
        }
        c.closePath();
        c.clip('evenodd');
      }
      c.shadowColor='#ff9933'; c.shadowBlur=12;
      route(distance-266,252,'#ffad38',8);
      route(distance-244,244,'#fff0ac',3);
      c.shadowBlur=0;
      van(project,u,v,yaw,distance);
      c.restore();
      if(t>2.65 && t<5.7) {
        const [x,y]=project(26,135,25);
        const t0=(t-2.65)%1;
        c.save();c.globalAlpha=1-t0;
        dot(x,y,3+t0*45,null,'#ffd088',2.5);
        c.restore();
      }
      marker(t,!preview && f>.79 ? 2 : 1);
    }
    return {base,draw};
  }

  function van(project,u,v,yaw,distance) {
    const [cx,cy]=project(u,v);
    c.save();
    c.translate(cx,cy);
    c.scale(.83,.83);
    c.translate(-cx,-cy);
    const ca=cos(yaw), sa=sin(yaw);
    const point=(x,y,z=0)=>project(u+x*ca-y*sa,v+x*sa+y*ca,z);
    const face=(vertices,...style)=>path(vertices.map(p=>point(...p)),...style);
    const front=ca+sa>0;
    const s=ca-sa>0?1:-1;
    const x=(a,z)=>[a,s*33,z];
    light(...point(0,0),138,81,'#010914b8');
    face([[-91,-34],[90,-34],[90,34],[-91,34]],'#00061382');
    if(front) {
      for(const side of [-1,1]) {
        const [hx,hy]=point(87,side*23,22);
        const [px,py]=point(178,side*31);
        face([[86,side*23-5,22],[86,side*23+5,22],[178,side*31+22],[178,side*31-22]],gradient(hx,hy,px,py,'#ffffcd85','#ffeead00'));
        light(px,py,43,20,'#fff6b42b');
      }
    }
    const wheel=(a,side)=>{
      c.save();
      const [x0,y0]=point(a,side*34,14);
      c.transform(.87*(ca-sa),.48*(ca+sa),0,1,x0,y0);
      dot(0,0,15,'#091625','#172530',2);
      dot(0,0,8,'#92a7ad','#394954',2);
      dot(0,0,4,'#2b424d');
      c.rotate(distance/14);
      for(let j=0;j<4;j++) { c.rotate(pi/2);dot(6,0,1.3,'#344e5b'); }
      c.restore();
    };
    for(const a of [-54,57]) wheel(a,-s);
    face([x(-88,13),x(87,13),x(87,26),x(-88,26)],'#18232a');
    function cargo() {
      face([x(-87,22),x(25,22),x(25,101),x(-87,101)],'#f88a19','#ffb332',1);
      const q=front?25:-87;
      face([[q,-33,22],[q,33,22],[q,33,101],[q,-33,101]],'#cf5311');
      face([[-87,-33,101],[-87,33,101],[25,33,101],[25,-33,101]],'#ffd477','#ffebac',1.8);
      face([x(-87,24),x(25,24)],null,'#b7450e',3.5);
      face([x(-87,31),x(25,31)],null,'#ffeab0',2);
      for(let i=0;i<3;i++) {
        const a=-61+17*i;
        face([x(a,79),x(a+12,79),x(a+24,63),x(a+12,47),x(a,47),x(a+12,63)],'#fff6d8');
      }
      if(!front) {
        for(const y of [-27,0,27]) face([[q,y,25],[q,y,97]],null,'#963e16',2.3);
        for(const y of [-26,26]) {
          face([[q,y,20],[q,y,31]],null,'#ff4328',6);
          light(...point(q,y,22),16,16,'#ff36189f');
        }
      }
    }
    function cab() {
      face([x(28,18),x(89,18),x(89,42),x(77,47),x(66,82),x(28,82)],'#ff9e1d','#ffbf53',1.5);
      face([x(35,51),x(72,51),x(62,77),x(35,77)],'#122e40','#783a12',2);
      face([x(37,53),x(52,53),x(62,76),x(48,76)],'#275065');
      face([x(36,45),x(44,45)],null,'#532c19',3);
      face([x(30,22),x(30,80)],null,'#af4b0d',1.6);
      if(front) {
        face([[89,33,16],[89,-33,16],[89,-33,43],[89,33,43]],'#ef6f10');
        face([[77,33,48],[77,-33,48],[66,-33,82],[66,33,82]],'#203e52','#ffad35',1.5);
        face([[76,30,51],[76,12,51],[67,-21,79],[67,-3,79]],'#5a8497');
        face([[77,33,48],[77,-33,48],[89,-33,43],[89,33,43]],'#ffcc5e');
        face([[89,-15,21],[89,15,21],[89,15,33],[89,-15,33]],'#122533');
        face([[90,-33,16],[90,33,16]],null,'#132731',7);
        for(const sign of [-1,1]) {
          face([[89,sign*20,33],[89,sign*30,33]],null,'#ffffcf',7);
          light(...point(89,sign*25,33),22,20,'#ffffc6ba');
        }
      }
      face([[27,-33,82],[27,33,82],[66,33,82],[66,-33,82]],'#ffd471','#ffe6ab',1.65);
      face([x(70,53),[70,s*40,57],[71,s*40,66]],null,'#0e2433',5);
    }
    if(front) {cargo();cab();} else {cab();cargo();}
    for(const a of [-54,57]) wheel(a,s);
    c.restore();
  }
}
