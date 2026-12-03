import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {riverPlan,traceSlice} from '../src/upstream.ts';
import {searchWater} from '../src/waterSearch.ts';

const read=(path)=>JSON.parse(fs.readFileSync(new URL(`../${path}`,import.meta.url),'utf8'));

test('Yangtze trace starts at the sourced mouth and reaches the documented upstream end',()=>{
  const trace=read('public/data/water/river-Q5413.trace.json');
  const plan=riverPlan(trace,'river-Q5413');
  assert(plan);
  assert.equal(plan.verified,true);
  assert.equal(plan.segments.length,8);
  assert(Math.abs(plan.start[0]-119.606)<.01);
  assert(Math.abs(plan.end[0]-90.795)<.01);
  assert(plan.lengthKm>5200);
  assert(plan.maxGapKm<1);
  assert(plan.gaps>=3);
});

test('trace animation returns visible segments only up to requested progress',()=>{
  const plan=riverPlan(read('public/data/water/river-Q5413.trace.json'),'river-Q5413');
  assert(plan);
  assert.equal(traceSlice(plan,0).features.length,0);
  const half=traceSlice(plan,.5);
  const full=traceSlice(plan,1);
  assert(half.features.length>0);
  assert(half.features.length<8);
  assert.equal(full.features.length,8);
});

test('lake search excludes entries without verified inflow evidence',()=>{
  const index=read('public/data/water/index.json');
  const lakes=searchWater(index.items,'湖','lake',50);
  assert(lakes.length>0);
  assert(lakes.every(item=>item.inflow_names.length>0));
  assert(lakes.some(item=>item.original_name==='Lake Baikal'));
});
