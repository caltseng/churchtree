// Shared data fixtures and output paths for the us-denominations browser scenarios.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const view = require('./view.js');
const data = require('./build.cjs').publicData(require('./data.cjs').loadData());
const familyLens = data.lenses.families,
  traditionLens = data.lenses.traditions;
const panel = (lens, id) => lens.panels.find((row) => row.parentId === id);
const rootId = familyLens.rootId;
const thresholdPanel = familyLens.panels.find(
  (row) =>
    data.records[row.parentId].kind === 'family' &&
    row.children.some((id) => data.records[id].status === 'threshold') &&
    row.children.some((id) => data.records[id].barValue !== null && !panel(familyLens, id)),
);
assert(thresholdPanel, 'A family panel has both numeric and threshold leaves');
const familyId = thresholdPanel.parentId;
const [religionId, affiliationId] = view.ancestors(data, 'families', familyId).slice(1);
const thresholdId = thresholdPanel.children.find((id) => data.records[id].status === 'threshold');
const numericLeafId = thresholdPanel.children
  .filter((id) => data.records[id].barValue !== null && !panel(familyLens, id))
  .sort((a, b) => data.records[b].barValue - data.records[a].barValue)[0];
const alternatePanel = familyLens.panels.find(
  (row) =>
    row.parentId !== familyId &&
    data.records[row.parentId].kind === 'family' &&
    row.children.some((id) => !panel(familyLens, id) && view.ancestors(data, 'traditions', id).length >= 4),
);
assert(alternatePanel, 'A different family shares a leaf with a nested tradition');
const alternateFamilyId = alternatePanel.parentId;
const alternateLeafId = alternatePanel.children.find((id) => view.ancestors(data, 'traditions', id).length >= 4);
const [traditionId, intersectionId] = view.ancestors(data, 'traditions', alternateLeafId).slice(-2);
const smallTraditionId = panel(traditionLens, affiliationId)
  .children.filter((id) => panel(traditionLens, id))
  .sort((a, b) => data.records[a].barValue - data.records[b].barValue)[0];
const religionLeaves = panel(familyLens, religionId).children.filter(
  (id) => !panel(familyLens, id) && data.records[id].barValue > 0,
);
const largeChildId = religionLeaves.sort((a, b) => data.records[b].barValue - data.records[a].barValue)[0];
const smallChildId = religionLeaves
  .filter((id) => id !== largeChildId)
  .sort((a, b) => data.records[a].barValue - data.records[b].barValue)[0];
const rootSlices = panel(familyLens, rootId).children.filter((id) => data.records[id].barValue !== null);
const rootSiblingId = rootSlices[1],
  lastRootSliceId = rootSlices.at(-1);
const otherRootId = rootSlices.find((id) => id !== religionId && panel(familyLens, id));
const rootAttendance = data.attendance.records.find((row) => row.populationId === rootId);
const scopedAttendance = data.attendance.records.find((row) => row.populationId === smallTraditionId);
const firstDimension = data.demographics.dimensions[0],
  secondDimension = data.demographics.dimensions[1];
const lastDimension = data.demographics.dimensions.at(-1);
const populationsFor = (dimension) => data.demographics.populations.filter((row) => row.dimension === dimension.id);
const firstPopulation = populationsFor(firstDimension)[0],
  secondPopulation = populationsFor(secondDimension)[0];
const lastFirstPopulation = populationsFor(lastDimension)[0],
  lastPopulation = populationsFor(lastDimension).at(-1);
const qualifiedPopulation = data.demographics.populations.find((row) => /English-speaking/.test(row.denominatorLabel));
assert(
  qualifiedPopulation && rootAttendance && scopedAttendance && smallChildId,
  'Required source and population fixtures exist',
);
const demographicRecord = qualifiedPopulation.records.find((row) => row.barValue > 0);
const demographicSource = view.sourceFor(data, demographicRecord);
const labelPattern = (label) => new RegExp(label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
const repo = path.resolve(__dirname, '../..');
const root = path.resolve(repo, process.env.CHURCHTREE_TEST_ROOT || 'dist');
const output = path.join(repo, '.tmp', 'browser-check');
fs.mkdirSync(output, { recursive: true });

module.exports = {
  data,
  view,
  root,
  output,
  familyLens,
  traditionLens,
  panel,
  rootId,
  familyId,
  religionId,
  affiliationId,
  thresholdId,
  numericLeafId,
  alternateFamilyId,
  alternateLeafId,
  traditionId,
  intersectionId,
  smallTraditionId,
  largeChildId,
  smallChildId,
  rootSiblingId,
  lastRootSliceId,
  otherRootId,
  rootAttendance,
  scopedAttendance,
  firstDimension,
  secondDimension,
  lastDimension,
  firstPopulation,
  secondPopulation,
  lastFirstPopulation,
  lastPopulation,
  qualifiedPopulation,
  demographicRecord,
  demographicSource,
  labelPattern,
};
