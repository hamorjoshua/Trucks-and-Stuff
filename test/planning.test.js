import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, forecastDay, TRUCK_TYPES, truckLane } from '../src/sim.js';
import { commitments, dispatchLens, replayDraft, reportFigures } from '../src/dispatch/planning.js';

test('draft replay is atomic with respect to live state and prices every purchase in order', () => {
  const state = { ...newGame(), cash: 14000 };
  const original = structuredClone(state);
  const changes = [
    { type: 'purchase', body: 'flatbed', unit: -1 },
    { type: 'purchase', body: 'standard', unit: -2 },
    { type: 'move', truck: -1, lane: 'steelworks-northmarket' },
    { type: 'move', truck: -2, lane: 'crossroads-lakeside-food' },
    { type: 'priority', lane: 'crossroads-lakeside-food' },
  ];
  const draft = replayDraft(state, changes);
  assert.deepEqual(state, original);
  assert.deepEqual(draft.rejected, []);
  assert.equal(draft.cost, 2450 + TRUCK_TYPES.flatbed.premium + 2450 + 225);
  assert.equal(truckLane(draft.state, draft.purchased.get(-1)), 'steelworks-northmarket');
  const removed = replayDraft(state, changes.slice(1));
  assert.deepEqual(removed.rejected, [1]);
  assert.equal(truckLane(removed.state, removed.purchased.get(-2)), 'crossroads-lakeside-food');
});

test('one draft forecasts a booking, priority and an overhaul using the same report as tomorrow', () => {
  const state = newGame();
  const draft = replayDraft(state, [
    { type: 'contract', offer: state.offers[0].id },
    { type: 'overhaul', truck: 1 },
    { type: 'priority', lane: 'crossroads-northmarket-food' },
  ]);
  assert.deepEqual(draft.rejected, []);
  const lens = dispatchLens(draft.state);
  const tomorrow = forecastDay(draft.state);
  assert.equal(lens.tomorrow.delivered, tomorrow.delivered.food + tomorrow.delivered.materials);
  assert.equal(lens.tomorrow.profit, tomorrow.profit - tomorrow.contracts);
  assert.equal(commitments(draft.state)[0].id, state.offers[0].id);
  assert.equal(state.contracts.length, 0);
});

test('decision figures count physical deliveries once and exclude contract settlement from operating profit', () => {
  assert.deepEqual(reportFigures({
    delivered: { food: 3, materials: 4 }, beams: { lakeside: { delivered: 2 } },
    revenue: 850, fuel: 65, service: 100, contracts: 999, breakdownRisks: { 3: 0.15 },
  }), { delivered: 23, profit: 482 });
});
