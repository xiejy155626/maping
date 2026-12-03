import missingChina from './adminCoverage.json' with {type:'json'};
const excluded=new Set<string>(missingChina as string[]);
export function hasMissingChinaBoundary(...ids:(string|undefined)[]){return ids.some(id=>!!id&&excluded.has(id));}
