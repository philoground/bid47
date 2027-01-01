import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const rawSupabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim();
const rawSupabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim();

const isPlaceholderUrl =
  !rawSupabaseUrl ||
  rawSupabaseUrl.includes('YOUR_PROJECT_REF') ||
  rawSupabaseUrl === '';

const isPlaceholderKey =
  !rawSupabaseAnonKey ||
  rawSupabaseAnonKey.includes('YOUR_SUPABASE_ANON_KEY') ||
  rawSupabaseAnonKey === '';

export const configuredSupabaseUrl: string | null = !isPlaceholderUrl
  ? rawSupabaseUrl!.replace(/\/$/, '')
  : null;

export const configuredSupabaseAnonKey: string | null = !isPlaceholderKey
  ? rawSupabaseAnonKey!
  : null;

export const isSupabaseConfigured =
  Boolean(configuredSupabaseUrl) && Boolean(configuredSupabaseAnonKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(configuredSupabaseUrl!, configuredSupabaseAnonKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : null;
