/* index.html = page.html with eigen-data.js inlined (one self-contained file to publish). */
const fs = require('fs');
const d = __dirname, r = (f) => fs.readFileSync(d + '/' + f, 'utf8');
fs.writeFileSync(d + '/index.html', r('page.html').replace('/*DATA*/', () => r('eigen-data.js')));
console.log('wrote index.html');
