// V5.3 Production report (Reports hub): energy per plant over the last 12 months against expected.
import { productionReport } from '../productionUi.js';
export const title = (app) => app.t('prod.reportTitle');
export const render = (app) => productionReport(app);
