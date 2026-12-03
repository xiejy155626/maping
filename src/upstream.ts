import type {FC} from './data';
import {distanceKm} from './places.ts';

type XY=[number,number];
type Line=XY[];
interface Piece{line:Line;lengthKm:number}

export interface TracePlan{
  segments:Line[];
  lengthKm:number;
  disconnected:number;
  gaps:number;
  maxGapKm:number;
  start:XY;
  end:XY;
  verified:boolean;
  source?:string;
}

const MAX_GAP_KM=30;
const mouths:Record<string,{point:XY;source:string}>={
  'river-Q5413':{
    point:[121.9,31.5],
    source:'https://www.esa.int/Applications/Observing_the_Earth/Earth_from_Space_Shanghai_waters'
  }
};

function lineLength(line:Line){
  let length=0;
  for(let i=1;i<line.length;i++)length+=distanceKm(line[i-1],line[i]);
  return length;
}

function reverse(line:Line):Line{
  return [...line].reverse().map(point=>[point[0],point[1]] as XY);
}

function lineGap(previous:Line,next:Line){
  return distanceKm(previous.at(-1)!,next[0]);
}

function extend(pieces:Piece[],seed:Piece,seedReversed:boolean,reverseResult=false){
  const seedLine=seedReversed?reverse(seed.line):seed.line;
  const route:Piece[]=[{...seed,line:seedLine}];
  const unused=pieces.filter(piece=>piece!==seed);

  while(unused.length){
    let bestIndex=-1;
    let bestReverse=false;
    let bestGap=Infinity;
    for(let i=0;i<unused.length;i++){
      const tail=route.at(-1)!.line.at(-1)!;
      const fromStart=distanceKm(tail,unused[i].line[0]);
      if(fromStart<bestGap){bestIndex=i;bestReverse=false;bestGap=fromStart;}
      const fromEnd=distanceKm(tail,unused[i].line.at(-1)!);
      if(fromEnd<bestGap){bestIndex=i;bestReverse=true;bestGap=fromEnd;}
    }
    if(bestIndex<0||bestGap>MAX_GAP_KM)break;
    const [next]=unused.splice(bestIndex,1);
    route.push({...next,line:bestReverse?reverse(next.line):next.line});
  }

  const ordered=reverseResult?route.reverse().map(piece=>({...piece,line:reverse(piece.line)})):route;
  return {
    pieces:ordered,
    lengthKm:ordered.reduce((sum,piece)=>sum+piece.lengthKm,0),
    gaps:ordered.slice(1).filter((piece,index)=>lineGap(ordered[index].line,piece.line)>.01).length,
    maxGapKm:ordered.slice(1).reduce((largest,piece,index)=>Math.max(largest,lineGap(ordered[index].line,piece.line)),0)
  };
}

export function riverPlan(geometry:FC,id:string,reverseResult=false):TracePlan|null{
  const lines:Line[]=[];
  for(const feature of geometry.features){
    const coordinates=feature.geometry.type==='LineString'
      ?[feature.geometry.coordinates]
      :feature.geometry.type==='MultiLineString'
        ?feature.geometry.coordinates
        :[];
    for(const raw of coordinates){
      if(raw.length<2)continue;
      const line=raw.map(point=>[point[0],point[1]] as XY);
      lines.push(line);
    }
  }
  if(!lines.length)return null;

  const allPieces: Piece[]=lines.map(line=>({line,lengthKm:lineLength(line)}));
  const anchor=mouths[id];
  let best:{pieces:Piece[];lengthKm:number;gaps:number;maxGapKm:number}|null=null;

  if(anchor){
    const nearest=allPieces
      .flatMap(piece=>[
        {piece,reversed:false,distance:distanceKm(piece.line[0],anchor.point)},
        {piece,reversed:true,distance:distanceKm(piece.line.at(-1)!,anchor.point)}
      ])
      .sort((a,b)=>a.distance-b.distance)[0];
    best=extend(allPieces,nearest.piece,nearest.reversed,reverseResult);
  }else{
    for(const piece of allPieces)for(const reversed of [false,true]){
      const candidate=extend(allPieces,piece,reversed,reverseResult);
      if(!best||candidate.lengthKm>best.lengthKm)best=candidate;
    }
  }
  if(!best||!best.pieces.length)return null;

  const segments=best.pieces.map(piece=>piece.line);
  return {
    segments,
    lengthKm:best.lengthKm,
    disconnected:lines.length-best.pieces.length,
    gaps:best.gaps,
    maxGapKm:best.maxGapKm,
    start:segments[0][0],
    end:segments.at(-1)!.at(-1)!,
    verified:Boolean(anchor)&&!reverseResult,
    source:anchor?.source
  };
}

export function traceSlice(plan:TracePlan,progress:number):FC{
  let remaining=plan.lengthKm*Math.max(0,Math.min(1,progress));
  const features:FC['features']=[];
  for(const segment of plan.segments){
    if(remaining<=0)break;
    const visible:XY[]=[segment[0]];
    let segmentRemaining=remaining;
    let ended=false;
    for(let i=1;i<segment.length;i++){
      const length=distanceKm(segment[i-1],segment[i]);
      if(length>segmentRemaining){
        const fraction=length?segmentRemaining/length:0;
        visible.push([
          segment[i-1][0]+(segment[i][0]-segment[i-1][0])*fraction,
          segment[i-1][1]+(segment[i][1]-segment[i-1][1])*fraction
        ]);
        ended=true;
        break;
      }
      visible.push(segment[i]);
      segmentRemaining-=length;
    }
    if(visible.length>1)features.push({
      type:'Feature',
      properties:{role:'reverse-trace'},
      geometry:{type:'LineString',coordinates:visible}
    });
    remaining-=lineLength(visible);
    if(ended)break;
  }
  return {type:'FeatureCollection',features};
}
