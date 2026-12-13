// Terminal report in English or Spanish.

const T = {
  en: {
    title: 'AI crawler check',
    path: 'Path checked',
    robots: 'robots.txt',
    local: 'local file',
    groups: (n) => `${n} group${n === 1 ? '' : 's'}`,
    sitemaps: (n) => `${n} sitemap${n === 1 ? '' : 's'}`,
    stateUnavailable: (s) => `${s}: no robots.txt, so every crawler may crawl everything`,
    stateUnreachable: (s) => `${s}: robots.txt can't be read, so polite crawlers treat the whole site as blocked`,
    redirected: (to) => `redirected to ${to}`,
    stateError: () => 'Could not read robots.txt from here, so no crawler was checked',
    unknown: '?',
    notChecked: 'not checked',
    crawler: 'Crawler',
    vendor: 'Vendor',
    type: 'Type',
    why: 'Deciding rule',
    allowed: 'allowed',
    blocked: 'BLOCKED',
    cat: { training: 'Training', search: 'AI search', user: 'User fetch' },
    catLong: {
      training: 'Training crawlers',
      search: 'AI search crawlers',
      user: 'User-triggered fetchers',
    },
    ownGroup: 'own group',
    starGroup: '* group',
    noRule: 'no matching rule',
    noGroup: 'no group for it, no * group',
    noRobots: 'no robots.txt',
    unreachable: 'robots.txt unreachable',
    line: 'line',
    summary: 'Summary',
    blockedOf: (b, t, where) => `${b} of ${t} blocked at ${where}`,
    mayIgnore: 'Vendors say these may not follow robots.txt',
    warnings: {
      rules_before_user_agent: (w) => `${w.count} Allow/Disallow line(s) before any User-agent line are ignored`,
      robots_is_html: () => 'robots.txt returns an HTML page, not a robots file (often a soft 404)',
      robots_content_type: (w) => `robots.txt is served as "${w.value}" (text/plain expected)`,
      robots_too_big: () => 'robots.txt is over 500 KiB; crawlers stop reading there',
      robots_no_groups: () => 'robots.txt has no User-agent groups, so nothing is blocked',
      robots_redirect_host: (w) => `robots.txt redirects to another host (${w.value})`,
    },
    signals: 'Content signals',
    llms: 'llms.txt',
    llmsFull: 'llms-full.txt',
    notFound: 'not found',
    found: 'found',
    llmsMissing: 'No llms.txt. It is optional: a proposal that some AI tools read, not a standard every crawler uses.',
    llmsChecks: {
      html: () => 'Returns an HTML page instead of a text file (often a soft 404)',
      content_type: (c) => `Served as "${c.value}" (text/plain or text/markdown expected)`,
      too_big: () => 'Over 1 MiB; only the first part was checked',
      empty: () => 'The file is empty',
      h1: (c) => (c.level === 'pass' ? `Starts with an H1: "${c.title}"` : 'Must start with an H1 (# Site name), the only required part'),
      h1_count: (c) => `${c.count} H1 headings; the format expects one`,
      summary: (c) => (c.level === 'pass' ? 'Has a summary blockquote (> ...)' : 'No summary blockquote after the H1 (optional, but useful)'),
      base_url: (c) => `"Base URL:" value is not a valid URL: ${c.value}`,
      sections: (c) => (c.count ? `${c.count} H2 section(s)` : 'No H2 sections with link lists'),
      empty_sections: (c) => `${c.count} H2 section(s) without links`,
      links: (c) => `${c.count} link(s) in the format - [name](url)`,
      bad_items: (c) => `${c.count} list item(s) not in the format - [name](url): notes`,
      bad_urls: (c) => `${c.count} link(s) with an invalid URL`,
    },
    note: 'robots.txt is a request, not a lock: it tells crawlers what you prefer, and only well-behaved crawlers follow it. Allowing a crawler does not mean any AI product will cite you.',
    fetchError: (e) => `request failed (${e})`,
  },
  es: {
    title: 'Revisión de rastreadores de IA',
    path: 'Ruta revisada',
    robots: 'robots.txt',
    local: 'archivo local',
    groups: (n) => `${n} grupo${n === 1 ? '' : 's'}`,
    sitemaps: (n) => `${n} sitemap${n === 1 ? '' : 's'}`,
    stateUnavailable: (s) => `${s}: no hay robots.txt, así que todos los rastreadores pueden entrar a todo`,
    stateUnreachable: (s) => `${s}: no se puede leer el robots.txt, así que los rastreadores que lo respetan tratan todo el sitio como bloqueado`,
    redirected: (to) => `redirige a ${to}`,
    stateError: () => 'No se pudo leer el robots.txt desde aquí, así que no se revisó ningún rastreador',
    unknown: '?',
    notChecked: 'sin revisar',
    crawler: 'Rastreador',
    vendor: 'Empresa',
    type: 'Tipo',
    why: 'Regla que decide',
    allowed: 'permitido',
    blocked: 'BLOQUEADO',
    cat: { training: 'Entrenamiento', search: 'Búsqueda IA', user: 'Usuario' },
    catLong: {
      training: 'Rastreadores de entrenamiento',
      search: 'Rastreadores de búsqueda con IA',
      user: 'Visitas pedidas por usuarios',
    },
    ownGroup: 'grupo propio',
    starGroup: 'grupo *',
    noRule: 'ninguna regla aplica',
    noGroup: 'sin grupo propio ni grupo *',
    noRobots: 'sin robots.txt',
    unreachable: 'robots.txt inaccesible',
    line: 'línea',
    summary: 'Resumen',
    blockedOf: (b, t, where) => `${b} de ${t} bloqueados en ${where}`,
    mayIgnore: 'Según sus empresas, estos pueden no seguir el robots.txt',
    warnings: {
      rules_before_user_agent: (w) => `${w.count} línea(s) Allow/Disallow antes de cualquier User-agent se ignoran`,
      robots_is_html: () => 'El robots.txt devuelve una página HTML, no un archivo robots (suele ser un soft 404)',
      robots_content_type: (w) => `El robots.txt se sirve como "${w.value}" (se espera text/plain)`,
      robots_too_big: () => 'El robots.txt pasa de 500 KiB; los rastreadores dejan de leer ahí',
      robots_no_groups: () => 'El robots.txt no tiene grupos User-agent, así que no bloquea nada',
      robots_redirect_host: (w) => `El robots.txt redirige a otro host (${w.value})`,
    },
    signals: 'Señales de contenido (Content-Signal)',
    llms: 'llms.txt',
    llmsFull: 'llms-full.txt',
    notFound: 'no existe',
    found: 'existe',
    llmsMissing: 'No hay llms.txt. Es opcional: una propuesta que leen algunas herramientas de IA, no un estándar que usen todos los rastreadores.',
    llmsChecks: {
      html: () => 'Devuelve una página HTML en vez de un archivo de texto (suele ser un soft 404)',
      content_type: (c) => `Se sirve como "${c.value}" (se espera text/plain o text/markdown)`,
      too_big: () => 'Pasa de 1 MiB; solo se revisó la primera parte',
      empty: () => 'El archivo está vacío',
      h1: (c) => (c.level === 'pass' ? `Empieza con un H1: "${c.title}"` : 'Debe empezar con un H1 (# Nombre del sitio), la única parte obligatoria'),
      h1_count: (c) => `${c.count} encabezados H1; el formato espera uno`,
      summary: (c) => (c.level === 'pass' ? 'Tiene un resumen en blockquote (> ...)' : 'No hay resumen en blockquote después del H1 (opcional, pero útil)'),
      base_url: (c) => `El valor de "Base URL:" no es una URL válida: ${c.value}`,
      sections: (c) => (c.count ? `${c.count} sección(es) H2` : 'No hay secciones H2 con listas de enlaces'),
      empty_sections: (c) => `${c.count} sección(es) H2 sin enlaces`,
      links: (c) => `${c.count} enlace(s) con el formato - [nombre](url)`,
      bad_items: (c) => `${c.count} elemento(s) de lista sin el formato - [nombre](url): notas`,
      bad_urls: (c) => `${c.count} enlace(s) con una URL no válida`,
    },
    note: 'El robots.txt es una petición, no un candado: dice lo que prefieres y solo lo siguen los rastreadores que se portan bien. Permitir un rastreador no garantiza que ninguna IA te cite.',
    fetchError: (e) => `la petición falló (${e})`,
  },
};

