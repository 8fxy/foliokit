const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const sharp = require('sharp');
const {parse} = require('csv-parse/sync');
const {stringify} = require('csv-stringify/sync');
const subset = require('subset-font');
process.chdir(path.resolve(__dirname,'..'));
const read = file => fs.readFileSync(file,'utf8');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const site = JSON.parse(read('config.js').trim().replace(/^const site\s*=\s*/, '').replace(/;$/, ''));
const columns = ['file','titleCn','titleEn','cityCn','cityEn','year'];

function validate(ok, message) {
    if (!ok) throw Error(message);
}

async function convert(file, key, max, variants) {
    const bytes = fs.readFileSync('photos/' + file);
    const version = hash(bytes);
    const base = sharp(bytes).rotate();
    const optimized = key + '.webp';
    const info = await base.clone().resize(max,max,{fit:'inside',withoutEnlargement:true})
        .webp({quality:82}).toFile('photos-optimized/' + optimized);
    const sizes = [];
    for (const width of variants.filter(w => w < info.width)) {
        const name = key + '-' + width + '.webp';
        await base.clone().resize({width}).webp({quality:width === 720 ? 72 : 82})
            .toFile('photos-optimized/' + name);
        sizes.push({file:name,width});
    }
    return {file,version,optimized,variants:sizes,width:info.width,height:info.height};
}

async function syncFont(content) {
    const chars = [...new Set(Array.from(content).filter(c=>c.codePointAt(0)>=0x3000))].sort().join('');
    if (!chars) return '';
    const file = 'fonts/NotoSerifSC.' + hash(chars).slice(0,16) + '.woff2';
    if (!fs.existsSync(file)) {
        const cache = '.cache/source.ttf';
        if (!fs.existsSync(cache)) {
            const response = await fetch('https://raw.githubusercontent.com/google/fonts/97b86ff6f36da243cc5de16185f9e82eebec2970/ofl/notoserifsc/NotoSerifSC%5Bwght%5D.ttf');
            validate(response.ok,'Font download failed: ' + response.status);
            fs.mkdirSync('.cache',{recursive:true});
            fs.writeFileSync(cache,Buffer.from(await response.arrayBuffer()));
        }
        const font = await subset(fs.readFileSync(cache),chars,{targetFormat:'woff2'});
        fs.writeFileSync(file,font);
    }
    return file;
}

async function sync() {
    validate(['zh','en','both'].includes(site.language) && site.author.trim() && site.name.trim() && site.projects.length,'Check config.js');
    const rows = fs.existsSync('photos.csv') ? parse(read('photos.csv'),{bom:true,columns:true,skip_empty_lines:true}) : [];
    const csv = new Map(rows.map(row=>[row.file,row]));
    validate(rows.length===csv.size && rows.every(r=>columns.every(k=>k in r)), 'Duplicate file or missing CSV column');
    const manifest = {}, photoMeta = {}, inventory = [];
    for (const p of site.projects) {
        validate(/^[a-z][a-z0-9-]*$/.test(p.id) && !(p.id in manifest) &&
            !['home','projects','about','lightbox'].includes(p.id) && (p.titleEn || p.titleCn),'Invalid project: '+p.id);
        const files = fs.readdirSync('photos/'+p.id).filter(f=>!f.startsWith('.'))
            .sort((a,b)=>a.localeCompare(b,'en',{numeric:true}));
        validate(files.length,'No photos: '+p.id);
        fs.mkdirSync('photos-optimized/'+p.id,{recursive:true});
        manifest[p.id] = [];
        const seen = new Set();
        for (const name of files) {
            const file = p.id+'/'+name;
            const stem = name.split('.')[0];
            validate(/^\d{2,}\.(jpe?g|png)$/i.test(name) && !seen.has(Number(stem)), 'Use unique numbers like 01.jpg: '+file);
            seen.add(Number(stem));
            const photo = await convert(file,p.id+'/'+stem,1800,[480,720,960]);
            manifest[p.id].push(photo);
            const row = csv.get(file) || {file};
            if (!csv.has(file)) rows.push(row);
            photoMeta[file] = Object.fromEntries(columns.slice(1).map(k=>[k,row[k]||'']));
            inventory.push(file);
        }
    }
    const homePhotoFiles = site.home.length ? site.home : inventory.slice(0,12);
    validate(homePhotoFiles.every(f=>inventory.includes(f)),'Unknown home photo');
    let avatar = null;
    if (site.avatar) {
        validate(/^[\w-]+\.(jpe?g|png)$/i.test(site.avatar),'Use photos/avatar.jpg or .png');
        const a = await convert(site.avatar,'avatar',500,[]);
        avatar = {file:'photos-optimized/avatar.webp?v='+a.version,width:a.width,height:a.height,alt:site.author};
    }
    // Whitelist only public fields. Source configuration never ships in the export.
    const {name,author,language,bioCn,bioEn,contacts,demo} = site;
    const projects = site.projects.map(({id,titleCn,titleEn,descriptionCn,descriptionEn,year})=>
        ({id,titleCn,titleEn,descriptionCn,descriptionEn,year}));
    const data = {name,author,language,bioCn,bioEn,contacts,demo,projects,avatar,homePhotoFiles,photoMeta};
    const font = await syncFont(JSON.stringify(data)+read('main.js'));
    let html = read('index.html').replace(/^.*@font-face.*Noto Serif SC.*\n/m,'');
    if (font) html = html.replace('    </style>',"        @font-face { font-family: 'Noto Serif SC'; font-weight: 400 700; font-display: swap; src: url('"+font+"') format('woff2'); }\n    </style>");
    const escape = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
    html = html.replace(/<title>.*?<\/title>/s,()=>'<title>'+escape(name)+'</title>');
    fs.writeFileSync('index.html',html);
    fs.writeFileSync('photos.csv',stringify(rows,{columns,header:true,bom:true}));
    fs.writeFileSync('photo-manifest.js','const portfolioData = '+JSON.stringify(data,null,2)+';\nconst photoManifest = '+JSON.stringify(manifest,null,2)+';\n');
    console.log(inventory.length+' photos synced');
}

if (require.main===module) sync().catch(e=>{console.error(e.message);process.exitCode=1});
module.exports={sync,read,hash,validate};
