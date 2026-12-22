/**
 * Settings shared by the website and the Business Centre.
 * Everything here is public. Never put a service-role key, a payment secret
 * or a password in this file.
 */
window.MB_CONFIG = {
  // Every website form is also emailed through Formspree, so no enquiry depends on one service.
  FORMSPREE_FORM_ID: 'meepelvp',
  YOUTUBE_CHANNEL_URL: 'https://youtube.com/@mediablastnetwork',

  // The database behind the site. The publishable (anon) key is meant to be public:
  // the rules in supabase/setup.sql decide what it may do.
  SUPABASE_URL: 'https://fuiwasujyhmdrccattvz.supabase.co',
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZ1aXdhc3VqeWhtZHJjY2F0dHZ6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODgyODk3MjMsImV4cCI6MjEwMzg2NTcyM30.ybSx3Jl7pKBJHVcNj2Hz_R2u3LICkMGgtWMO8Kd0vs8',
};
