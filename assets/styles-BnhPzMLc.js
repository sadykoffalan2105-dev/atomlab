import{r as e}from"./rolldown-runtime-BM3Ffeng.js";var t=(e,t,n,r,i=.5,a)=>({Z:e,c:t,ink:n,r,nuc:i,cDark:a}),n=`#ffffff`,r={H:t(1,15659510,`#1f2937`,.39,.36),Li:t(3,11568362,n,.85),Be:t(4,10731340,`#24300a`,.62),C:t(6,4278616,n,.55,.5,5989496),N:t(7,3894248,n,.54),O:t(8,15222863,n,.52),F:t(9,9424746,`#173b0b`,.48),Na:t(11,9133296,n,.95),Mg:t(12,11062354,`#253005`,.85),Al:t(13,11772584,`#2d2226`,.78),Si:t(14,14070926,`#3b2a14`,.7),P:t(15,15764028,n,.66),S:t(16,16041008,`#3b2f00`,.66),Cl:t(17,3453782,n,.64),K:t(19,7753944,n,1.1),Ca:t(20,3054735,n,1),V:t(23,9278632,n,.85),Cr:t(24,7308994,n,.84),Mn:t(25,9598914,n,.84),Fe:t(26,13134140,n,.84),Cu:t(29,13206598,n,.82),Zn:t(30,8093869,n,.8),Br:t(35,11027002,n,.72),Ag:t(47,12370636,`#1f2937`,.92),I:t(53,9256857,n,.86),Ba:t(56,3115686,n,1.1),Au:t(79,14857532,`#3b2a00`,.84),Hg:t(80,11449288,`#1f2937`,.88),Pb:t(82,6119792,n,.95,.5,7764876)},i=`H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U`.split(` `),a=e=>r[e]?.Z??i.indexOf(e)+1;function o(e){return r[e]??t(a(e),10134450,n,.8)}var s=(e,t)=>{let n=o(e);return t===`dark`&&n.cDark!==void 0?n.cDark:n.c},c=e=>`#`+e.toString(16).padStart(6,`0`),l=(e,t=`light`)=>c(s(e,t)),u={H:[1],He:[2],Li:[2,1],Be:[2,2],B:[2,3],C:[2,4],N:[2,5],O:[2,6],F:[2,7],Ne:[2,8],Na:[2,8,1],Mg:[2,8,2],Al:[2,8,3],Si:[2,8,4],P:[2,8,5],S:[2,8,6],Cl:[2,8,7],Ar:[2,8,8],K:[2,8,8,1],Ca:[2,8,8,2],V:[2,8,11,2],Cr:[2,8,13,1],Mn:[2,8,13,2],Fe:[2,8,14,2],Cu:[2,8,18,1],Zn:[2,8,18,2],Br:[2,8,18,7],Ag:[2,8,18,18,1],I:[2,8,18,18,7],Ba:[2,8,18,18,8,2],Au:[2,8,18,32,18,1],Hg:[2,8,18,32,18,2],Pb:[2,8,18,32,18,4]};function d(e,t=0){let n=u[e],r;if(n)r=[...n];else{let t=a(e),n=t<=20?[2,8,8,2]:[2,8,18,32,32,18,8];r=[];let i=t;for(let e of n){if(i<=0)break;r.push(Math.min(e,i)),i-=e}t>20&&console.warn(`formationSchool: нет слоёв для ${e} в SHELLS — схема условная`)}if(t>0){let e=t;for(;e>0&&r.length;){let t=r.length-1,n=Math.min(e,r[t]);r[t]-=n,e-=n,r[t]===0&&r.pop()}}else t<0&&r.length&&(r[r.length-1]+=-t);return r}var f=e=>e.join(`, `),p=[1,1.55,2.1,2.62,3.12,3.6],m=1.05,h=.55,g=.74,_={white:16053751,black:2303533,grey:10133933,"dark-grey":5988717,"lead-grey":8160660,blue:4163296,"pale-blue":11128309,green:4170573,"pale-green":12575668,"dark-green":3107642,"grey-green":8362618,yellow:15909424,"pale-yellow":15983520,"golden-yellow":15774761,"brass-yellow":13939018,"yellow-green":12965451,"pale-yellow-green":14543016,orange:15764004,red:14235198,"dark-red":9379108,"red-brown":10242607,"yellow-red":14708782,brown:9067068,"pale-brown":12884602,"dark-brown":5913128,"yellow-brown":12092975,"brown-black":4008738,violet:8081348,"dark-violet":4926074,"pale-violet":13087718,"violet-black":3088952,"pale-pink":15976915,"waxy-white":15525588,crimson:14037868};function v(e){let t=_[e];return t===void 0?(console.warn(`formationSchool: нет цвета «${e}» в TINTS`),_.grey):t}var y={light:{ring:11121862,e:2450411,hot:16096779,stick:10135226,link:10727106,cap:2450411,accent:2450411,capA:.17,ringA:.95,core:10135744,coreA:.2,hemiGround:14673651,hemiI:.95,keyI:1.55,envI:.5},dark:{ring:5530762,e:6735103,hot:16756768,stick:9345979,link:6978208,cap:6727935,accent:6990079,capA:.3,ringA:.9,core:6123417,coreA:.3,hemiGround:2107466,hemiI:.75,keyI:1.9,envI:.42}},b={light:{"--bg1":`#ffffff`,"--bg2":`#eef2f9`,"--ink":`#101828`,"--ink2":`#344054`,"--muted":`#667085`,"--line":`#d0d7e3`,"--accent":`#2563eb`,"--chip":`#e9effd`,"--chipink":`#1d4ed8`,"--pos":`#dc2626`,"--neg":`#2563eb`,"--dim":`#b6bfcd`,"--ok":`#15803d`,"--hot":`#f59e0b`},dark:{"--bg1":`#0c1226`,"--bg2":`#121b36`,"--ink":`#f2f5ff`,"--ink2":`#d5ddf0`,"--muted":`#98a6c4`,"--line":`#2c3a5c`,"--accent":`#6aa8ff`,"--chip":`#1b2a52`,"--chipink":`#a9c8ff`,"--pos":`#ff7b7b`,"--neg":`#6aa8ff`,"--dim":`#4a5878`,"--ok":`#4ade80`,"--hot":`#ffb020`}},x=`/atomlab/assets/Onest-b6DRdWlc.woff2`,S=e({FONT_FAMILY:()=>E,ensureFont:()=>A,injectStyles:()=>k}),C=e=>`calc(${e}px * var(--s))`,w=(e,t)=>`max(${t}px, calc(${e}px * var(--s)))`,T=e=>Object.entries(b[e]).map(([e,t])=>`${e}:${t};`).join(``),E=`'FS Onest', 'Segoe UI', system-ui, sans-serif`,D=`
@font-face { font-family: 'FS Onest'; src: url('${x}') format('woff2'); font-weight: 100 900; font-display: swap; }
.fs-root { position: relative; width: 100%; height: 100%; overflow: hidden; --s: 1; box-sizing: border-box;
  font-family: ${E}; -webkit-font-smoothing: antialiased; color: var(--ink); user-select: none; -webkit-user-select: none;
  background: radial-gradient(${C(1100)} ${C(620)} at 50% 44%, var(--bg1) 0%, var(--bg1) 38%, var(--bg2) 100%); }
.fs-root, .fs-capslot { line-height: normal; letter-spacing: normal; }
.fs-root *, .fs-capslot * { box-sizing: border-box; }
.fs-root[data-theme="light"], .fs-capslot[data-theme="light"] { ${T(`light`)} }
.fs-root[data-theme="dark"], .fs-capslot[data-theme="dark"] { ${T(`dark`)} }
.fs-gl { position: absolute; left: 0; top: 0; width: 100%; height: 100%; display: block; }
.fs-tint { position: absolute; inset: 0; pointer-events: none; display: none; }
.fs-labels, .fs-hud { position: absolute; inset: 0; pointer-events: none; }
.fs-root .lab { position: absolute; left: 0; top: 0; white-space: nowrap; line-height: 1.15; will-change: transform, opacity; }
.fs-root .lab.sym { font-weight: 800; text-align: center; letter-spacing: -0.01em; }
.fs-root .lab.sym small { display: block; font-size: 0.52em; font-weight: 700; opacity: 0.92; margin-top: -0.05em; letter-spacing: 0; }
.fs-root .lab.q { font-weight: 800; font-size: ${w(21,10)}; }
.fs-root .lab.q.pos { color: var(--pos); } .fs-root .lab.q.neg { color: var(--neg); }
.fs-root .lab.sub { font-weight: 600; font-size: ${w(19,10)}; color: var(--ink2); text-align: center; }
.fs-root .lab.sub b { color: var(--accent); font-weight: 800; }
.fs-root .lab.sub .s { display: block; font-size: ${w(15,8.5)}; font-weight: 500; color: var(--muted); margin-top: ${C(3)}; }
.fs-root .lab.core { font-weight: 700; color: var(--muted); text-align: center; letter-spacing: -0.01em; }
.fs-root .lab.ox { font-weight: 800; font-size: ${w(15,9)}; background: var(--chip); color: var(--chipink);
  border-radius: 0.7em; padding: 0.06em 0.5em; }
.fs-root .lab.ox.hot { background: var(--hot); color: #fff; }
.fs-root .lab.free { font-weight: 600; color: var(--ink2); text-align: center; }
.fs-root .lab.free.muted { color: var(--muted); font-weight: 500; }
.fs-root .lab.free.big { font-weight: 300; color: var(--dim); }
.fs-root .lab.free.tag { font-weight: 700; color: var(--accent); }
.fs-root .lab.free.box { background: var(--chip); color: var(--chipink); padding: ${C(7)} ${C(14)}; border-radius: ${C(10)}; font-weight: 700; }
.fs-root .lab.free.pos { color: var(--pos); font-weight: 800; } .fs-root .lab.free.neg { color: var(--neg); font-weight: 800; }
.fs-root .lab.free.hot { color: var(--hot); font-weight: 800; }
.fs-root .lab.free.board { text-align: left; font-weight: 600; color: var(--ink); background: var(--chip); line-height: 1.5;
  padding: ${C(8)} ${C(14)}; border-radius: ${C(10)}; font-variant-numeric: tabular-nums; white-space: nowrap; }
.fs-root .lab.free.board b { color: var(--accent); }
.fs-root .lab.free.board .bg { display: grid; grid-template-columns: auto auto auto auto auto; column-gap: 0.42em; align-items: baseline; }
.fs-root .lab.free.board .bg > span { white-space: nowrap; }
.fs-root .lab.free.board .bg .r { text-align: right; }
.fs-root .lab.free.board .bg .m { color: var(--accent); font-weight: 700; padding-left: 0.3em; }
.fs-root .lab.free.board .bg .w { color: var(--muted); font-weight: 600; font-size: 0.78em; padding-left: 0.3em; }
.fs-root .lab.free.board .bg .c { grid-column: 1 / -1; margin-top: 0.12em; }
.fs-root .lab.free.mark { font-weight: 800; color: var(--accent); line-height: 1; }
.fs-root .lab.free.chip { font-weight: 700; background: var(--chip); color: var(--chipink); padding: ${C(4)} ${C(11)}; border-radius: 20px; }
.fs-root .lab.free.chip.hot { background: var(--hot); color: #fff; }
.fs-root .fs-br { position: absolute; left: 0; top: 0; pointer-events: none; color: var(--ink2); will-change: transform, opacity; }
.fs-root .fs-br i { position: absolute; top: 0; bottom: 0; width: max(5px, calc(10px * var(--s))); border: 0 solid currentColor;
  border-top-width: max(1.5px, calc(2.6px * var(--s))); border-bottom-width: max(1.5px, calc(2.6px * var(--s))); }
.fs-root .fs-br i.l { left: 0; border-left-width: max(1.5px, calc(2.6px * var(--s))); }
.fs-root .fs-br i.r { right: 0; border-right-width: max(1.5px, calc(2.6px * var(--s))); }
.fs-root .fs-br b { position: absolute; left: 100%; top: 0; transform: translate(0.12em, -42%); font-weight: 800; font-size: ${w(25,11)};
  line-height: 1; white-space: nowrap; color: var(--ink); }
.fs-root .fs-arrow { position: absolute; left: 0; top: 0; width: 1px; height: 1px; overflow: visible; pointer-events: none; }
.fs-root .fs-arrow.accent { color: var(--accent); } .fs-root .fs-arrow.hot { color: var(--hot); } .fs-root .fs-arrow.ink { color: var(--ink2); }
.fs-root .fs-arrow.muted { color: var(--muted); } .fs-root .fs-arrow.pos { color: var(--pos); } .fs-root .fs-arrow.neg { color: var(--neg); }
.fs-root .lab i.dot { display: inline-block; width: 0.78em; height: 0.78em; border-radius: 50%; vertical-align: -0.06em; margin-right: 0.35em; }
.fs-root sub, .fs-root sup, .fs-capslot sub, .fs-capslot sup { font-size: 0.66em; line-height: 0; }

.fs-hud .hdr { position: absolute; left: ${C(46)}; top: ${C(30)}; max-width: 54%; }
.fs-hud .hdr .k { font-size: ${w(12.5,8)}; font-weight: 700; letter-spacing: 0.16em; text-transform: uppercase; color: var(--muted); }
.fs-hud .hdr .n { margin-top: ${C(5)}; display: flex; align-items: center; gap: ${C(12)}; min-width: 0; }
.fs-hud .hdr .n b { font-size: ${w(27,12)}; font-weight: 800; letter-spacing: -0.01em; white-space: nowrap; overflow: hidden; min-width: 0; }
.fs-hud .hdr .n b.wrap { white-space: normal; line-height: 1.12; overflow-wrap: normal; }
.fs-hud .hdr .n .f { font-size: ${w(27,12)}; font-weight: 700; color: var(--accent); white-space: nowrap; }
.fs-hud .chipc { font-size: ${w(13.5,8)}; font-weight: 700; padding: ${C(5)} ${C(12)}; border-radius: 20px; background: var(--chip); color: var(--chipink); white-space: nowrap; }
.fs-hud .eq { position: absolute; right: ${C(46)}; top: ${C(34)}; font-size: ${w(25,11)}; font-weight: 700; display: flex; gap: ${C(9)};
  align-items: baseline; transform-origin: 100% 50%; white-space: nowrap; }
.fs-hud .eq .arr { position: relative; display: inline-block; height: 0.62em; margin: 0 ${C(5)}; }
.fs-hud .eq .arr svg { position: absolute; left: 0; top: 0; overflow: visible; }
.fs-hud .eq .arr em { position: absolute; left: 50%; bottom: 100%; transform: translateX(-50%); margin-bottom: 0.14em; white-space: nowrap;
  font-style: normal; font-size: max(8px, 0.5em); font-weight: 600; color: var(--muted); line-height: 1; }
.fs-hud .chips { position: absolute; right: ${C(46)}; top: ${C(84)}; display: flex; flex-direction: column; align-items: flex-end; gap: ${C(8)}; }
.fs-hud .chips div { font-size: ${w(14.5,9)}; font-weight: 700; padding: ${C(6)} ${C(13)}; border-radius: 20px; background: var(--chip); color: var(--chipink); white-space: nowrap; }
.fs-hud .cap { position: absolute; left: 50%; bottom: ${C(44)}; width: ${C(1020)}; margin-left: ${C(-510)}; text-align: center; }
.fs-hud .cap .t, .fs-capslot .t { font-size: ${w(26,13)}; font-weight: 800; letter-spacing: -0.01em; }
.fs-hud .cap .x { margin-top: ${C(7)}; font-size: ${w(19.5,11)}; font-weight: 500; color: var(--ink2); line-height: 1.36; }
.fs-hud .cap .x b, .fs-capslot .x b { font-weight: 700; color: var(--ink); }
.fs-hud .prog { position: absolute; left: 50%; bottom: ${C(12)}; display: flex; gap: ${C(7)}; transform: translateX(-50%); pointer-events: auto; }
.fs-hud .prog span { display: block; padding: ${C(8)} 0; cursor: pointer; }
.fs-hud .prog i { width: max(14px, ${C(40)}); height: max(2px, ${C(4)}); border-radius: 3px; background: var(--line); overflow: hidden; display: block; }
.fs-hud .prog i b { display: block; height: 100%; background: var(--accent); width: 0; }
.fs-hud .note { position: absolute; left: ${C(46)}; bottom: ${C(16)}; font-size: ${w(12,8)}; font-weight: 500; color: var(--muted); max-width: ${C(560)}; }
.fs-hud .intro { position: absolute; left: 0; right: 0; top: ${C(235)}; text-align: center; }
.fs-hud .intro .k { font-size: ${w(17,9)}; font-weight: 700; letter-spacing: 0.2em; text-transform: uppercase; color: var(--muted); }
.fs-hud .intro .n { margin-top: ${C(12)}; font-size: ${w(62,20)}; font-weight: 800; letter-spacing: -0.02em; }
.fs-hud .intro .f { margin-top: ${C(8)}; font-size: ${w(40,15)}; font-weight: 700; color: var(--accent); }
.fs-hud .intro .c { display: inline-block; margin-top: ${C(18)}; font-size: ${w(17,9)}; }
.fs-root.fs-compact .hdr .k, .fs-root.fs-compact .hdr .chipc { display: none; }
.fs-root.fs-compact .hdr .n { margin-top: 0; }
.fs-root.fs-compact .note { max-width: 33%; white-space: normal; line-height: 1.2; }
.fs-capslot { font-family: ${E}; color: var(--ink); text-align: center; padding: 10px 14px 4px; -webkit-font-smoothing: antialiased; }
.fs-capslot .t { font-size: 16px; }
.fs-capslot .x { margin-top: 4px; font-size: 14px; font-weight: 500; color: var(--ink2); line-height: 1.42; }
`,O=null;function k(){O&&O.isConnected||(O=document.createElement(`style`),O.id=`fs-school-style`,O.textContent=D,document.head.appendChild(O))}async function A(e=2500){if(k(),typeof document>`u`||!document.fonts)return;let t=Promise.all([document.fonts.load(`800 24px 'FS Onest'`),document.fonts.load(`600 20px 'FS Onest'`),document.fonts.load(`500 20px 'FS Onest'`),document.fonts.load(`300 40px 'FS Onest'`)]).then(()=>void 0);await Promise.race([t,new Promise(t=>setTimeout(t,e))]).catch(()=>void 0)}export{v as _,y as a,b as c,s as d,l as f,f as g,d as h,S as i,p as l,c as m,A as n,m as o,o as p,k as r,h as s,E as t,g as u,a as v};