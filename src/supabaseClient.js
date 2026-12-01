import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.REACT_APP_SUPABASE_URL;
const supabaseAnonKey = process.env.REACT_APP_SUPABASE_ANON_KEY;

// Tables live in the `followtrain_v2` schema of the shared thebooleanjulian
// Supabase project (see migrations/shared_project.sql), not in `public`.
const db = { schema: 'followtrain_v2' };

// Create base Supabase client
export const supabase = createClient(supabaseUrl, supabaseAnonKey, { db });

// Enhanced client with security headers
export const createSecureSupabaseClient = (adminToken = null, participantId = null) => {
  const headers = {};
  
  if (adminToken) {
    headers['x-admin-token'] = adminToken;
  }
  
  if (participantId) {
    headers['x-participant-id'] = participantId;
  }
  
  return createClient(supabaseUrl, supabaseAnonKey, {
    db,
    global: {
      headers: headers
    }
  });
};