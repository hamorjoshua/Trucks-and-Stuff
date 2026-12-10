import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceDay, forecastDay, moveTruck, newGame, STEEL_PER_BEAM } from '../src/sim.js';
import { decisionLens, pairedPlan } from '../src/dispatch/planning.js';

test('draft lens counts freight once, includes beam equivalents and expected repairs, and preserves the live game', () => {
  let state = newGame(0);
  while(state.day<19) state=advanceDay(state,{breakdownRoll:()=>1});
  state.fleet[0].wear=7100;
  const live=structuredClone(state);
  const draft=moveTruck(state,state.fleet.at(-1).id,'steelworks-lakeside');
  const lens=decisionLens(draft);
  const tomorrow=advanceDay(draft,{breakdownRoll:()=>1});
  const reports=[forecastDay(draft),forecastDay(tomorrow)];
  const pallets=reports.map(r=>r.delivered.food+r.delivered.materials+Object.values(r.beams).reduce((n,b)=>n+b.delivered*STEEL_PER_BEAM,0));
  assert.deepEqual(lens.days,pallets);
  assert.equal(lens.pallets,pallets[0]+pallets[1]);
  assert.ok(Math.abs(lens.profit-reports.reduce((v,r)=>v+r.profit-r.contracts,0))<=1);
  assert.deepEqual(state,live);
});

test('a two-move suggestion always improves the selected shortage',()=>{
  const s=newGame(0), f=forecastDay(s);
  for(const gap of f.shortage) {
    const plan=pairedPlan(s,f,gap);
    if(plan) assert.ok(plan.remaining<gap.quantity);
  }
});
