const fs = require('node:fs');
const {sync,read,hash,validate} = require('./sync-photos');
const demoHashes = new Set(require('./demo-hashes.json'));

async function check(release) {
    await sync();
    const [data,manifest] = read('photo-manifest.js').trim().split(';\nconst photoManifest = ')
        .map(s=>JSON.parse(s.replace(/^const portfolioData = /,'').replace(/;$/,'')));
    const files = ['index.html','style.css','main.js','photo-manifest.js',
        'fonts/ebgaramond-OFL.txt','fonts/notoserifsc-OFL.txt'];
    for (const [,font] of read('index.html').matchAll(/url\('(fonts\/[\w.-]+\.woff2)'\)/g)) files.push(font);
    if (data.avatar) files.push(data.avatar.file.split('?')[0]);
    if (release) {
        validate(data.demo===false,'Set demo to false only after replacing all samples.');
        validate(data.name.trim().toLowerCase() !== 'your portfolio' && !/Your Name Here|hello@example\.com|between[- ]days|urban[- ]echoes|日常之间|城市余光|用照片记录光线穿过日常|I photograph the way light|静静等待午后|Afternoon light settles|从一段楼梯|Geometry at dusk/i.test(JSON.stringify(data)), 'Replace demo identity, bio, projects and contacts.');
        if (data.avatar) validate(!demoHashes.has(data.avatar.file.split('=')[1]),'Replace demo avatar');
    }
    for (const photo of Object.values(manifest).flat()) {
        if (release) validate(!demoHashes.has(photo.version),'Replace demo photo: '+photo.file);
        files.push('photos-optimized/'+photo.optimized,...photo.variants.map(v=>'photos-optimized/'+v.file));
    }
    for (const f of files) {
        validate(fs.lstatSync(f).isFile() && fs.statSync(f).size>0,'Missing asset: '+f);
        if (release && f.endsWith('.webp')) validate(!demoHashes.has(hash(fs.readFileSync(f))),'Demo asset: '+f);
    }
    console.log(release?'Release checks passed':'Preview checks passed');
    return files;
}

if (require.main===module) check(process.argv.includes('--release')).catch(e=>{console.error(e.message);process.exitCode=1});
module.exports = check;
