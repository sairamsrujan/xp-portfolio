// Talks to the GitHub API from the browser. The token never goes anywhere else.
const KEY = 'portfolio:token';
const API = 'https://api.github.com';
export const LABEL = { mac: 'Mac site', xp: 'XP site' };

export const token = () => sessionStorage.getItem(KEY) || localStorage.getItem(KEY) || '';
export function forget() { sessionStorage.removeItem(KEY); localStorage.removeItem(KEY); }

async function call(path, { method = 'GET', body, auth = token() } = {}) {
  let res;
  try {
    res = await fetch(`${API}${path}`, {
      method,
      cache: 'no-store',
      headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(auth ? { Authorization: `Bearer ${auth}` } : {}) },
      body: body && JSON.stringify(body),
    });
  } catch { throw new Error('No connection to GitHub. Check your internet and try again.'); }
  if (res.ok) return res.json();
  const why = {
    401: 'GitHub did not accept the token. It may have expired. Disconnect in Publishing, then connect with a new one.',
    403: 'The token is not allowed to do this. Set its Contents permission to Read and write.',
    404: 'Repository not found, or the token has no access to it.',
    409: 'The site changed while publishing. Please try again.',
    422: 'The site changed while publishing. Please try again.',
  }[res.status];
  if (res.status === 403 && res.headers.get('x-ratelimit-remaining') === '0') throw new Error('GitHub is limiting requests. Try again in an hour.');
  throw Object.assign(new Error(why || `GitHub returned an error (${res.status}).`), { status: res.status });
}

/** Check the token against every repository before storing it. */
export async function connect(value, keep, repoNames) {
  for (const repo of repoNames) {
    let info;
    try { info = await call(`/repos/${repo}`, { auth: value }); } catch (err) { throw err.status === 404 ? new Error(`The token has no access to ${repo}.`) : err; }
    if (!info.permissions?.push) throw new Error(`The token cannot change ${repo}. Set Contents to Read and write.`);
  }
  forget();
  (keep ? localStorage : sessionStorage).setItem(KEY, value);
}

export const repos = (user) => call(`/users/${encodeURIComponent(user)}/repos?per_page=100&sort=updated`);

const fromBase64 = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, '')), (c) => c.charCodeAt(0)));

async function toBase64(blob) {
  const url = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob); });
  return url.split(',')[1];
}

/**
 * Save the content and any uploads as a single commit.
 * Files in assets/ that nothing refers to any more are removed.
 */
export async function publish(repo, data, uploads, { seen, confirmOverwrite }) {
  const base = `/repos/${repo}/git`;
  const head = (await call(`${base}/ref/heads/main`)).object.sha;
  const root = (await call(`${base}/commits/${head}`)).tree.sha;
  const { tree } = await call(`${base}/trees/${root}?recursive=1`);
  const there = new Map(tree.filter((t) => t.type === 'blob').map((t) => [t.path, t.sha]));

  if (there.has('content.json')) {
    const live = JSON.parse(fromBase64((await call(`${base}/blobs/${there.get('content.json')}`)).content));
    if ((live.updated || '') > (seen || '') && !confirmOverwrite()) throw new Error('Not published. Refresh this page to load the newer version.');
  }

  const used = [data.profile.photo, data.profile.resume, ...data.music.map((m) => m.file)].filter((p) => /^assets\/[\w./-]+$/.test(p || '') && !p.includes('..'));
  const entries = [{ path: 'content.json', mode: '100644', type: 'blob', content: `${JSON.stringify(data, null, 2)}\n` }];
  for (const path of used) {
    let body = uploads[path];
    if (!body && !there.has(path)) {
      // This site misses a file the other one has, so copy it across.
      const res = await fetch(`../${path}`);
      if (!res.ok) throw new Error(`${path} is missing. Upload it again.`);
      body = await toBase64(await res.blob());
    }
    if (body) entries.push({ path, mode: '100644', type: 'blob', sha: (await call(`${base}/blobs`, { method: 'POST', body: { content: body, encoding: 'base64' } })).sha });
  }
  for (const path of there.keys()) if (/^assets\/(photo\.|resume\.|music\/)/.test(path) && !used.includes(path)) entries.push({ path, mode: '100644', type: 'blob', sha: null });

  const next = await call(`${base}/trees`, { method: 'POST', body: { base_tree: root, tree: entries } });
  const commit = await call(`${base}/commits`, { method: 'POST', body: { message: 'Update portfolio content', tree: next.sha, parents: [head] } });
  await call(`${base}/refs/heads/main`, { method: 'PATCH', body: { sha: commit.sha } });
}
