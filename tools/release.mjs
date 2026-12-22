// Phát hành bản cập nhật giao diện:  node tools/release.mjs "Ghi chú cho người dùng"
// Chỉ tạo lại danh sách file, giữ nguyên số bản:  node tools/release.mjs --same "Ghi chú"
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const www = join(root, 'www');
const args = process.argv.slice(2);
const same = args[0] === '--same';
const notes = args.slice(same ? 1 : 0).join(' ').trim();
if (!notes) throw new Error('Hãy ghi vài chữ về bản này.');

const versionFile = join(www, 'version.json');
const version = JSON.parse(readFileSync(versionFile, 'utf8'));
if (!same) version.build += 1;
writeFileSync(versionFile, `${JSON.stringify(version)}\n`);

const swift = readFileSync(join(root, 'ios/App/App/WebUpdate.swift'), 'utf8');
const minNative = Number(swift.match(/static let nativeVersion = (\d+)/)[1]);

const files = readdirSync(www, { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile())
  .map(entry => relative(www, join(entry.parentPath, entry.name)).split(sep).join('/'))
  .sort()
  .map(path => {
    const data = readFileSync(join(www, path));
    return { path, size: data.length, sha256: createHash('sha256').update(data).digest('hex') };
  });
writeFileSync(join(root, 'update.json'), `${JSON.stringify({ build: version.build, minNative, notes, files }, null, 1)}\n`);
console.log(`Bản ${version.build}: ${files.length} file.`);
