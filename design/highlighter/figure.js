/* ---------- the senior engineer at the board. Drawn for FocusFlow. Each symbol is a set of chalk strokes, and her hand follows the end of the stroke being drawn. ---------- */
const G = {
  rho: [52, 'M6 24C8 6 8 -10 12 -26C16 -44 38 -48 44 -32C50 -14 34 2 22 0C14 -2 11 -8 11 -14'],
  d: [54, 'M14 -58C26 -74 46 -66 46 -42C46 -14 36 2 22 2C8 2 4 -14 12 -26C20 -38 38 -36 45 -26'],
  u: [54, 'M6 -42C6 -22 6 0 20 0C32 0 38 -14 40 -42C39 -24 38 -6 47 0', 'M8 -60H42L34 -67M42 -60L34 -53'],
  t: [36, 'M16 -62C15 -40 12 -14 18 -3C21 2 28 0 31 -5', 'M4 -42H30'],
  '(': [27, 'M23 -84C2 -58 2 -8 23 20'], ')': [30, 'M6 -84C27 -58 27 -8 6 20'],
  '[': [28, 'M23 -86H8V22H23'], ']': [30, 'M6 -86H21V22H6'],
  '.': [18, 'M8 -25L9.5 -23.5'], n: [64, 'M6 -62H58L32 2L6 -62'],
  '=': [58, 'M8 -34H48', 'M8 -17H48'], '-': [52, 'M7 -26H44'], '+': [54, 'M7 -26H45', 'M26 -45V-7'],
  p: [52, 'M10 -42V26', 'M10 -32C18 -48 42 -46 42 -22C42 2 20 6 10 -8'],
  mu: [54, 'M10 -42V24', 'M10 -14C12 4 34 4 38 -10L40 -42C39 -20 39 -4 48 -1'],
  g: [52, 'M42 -34C34 -48 8 -46 8 -22C8 2 34 4 42 -14', 'M43 -44V6C43 28 14 30 8 16', 'M10 -60H44L36 -67M44 -60L36 -53'],
  T: [44, 'M4 -60H40', 'M22 -60V0'],
  2: [46, 'M6 -50C10 -70 40 -68 38 -46C36 -28 14 -14 6 0H42'],
  3: [44, 'M8 -62C24 -74 42 -58 32 -44C28 -36 20 -36 18 -36C36 -36 46 -16 32 -4C22 4 10 0 5 -8']
};
const mv=(d,x,y,k)=>d.replace(/([MLHVC])([^MLHVC]*)/g,(_,c,r)=>c+(r.trim()?r.trim().split(/[\s,]+/).map(Number):[]).map((v,i)=>+(c==='H'?x+v*k:c==='V'?y+v*k:i%2?y+v*k:x+v*k).toFixed(1)).join(' '));
function eq(){const out=[],hot={},ends=[];const set=(T,x,y,k)=>{for(const t of T){if(Array.isArray(t)){const m=k*.74,w=a=>a.reduce((s,q)=>s+G[q][0]*m,0),W=Math.max(w(t[0]),w(t[1]))+8*k;set(t[0],x+(W-w(t[0]))/2,y-34*k,m);out.push(`M${(x+2).toFixed(1)} ${(y-26*k).toFixed(1)}H${(x+W-2).toFixed(1)}`);set(t[1],x+(W-w(t[1]))/2,y+34*k,m);x+=W+6*k;continue}if(t==='^T'){set(['T'],x-2*k,y-44*k,k*.55);x+=24*k;continue}if(t==='<'){hot.a=x;hot.y=y;hot.i=out.length;continue}if(t==='>'){hot.b=x;hot.j=out.length;continue}const g=G[t];for(let i=1;i<g.length;i++)out.push(mv(g[i],x,y,k));x+=g[0]*k}return x},K=.86;
 [[['rho','(',[['d','u'],['d','t']],'+','<','(','u','.','n',')','u','>',')','=','-','n','p'],150],[['+','n','.','[','mu','(','n','u','+','(','n','u',')','^T',')',']'],262],[['-','n','(',[['2'],['3']],'mu','n','.','u',')','+','rho','g'],372]].forEach(([t,y])=>{const e=set(t,58,y,K);ends.push([58,e,y,out.length])});
 const hl=(a,b,y)=>`M${a+16} ${y-24}C${a+(b-a)*.3} ${y-33} ${a+(b-a)*.7} ${y-17} ${b-12} ${y-28}`;return{out,ends,i:hot.i,j:hot.j,hot:hl(hot.a,hot.b,hot.y),all:ends.map(([a,b,y])=>hl(a-14,b+10,y))}}
