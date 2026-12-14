const fs = require('node:fs');
const path = require('node:path');
const check = require('./check-site');

check(true).then(files=>{
    fs.mkdirSync('dist',{recursive:true});
    const out = fs.mkdtempSync('dist/site-');
    for (const file of files) {
        const target = path.join(out,file);
        fs.mkdirSync(path.dirname(target),{recursive:true});
        fs.copyFileSync(file,target);
    }
    console.log(path.resolve(out));
}).catch(e=>{console.error(e.message);process.exitCode=1});
