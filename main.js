const { language, author, name: siteName } = portfolioData;
const cn = language !== 'en';
const en = language !== 'zh';
function localized(item, field) {
    const a = item[field + 'Cn'], b = item[field + 'En'];
    return [cn && a, en && b].filter(Boolean).join('\n') || a || b || '';
}
function renderIdentity() {
    document.title = siteName;
    document.documentElement.lang = cn ? 'zh-CN' : 'en';
    document.querySelector('.logo strong').textContent = siteName;
    document.querySelector('footer').textContent = '© ' + author;
    if (!en) {
        navItems.forEach((item, i) => item.firstElementChild.textContent = ['首页','项目','关于'][i]);
        document.querySelector('.logo').setAttribute('aria-label','首页');
        lightbox.setAttribute('aria-label','作品预览');
        lightboxClose.setAttribute('aria-label','关闭');
    }
    const about = document.querySelector('.about-container');
    for (const [tag, value] of [['h3',author],['p',localized(portfolioData,'bio')],['p',portfolioData.contacts.join('\n')]]) {
        if (!value) continue;
        const el = document.createElement(tag);
        el.textContent = value;
        about.appendChild(el);
    }
}
const { homePhotoFiles } = portfolioData;
const projects = portfolioData.projects.map(project => ({
    ...project,
    photos: photoManifest[project.id] || []
}));
const sections = document.querySelectorAll('.content-section');
const navItems = document.querySelectorAll('.nav-item');
const lightbox = document.getElementById('lightbox');
const lightboxImg = document.getElementById('lightbox-img');
const lightboxCaption = document.getElementById('lightbox-caption');
const lightboxClose = document.querySelector('.lightbox-close');
const homeGallery = document.getElementById('home-gallery');
const projectSidebar = document.getElementById('project-sidebar');
const projectContent = document.getElementById('project-content');
const avatarWrapper = document.getElementById('avatar-wrapper');
let lastFocusedElement = null;

function findProject(projectId) {
    return projects.find(project => project.id === projectId);
}

function findPhotoByFile(file) {
    for (const project of projects) {
        const photo = project.photos.find(item => item.file === file);
        if (photo) {
            return { project, photo };
        }
    }

    return {};
}

function photoMeta(photo) {
    return portfolioData.photoMeta?.[photo.file] || {};
}

function photoAlt(photo, fallback) {
    const meta = photoMeta(photo);
    return localized(meta, 'title') || fallback;
}

function photoCaption(photo) {
    const meta = photoMeta(photo);

    if (!meta.titleCn && !meta.titleEn) {
        return [];
    }

    const cnParts = [
        meta.titleCn ? `《${meta.titleCn}》` : '',
        meta.cityCn,
        meta.year
    ].filter(Boolean);
    const enParts = [
        meta.cityEn,
        meta.year
    ].filter(Boolean);
    const copyright = portfolioData.demo ? '' : '© ' + author;

    return [
        cn && meta.titleCn ? `${cnParts.join('，')}。` : '',
        en && meta.titleEn ? {
            title: meta.titleEn,
            suffix: enParts.length ? `, ${enParts.join(', ')}.` : '.'
        } : '',
        copyright || ''
    ].filter(Boolean);
}

function createPhotoImage(photo, alt, options = {}) {
    const picture = document.createElement('picture');

    const img = document.createElement('img');
    const url = file => `photos-optimized/${file}?v=${photo.version}`;
    const full = url(photo.optimized);
    const mobile = photo.variants.find(v => v.width === 720);
    if (mobile) {
        const source = document.createElement('source');
        source.media = '(max-width: 480px)';
        source.srcset = url(mobile.file);
        picture.appendChild(source);
    }
    img.sizes = options.home
        ? '(max-width: 480px) 100vw, (max-width: 768px) 50vw, min(33.33vw, 467px)'
        : '(max-width: 768px) calc(100vw - 2rem), min(calc(50vw - 154px), 550px)';
    img.srcset = [...photo.variants.map(v => `${url(v.file)} ${v.width}w`),
        `${full} ${photo.width}w`].join(', ');
    img.src = full;
    img.width = photo.width;
    img.height = photo.height;
    img.alt = photoAlt(photo, alt);
    img.decoding = 'async';
    img.dataset.photoFile = photo.file;

    if (options.fetchPriority) {
        img.fetchPriority = options.fetchPriority;
    } else {
        img.loading = 'lazy';
    }

    picture.appendChild(img);
    return picture;
}

