// MYGSIS local edition adapter.
// Exposes the same surface the pages already use from the Base44 SDK (base44.entities.X.list/filter/get/
// create/update/delete/bulkCreate/updateMany, base44.auth.*, base44.functions.invoke, base44.integrations.Core.*,
// base44.agents.*, base44.users, base44.records, base44.appLogs) and routes every call to the ONE shared
// GSIS gateway (firecode-local/gateway, http://127.0.0.1:8770/api/v1). Selected by VITE_BACKEND=local
// in src/api/base44Client.js; the Base44 build (VITE_BACKEND unset/base44) is unchanged.
//
// Gateway contract used (gateway/server.mjs v0.1.0-local):
//   GET  /health                         GET /auth/status   POST /auth/setup|login|logout   GET|PATCH /auth/me
//   GET  /entities/{Entity}?q=&sort=&limit=&skip=    GET /entities/{Entity}/{id}
//   POST /entities/{Entity}   PATCH /entities/{Entity}/{id}   DELETE /entities/{Entity}/{id}   (header x-gsis-app: mygsis)
//   POST /files (raw body + x-file-name)  -> { file_id, file_url }      GET /files/{id}/{name}
//   POST /ai/invoke { prompt, response_json_schema, file_urls } -> { result }   (local Ollama)
//   Every non-GET carries x-gsis-request: 1 (gateway CSRF rule).
// No data query is removed: every entity call is forwarded; the gateway has no /functions route yet, so the
// invoked-but-missing functions are implemented here on top of the same entity routes (localFunctions.js).
import { LOCAL_APP, resolveEntity } from './localEntityMap';
import { invokeLocalFunction } from './localFunctions';

export const GATEWAY_BASE = (import.meta.env.VITE_GATEWAY_BASE || '/api/v1').replace(/\/$/, '');
export const NOT_CONFIGURED_MESSAGE = 'Not configured in local edition';

export class GatewayError extends Error {
  constructor(message, status, data) {
    super(message);
    this.status = status;
    this.data = data;
    this.response = { status, data };
  }
}

export async function gw(path, { method = 'GET', body, headers = {}, raw = false } = {}) {
  const h = { 'x-gsis-app': LOCAL_APP, ...headers };
  if (method !== 'GET') h['x-gsis-request'] = '1';
  let payload;
  if (body !== undefined && !raw) {
    h['content-type'] = 'application/json';
    payload = JSON.stringify(body);
  } else if (raw) {
    payload = body;
  }
  let res;
  try {
    res = await fetch(`${GATEWAY_BASE}${path}`, { method, headers: h, body: payload, credentials: 'include' });
  } catch (e) {
    throw new GatewayError('The local GSIS gateway (127.0.0.1:8770) is not reachable.', 0, { error: 'gateway_unreachable' });
  }
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    const msg = (data && (data.message || data.error)) || `Gateway request failed: ${res.status}`;
    throw new GatewayError(String(msg), res.status, data);
  }
  return data;
}

// ---------- entities ----------
const SERVER_OPS = new Set(['$in', '$ne']); // operators the gateway evaluates itself
const splitQuery = (q = {}) => {
  const server = {};
  const client = {};
  for (const [k, v] of Object.entries(q || {})) {
    if (v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).some((op) => op.startsWith('$'))) {
      const ops = Object.keys(v);
      if (ops.every((op) => SERVER_OPS.has(op)) && ops.length === 1) server[k] = v;
      else client[k] = v;
    } else if (v !== undefined) {
      server[k] = v;
    }
  }
  return { server, client };
};
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
export function matchesClient(rec, q) {
  for (const [k, cond] of Object.entries(q || {})) {
    const v = rec?.[k];
    for (const [op, arg] of Object.entries(cond)) {
      if (op === '$gte' && !(v != null && cmp(v, arg) >= 0)) return false;
      if (op === '$gt' && !(v != null && cmp(v, arg) > 0)) return false;
      if (op === '$lte' && !(v != null && cmp(v, arg) <= 0)) return false;
      if (op === '$lt' && !(v != null && cmp(v, arg) < 0)) return false;
      if (op === '$ne' && v === arg) return false;
      if (op === '$in' && !(Array.isArray(arg) && arg.includes(v))) return false;
      if (op === '$nin' && Array.isArray(arg) && arg.includes(v)) return false;
      if (op === '$exists' && (arg ? v === undefined : v !== undefined)) return false;
      if (op === '$regex' && !(typeof v === 'string' && new RegExp(arg, cond.$options || '').test(v))) return false;
    }
  }
  return true;
}

