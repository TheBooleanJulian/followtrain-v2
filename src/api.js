// All data access. Real trains go through the database functions in migrations/secure_api.sql;
// the demo train lives in this browser tab only and never touches the server.
import { createClient } from '@supabase/supabase-js';

export const DEMO_ID = 'DEMO';

let client;
const rpc = async (name, args) => {
  // Created on first use so the home page and demo also work without a configured database.
  client = client || createClient(process.env.REACT_APP_SUPABASE_URL, process.env.REACT_APP_SUPABASE_ANON_KEY, {
    db: { schema: 'followtrain_v2' },
    auth: { persistSession: false },
  });
  const { data, error } = await client.rpc(name, args);
  // The functions raise short codes such as TRAIN_LOCKED; the UI translates them.
  if (error) throw new Error(/^[A-Z_]+$/.test(error.message) ? error.message : 'NETWORK');
  return data;
};

const remote = {
  get: (id, token) => rpc('get_train', { p_train_id: id, p_token: token }),
  join: (id, profile) => rpc('join_train', { p_train_id: id, p_profile: profile }),
  update: (id, token, profile) => rpc('update_participant', { p_train_id: id, p_token: token, p_profile: profile }),
  remove: (id, token, participantId) => rpc('remove_participant', { p_train_id: id, p_token: token, p_participant_id: participantId }),
  setLocked: (id, token, locked) => rpc('set_train_locked', { p_train_id: id, p_token: token, p_locked: locked }),
  rename: (id, token, name) => rpc('rename_train', { p_train_id: id, p_token: token, p_name: name }),
  clear: (id, token) => rpc('clear_train', { p_train_id: id, p_token: token }),
  end: (id, token) => rpc('end_train', { p_train_id: id, p_token: token }),
};

// ------------------------------------------------------------------ demo

const newDemo = () => {
  const minutesAgo = (n) => new Date(Date.now() - n * 60000).toISOString();
  return {
    id: DEMO_ID,
    name: 'Friday Photo Walk',
    locked: false,
    expires_at: new Date(Date.now() + 72 * 3600000).toISOString(),
    me: { id: 'demo-1', is_host: true },
    participants: [
      { id: 'demo-1', name: 'Alex Chen', is_host: true, bio: 'Street photographer. Say hi!', instagram: 'alex.example', youtube: 'AlexExample', telegram: 'alex_example' },
      { id: 'demo-2', name: 'Sarah Lim', is_host: false, bio: 'Fitness coach and trail runner', instagram: 'sarah.example', tiktok: 'sarah.example', whatsapp: '6500000000' },
      { id: 'demo-3', name: 'Mike Tan', is_host: false, bio: 'Digital artist, streams on Sundays', twitch: 'mike_example', twitter: 'mike_example', discord: 'mike.example' },
      { id: 'demo-4', name: 'Priya Nair', is_host: false, bio: 'Building things with Python', github: 'priya-example', linkedin: 'priya-example' },
    ],
    activities: [
      { id: 'a4', type: 'join', name: 'Priya Nair', at: minutesAgo(2) },
      { id: 'a3', type: 'join', name: 'Mike Tan', at: minutesAgo(9) },
      { id: 'a2', type: 'join', name: 'Sarah Lim', at: minutesAgo(14) },
      { id: 'a1', type: 'join', name: 'Alex Chen', at: minutesAgo(31) },
    ],
  };
};

let demoTrain;
let demoSeq = 100;
const demoLog = (type, name) => {
  demoTrain.activities.unshift({ id: `a${demoSeq++}`, type, name, at: new Date().toISOString() });
};
const demo = {
  get: async () => {
    demoTrain = demoTrain || newDemo();
    return JSON.parse(JSON.stringify(demoTrain));
  },
  join: async (id, profile) => {
    if (demoTrain.locked) throw new Error('TRAIN_LOCKED');
    demoTrain.participants.push({ ...profile, id: `demo-${demoSeq++}`, is_host: false });
    demoLog('join', profile.name);
    return { id, token: '' };
  },
  update: async (id, token, profile) => {
    demoTrain.participants = demoTrain.participants.map((p) => (
      p.id === demoTrain.me.id ? { ...profile, id: p.id, is_host: p.is_host } : p));
    demoLog('update', profile.name);
  },
  remove: async (id, token, participantId) => {
    demoLog('leave', demoTrain.participants.find((p) => p.id === participantId).name);
    demoTrain.participants = demoTrain.participants.filter((p) => p.id !== participantId);
  },
  setLocked: async (id, token, locked) => {
    demoTrain.locked = locked;
    demoLog(locked ? 'lock' : 'unlock', demoTrain.participants[0].name);
  },
  rename: async (id, token, name) => { demoTrain.name = name; },
  clear: async () => {
    demoTrain.participants = demoTrain.participants.filter((p) => p.is_host);
    demoTrain.activities = [];
  },
  end: async () => { demoTrain = null; },
};

export const createTrain = (name, host) => rpc('create_train', { p_name: name, p_host: host });
export const apiFor = (id) => (id === DEMO_ID ? demo : remote);

// ------------------------------------------------------------------ tokens

// The token is what proves "this is my entry" or "I am the host". It stays in this browser.
const tokenKey = (id) => `followtrain_admin_${id}`;
export const getToken = (id) => localStorage.getItem(tokenKey(id));
export const saveToken = (id, token) => { if (token) localStorage.setItem(tokenKey(id), token); };
export const forgetToken = (id) => localStorage.removeItem(tokenKey(id));