function colorizer(enabled) {
  const wrap = (code) => (s) => (enabled ? `\x1b[${code}m${s}\x1b[0m` : String(s));
  return { red: wrap('31'), green: wrap('32'), yellow: wrap('33'), dim: wrap('2'), bold: wrap('1'), cyan: wrap('36') };
}

function pad(s, n) {
  const str = String(s);
  return str.length >= n ? str + ' ' : str + ' '.repeat(n - str.length);
}

function statusLabel(res, t) {
  if (res.local) return t.local;
  if (res.status == null) return t.fetchError(res.error || 'error');
  return String(res.status);
}

function why(decision, t) {
  if (decision.matchedBy === 'no_robots') return t.noRobots;
  if (decision.matchedBy === 'unreachable') return t.unreachable;
  if (decision.matchedBy === 'error') return t.notChecked;
  if (decision.matchedBy === 'none') return t.noGroup;
  const group = decision.matchedBy === 'self' ? t.ownGroup : decision.matchedBy === 'star' ? t.starGroup : '';
  if (!decision.rule) return group ? `${t.noRule} (${group})` : t.noRule;
  const r = decision.rule;
  const type = r.type === 'allow' ? 'Allow' : 'Disallow';
  return `${type}: ${r.pattern} (${t.line} ${r.line}, ${group})`;
}