function renderAvatar() {
    const avatar = portfolioData.avatar;

    if (!avatarWrapper || !avatar) {
        return;
    }

    const img = document.createElement('img');
    img.src = avatar.file;
    img.className = 'avatar';
    img.width = avatar.width;
    img.height = avatar.height;
    img.loading = 'lazy';
    img.alt = avatar.alt || 'Portrait';

    avatarWrapper.appendChild(img);
}

function renderHomeGallery() {
    homePhotoFiles.forEach((file, index) => {
        const { project, photo } = findPhotoByFile(file);
        if (!project || !photo) {
            console.warn(`Home photo skipped: ${file}`);
            return;
        }

        const img = createPhotoImage(photo, localized(project, 'title'), {
            home: true, fetchPriority: index === 0 || (index < 3 && !window.matchMedia('(max-width: 480px)').matches) ? 'high' : ''
        });
        homeGallery.appendChild(img);
    });
}

function renderProjectImages(project) {
    const images = document.querySelector(`#${project.id} .project-images`);
    if (!images || images.dataset.rendered === 'true') {
        return;
    }

    let row;
    project.photos.forEach((photo, index) => {
        if (index % 2 === 0) {
            row = document.createElement('div');
            row.className = 'project-photo-row';
            images.appendChild(row);
        }
        const picture = createPhotoImage(photo, localized(project, 'title'));
        picture.style.flexGrow = String(photo.width / photo.height);
        picture.querySelector('img').sizes = 'auto, (max-width: 768px) 100vw, 50vw';
        row.appendChild(picture);
    });

    images.dataset.rendered = 'true';
}

function renderProjects() {
    projects.forEach((project, index) => {
        const button = document.createElement('button');
        button.className = 'project-btn';
        button.type = 'button';
        button.dataset.project = project.id;
        button.setAttribute('aria-pressed', 'false');
        button.textContent = localized(project,'title');
        projectSidebar.appendChild(button);

        const item = document.createElement('div');
        item.className = 'project-item';
        item.id = project.id;

        const card = document.createElement('div');
        card.className = 'project-card';

        const year = document.createElement('span');
        year.textContent = project.year;

        const description = document.createElement('p');
        description.textContent = localized(project,'description');

        const images = document.createElement('div');
        images.className = 'project-images';

        card.append(year, description, images);
        item.appendChild(card);
        projectContent.appendChild(item);

        if (index === 0) {
            button.classList.add('active');
            button.setAttribute('aria-pressed', 'true');
            item.classList.add('active');
        }
    });
}

function showSection(sectionId, projectId) {
    sections.forEach(section => {
        section.classList.toggle('active', section.id === sectionId);
    });

    navItems.forEach(item => {
        const isActive = item.dataset.section === sectionId;
        item.classList.toggle('active', isActive);
        item.setAttribute('aria-current', isActive ? 'page' : 'false');
    });

    window.scrollTo(0, 0);

    if (sectionId === 'projects') {
        const activeProjectId = findProject(projectId)?.id || projects[0]?.id;
        if (activeProjectId) {
            showProject(activeProjectId);
        }
    }
}

function showProject(projectId) {
    const project = findProject(projectId);

    document.querySelectorAll('.project-btn').forEach(button => {
        const isActive = button.dataset.project === projectId;
        button.classList.toggle('active', isActive);
        button.setAttribute('aria-pressed', String(isActive));
    });

    document.querySelectorAll('.project-item').forEach(item => {
        item.classList.toggle('active', item.id === projectId);
    });

    if (project) {
        renderProjectImages(project);
        initImages(document.querySelector(`#${project.id}`));
    }
}

function markImageLoaded(img) {
    if (img.complete && img.naturalWidth > 0) {
        img.classList.add('loaded');
        return;
    }

    img.addEventListener('load', () => {
        window.setTimeout(() => img.classList.add('loaded'), 50);
    }, { once: true });

    img.addEventListener('error', () => {
        img.classList.add('loaded', 'load-error');
    }, { once: true });
}

