'use strict';

// Construct one desktop request. The caller still verifies identity, authorization,
// suitability and delivery. This helper never invokes the app or a shell.
const path = require('node:path');
const plan = require('./plan.cjs');

function tab({lead,layout,folder,ticket,launchId,task,request,seat}) {
  if (lead?.identityVerified !== true ||
      lead.state !== 'live' || !/^t[a-z0-9]+$/.test(lead.address)) throw Error('Verify live lead identity');
  const matches = layout.spaces.filter(space => space.tabs.some(t =>
    t.terminals.some(x=>x.terminal === lead.address)));
  if (matches.length !== 1 || ![null,''].includes(matches[0].machine) || !matches[0].id ||
      typeof matches[0].id !== 'string') throw Error('Require exactly one verified local lead space');
  if (![ticket,launchId].every(x=>typeof x==='string' && /^[A-Za-z0-9_-]{1,32}$/.test(x))) {
    throw Error('Use short ticket and unique launch IDs');
  }
  if (!path.isAbsolute(folder) || typeof task !== 'string' || !task.trim()) throw Error('Require root and task');
  const panel = request.role === 'design-review';
  if (!panel && seat !== undefined) throw Error('Only design reviews select a seat');
  if(!Number.isSafeInteger(request.run?.active)) throw Error("Supply the current active worker count");
  const {assignments,notes,dispatch} = plan(request);
  if(dispatch.visibility !== 'tabs' || !dispatch.slots) throw Error('Worker tab requires approval, tabs and an available slot');
  const worker = assignments.find(a=>!panel || a.host === seat);
  if (!worker || worker.role==='orchestrator') throw Error('No eligible worker for this slot');
  const name = [ticket,worker.role,worker.host,launchId].join(' ');
  const duplicate = t => {
    const parts = (t.name || '').trim().split(/\s+/);
    if (parts.length !== 4 || parts[0] !== ticket || parts[1] !== worker.role) return false;
    if (worker.role === 'task-manager') return true;
    return parts[3] === launchId && (!panel || parts[2] === seat);
  };
  if (layout.spaces.some(s=>s.tabs.some(duplicate))) throw Error('Reconcile existing tab before launch');
  return {notes, payload:{space:matches[0].id, folder, name, focus:false, argv:[worker.host,...worker.args], task}};
}

module.exports = tab;
