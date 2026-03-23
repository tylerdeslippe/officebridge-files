// Supabase REST client — no SDK dependency
const SUPABASE_URL = 'https://umnxbpttizgsrldzdpem.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVtbnhicHR0aXpnc3JsZHpkcGVtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzE0MzE4MTYsImV4cCI6MjA4NzAwNzgxNn0.6q7wtXjF0RMXHGK3aD-zPIFxthsmeJA7pZzN_Y7oUpg';

let accessToken = null;

export async function signIn(email, password) {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'apikey': SUPABASE_ANON_KEY },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json();
  if (data.access_token) {
    accessToken = data.access_token;
    localStorage.setItem('ob_access_token', accessToken);
    return data;
  }
  throw new Error(data.error_description || data.msg || 'Login failed');
}

export function restoreSession() {
  accessToken = localStorage.getItem('ob_access_token');
  return !!accessToken;
}

export function signOut() {
  accessToken = null;
  localStorage.removeItem('ob_access_token');
}

function headers() {
  return {
    'Content-Type': 'application/json',
    'apikey': SUPABASE_ANON_KEY,
    'Authorization': `Bearer ${accessToken || SUPABASE_ANON_KEY}`,
  };
}

export async function fetchTable(table, query = '') {
  const url = `${SUPABASE_URL}/rest/v1/${table}?${query}`;
  const res = await fetch(url, { headers: headers() });
  if (!res.ok) throw new Error(`Fetch ${table} failed: ${res.status}`);
  return res.json();
}

export async function insertRow(table, row) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}`, {
    method: 'POST',
    headers: { ...headers(), 'Prefer': 'return=representation' },
    body: JSON.stringify(row),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Insert ${table} failed: ${err}`);
  }
  return res.json();
}

export async function updateRow(table, id, updates) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?id=eq.${id}`, {
    method: 'PATCH',
    headers: { ...headers(), 'Prefer': 'return=representation' },
    body: JSON.stringify(updates),
  });
  if (!res.ok) throw new Error(`Update ${table} failed: ${res.status}`);
  return res.json();
}

export async function deleteRow(table, id) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}?id=eq.${id}`, {
    method: 'DELETE',
    headers: headers(),
  });
  if (!res.ok) throw new Error(`Delete ${table} failed: ${res.status}`);
}
