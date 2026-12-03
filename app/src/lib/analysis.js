// TEMPORARY STUB. site/js/analysis.js (readiness, training status, VO2 max ...) is being replaced by the Python data
// layer, which will write the results into data.json. schedule.js still calls these two functions, so they return neutral
// values until the new fields exist. Replace this file with a reader of those fields (keep the returned shape:
// readiness().score, trainingStatus().{key, ratio, chronic, load}).
export const readiness = () => ({ score: null });
export const trainingStatus = () => ({ key: null, ratio: null, chronic: null, load: null });
