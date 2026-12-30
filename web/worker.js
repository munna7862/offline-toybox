import { analyzeCases } from '../src/engine/analyze.js';
// Worker keeps a bounded deterministic search off the UI thread. No I/O.
self.onmessage = ({ data }) => {
  try {
    self.postMessage({ id: data.id, ...analyzeCases(data.world) });
  } catch (error) {
    self.postMessage({ id: data.id, error: error instanceof Error ? error.message : 'The analysis failed.' });
  }
};
