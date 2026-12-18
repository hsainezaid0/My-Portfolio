// Home page profile: a halo of small drifting "stars" around the photo, in place of
// the two coloured rings. Each star turns around the photo at its own distance and
// speed and twinkles softly. The halo scales with the photo, uses darker colours in
// light mode, pauses when the photo is off screen or the tab is hidden, and stays
// still when the visitor prefers reduced motion.
(() => {
    const orbit = document.querySelector('.photo-orbit');
    const photo = orbit && orbit.querySelector('.personal-photo');
    if (!orbit || !photo) return;

    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const DARK = ['#3ff0b0', '#4fdcf5', '#8b7bff', '#ffffff'];
    const LIGHT = ['#0a7062', '#0b7f8c', '#6941c6', '#344054'];
    const canvas = document.createElement('canvas');
    canvas.className = 'photo-halo';
    canvas.setAttribute('aria-hidden', 'true');
    orbit.prepend(canvas);
    const ctx = canvas.getContext('2d');

    let stars = [];
    let size = 0;
    let ratio = 1;
    let visible = true;
    let frame = 0;

    // The halo reaches 40px beyond the photo (less on small photos).
    function setup() {
        const photoSize = photo.offsetWidth;
        const reach = Math.round(Math.max(22, photoSize * 0.16));
        size = photoSize + reach * 2;
        ratio = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.round(size * ratio);
        canvas.height = Math.round(size * ratio);
        canvas.style.width = `${size}px`;
        canvas.style.height = `${size}px`;
        canvas.style.left = `${photo.offsetLeft + photoSize / 2 - size / 2}px`;
        canvas.style.top = `${photo.offsetTop + photoSize / 2 - size / 2}px`;

        const inner = photoSize / 2 + 6;
        const count = Math.round(photoSize * 0.3);
        stars = Array.from({ length: count }, () => ({
            angle: Math.random() * Math.PI * 2,
            radius: inner + Math.random() * (reach - 6),
            speed: (0.002 + Math.random() * 0.006) * (Math.random() < 0.5 ? 1 : -1),
            dot: 0.6 + Math.random() * 1.5,
            colour: Math.floor(Math.random() * 4),
            twinkle: Math.random() * Math.PI * 2
        }));
    }

    function draw() {
        const palette = document.documentElement.dataset.theme === 'light' ? LIGHT : DARK;
        const centre = size / 2;
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        ctx.clearRect(0, 0, size, size);
        for (const star of stars) {
            if (!still) {
                star.angle += star.speed;
                star.twinkle += 0.03;
            }
            ctx.globalAlpha = 0.35 + Math.abs(Math.sin(star.twinkle)) * 0.65;
            ctx.fillStyle = palette[star.colour];
            ctx.beginPath();
            ctx.arc(centre + Math.cos(star.angle) * star.radius, centre + Math.sin(star.angle) * star.radius, star.dot, 0, Math.PI * 2);
            ctx.fill();
        }
        ctx.globalAlpha = 1;
    }

    function loop() {
        draw();
        frame = visible && !document.hidden && !still ? requestAnimationFrame(loop) : 0;
    }

    function restart() {
        if (!frame && !still && visible && !document.hidden) frame = requestAnimationFrame(loop);
    }

    function start() {
        setup();
        draw();
        restart();
    }

    new IntersectionObserver(entries => {
        visible = entries[0].isIntersecting;
        restart();
    }).observe(orbit);
    document.addEventListener('visibilitychange', restart);
    window.addEventListener('resize', () => {
        setup();
        draw();
    });
    // Redraw at once when the theme changes (matters when the halo is still).
    new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    if (photo.complete) start();
    else photo.addEventListener('load', start, { once: true });
})();
