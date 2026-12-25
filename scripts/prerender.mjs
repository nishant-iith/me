// Post-build step: turn the single-page React shell into static HTML for every
// route, so crawlers and link unfurlers get real content and per-page metadata
// without running JavaScript. React still mounts over the shell on load.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

const DIST = 'dist';
const BASE = 'https://nishant-sde.pages.dev';
const OG_IMAGE = `${BASE}/og-image.png`;
const EMAIL = 'iith.nishant@gmail.com';

const template = readFileSync(join(DIST, 'index.html'), 'utf8');

const routes = [
  {
    path: '/',
    title: 'Nishant Verma | Backend Software Engineer (Java, Spring Boot)',
    description:
      'Backend software engineer at DP World working in Java and Spring Boot. B.Tech from IIT Hyderabad, previously a summer analyst at Goldman Sachs. Projects, experience and writing.',
    home: true
  },
  { path: '/about', title: 'About | Nishant Verma', description: 'Who Nishant Verma is: backend engineer at DP World, IIT Hyderabad graduate, and what he works on outside the job.' },
  { path: '/skill', title: 'Skills | Nishant Verma', description: 'Java, Spring Boot, PostgreSQL, C++ and the rest of the stack Nishant Verma works in day to day.' },
  { path: '/blog', title: 'Blog | Nishant Verma', description: 'Notes on backend engineering, systems and tooling by Nishant Verma.' },
  { path: '/toolbox', title: 'Toolbox | Nishant Verma', description: 'The editors, agents, databases and hardware Nishant Verma actually uses.' },
  { path: '/timeline', title: 'Timeline | Nishant Verma', description: 'Nishant Verma\u2019s path from IIT Hyderabad to backend engineering at DP World.' },
  { path: '/books', title: 'Books | Nishant Verma', description: 'Books Nishant Verma has read and recommends.' },
  { path: '/snippets', title: 'Snippets | Nishant Verma', description: 'Short code snippets and notes Nishant Verma keeps coming back to.' },
  { path: '/chat', title: 'Chat | Nishant Verma', description: 'Ask the AI version of Nishant Verma about his work, stack and experience.' }
];

const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const shellStyles = {
  wrap:
    'min-height:100vh;background:#18181b;color:#e4e4e7;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;display:flex;align-items:center;justify-content:center;padding:40px 20px;box-sizing:border-box',
  card: 'width:100%;max-width:640px;border:1px dashed #3f3f46;border-radius:10px;padding:28px 26px;background:rgba(0,0,0,.2)',
  hi: 'margin:0 0 10px;font-size:14px;color:#a1a1aa',
  name: 'margin:0 0 10px;font-size:40px;line-height:1.05;letter-spacing:.02em;color:#fafafa',
  role: 'margin:0 0 4px;font-size:16px;color:#e4e4e7',
  meta: 'margin:0 0 16px;font-size:12px;color:#a1a1aa',
  para: 'margin:0 0 18px;font-size:13px;line-height:1.7;color:#a1a1aa',
  link: 'color:#60a5fa;text-decoration:none'
};

const links = `<a href="https://github.com/nishant-iith" style="${shellStyles.link}">GitHub</a> ·
      <a href="https://linkedin.com/in/nishant-iith" style="${shellStyles.link}">LinkedIn</a> ·
      <a href="mailto:${EMAIL}" style="${shellStyles.link}">Email</a> ·
      <a href="/resume.pdf" style="${shellStyles.link}">Resume</a>`;

function bodyFor(route) {
  if (route.home) {
    return `<div style="${shellStyles.wrap}">
    <main style="${shellStyles.card}">
      <p style="${shellStyles.hi}">Hi, I&#39;m</p>
      <h1 style="${shellStyles.name}">NISHANT</h1>
      <p style="${shellStyles.role}">Backend Software Engineer &middot; Java / Spring Boot</p>
      <p style="${shellStyles.meta}">IIT Hyderabad &#39;26 &middot; SDE at DP World</p>
      <p style="${shellStyles.para}">
        I build backend services in Java and Spring Boot. Currently a software development engineer at DP World
        in Hyderabad, after a summer as an SDE analyst at Goldman Sachs. I write about backend engineering,
        systems and the tooling I use, and I contribute to open source in Java.
      </p>
      <p style="${shellStyles.meta}">${links}</p>
    </main>
  </div>`;
  }

  const heading = route.title.split(' | ')[0];
  return `<div style="${shellStyles.wrap}">
    <main style="${shellStyles.card}">
      <p style="${shellStyles.hi}">Nishant Verma</p>
      <h1 style="${shellStyles.name}">${esc(heading).toUpperCase()}</h1>
      <p style="${shellStyles.para}">${esc(route.description)}</p>
      <p style="${shellStyles.meta}">${links}</p>
    </main>
  </div>`;
}

function headFor(route) {
  const url = `${BASE}${route.path === '/' ? '/' : route.path}`;
  return [
    `<title>${esc(route.title)}</title>`,
    `<meta name="description" content="${esc(route.description)}" />`,
    `<link rel="canonical" href="${url}" />`,
    `<meta property="og:title" content="${esc(route.title)}" />`,
    `<meta property="og:description" content="${esc(route.description)}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:image" content="${OG_IMAGE}" />`,
    `<meta name="twitter:title" content="${esc(route.title)}" />`,
    `<meta name="twitter:description" content="${esc(route.description)}" />`,
    `<meta name="twitter:image" content="${OG_IMAGE}" />`
  ].join('\n  ');
}

function pageFor(route) {
  return template
    .replace(/\s*<title>[\s\S]*?<\/title>/, '')
    .replace(/\s*<meta name="description"[^>]*>/, '')
    .replace(/\s*<link rel="canonical"[^>]*>/, '')
    .replace(/\s*<meta property="og:title"[^>]*>/, '')
    .replace(/\s*<meta property="og:description"[^>]*>/, '')
    .replace(/\s*<meta property="og:url"[^>]*>/, '')
    .replace(/\s*<meta property="og:image"[^>]*>/, '')
    .replace(/\s*<meta name="twitter:title"[^>]*>/, '')
    .replace(/\s*<meta name="twitter:description"[^>]*>/, '')
    .replace(/\s*<meta name="twitter:image"[^>]*>/, '')
    .replace('<!--PRERENDER_HEAD-->', headFor(route))
    .replace('<!--PRERENDER_BODY-->', bodyFor(route));
}

for (const route of routes) {
  const html = pageFor(route);
  const out = route.path === '/' ? join(DIST, 'index.html') : join(DIST, route.path.slice(1), 'index.html');
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, html);
  console.log(`prerendered ${route.path} -> ${out}`);
}
