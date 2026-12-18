export type Side = 'white' | 'brown';
export type Kind = 'King'|'Dog'|'Elephant'|'Bear'|'Cheetah'|'Lion'|'Deer'|'Rabbit'|'Horse'|'Pawn';
export type Piece = { id:string; side:Side; kind:Kind; r:number; c:number; stack?:number };
export type Move = { r:number; c:number; special?:string; captures?:string[] };
export type Game = { pieces:Piece[]; turn:Side; charges:Record<Side,number>; cooldown:Record<Side,boolean>; history:string[]; winner:Side|null; reason:string|null; lastMove:string|null };
export const letters='ABCDEFGHIJK'.split('');
export const key=(r:number,c:number)=>`${letters[r]}${11-c}`;
export const parse=(s:string)=>({r:letters.indexOf(s[0]),c:11-Number(s.slice(1))});
export const road=['A1','B1','C1','D1','E1','F1','F2','F3','F4','F5','F6','F7','F8','F9','F10','F11','G11','H11','I11','J11','K11'].map(parse);
// Internal columns run left-to-right on screen (11 down to 1); A1 is bottom-right.
const specs:[Kind,number,number][]=[['King',0,10],['Dog',0,9],['Elephant',0,8],['Bear',0,7],['Cheetah',0,6],['Lion',0,5],['Cheetah',0,4],['Deer',0,3],['Rabbit',0,2],['Elephant',0,1],['Dog',0,0],['Horse',1,10],...Array.from({length:10},(_,i)=>['Pawn',1,9-i] as [Kind,number,number])];
export function newGame():Game {
 const pieces:Piece[]=[]; let n=0;
 for(const side of ['white','brown'] as Side[]){ for(const [kind,r,c] of specs){ const rr=side==='white'?r:10-r, cc=side==='white'?c:10-c; pieces.push({id:`p${++n}`,side,kind,r:rr,c:cc}); }}
 return {pieces,turn:'white',charges:{white:0,brown:0},cooldown:{white:false,brown:false},history:[],winner:null,reason:null,lastMove:null};
}
const inside=(r:number,c:number)=>r>=0&&r<11&&c>=0&&c<11;
const at=(g:Game,r:number,c:number)=>g.pieces.find(p=>p.r===r&&p.c===c);
const protectedSquare=(g:Game,side:Side,r:number,c:number)=>g.pieces.some(p=>p.side!==side&&p.kind==='Elephant'&&Math.abs(p.r-r)<=1&&Math.abs(p.c-c)<=1);
const add=(out:Move[],g:Game,p:Piece,r:number,c:number,opts:{canCapture?:boolean;special?:string}={})=>{
 if(!inside(r,c))return; const q=at(g,r,c); if(q?.side===p.side)return;
 if(q&&opts.canCapture===false)return;
 // Elephant immunity: only a Lion's separately specified special attack may remove it.
 if(q?.kind==='Elephant')return;
 if(protectedSquare(g,p.side,r,c))return;
 out.push({r,c,special:opts.special});
};
function ray(g:Game,p:Piece,dirs:number[][],out:Move[],max=10){ for(const [dr,dc] of dirs){for(let n=1;n<=max;n++){const r=p.r+dr*n,c=p.c+dc*n;if(!inside(r,c))break;const q=at(g,r,c);if(q?.side===p.side)break;if(q){add(out,g,p,r,c);break;}add(out,g,p,r,c);}}}
function pathClear(g:Game,p:Piece,dr:number,dc:number,steps:number){for(let n=1;n<steps;n++){const q=at(g,p.r+dr*n,p.c+dc*n);if(q)return false;}return true;}
export function legalMoves(g:Game,p:Piece,checkKingSafety=true):Move[]{
 if(g.winner||p.side!==g.turn||(p.kind==='King'&&g.cooldown[p.side]))return [];
 const out:Move[]=[]; const f=p.side==='white'?1:-1;
 switch(p.kind){
 case 'King': {
  const i=road.findIndex(x=>x.r===p.r&&x.c===p.c);
  for(let step=1;step<=Math.max(1,g.charges[p.side]);step++){
   const x=road[i+(p.side==='white'?step:-step)];if(!x)break;const q=at(g,x.r,x.c);
   if(q){if(step===1&&q.side!==p.side&&g.charges[p.side]>=3&&!protectedSquare(g,p.side,x.r,x.c)&&q.kind!=='Elephant'&&(!checkKingSafety||!isAttacked(g,p.side,x.r,x.c)))out.push({r:x.r,c:x.c,special:'King Smash'});break;}
   if(protectedSquare(g,p.side,x.r,x.c))break;
   if(checkKingSafety&&isAttacked(g,p.side,x.r,x.c))break;
   out.push({r:x.r,c:x.c,special:step>1?'King Dash':undefined});
  } break;
 }
 case 'Pawn': {
  for(const dr of [f,-f]){const r=p.r+dr,q=at(g,r,p.c);if(!q)add(out,g,p,r,p.c,{canCapture:false});else if(q.side===p.side&&q.kind==='Pawn'&&(q.stack??1)<3)out.push({r,c:p.c,special:'Pawn stack'});}
  for(const dr of [-2,-1,1,2])for(const dc of [-2,-1,1,2])if(Math.abs(dr)===Math.abs(dc)){
   const r=p.r+dr,c=p.c+dc;if(!inside(r,c))continue;
   if(Math.abs(dr)===2){const mid=at(g,p.r+dr/2,p.c+dc/2);if(mid&&mid.kind!=='Pawn')continue;}
   const q=at(g,r,c);if(q?.side===p.side){if(q.kind==='Pawn'&&(q.stack??1)<3)out.push({r,c,special:'Pawn stack'});continue;}
   add(out,g,p,r,c);
  }
  // Pawn jumping is limited to jumping over an intervening Pawn on a two-square diagonal.
  break;
 }
 case 'Rabbit': ray(g,p,[[1,0],[-1,0],[0,1],[0,-1]],out);break;
 case 'Lion': {
  ray(g,p,[[1,0],[-1,0],[0,1],[0,-1]],out);
  for(let dr=-2;dr<=2;dr++)for(let dc=-2;dc<=2;dc++)if(Math.max(Math.abs(dr),Math.abs(dc))===2)add(out,g,p,p.r+dr,p.c+dc);
  // Ranged Elephant kill: the Lion targets the Elephant's square but stays in place.
  // Range and line-of-sight limits are not specified in the creator's rules, so this
  // first implementation treats the ability as board-wide.
  for(const target of g.pieces){if(target.side!==p.side&&target.kind==='Elephant')out.push({r:target.r,c:target.c,special:'Lion Ranged Elephant Kill',captures:[target.id]});}
  break;
 }
 case 'Cheetah': for(const [dr,dc] of [[2,1],[2,-1],[-2,1],[-2,-1],[1,2],[1,-2],[-1,2],[-1,-2]])add(out,g,p,p.r+dr,p.c+dc);break;
 case 'Deer': for(const dr of [-3,3])for(const dc of [-3,3])if(pathClear(g,p,Math.sign(dr),Math.sign(dc),3))add(out,g,p,p.r+dr,p.c+dc);break;
 case 'Dog': {
  const r=p.r+f;const q=at(g,r,p.c);if(!q)add(out,g,p,r,p.c,{canCapture:false});else if(q.side!==p.side&&q.kind==='Pawn')add(out,g,p,r,p.c);
  // Diagonal Spray: the first Pawn is directly ahead; a consecutive diagonal chain follows it.
  if(q?.side!==p.side&&q?.kind==='Pawn'&&!protectedSquare(g,p.side,r,p.c))for(const dc of [-1,1]){
   const chain:Piece[]=[q];let rr=r,cc=p.c;
   while(true){rr+=f;cc+=dc;const next=inside(rr,cc)?at(g,rr,cc):undefined;if(!next||next.side===p.side||next.kind!=='Pawn'||protectedSquare(g,p.side,rr,cc))break;chain.push(next);}
   if(chain.length>=2)out.push({r:p.r,c:p.c,special:'Dog Spray',captures:chain.map(x=>x.id)});
  }
  break;
 }
 case 'Elephant': for(let dr=-1;dr<=1;dr++)for(let dc=-1;dc<=1;dc++)if((dr||dc)&&!at(g,p.r+dr,p.c+dc))add(out,g,p,p.r+dr,p.c+dc,{canCapture:false});break;
 case 'Horse': {const pattern=[[2,-1],[2,0],[2,1],[1,-2],[1,2],[0,-2],[0,2]];for(const [dr,dc] of pattern){const s=p.side==='white'?1:-1;add(out,g,p,p.r+dr*s,p.c+dc*s);}break;}
 case 'Bear': {const pattern=[[1,-2],[1,-1],[1,0],[0,-2],[0,-1]];for(const [dr,dc] of pattern){const s=p.side==='white'?1:-1;add(out,g,p,p.r+dr*s,p.c+dc*s);}break;}
 }
 return out;
}
function isAttacked(g:Game,defendingSide:Side,r:number,c:number):boolean {
 const attacker:Side=defendingSide==='white'?'brown':'white';
 const probe:Game={...g,turn:attacker,winner:null,cooldown:{...g.cooldown,[attacker]:false}};
 for(const piece of probe.pieces){if(piece.side!==attacker)continue;const moves=legalMoves(probe,piece,false);if(moves.some(m=>m.r===r&&m.c===c))return true;}
 return false;
}
export function applyMove(g:Game,p:Piece,m:Move):Game {
 const legal=legalMoves(g,p);if(!legal.some(x=>x.r===m.r&&x.c===m.c&&x.special===m.special))return g;
 const next:Game={...g,pieces:g.pieces.map(x=>({...x})),charges:{...g.charges},cooldown:{...g.cooldown},history:[...g.history],winner:null,reason:null,lastMove:null};
 const mover=next.pieces.find(x=>x.id===p.id)!;const target=at(next,m.r,m.c);const from=key(mover.r,mover.c),to=key(m.r,m.c);let note=`${p.side.toUpperCase()} ${p.kind}: ${from} → ${to}`;
 if(m.special==='Lion Ranged Elephant Kill'&&m.captures){

  next.pieces=next.pieces.filter(x=>!m.captures!.includes(x.id));
  note=`${p.side.toUpperCase()} Lion at ${from} — ranged attack removed Elephant at ${key(m.r,m.c)}`;
 }
 else if(m.special==='Dog Spray'&&m.captures){next.pieces=next.pieces.filter(x=>!m.captures!.includes(x.id));note=`${p.side.toUpperCase()} Dog at ${from} — Dog Spray captured ${m.captures.length} Pawns`;}
 else if(target){
  if(m.special==='Pawn stack'&&target.kind==='Pawn'){target.stack=(target.stack??1)+1;next.pieces=next.pieces.filter(x=>x.id!==mover.id);if(target.stack===3){target.kind='Lion';delete target.stack;note+=' — three Pawns transform into Lion';}else note+=` — Pawn stack ${target.stack}/3`;}
  else{next.pieces=next.pieces.filter(x=>x.id!==target.id);mover.r=m.r;mover.c=m.c;if(m.special==='King Smash')note+=' — King Smash';else note+=` — captured ${target.kind}`;}
 }else{mover.r=m.r;mover.c=m.c;}
 if(p.kind==='King'){next.charges[p.side]=0;next.cooldown[p.side]=true;}else{next.charges[p.side]+=1;next.cooldown[p.side]=false;}
 if(p.kind==='King'&&to==='F6'){next.winner=p.side;next.reason='King reached the Throne';}
 if(target?.kind==='King'){next.winner=p.side;next.reason='Opponent King captured';}
 next.history.push(note);next.lastMove=note;next.turn=p.side==='white'?'brown':'white';return next;
}
export function describe(p:Piece){return ({King:'♔',Dog:'🐕',Elephant:'🐘',Bear:'🐻',Cheetah:'🐆',Lion:'🦁',Deer:'🦌',Rabbit:'🐇',Horse:'🐎',Pawn:'●'} as Record<Kind,string>)[p.kind];}