function positionLightboxCaption() {
    if (lightboxCaption.hidden || !lightbox.classList.contains('show')) {
        return;
    }

    const imageRect = lightboxImg.getBoundingClientRect();
    const isMobile = window.matchMedia('(max-width: 768px)').matches;

    if (imageRect.width === 0 || imageRect.height === 0) {
        return;
    }

    if (isMobile) {
        lightboxCaption.style.width = `${imageRect.width}px`;
        lightboxCaption.style.left = `${imageRect.left}px`;
        lightboxCaption.style.top = `${imageRect.bottom + 12}px`;
        return;
    }

    const gap = 24;
    const availableWidth = Math.max(window.innerWidth - imageRect.right - gap - 24, 180);
    lightboxCaption.style.width = `${Math.min(280, availableWidth)}px`;
    lightboxCaption.style.left = `${imageRect.right + gap}px`;
    lightboxCaption.style.top = `${imageRect.bottom - lightboxCaption.offsetHeight - 2}px`;
}

function openLightbox(src, alt, captionLines = [], trigger = null) {
    lastFocusedElement = trigger || document.activeElement;
    lightboxImg.src = src;
    lightboxImg.alt = alt || 'Selected photograph';
    lightboxCaption.replaceChildren(...captionLines.map(line => {
        const item = document.createElement('p');

        if (typeof line === 'string') {
            item.textContent = line;
            return item;
        }

        const title = document.createElement('em');
        title.textContent = line.title;
        item.append(title, document.createTextNode(line.suffix));
        return item;
    }));
    lightboxCaption.hidden = captionLines.length === 0;
    lightbox.classList.add('show');
    lightbox.showModal();
    window.requestAnimationFrame(positionLightboxCaption);
    lightboxClose.focus({ preventScroll: true });
}

function closeLightbox() {
    lightbox.classList.remove('show');
    lightbox.close();
    lightboxImg.removeAttribute('src');
    lightboxCaption.replaceChildren();
    lightboxCaption.hidden = true;
    lightboxCaption.removeAttribute('style');

    if (lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
        lastFocusedElement.focus({ preventScroll: true });
    }

    lastFocusedElement = null;
}

function initNavigation() {
    const applyRoute = () => {
        if (lightbox.classList.contains('show')) closeLightbox();
        const [section, project] = location.hash.slice(1).split('/');
        showSection(['projects', 'about'].includes(section) ? section : 'home', project);
    };
    window.addEventListener('hashchange', applyRoute);
    document.querySelector('.logo').addEventListener('click', () => { location.hash = 'home'; });

    navItems.forEach(item => {
        item.addEventListener('click', () => {
            const section = item.dataset.section;
            location.hash = section === 'projects'
                ? 'projects/' + document.querySelector('.project-item.active').id : section;
        });
    });
    applyRoute();
}

function initProjects() {
    document.querySelectorAll('.project-btn').forEach(button => {
        button.addEventListener('click', () => { location.hash = 'projects/' + button.dataset.project; });
    });
}

function initImages(root = document) {
    root.querySelectorAll('.gallery img, .project-images img').forEach(img => {
        if (img.dataset.lightboxReady === 'true') {
            return;
        }

        img.dataset.lightboxReady = 'true';
        img.tabIndex = 0;
        img.setAttribute('role', 'button');
        markImageLoaded(img);
        img.addEventListener('click', () => {
            const { photo } = findPhotoByFile(img.dataset.photoFile);
            openLightbox(img.src, img.alt, photo ? photoCaption(photo) : [], img);
        });
        img.addEventListener('keydown', event => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                img.click();
            }
        });
    });
}

function initLightbox() {
    lightbox.addEventListener('cancel', event => {
        event.preventDefault();
        closeLightbox();
    });
    lightboxClose.addEventListener('click', closeLightbox);
    lightboxImg.addEventListener('load', positionLightboxCaption);
    window.addEventListener('resize', positionLightboxCaption);

    lightbox.addEventListener('click', event => {
        if (event.target === lightbox || event.target.classList.contains('lightbox-stage')) {
            closeLightbox();
        }
    });

    document.addEventListener('keydown', event => {
        if (event.key === 'Tab' && lightbox.classList.contains('show')) {
            event.preventDefault();
            lightboxClose.focus({ preventScroll: true });
        }
        if (event.key === 'Escape' && lightbox.classList.contains('show')) {
            closeLightbox();
        }
    });
}

document.addEventListener('DOMContentLoaded', () => {
    renderIdentity();
    renderAvatar();
    renderHomeGallery();
    renderProjects();
    initNavigation();
    initProjects();
    initImages();
    initLightbox();
});
