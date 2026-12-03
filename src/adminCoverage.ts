import missingChina from './adminCoverage.json' with {type:'json'};
const excluded=new Set(missingChina);
export function hasMissingChinaBoundary(...ids:(string|undefined)[]){return ids.some(id=>!!id&&excluded.has(id));}
