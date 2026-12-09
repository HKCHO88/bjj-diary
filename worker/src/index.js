// 주짓수 일기 앱 <-> 노션 연결 서버 (Cloudflare Worker)
// 노션 토큰은 서버에만 두고, 앱은 APP_KEY로만 접근한다.
// 접근 가능한 것은 DATABASE_ID 데이터베이스와 그 안의 페이지뿐이다.
//
// 비밀값 (wrangler secret / 대시보드):  NOTION_TOKEN, APP_KEY
// 환경변수 (wrangler.toml):            DATABASE_ID, ALLOWED_ORIGINS

const NOTION = 'https://api.notion.com/v1';
const VERSION = '2026-12-01';
let dsCache = null; // { dbId, id } 같은 인스턴스 안에서 재사용

export default {
  async fetch(req, env) {
    const cors = corsHeaders(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { status: cors ? 204 : 403, headers: cors || {} });
    if (!cors) return json({ error: '허용되지 않은 주소예요.' }, 403);
    if (req.method !== 'POST') return json({ error: 'POST만 돼요.' }, 405, cors);
    if (!env.NOTION_TOKEN || !env.APP_KEY) return json({ error: '서버에 NOTION_TOKEN 또는 APP_KEY가 설정되지 않았어요.' }, 500, cors);
    const key = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    if (!(await same(key, env.APP_KEY))) return json({ error: '동기화 비밀번호가 맞지 않아요.' }, 401, cors);

    let body = {};
    try { body = await req.json(); } catch (e) { /* 빈 요청 */ }
    const path = new URL(req.url).pathname;
    try {
      const n = notion(env);
      const ds = await dataSource(n, env);
      let out;
      if (path === '/schema') out = { schema: await schema(n, ds) };
      else if (path === '/pull') out = await pull(n, ds, body);
      else if (path === '/blocks') { await ownPage(n, ds, body.pageId); out = { lines: await blocks(n, body.pageId) }; }
      else if (path === '/update') out = await update(n, ds, body);
      else if (path === '/create') out = await create(n, ds, body);
      else if (path === '/setup') out = await setup(n, ds, body);
      else return json({ error: '없는 기능이에요.' }, 404, cors);
      return json(out, 200, cors);
    } catch (e) {
      return json({ error: e.message || String(e) }, e.status || 500, cors);
    }
  },
};

