import { FAIRHAVEN_COST, roster, advanceDay, DISRUPTIONS, networkNotices } from '../sim.js';

import { wearKm } from '../upkeep.js';
import { money, short, button } from './paper.js';

export function goals(state) {
  const g = state.growth ?? {};
  const bar = (label, value, target) => `<label>${label} <b>${value.toLocaleString()}/${target.toLocaleString()}</b><progress value="${value}" max="${target}"></progress></label>`;
  return [['fairhaven','Fairhaven Foods',bar('Operating day',state.day,8)+bar('Signing funds',state.cash,FAIRHAVEN_COST)],
    ['quarry','Slate Quarry',bar('Steelworks collections',g.mill??0,230)+bar('Lakeside service days',g.lakeService??0,3)],
    ['westbank','Westbank',bar('Regional materials',g.regional??0,620)+bar('Lakeside confidence',state.nodes.lakeside.reputation,65)+(g.offers?.westbank?bar('Tideway samples',g.samples??0,3):'')]]
    .map(([id,name,fields])=>`<article class="goal"><h3>${name}</h3>${state.nodes[id]?'Open for dispatch':fields}${!state.nodes[id] && (id==='fairhaven'?state.day>=8:g.offers?.[id])?button('read','Review invitation',id,'control'):''}</article>`).join('');
}
const outlookCache = new WeakMap();
export function contracts(state) {
  if (outlookCache.has(state)) return outlookCache.get(state);
  const active = state.contracts.filter(c => c.status === 'active');
  let projected = state;
  const resolved = new Map();
  const lastDeadline = Math.max(state.day, ...active.map(c => c.dueDay));
  while (projected.day < lastDeadline && resolved.size < active.length) {
    projected = advanceDay(projected, { breakdownRoll: () => 1 });
    for (const c of projected.contracts) {
      if (c.status !== 'active' && active.some(order => order.id === c.id)) resolved.set(c.id, c.status);
    }
  }
  const result = active.map(c => ({...c, outlook: resolved.get(c.id) === 'completed' ?
    'On track' : c.dueDay <= state.day + 1 ? 'Will miss' : 'At risk'}));
  outlookCache.set(state,result);
  return result;
}
export function commitments(state) {
  const cards=contracts(state).map(c=>button('read',short[c.nodeId]+' · '+(c.quantity-c.delivered)+' left · '+(c.dueDay-state.day)+'d · '+c.outlook,c.id));
  for (const [id,node] of Object.entries(state.nodes)) {
    for (const [cargo,account] of Object.entries(node.tideway ?? {})) {
      const streak = Math.max(account.misses,account.full);
      if (streak >= 2) cards.push(button('town',short[id]+' · '+cargo+' · '+streak+
        (account.misses?' short days':' trial days'),id));
    }
  }
  const growth = state.growth ?? {};
  let next = '';
  if (!state.nodes.fairhaven) next = 'Fairhaven · '+(state.day<8?'day 8':money(FAIRHAVEN_COST));
  else if (!state.nodes.quarry) {
    const needs = (growth.mill??0) < 230 ? (growth.mill??0)+'/230 collected' : (growth.lakeService??0)+'/3 service days';
    next = 'Quarry · '+(growth.offers?.quarry?'invitation ready':needs);
  } else if (!state.nodes.westbank) {
    const needs = (growth.regional??0) < 620 ? (growth.regional??0)+'/620 materials' : state.nodes.lakeside.reputation+'/65 confidence';
    next = 'Westbank · '+(growth.offers?.westbank?'invitation ready':needs);
  }
  if(next) cards.push(button('goals',next));
  return cards.length?`<div class="board-commitments">${cards.join('')}</div>`:'';
}
export const memos = [
  ['opening','Northmarket','Rain cost two spaces per truck today. Try the spare unit on tomorrow’s food run.',s=>s.day===1 && roster(s,'idle').some(t=>!t.shopDays)],
  ['stock','Overnight staging','Freight collected today stays in the Crossroads bins until the next dispatch. Compare both days before moving a supply truck.',(s,f)=>f.shortage.some(g=>s.nodes.crossroads.stock[g.cargo]<g.quantity)],
  ['priority','First dispatch','When routes share a scarce load, the priority route draws first. Set it with Priority on a route’s screen.',(s,f)=>Object.values(f.lanes).some(l=>l.blocked==='crew'||l.blocked==='stock')],
  ['rain','Wet roads','Rain takes two spaces per truck. Check each load before promising the balance.',(s,f)=>s.day>1&&f.weather==='rain'],
  ['ice','Long food runs','Ice takes space on long food runs. Refrigerated bodies keep their food capacity.',(s,f)=>Object.values(f.lanes).some(l=>l.longHaulIce&&l.dispatched)],
  ['wear','Workshop call','Wear starts raising breakdown risk at 5,400 km. An overhaul costs one shop day.',s=>s.fleet.some(t=>wearKm(t)>=4400)],
  ['incident','Notice from the road office','Check the start and end days. A direct road can bypass a depot restriction.',s=>networkNotices(s).length],
  ['beams','Construction docket','A beam occupies eight pallet spaces and travels by flatbed from Steelworks.',(s,f)=>Object.values(f.beams).some(b=>b.ordered)],
  ['rival','Tideway account review','Repeated short deliveries can transfer part of the order to Tideway. A trial can earn it back.',s=>Object.values(s.nodes).some(n=>Object.values(n.tideway??{}).some(a=>a.misses>=3))],
  ['season','Seasonal order book','The regional cycle lasts six weeks. Read Market service to compare the next week with this one.',s=>s.day>=30],
];
export function interruption(state,f) {
  const breakdown=state.report.events.find(e=>e.title.includes('broke down'));
  const closure=networkNotices(state).find(n=>n.start===state.day+1 && DISRUPTIONS[n.kind].lane);
  const miss=contracts(state).find(c=>c.outlook==='Will miss');
  const transfer=f.events.find(e=>/to Tideway/i.test(e.title));
  const stop=breakdown?.title || (closure&&DISRUPTIONS[closure.kind].name+' starts tomorrow') || (miss&&short[miss.nodeId]+' booking will miss tomorrow') || transfer?.title;
  if(stop) return {level:'stop',text:stop};
  const atRisk=state.fleet.find(t=>wearKm(t)>=5400 && state.report.lanes &&
    Object.values(state.report.lanes).some(l=>l.drivers.includes(t.id)) &&
    state.report.breakdownRisks[t.id]===undefined);
  if(atRisk) return {level:'notice',text:'No. '+atRisk.id+' reached risk wear. Review the workshop.'};
  const roadNotice=networkNotices(state).find(n=>n.announced===state.day);
  if(roadNotice) return {level:'notice',text:DISRUPTIONS[roadNotice.kind].name+' · days '+roadNotice.start+'–'+roadNotice.end};
  const event=state.report.events.find(e=>/offer|invite|invites|notice|risk|seeks/i.test(e.title));
  const expiry=state.offers.find(o=>o.expiresDay===state.day+1);
  if(event||expiry) return {level:'notice',text:event?.title??short[expiry.nodeId]+' offer expires tomorrow'};
}

export function seasonDial(day) {
  if(day<15)return 'Seasonal shifts begin day 15';
  const index=(day-15)%42;
  return '<span class="season-dial" style="--turn:'+index/42+'turn"></span> Week '+(1+Math.floor(index/7))+' of 6';
}

export function pausesFor(state, level, rate) {
  return state.clockStops?.[rate+'/'+level] ?? (level==='stop' || (level==='notice' && rate>1));
}
