/**
 * Global front-end config, shared by the public site and the admin.
 * Everything here is public. Never put a service-role key, a payment secret
 * or a password in this file.
 *
 * API_BASE is the shared MediaBlast API (Express + JWT) that also powers
 * MediaBlast Specials: one login, one dashboard, both sites.
 */
window.MB_CONFIG = {
  API_BASE: 'https://mediablastspecialsbackend.onrender.com',
  FORMSPREE_FORM_ID: 'meepelvp',
  YOUTUBE_CHANNEL_URL: 'https://youtube.com/@mediablastnetwork',

  // Turn on after backend-module/ is deployed (see backend-module/README.md).
  // Off: forms go to Formspree and the Business Centre explains what is missing.
  BUSINESS_API: false,

  // Live viewer sessions. The publishable (anon) key is meant to be public;
  // database rules decide what it may do.
  SUPABASE_URL: 'https://fuiwasujyhmdrccattvz.supabase.co',
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZ1aXdhc3VqeWhtZHJjY2F0dHZ6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgyODk3MjMsImV4cCI6MjEwMzg2NTcyM30.ybSx3Jl7pKBJHVcNj2Hz_R2u3LICkMGgtWMO8Kd0vs8',
};
