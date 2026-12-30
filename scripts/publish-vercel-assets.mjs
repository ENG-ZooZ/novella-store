import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve('dist');
const publicDir = path.resolve('public');

if (!fs.existsSync(path.join(dist, 'index.html'))) {
  throw new Error('dist/index.html is missing. Build must run first.');
}

fs.mkdirSync(publicDir, { recursive: true });

fs.cpSync(dist, publicDir, {
  recursive: true,
  force: true,
});

if (!fs.existsSync(path.join(publicDir, 'index.html'))) {
  throw new Error('Frontend index.html was not published.');
}

console.log('NOVELLA frontend assets copied to public successfully.');