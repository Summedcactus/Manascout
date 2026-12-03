const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const path = require('node:path');

module.exports = asset => {
  const bytes = readFileSync(path.resolve(__dirname, '../..', asset));
  return '/' + asset + '?v=' + createHash('sha256').update(bytes).digest('hex').slice(0, 16);
};
