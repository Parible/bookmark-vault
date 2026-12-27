import { writeFile } from 'node:fs/promises';
import { fetchVercelProjects } from '../src/lib/vercel.js';
if (!process.argv.includes('--authorize')) throw new Error('Explicit authorization required: run with --authorize after setting a scoped Vercel token securely.');
try {
  const bookmarks = await fetchVercelProjects({ token: process.env.VERCEL_TOKEN, teamId: process.env.VERCEL_TEAM_ID });
  await writeFile('vercel-projects.json', JSON.stringify({ version: 1, bookmarks }, null, 2), { flag: 'wx', mode: 0o600 });
  console.log(`Exported ${bookmarks.length} projects with production links to vercel-projects.json. Review and import in the app.`);
} catch (e) { console.error(e.message); process.exitCode = 1; }
