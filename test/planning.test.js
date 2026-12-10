import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceDay, forecastDay, moveTruck, newGame, STEEL_PER_BEAM } from '../src/sim.js';
import { decisionLens, fleetMismatches, pairedPlan, rankedMoves } from '../src/dispatch/planning.js';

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

test('Fleet identifies both working bodies in a productive swap with no reserves', () => {
  let state = newGame(0);
  for (const truck of state.fleet) state = moveTruck(state, truck.id, 'bayport-crossroads');
  state = moveTruck(state, 1, 'cedar-lakeside');
  state = moveTruck(state, 2, 'steelworks-crossroads');
  state.fleet[1].type = 'refrigerated';
  state.nodes.crossroads.stock.materials = 0;
  state.cedarFirst = 'cedar-lakeside';

  const before = structuredClone(state);
  const pairs = fleetMismatches(state, forecastDay(state));
  assert.equal(pairs.get(1), 2);
  assert.equal(pairs.get(2), 1);
  assert.deepEqual(state, before);

  // On two capacity-limited materials lanes a bigger body only moves the loss.
  for (const truck of state.fleet) truck.type = truck.id === 1 ? 'standard' : 'refrigerated';
  state = moveTruck(state, 1, 'crossroads-northmarket-materials');
  state.nodes.crossroads.stock.materials = 45;
  state.nodes.steelworks.stock.materials = 32;
  const forecast = forecastDay(state);
  const swapped = forecastDay(moveTruck(moveTruck(state, 1, 'steelworks-crossroads'), 2, 'crossroads-northmarket-materials'));
  assert.ok(swapped.lanes['steelworks-crossroads'].quantity > forecast.lanes['steelworks-crossroads'].quantity);
  assert.ok(swapped.lanes['crossroads-northmarket-materials'].quantity < forecast.lanes['crossroads-northmarket-materials'].quantity);
  assert.equal(fleetMismatches(state, forecast).size, 0);
});
