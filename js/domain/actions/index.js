import * as equipment from './equipment.js';
import * as position from './position.js';
import * as wo from './workorders.js';
import * as approvals from './approvals.js';
import * as warranty from './warranty.js';

export function registerCoreActions(d) {
  d.register('equipment.setStatus', equipment.setStatus);
  d.register('equipment.replace', equipment.replace);
  d.register('equipment.transfer', equipment.transfer);
  d.register('equipment.create', equipment.create);
  d.register('position.update', position.update);
  d.register('wo.create', wo.create);
  d.register('wo.assign', wo.assign);
  d.register('wo.transition', wo.transition);
  d.register('wo.update', wo.update);
  d.register('wo.permit', wo.permit);
  d.register('wo.comment', wo.comment);
  d.register('wo.addLabour', wo.addLabour);
  d.register('wo.addExternal', wo.addExternal);
  d.register('wo.issuePart', wo.issuePart);
  d.register('wo.attach', wo.attach);
  d.register('approval.request', approvals.request);
  d.register('approval.decide', approvals.decide);
  d.register('warranty.create', warranty.create);
  d.register('warranty.advance', warranty.advance);
}