// ---------- 공통 ----------
function json(obj, status = 200, headers = {}) {
  return new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers } });
}
function corsHeaders(req, env) {
  const origin = req.headers.get('Origin') || '';
  const allowed = (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
  if (!allowed.includes(origin)) return null;
  return { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Max-Age': '86400', Vary: 'Origin' };
}
async function same(a, b) { // 시간 차이로 비밀번호를 추측하지 못하게 해시끼리 비교
  const enc = new TextEncoder();
  const [x, y] = await Promise.all([a, b].map(s => crypto.subtle.digest('SHA-256', enc.encode(String(s)))));
  const u = new Uint8Array(x), v = new Uint8Array(y);
  let d = 0; for (let i = 0; i < u.length; i++) d |= u[i] ^ v[i];
  return d === 0 && a.length > 0;
}
const plain = id => String(id || '').replace(/-/g, '');

function notion(env) {
  return async function call(method, path, body) {
    for (let attempt = 0; attempt < 4; attempt++) {
      const res = await fetch(NOTION + path, {
        method, body: body ? JSON.stringify(body) : undefined,
        headers: { Authorization: `Bearer ${env.NOTION_TOKEN}`, 'Notion-Version': VERSION, 'Content-Type': 'application/json' },
      });
      if (res.status === 429 || res.status === 529 || res.status === 503) {
        const wait = Math.min(5, Number(res.headers.get('Retry-After')) || 1 + attempt);
        await new Promise(r => setTimeout(r, wait * 1000)); continue;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const err = new Error(`노션 오류 (${res.status}): ${data.message || res.statusText}`);
        err.status = res.status === 404 ? 404 : 502; throw err;
      }
      return data;
    }
    const err = new Error('노션이 지금 바빠요. 잠시 후 다시 해주세요.'); err.status = 503; throw err;
  };
}

async function dataSource(n, env) {
  if (dsCache && dsCache.dbId === env.DATABASE_ID) return dsCache;
  const db = await n('GET', `/databases/${env.DATABASE_ID}`);
  const id = db.data_sources && db.data_sources[0] && db.data_sources[0].id;
  if (!id) throw new Error('데이터베이스를 찾지 못했어요. 노션에서 데이터베이스에 연결을 추가했는지 확인해 주세요.');
  dsCache = { dbId: env.DATABASE_ID, id };
  return dsCache;
}

async function schema(n, ds) {
  const d = await n('GET', `/data_sources/${ds.id}`);
  const props = {};
  for (const [name, p] of Object.entries(d.properties || {})) {
    props[name] = { id: p.id, type: p.type };
    const opts = (p[p.type] && p[p.type].options) || null;
    if (opts) props[name].options = opts.map(o => o.name);
  }
  return props;
}

// 페이지가 이 데이터베이스 소속인지 확인 (다른 노션 페이지는 건드리지 않기)
async function ownPage(n, ds, pageId) {
  if (!/^[0-9a-f-]{32,36}$/i.test(String(pageId || ''))) { const e = new Error('잘못된 페이지 ID예요.'); e.status = 400; throw e; }
  const page = await n('GET', `/pages/${pageId}`);
  const parent = page.parent || {};
  const pid = parent.data_source_id || parent.database_id;
  if (plain(pid) !== plain(ds.id) && plain(pid) !== plain(ds.dbId)) {
    const e = new Error('이 데이터베이스의 페이지가 아니에요.'); e.status = 403; throw e;
  }
  return page;
}

function slimPage(p) {
  return { id: p.id, url: p.url, edited: p.last_edited_time, created: p.created_time, props: p.properties };
}

// ---------- 기능 ----------
// 바뀐 페이지 목록 (본문 제외). since: 'YYYY-MM-DD'
async function pull(n, ds, { since, cursor }) {
  const sc = await schema(n, ds);
  const qs = Object.values(sc).map(p => 'filter_properties=' + encodeURIComponent(p.id)).join('&');
  const q = { page_size: 100, sorts: [{ timestamp: 'last_edited_time', direction: 'ascending' }] };
  if (since && /^\d{4}-\d{2}-\d{2}$/.test(since)) q.filter = { timestamp: 'last_edited_time', last_edited_time: { on_or_after: since } };
  if (cursor) q.start_cursor = cursor;
  const r = await n('POST', `/data_sources/${ds.id}/query?${qs}`, q);
  return { schema: sc, pages: r.results.filter(p => p.object === 'page').map(slimPage), next: r.has_more ? r.next_cursor : null };
}

// 페이지 본문을 [{t: 종류, x: 글자, d: 들여쓰기, c: 체크}]로 펼쳐서 돌려줌
async function blocks(n, id, depth = 0, out = [], budget = { left: 40 }) {
  let cursor;
  do {
    if (budget.left-- <= 0) throw new Error('페이지가 너무 길어서 한 번에 못 읽었어요.');
    const r = await n('GET', `/blocks/${id}/children?page_size=100${cursor ? '&start_cursor=' + cursor : ''}`);
    for (const b of r.results) {
      const v = b[b.type] || {};
      const text = (v.rich_text || []).map(t => t.plain_text || '').join('');
      out.push({ t: b.type, x: text, d: depth, ...(b.type === 'to_do' ? { c: !!v.checked } : {}),
        ...(b.type === 'bookmark' || b.type === 'embed' || b.type === 'video' ? { x: v.url || (v.external && v.external.url) || text } : {}) });
      if (b.has_children && b.type !== 'child_page' && b.type !== 'child_database') await blocks(n, b.id, depth + 1, out, budget);
    }
    cursor = r.has_more ? r.next_cursor : null;
  } while (cursor);
  return out;
}

async function update(n, ds, { pageId, properties }) {
  await ownPage(n, ds, pageId);
  const p = await n('PATCH', `/pages/${pageId}`, { properties: properties || {} });
  return { page: slimPage(p) };
}

async function create(n, ds, { properties, children }) {
  const kids = (children || []).slice(0, 100);
  const p = await n('POST', '/pages', { parent: { type: 'data_source_id', data_source_id: ds.id }, properties: properties || {}, children: kids });
  return { page: slimPage(p) };
}

// 앱에만 있던 칸(라운드, 부)을 데이터베이스에 추가 (이미 있으면 그대로)
async function setup(n, ds, { add }) {
  const sc = await schema(n, ds);
  const props = {};
  for (const [name, type] of Object.entries(add || {})) {
    if (sc[name] || !['number', 'rich_text'].includes(type)) continue;
    props[name] = type === 'number' ? { type: 'number', number: { format: 'number' } } : { type: 'rich_text', rich_text: {} };
  }
  if (Object.keys(props).length) await n('PATCH', `/data_sources/${ds.id}`, { properties: props });
  return { schema: await schema(n, ds), added: Object.keys(props) };
}