async function queryEntity(entityName, q, sort, limit, skip) {
  const { entity } = resolveEntity(entityName);
  const { server, client } = splitQuery(q);
  const hasClient = Object.keys(client).length > 0;
  const params = new URLSearchParams();
  if (Object.keys(server).length) params.set('q', JSON.stringify(server));
  if (sort) params.set('sort', String(sort));
  if (!hasClient && typeof limit === 'number') params.set('limit', String(limit));
  if (!hasClient && skip) params.set('skip', String(skip));
  const qs = params.toString();
  let rows = (await gw(`/entities/${encodeURIComponent(entity)}${qs ? `?${qs}` : ''}`)) || [];
  if (hasClient) {
    rows = rows.filter((r) => matchesClient(r, client));
    const sk = Number(skip) || 0;
    rows = typeof limit === 'number' ? rows.slice(sk, sk + limit) : rows.slice(sk);
  }
  return rows;
}

function buildEntityClient(entityName) {
  const { entity } = resolveEntity(entityName);
  const base = `/entities/${encodeURIComponent(entity)}`;
  const client = {
    list: (sort, limit, skip) => queryEntity(entityName, {}, sort, limit, skip),
    filter: (q, sort, limit, skip) => queryEntity(entityName, q || {}, sort, limit, skip),
    get: (id) => gw(`${base}/${encodeURIComponent(id)}`),
    create: (data) => gw(base, { method: 'POST', body: data || {} }),
    async bulkCreate(items = []) {
      const out = [];
      for (const it of items) out.push(await gw(base, { method: 'POST', body: it || {} }));
      return out;
    },
    update: (id, data) => gw(`${base}/${encodeURIComponent(id)}`, { method: 'PATCH', body: data || {} }),
    async updateMany(q, data) {
      const rows = await queryEntity(entityName, q || {});
      const out = [];
      for (const r of rows) out.push(await client.update(r.id, data));
      return out;
    },
    delete: (id) => gw(`${base}/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    // Base44 SDK extras some pages probe for; real-time push is not in the gateway yet.
    subscribe: () => () => {},
    schema: async () => ({ name: entity, local: true }),
  };
  return client;
}

const entityCache = new Map();
const entities = new Proxy({}, {
  get(_t, prop) {
    if (typeof prop !== 'string' || prop === 'then') return undefined;
    if (!entityCache.has(prop)) entityCache.set(prop, buildEntityClient(prop));
    return entityCache.get(prop);
  },
});

// ---------- auth ----------
// MYGSIS role stays separate from FireCode: app_roles.mygsis wins; the gateway's own role (the first-run
// account is 'admin') is used only when no MYGSIS role is set. No role merge, no permission change.
export const mapLocalUser = (u) => {
  if (!u) return null;
  const prefs = u.preferences || {};
  const mine = (prefs.mygsis && typeof prefs.mygsis === 'object') ? prefs.mygsis : {};
  const appRole = u.app_roles && u.app_roles.mygsis;
  return {
    ...mine.profile,
    id: u.id,
    email: u.email,
    full_name: u.full_name || u.email,
    role: appRole || u.role || 'user',
    gateway_role: u.role,
    organization_id: mine.organization_id || null,
    created_date: u.created_date,
    updated_date: u.updated_date,
    local_edition: true,
  };
};

const auth = {
  status: () => gw('/auth/status'),
  async setup({ email, password, full_name }) {
    const r = await gw('/auth/setup', { method: 'POST', body: { email, password, full_name } });
    return mapLocalUser(r?.user);
  },
  async login({ email, password }) {
    const r = await gw('/auth/login', { method: 'POST', body: { email, password } });
    return mapLocalUser(r?.user);
  },
  async me() {
    return mapLocalUser(await gw('/auth/me'));
  },
  async isAuthenticated() {
    try { return Boolean((await gw('/auth/status'))?.authenticated); } catch { return false; }
  },
  async updateMe(payload = {}) {
    const cur = await gw('/auth/me');
    const prefs = cur?.preferences || {};
    const mine = (prefs.mygsis && typeof prefs.mygsis === 'object') ? prefs.mygsis : {};
    const { full_name, organization_id, role, ...profile } = payload || {};
    // role changes are permission changes: never applied from the client
    const next = { ...mine, profile: { ...(mine.profile || {}), ...profile } };
    if (organization_id !== undefined) next.organization_id = organization_id;
    const u = await gw('/auth/me', { method: 'PATCH', body: { full_name, preferences: { mygsis: next } } });
    return mapLocalUser(u);
  },
  async logout(returnToUrl) {
    try { await gw('/auth/logout', { method: 'POST', body: {} }); } catch { /* already signed out */ }
    if (typeof window !== 'undefined') window.location.href = returnToUrl || '/';
  },
  redirectToLogin() {
    if (typeof window !== 'undefined') window.location.href = '/';
  },
  async deleteAccount() {
    throw new GatewayError('Account deletion needs Kemar\'s approval and is not available in the local edition.', 403, { error: 'approval_required' });
  },
};

// ---------- files + AI ----------
async function uploadFile({ file }) {
  if (!file) throw new GatewayError('No file selected.', 400, { error: 'empty_file' });
  const r = await gw('/files', {
    method: 'POST',
    raw: true,
    body: file,
    headers: { 'content-type': file.type || 'application/octet-stream', 'x-file-name': encodeURIComponent(file.name || 'upload.bin') },
  });
  return { file_url: r.file_url, file_uri: r.file_url, file_id: r.file_id, sha256: r.sha256, size: r.size };
}

async function invokeLLM(payload = {}) {
  const body = { prompt: payload.prompt, response_json_schema: payload.response_json_schema };
  if (payload.file_urls && (Array.isArray(payload.file_urls) ? payload.file_urls.length : true)) body.file_urls = payload.file_urls;
  const r = await gw('/ai/invoke', { method: 'POST', body });
  return r?.result;
}

const notConfigured = (what) => async () => ({ status: 'not_configured', message: `${what}: ${NOT_CONFIGURED_MESSAGE}` });

const integrations = {
  Core: {
    UploadFile: uploadFile,
    UploadPrivateFile: uploadFile,
    async CreateFileSignedUrl({ file_uri } = {}) { return { signed_url: file_uri, url: file_uri }; },
    InvokeLLM: invokeLLM,
    SendEmail: async () => { throw new GatewayError(`Email: ${NOT_CONFIGURED_MESSAGE}`, 501, { status: 'not_configured' }); },
    GenerateImage: notConfigured('Image generation'),
    ExtractDataFromUploadedFile: notConfigured('File data extraction'),
  },
};

// ---------- agents (AI chat history kept in app_records, replies from local Ollama) ----------
const agents = {
  async listConversations(q = {}) { return entities.AgentConversation.filter(q, '-updated_date', 30); },
  async getConversation(id) {
    const c = await entities.AgentConversation.get(id);
    const messages = await entities.AgentMessage.filter({ conversation_id: id }, 'created_date', 200);
    return { ...c, messages };
  },
  async createConversation(payload = {}) {
    const me = await auth.me().catch(() => null);
    const c = await entities.AgentConversation.create({ user_id: me?.id, agent_name: payload.agent_name, metadata: payload.metadata || {}, status: 'active' });
    return { ...c, messages: [] };
  },
  subscribeToConversation(id, cb, pollMs = 2500) {
    let stopped = false;
    const tick = async () => { if (stopped) return; try { cb(await agents.getConversation(id)); } catch { /* retry next tick */ } };
    tick();
    const t = setInterval(tick, pollMs);
    return () => { stopped = true; clearInterval(t); };
  },
  async addMessage(conversation, message) {
    const id = conversation?.id || conversation;
    await entities.AgentMessage.create({ conversation_id: id, role: message.role, content: message.content, metadata: message.metadata || {} });
    if (message.role === 'user') {
      let content;
      try { content = await invokeLLM({ prompt: message.content }); } catch (e) { content = `Local AI unavailable: ${e.message}`; }
      await entities.AgentMessage.create({ conversation_id: id, role: 'assistant', content: typeof content === 'string' ? content : JSON.stringify(content), metadata: { provider: 'ollama-local' } });
      await entities.AgentConversation.update(id, { last_message_at: new Date().toISOString() });
    }
    return agents.getConversation(id);
  },
};

const gatewayMissingFns = new Set();

export const appClient = {
  enabled: true,
  local: true,
  gw,
  auth,
  entities,
  agents,
  integrations,
  functions: {
    // Gateway first (POST /functions/{name} -> gateway/functions/<name>.mjs). When the gateway has no
    // module for that name (404 not_configured), use the local-edition implementation in localFunctions.js.
    async invoke(name, payload = {}) {
      if (!gatewayMissingFns.has(name)) {
        try {
          return { data: await gw(`/functions/${encodeURIComponent(name)}`, { method: 'POST', body: payload || {} }) };
        } catch (e) {
          if (!(e.status === 404 && e.data && e.data.status === 'not_configured')) throw e;
          gatewayMissingFns.add(name);
        }
      }
      return { data: await invokeLocalFunction(name, payload, appClient) };
    },
  },
  users: {
    inviteUser: async () => { throw new GatewayError(`User invites: ${NOT_CONFIGURED_MESSAGE}. Kemar creates local accounts himself.`, 501, { status: 'not_configured' }); },
  },
  records: new Proxy({}, { get: (_t, prop) => (typeof prop === 'string' ? { read: async ({ limit } = {}) => entities[prop].list(undefined, limit) } : undefined) }),
  appLogs: { logUserInApp: async () => ({ ok: true }) },
};

export default appClient;