export function renderText(result, { lang = 'en', color = false } = {}) {
  const t = T[lang] || T.en;
  const c = colorizer(color);
  const out = [];
  const showPath = result.path !== '/';

  out.push(c.bold(`${t.title} · ${result.origin}`));
  if (showPath) out.push(`${t.path}: ${result.path}`);
  out.push('');

  // robots.txt
  const r = result.robots;
  let robotsLine = `${c.bold(t.robots)}  ${r.url}  ${statusLabel(r, t)}`;
  if (r.state === 'ok') robotsLine += `  (${t.groups(r.groups)}, ${t.sitemaps(r.sitemaps.length)})`;
  out.push(robotsLine);
  if (r.redirects.length) out.push(`  ${c.dim(t.redirected(r.finalUrl))}`);
  if (r.state === 'unavailable') out.push(`  ${c.yellow(t.stateUnavailable(statusLabel(r, t)))}`);
  if (r.state === 'unreachable') out.push(`  ${c.red(t.stateUnreachable(statusLabel(r, t)))}`);
  if (r.state === 'error') out.push(`  ${c.yellow(t.stateError(statusLabel(r, t)))}`);
  for (const w of r.warnings) {
    const fn = t.warnings[w.code];
    if (fn) out.push(`  ${c.yellow('!')} ${fn(w)}`);
  }
  out.push('');

  // Table
  const header = [pad(t.crawler, 22), pad(t.vendor, 14), pad(t.type, 15), pad('/', 11)];
  if (showPath) header.push(pad(truncate(result.path, 18), 19));
  header.push(t.why);
  out.push(c.dim(header.join('')));
  for (const cr of result.crawlers) {
    const cell = (d, w) => (d.allowed === null ? c.yellow(pad(t.unknown, w)) : d.allowed ? c.green(pad(t.allowed, w)) : c.red(pad(t.blocked, w)));
    const row = [pad(cr.token, 22), pad(cr.vendor, 14), pad(t.cat[cr.category], 15), cell(cr.root, 11)];
    if (showPath) row.push(cell(cr.path, 19));
    row.push(c.dim(why(showPath ? cr.path : cr.root, t)));
    out.push(row.join(''));
  }
  out.push('');

  // Summary
  out.push(c.bold(t.summary));
  for (const [cat, s] of Object.entries(result.summary)) {
    if (r.state === 'error') { out.push(`  ${pad(t.catLong[cat] + ':', 34)}${t.notChecked}`); continue; }
    let line = `  ${pad(t.catLong[cat] + ':', 34)}${t.blockedOf(s.blockedAtRoot, s.total, '/')}`;
    if (showPath) line += ` · ${t.blockedOf(s.blockedAtPath, s.total, result.path)}`;
    out.push(line);
  }
  const ignorers = result.crawlers.filter((x) => x.robots === 'no' || x.robots === 'partial').map((x) => x.token);
  if (ignorers.length) out.push(`  ${c.dim(`${t.mayIgnore}: ${ignorers.join(', ')}`)}`);
  if (r.contentSignals.length) {
    out.push(`  ${t.signals}:`);
    for (const s of r.contentSignals) {
      const who = s.agents.length ? s.agents.join(', ') : '*';
      out.push(`    ${s.value}  ${c.dim(`(User-agent: ${who}, ${t.line} ${s.line})`)}`);
    }
  }
  out.push('');

  // llms.txt
  if (result.llms) {
    const l = result.llms;
    const state = l.found ? c.green(t.found) : l.status == null ? c.yellow(t.fetchError(l.error)) : c.yellow(`${l.status} ${t.notFound}`);
    out.push(`${c.bold(t.llms)}  ${l.url}  ${state}`);
    if (l.redirects.length) out.push(`  ${c.dim(t.redirected(l.finalUrl))}`);
    if (!l.found && !l.checks.length && l.status != null) out.push(`  ${c.dim(t.llmsMissing)}`);
    for (const ch of l.checks) {
      const fn = t.llmsChecks[ch.id];
      if (!fn) continue;
      const mark = ch.level === 'pass' ? c.green('✓') : ch.level === 'fail' ? c.red('✗') : ch.level === 'warn' ? c.yellow('!') : c.dim('·');
      out.push(`  ${mark} ${fn(ch)}`);
    }
    if (result.llmsFull) {
      const f = result.llmsFull;
      out.push(`${c.bold(t.llmsFull)}  ${f.found ? c.green(t.found) : c.dim(f.status == null ? t.fetchError(f.error) : `${f.status} ${t.notFound}`)}`);
    }
    out.push('');
  }

  out.push(c.dim(t.note));
  return out.join('\n');
}

function truncate(s, n) {
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
}
