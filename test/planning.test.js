import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceDay, forecastDay, moveTruck, newGame, STEEL_PER_BEAM } from '../src/sim.js';
import { decisionLens, pairedPlan, rankedMoves } from '../src/dispatch/planning.js';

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

test('Fleet and planning route comparisons use the same two-day totals and truck manifests', () => {
  const state = newGame(0);
  const spare = state.fleet.at(-1);
  const snapshot = structuredClone(state);
  const rows = rankedMoves(state, forecastDay(state), spare);
  assert.ok(rows.length > 1);
  for (const [index, row] of rows.entries()) {
    const next = moveTruck(state, spare.id, row.lane.id);
    const run = forecastDay(next).lanes[row.lane.id];
    assert.equal(row.loaded, run.trucks.find(t => t.id === spare.id)?.loaded ?? 0);
    assert.equal(row.lens.pallets, decisionLens(next).pallets);
    if (index) {
      const previous = rows[index - 1].lens;
      assert.ok(previous.pallets > row.lens.pallets ||
        (previous.pallets === row.lens.pallets && previous.profit >= row.lens.profit));
    }
  }
  assert.deepEqual(state, snapshot);
});
