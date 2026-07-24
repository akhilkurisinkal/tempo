import { createClient } from '@supabase/supabase-js'
import { deleteMeta, getMeta, setMeta } from './db'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
  ?? import.meta.env.VITE_SUPABASE_ANON_KEY

export const hasSupabaseConfig = Boolean(url && key)
export const supabase = hasSupabaseConfig
  ? createClient(url, key, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storage: {
          getItem: async (storageKey) => (await getMeta(`auth:${storageKey}`))?.value ?? null,
          setItem: async (storageKey, value) => { await setMeta(`auth:${storageKey}`, value) },
          removeItem: async (storageKey) => { await deleteMeta(`auth:${storageKey}`) },
        },
      },
    })
  : null

if (supabase) {
  supabase.auth.onAuthStateChange((_event, session) => {
    void setMeta('supabase_access_token', session?.access_token ?? '')
  })
}
