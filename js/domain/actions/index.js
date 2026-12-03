import * as equipment from './equipment.js';
import * as position from './position.js';

export function registerCoreActions(dispatcher) {
  dispatcher.register('equipment.setStatus', equipment.setStatus);
  dispatcher.register('position.update', position.update);
}
