// Home page profile: "decrypt" reveal.
// The photo resolves from large pixel blocks into the sharp picture while the name
// and the title unscramble from random characters. It plays once when the page opens
// and again when the photo is hovered or tapped. With "reduce motion" on, nothing
// moves: the normal photo and text are shown as they are.
(() => {
    const photo = document.querySelector('.photo-orbit .personal-photo');
    const texts = [...document.querySelectorAll('.profile .profile-name, .profile .profile-description')];
    if (!photo || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const GLYPHS = '!<>-_\\/[]{}=+*^?#01ABCDEF';
    const PHOTO_MS = 1400;
    const TEXT_MS = 1100;
    let running = false;

    // The canvas sits exactly over the inside of the photo's round frame.
    const canvas = document.createElement('canvas');
    canvas.className = 'photo-decrypt';
    canvas.setAttribute('aria-hidden', 'true');
    const ctx = canvas.getContext('2d');

    function place() {
        const border = parseFloat(getComputedStyle(photo).borderTopWidth) || 0;
        const size = photo.clientWidth;
        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        canvas.style.left = `${photo.offsetLeft + border}px`;
        canvas.style.top = `${photo.offsetTop + border}px`;
        canvas.style.width = `${size}px`;
        canvas.style.height = `${size}px`;
        canvas.width = Math.round(size * ratio);
        canvas.height = Math.round(size * ratio);
    }

    // Draws the photo at 1/block of its size, then scales it back up without smoothing.
    function drawPixelated(block) {
        const w = canvas.width;
        const h = canvas.height;
        const small = Math.max(1, Math.round(w / block));
        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(photo, 0, 0, small, Math.max(1, Math.round(h / block)));
        ctx.drawImage(canvas, 0, 0, small, Math.max(1, Math.round(h / block)), 0, 0, w, h);
    }

    function scramble(element, finalText, progress) {
        element.textContent = [...finalText]
            .map((letter, index) => (letter === ' ' || index / finalText.length < progress
                ? letter
                : GLYPHS[Math.floor(Math.random() * GLYPHS.length)]))
            .join('');
    }

    const ease = t => 1 - Math.pow(1 - t, 3);

    function play() {
        if (running || !photo.complete || !photo.naturalWidth) return;
        running = true;
        const finals = texts.map(element => element.textContent.trim());
        texts.forEach(element => {
            element.style.minHeight = `${element.offsetHeight}px`;
            element.setAttribute('aria-busy', 'true');
        });
        place();
        photo.parentElement.appendChild(canvas);
        const start = performance.now();

        function frame(now) {
            const elapsed = now - start;
            const photoProgress = Math.min(1, elapsed / PHOTO_MS);
            drawPixelated(1 + 30 * (1 - ease(photoProgress)));

            texts.forEach((element, index) => {
                const delay = index * 250;
                const progress = Math.min(1, Math.max(0, (elapsed - delay) / TEXT_MS));
                scramble(element, finals[index], progress);
            });

            if (photoProgress < 1 || elapsed < TEXT_MS + 250 * texts.length) {
                requestAnimationFrame(frame);
                return;
            }
            texts.forEach((element, index) => {
                element.textContent = finals[index];
                element.style.minHeight = '';
                element.removeAttribute('aria-busy');
            });
            canvas.remove();
            running = false;
        }
        requestAnimationFrame(frame);
    }

    if (photo.complete) play();
    else photo.addEventListener('load', play, { once: true });
    photo.addEventListener('pointerenter', play);
    photo.addEventListener('click', play);
})();
