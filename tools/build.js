#!/usr/bin/env node
// Tạo assets/core.js và apps-script/Code.gs từ src/. Chạy: node tools/build.js
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const core = fs.readFileSync(path.join(root, 'src/core.js'), 'utf8');
const gas = fs.readFileSync(path.join(root, 'src/appscript.js'), 'utf8');

fs.writeFileSync(path.join(root, 'assets/core.js'), core);

const banner = '/* Tệp này được tạo tự động từ src/core.js + src/appscript.js. Dán toàn bộ vào Apps Script. */\n';
const coreForGas = core.replace(/\nif \(typeof module[\s\S]*$/, '\n');
fs.mkdirSync(path.join(root, 'apps-script'), { recursive: true });
fs.writeFileSync(path.join(root, 'apps-script/Code.gs'), banner + gas + '\n\n/* ===== PHẦN LÕI (không cần sửa) ===== */\n' + coreForGas);
console.log('ok: assets/core.js, apps-script/Code.gs');
