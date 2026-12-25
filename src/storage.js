const STORAGE_KEY = 'keepers-archipelago-v1';

const DISCOVERIES = {
  lens:   { id: 'lens',   title: 'Brass Telescope Lens',   type: 'discovery', journal: '' },
  bottle: { id: 'bottle', title: 'Sealed Message Bottle', type: 'discovery', journal: '' },
  journal:{ id: 'journal',title: "Abandoned Maritime Journal", type:'discovery', journal:'' },
};

const DEFAULTS = {
  version: 1,
  discoveries: {
    lens:   { found: false,  journal: 'A brass telescope lens, scratched and salt-crusted. It still gleams faintly.', foundAt: null },
    bottle: { found: false,  journal: 'A glass bottle sealed with wax. The paper inside is too fragile to read yet.', foundAt: null },
    journal:{ found: false,  journal: 'A water-stained maritime journal. Pages describe a keeper who watched these very shores.', foundAt: null },
  },
  restoration: {
    lensRestored: false,
    landmarkVisible: false,
    museumLens: false,
  },
  progress: { discoveriesCount: 0, lastPlayed: null },
};

function clone(o){ return JSON.parse(JSON.stringify(o)); }

export const storage = {
  load(){
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        // merge with defaults so new fields never break old saves
        const state = clone(DEFAULTS);
        if (parsed.discoveries) state.discoveries = { ...state.discoveries, ...parsed.discoveries };
        if (parsed.restoration) state.restoration = { ...state.restoration, ...parsed.restoration };
        if (parsed.progress) state.progress = { ...state.progress, ...parsed.progress };
        return state;
      }
    } catch (e) { /* ignore corrupt saves */ }
    return clone(DEFAULTS);
  },
  save(state){
    try {
      state.progress.lastPlayed = Date.now();
      // recompute count from discoveries
      const ds = state.discoveries;
      state.progress.discoveriesCount = Object.values(ds).filter(d => d.found).length;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) { /* quota / private mode */ }
  },
  setDiscovery(state, id, journal){
    if (state.discoveries[id]) {
      state.discoveries[id].found = true;
      state.discoveries[id].journal = journal || state.discoveries[id].journal;
      state.discoveries[id].foundAt = Date.now();
    }
    return state;
  },
  setRestoration(state, patch){
    state.restoration = { ...state.restoration, ...patch };
    return state;
  },
  reset(){
    localStorage.removeItem(STORAGE_KEY);
    return clone(DEFAULTS);
  },
  meta: { DISCOVERIES, DEFAULTS },
};