const EQ=eq();
const WOMAN=`<g data-w="1" transform="translate(500 640)">
<g data-left="1">
<path d="M-112 30L-178 142Q-202 178 -212 134L-220 74" fill="none" stroke="#1E0B07" stroke-width="70" stroke-linecap="round" stroke-linejoin="round"></path><path d="M-112 30L-178 142Q-202 178 -212 134L-220 74" fill="none" stroke="#CFC6C1" stroke-width="58" stroke-linecap="round" stroke-linejoin="round"></path>
<path d="M-248 48L-193 40" stroke="#fff" stroke-width="17" stroke-linecap="round"></path>
<g transform="rotate(-8 -236 -40)"><path d="M-330-142H-196V34H-330Z" fill="#7A4227" stroke="#1E0B07" stroke-width="6" stroke-linejoin="round"></path><path class="wt" d="M-316-154H-184V20H-316Z"></path><path class="ln" d="M-298-126h92M-298-100h78M-298-48h92M-298-22h60"></path><path d="M-296-74h76" stroke="#FFA125" stroke-width="16" stroke-linecap="round"></path></g>
<path class="sk" d="M-250 34c-20-2-26 16-10 22c-12 4-10 20 4 20c4 12 26 10 38 0c14-12 16-34 4-42c-10-6-24-4-36 0z"></path>
</g>
<g data-lean="1">
<path class="ln" d="M-96 330V420M96 330V420"></path>
<path d="M-104 300H104L112 460H-112Z" fill="#8F837D" stroke="#1E0B07" stroke-width="6"></path>
<path class="sk" d="M-27-88C-27-54-32-40-46-26H46C32-40 27-54 27-88Z"></path>
<path class="jk" d="M-46-34C-84-24-128-14-140 24C-150 70-124 130-120 186C-118 232-126 280-128 330H-4L0 236L4 330H128C126 280 118 232 120 186C124 130 150 70 140 24C128-14 84-24 46-34Q0-10-46-34Z"></path>
<path class="ln" d="M0-18V236M-70 60C-62 120-66 200-76 268M70 60C62 120 66 200 76 268M-132 40C-116 44-112 70-114 96M132 40C116 44 112 70 114 96"></path>
<path class="wt" d="M-46-36C-30-60 30-60 46-36L40-46C26-68-26-68-40-46Z"></path>
<path class="jk" d="M-54-32C-34-52 34-52 54-32C36-8-36-8-54-32Z"></path>
<g data-head="1">
<path class="sk" d="M-72-170c-19-9-25 28-4 40M72-170c19-9 25 28 4 40"></path><circle cx="-78" cy="-122" r="5.5" fill="#fff" stroke="#1E0B07" stroke-width="3"></circle><circle cx="78" cy="-122" r="5.5" fill="#fff" stroke="#1E0B07" stroke-width="3"></circle>
<path class="hr" d="M-76-150C-88-232-46-272 0-272C46-272 88-232 76-150C72-108 44-80 0-78C-44-80-72-108-76-150Z"></path>
<path class="sv" d="M-10-270C-50-232-58-160-26-112M10-270C50-232 58-160 26-112M-44-256C-78-214-74-150-36-104M44-256C78-214 74-150 36-104M0-271V-128"></path>
<path d="M-30-264C-66-222-66-156-30-108M22-268C42-228 44-168 16-122" fill="none" stroke="#B7ABA5" stroke-width="6" stroke-linecap="round"></path>
<path class="hr" d="M-40-104C-40-130-22-140 0-140C22-140 40-130 40-104C40-78 22-66 0-66C-22-66-40-78-40-104Z"></path>
<path class="sv" d="M-26-106C-24-126 18-130 24-106C26-88-8-82-12-100C-12-110 8-112 10-102"></path>
<path class="ln" d="M-76-160l-10-7M76-160l10-7" stroke-width="6"></path>
</g>
</g>
<path data-ao="1" d="M112 26L190 -120L100 -300" fill="none" stroke="#1E0B07" stroke-width="72" stroke-linecap="round" stroke-linejoin="round"></path>
<path data-af="1" d="M112 26L190 -120L100 -300" fill="none" stroke="#CFC6C1" stroke-width="60" stroke-linecap="round" stroke-linejoin="round"></path>
<path data-cu="1" d="M70 -310L130 -320" fill="none" stroke="#fff" stroke-width="17" stroke-linecap="round"></path>
<g data-hand="1" transform="translate(90 -330)"><path d="M-8-22L-20-48" stroke="#fff" stroke-width="9" stroke-linecap="round"></path><path class="sk" d="M-24 10C-34-6-26-26-10-30C-6-40 10-40 12-30C24-34 32-22 26-10C34 0 28 22 14 28H-12C-20 26-24 18-24 10Z"></path><path class="ln" d="M-10-30q-2 12 6 16M12-30q-2 10 2 16M26-10q-10-2-14 4"></path></g>
</g>`;
const DR={page:['M270 150H450L530 230V580H270Z','M450 150V230H530','M320 300H480','M320 360H450','M320 420H480','M320 480H410'],
book:['M390 260C320 200 210 200 130 226V540C210 514 320 514 390 574C460 514 570 514 650 540V226C570 200 460 200 390 260Z','M390 260V574'],
cal:['M190 210H590V580H190Z','M190 300H590','M280 160V250','M500 160V250','M260 370H310','M365 370H415','M470 370H520','M260 450H310','M365 450H415','M470 450H520','M260 520H310'],
film:['M160 210H620V560H160Z','M340 310L470 385L340 460Z','M160 270H620'],
key:['M250 330A78 78 0 1 0 250 332','M250 331H600V410','M530 331V392'],
stop:['M230 160H470L550 240V590H230Z','M320 330L460 480','M460 330L320 480']};
const SMEAR='M40 250C200 190 300 300 460 220C560 180 640 260 730 210';
/* o.fig: she is present. o.n: how much of the equation stands (0 to 1). o.mark: hot, all or none. o.smear: it has been half wiped. */
function boardHTML(o){const n=Math.round(EQ.out.length*(o.n??1)),mk=o.mark==='all'?EQ.all:o.mark==='none'?[]:[EQ.hot];
 return`<svg class="bd" viewBox="0 0 780 880" preserveAspectRatio="xMidYMax meet" role="img" aria-label="${o.alt||'A senior engineer in a grey suit writes the Navier–Stokes equation on a blackboard and marks the term that makes it hard.'}">${mk.map(d=>`<path class="mkk" d="${d}"></path>`).join('')}<g>${EQ.out.slice(0,n).map((d,i)=>`<path class="ch${mk.length&&(o.mark==='all'||(i>=EQ.i&&i<EQ.j))?' ik':''}" d="${d}"></path>`).join('')}</g>${o.smear?`<path class="sm1" d="${SMEAR}"></path><path class="sm2" d="${SMEAR}"></path>`:''}${o.draw?`<g>${DR[o.draw].map(d=>`<path class="ch dr" d="${d}"></path>`).join('')}</g>`:''}${o.text?`<text class="kt" x="390" y="${o.ty||300}" text-anchor="middle" font-size="${o.ts||120}">${o.text}</text>`:''}${o.fig?WOMAN:LEDGE(o.chalk)}</svg>`}
