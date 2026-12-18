// Skills page: the area buttons above the skill cards show one area at a time,
// and the counter says how many skills are on screen (in English or French).
(() => {
    const filter = document.querySelector('.skill-filter');
    if (!filter) return;
    const buttons = [...filter.querySelectorAll('[data-area]')];
    const areas = [...document.querySelectorAll('.skill-area')];
    const total = filter.querySelector('.skill-total');
    let current = 'all';

    function countText(count) {
        const lang = document.documentElement.lang;
        if (lang === 'fr') return `${count} compétence${count > 1 ? 's' : ''}`;
        return `${count} skill${count === 1 ? '' : 's'}`;
    }

    function show(area) {
        current = area;
        let count = 0;
        buttons.forEach(button => button.setAttribute('aria-selected', String(button.dataset.area === area)));
        areas.forEach(section => {
            const visible = area === 'all' || section.dataset.area === area;
            section.hidden = !visible;
            if (visible) {
                count += Number(section.dataset.count);
                section.classList.remove('is-entering');
                void section.offsetWidth;
                section.classList.add('is-entering');
            }
        });
        total.textContent = countText(count);
    }

    buttons.forEach(button => button.addEventListener('click', () => show(button.dataset.area)));
    // Arrow keys move between the area buttons, like other tab lists.
    filter.addEventListener('keydown', event => {
        const index = buttons.indexOf(document.activeElement);
        if (index < 0 || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
        event.preventDefault();
        const next = buttons[(index + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length];
        next.focus();
        show(next.dataset.area);
    });
    document.addEventListener('portfolio:languagechange', () => { total.textContent = countText(totalVisible()); });
    function totalVisible() {
        return areas.filter(section => !section.hidden).reduce((sum, section) => sum + Number(section.dataset.count), 0);
    }
    show(current);
})();
