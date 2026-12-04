export default {
  nav: { costs: 'Maintenance costs' },
  perm: { modules: { insights: 'Reports' }, caps: { viewCosts: 'View maintenance costs' } },
  costs: {
    title: 'Maintenance costs', note: 'stock purchases excluded; parts count when issued', period: 'Period', custom: 'Custom', from: 'From', to: 'To',
    ranges: { last12: 'Last 12 months', month: 'This month', quarter: 'This quarter', year: 'This year', all: 'All time' },
    plant: 'Plant', allPlants: 'All plants', equipment: 'Equipment', allEquipment: 'All equipment', type: 'Maintenance type', allTypes: 'All types',
    technician: 'Technician', allTechs: 'All technicians', status: 'Work order status', allStatuses: 'All statuses',
    net: 'Net cost', credits: 'Warranty credits', woCount: '{n} work orders', hours: '{n} h', hoursCol: 'Hours', wos: 'Work orders',
    kinds: { labour: 'Labour', part: 'Spare parts', external: 'External repair', replacement: 'Equipment replacement', credit: 'Warranty credit' },
    trend: 'Cost over time', breakdown: 'Breakdown', groupBy: 'Group by', labourBy: 'Labour by person', none: 'Not set', noData: 'No costs for this selection.',
    by: { site: 'Plant', block: 'Block', equipment: 'Asset', type: 'Maintenance type', category: 'Fault category', tech: 'Technician' },
    csvGroup: 'CSV: breakdown', csvLines: 'CSV: all lines', cardTitle: 'Maintenance cost (12 months)', openReport: 'Open report',
  },
};