const LEDGE=c=>`<g class="led"><rect x="0" y="690" width="900" height="17" rx="8" fill="#7A4227"></rect>${c==='broken'?'<rect x="150" y="673" width="50" height="17" rx="6" fill="#fff"></rect><rect x="222" y="672" width="30" height="17" rx="6" fill="#fff" transform="rotate(24 237 680)"></rect>':'<rect x="150" y="673" width="104" height="17" rx="7" fill="#fff"></rect>'}<path d="M330 662h152v28H330z" fill="#FFA125"></path><path d="M440 662h12v28h-12z" fill="#1E0B07"></path><path d="M560 640h130v50H560z" fill="#CFC6C1"></path><path d="M560 672h130v18H560z" fill="#8F837D"></path></g>`;
function animate(v,o={}){const $1=s=>v.querySelector(s),S=[...v.querySelectorAll('.ch')],MK=[...v.querySelectorAll('.mkk')],wh=$1('[data-w]');if(!S[0]||!S[0].getTotalLength)return()=>{};const hand=$1('[data-hand]'),ao=$1('[data-ao]'),af=$1('[data-af]'),cu=$1('[data-cu]'),head=$1('[data-head]'),lean=$1('[data-lean]'),mq=matchMedia('(prefers-reduced-motion: reduce)');
 const by=684,A=242,B=232,REST=[655,300],END=455;let bx=250,vx=0,lift=0,hx=330,hy=330,raf=0,dead=0;
 const pose=br=>{const sx=112,sy=26,want=Math.max(0,Math.min(112,Math.hypot(hx-bx-sx,hy-by-sy)-A-B+8));lift+=(want-lift)*.2;const y0=by-lift+br;let dx=hx-bx-sx,dy=hy-y0-sy,d=Math.hypot(dx,dy),m=A+B-5;if(d>m){dx*=m/d;dy*=m/d;d=m}const a=Math.atan2(dy,dx)+Math.acos(Math.max(-1,Math.min(1,(A*A+d*d-B*B)/(2*A*d)))),ex=sx+Math.cos(a)*A,ey=sy+Math.sin(a)*A,wx=sx+dx,wy=sy+dy,f=(p,r,t)=>p+(r-p)*t,D=`M${sx} ${sy}L${f(ex,sx,.2)} ${f(ey,sy,.2)}Q${ex} ${ey} ${f(ex,wx,.2)} ${f(ey,wy,.2)}L${f(wx,ex,.15)} ${f(wy,ey,.15)}`,an=Math.atan2(wy-ey,wx-ex),nx=-Math.sin(an)*30,ny=Math.cos(an)*30,cx=f(wx,ex,.14),cy=f(wy,ey,.14);ao.setAttribute('d',D);af.setAttribute('d',D);cu.setAttribute('d',`M${cx+nx} ${cy+ny}L${cx-nx} ${cy-ny}`);hand.setAttribute('transform',`translate(${wx} ${wy}) rotate(${an*180/Math.PI+90})`);wh.setAttribute('transform',`translate(${bx} ${y0})`);head.setAttribute('transform',`rotate(${Math.max(-8,Math.min(8,(hx-bx-40)/36))} 0 -80)`);lean.setAttribute('transform',`rotate(${Math.max(-2.4,Math.min(2.4,(hx-bx-90)/110))} 0 360)`)};
 const P=[...S,...MK].map(p=>({p,L:p.getTotalLength(),m:MK.includes(p)})),fin=()=>{P.forEach(o=>{o.p.style.strokeDasharray='none';o.p.style.visibility='visible'});bx=END;[hx,hy]=REST;for(let i=0;i<40;i++)pose(0)};
 if(mq.matches||o.still||document.hidden){v.classList.remove('pre');fin();return()=>{}}
 const IK=S.filter(p=>p.classList.contains('ik'));IK.forEach(p=>p.classList.remove('ik'));P.forEach(o=>{o.p.style.strokeDasharray=o.L+1;o.p.style.strokeDashoffset=o.L+1;o.p.style.visibility='hidden';o.a=o.p.getPointAtLength(0)});
 let i=0,ph='go',t0=0,last=0,from=[hx,hy],dur=600;const io=u=>u<.5?2*u*u:1-(-2*u+2)**2/2,sp=o.speed||1.7;
 const st=t=>{if(dead||!v.isConnected)return;if(!t0){t0=t;last=t}const dt=Math.min(40,t-last);last=t;const u=Math.min(1,(t-t0)/dur),o=P[i];if(ph==='go'){const to=o?[o.a.x+10,o.a.y+46]:REST,e=io(u);hx=from[0]+(to[0]-from[0])*e;hy=from[1]+(to[1]-from[1])*e;if(u===1&&o){ph='wr';t0=t;dur=Math.max(60,o.L/(o.m?.5:sp));o.p.style.visibility='visible'}}else{const e=o.m?io(u):u,c=o.p.getPointAtLength(o.L*e);o.p.style.strokeDashoffset=(o.L+1)*(1-e);hx=c.x+10;hy=c.y+46;if(o.m)IK.forEach(p=>{const b=p.B||(p.B=p.getBBox());if(b.x+b.width/2<c.x&&Math.abs(b.y+b.height/2-c.y)<58)p.classList.add('ik')});if(u===1){from=[hx,hy];i++;ph='go';t0=t;const n=P[i];dur=n?Math.max(50,Math.min(420,Math.hypot(n.a.x+10-hx,n.a.y+46-hy)*1.1)):900}}
  const goal=i>=P.length?END:Math.max(262,Math.min(530,hx-96));vx+=((goal-bx)*.01-vx*.2)*dt/16;bx+=vx*dt/16*1.6;pose(Math.sin(t/1100)*1.5);raf=requestAnimationFrame(st)};v.classList.remove('pre');pose(0);raf=requestAnimationFrame(st);return()=>{dead=1;cancelAnimationFrame(raf)}}
