import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const styles = await readFile(resolve(root, 'style.css'), 'utf8');
const client = await readFile(resolve(root, 'app.js'), 'utf8');

await writeFile(
  resolve(root, 'gas', 'Styles.html'),
  `<style>\n${styles}\n</style>\n`
);
await writeFile(
  resolve(root, 'gas', 'Client.html'),
  `<script>\n${client}\n</script>\n`
);

console.log('Generated gas/Styles.html and gas/Client.html.');
