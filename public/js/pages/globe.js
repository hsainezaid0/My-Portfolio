// 3D Earth for the home page, in the style of a live cyber-threat map.
// - the planet is drawn by a small WebGL shader from real data: coastlines and borders
//   (Natural Earth), mountains, and city lights seen from space (NASA),
// - everything above it (hosts, attack arcs, impacts, labels) uses the Canvas API,
// - each colour is a type of attack; the bar under the globe counts them.
// The traffic is a simulation: no real attack data is shown.
// Drag the globe to turn it. It pauses when it is off screen or the tab is hidden,
// and stays still for visitors who prefer reduced motion.
(() => {
    const canvas = document.getElementById('globe');
    if (!canvas || !canvas.getContext) return;
    const ctx = canvas.getContext('2d');
    const stage = canvas.parentElement;
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    const counters = {
        packets: document.querySelector('[data-net="packets"]'),
        threats: document.querySelector('[data-net="threats"]')
    };

    const TAU = Math.PI * 2;
    const RAD = Math.PI / 180;
    const CAMERA = 3.6;            // camera distance, in globe radii
    const TILT_X = 0.42;           // the planet leans towards the visitor
    const TILT_Z = 0.14;
    const SPIN = 0.06;             // radians per second, west to east like the Earth
    const ARC_STEPS = 48;
    const compact = matchMedia('(max-width: 700px)').matches;
    const MAX_ATTACKS = compact ? 12 : 20;
    const INK = '#eafff6', SEA = '126, 226, 184', FONT = getComputedStyle(canvas).getPropertyValue('--font-mono').trim() || 'monospace';

    // Types of attack, in the order of the bar under the globe. The colours come from
    // each item's --type in features.css.
    const types = [...document.querySelectorAll('[data-attack]')].map(item => ({
        item, color: getComputedStyle(item).getPropertyValue('--type').trim() || '#63ead3',
        output: item.querySelector('output, b'), count: 0
    }));
    if (!types.length) types.push({ color: '#63ead3', count: 0 });

    // Rough land map, only for the simple planet. 240 x 120 cells of 1.5 degrees, one bit per cell (1 = land).
    const LAND_COLUMNS = 240, LAND_ROWS = 120;
    const LAND = atob('AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD8DwD4/wAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPD//////30AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAP//+f///x8AAPgBgAEAAMADAAAAAAAAAAAAAAAg3P4//v///wcAgB8AAAAAAAA+AAAAAAAAAAAAAAADAOMP/v///wcAAAwAAAAAAABwAAAAAAAAAAAAAAD8cf0DAP///wcAAAAAAIAPAPD/DwDwAAAAAAAAAOADAGcDAPz//wcAAAAAAHAAAP7/BwBAAAAAAAAAAPB/8/MfAPj//wEAAAAAABjAwP///z/gAAAAAYAAAGD+A/P/APj//wEAAAAAADjg/v///3//HwAAAPj/w//8z4f3B/D//wAAAPA/AADi/////////xc8A/7///9fz96jD+D/PwAAAPz/Y/z//f//////////P/z///////+Bf/D/AQAAAP7/5///////////////HP/////////wJ+A/AH8AAH9/+P//////////////APD//////8+DH+AfAB4AwL////////////////9/APz//////wNxDIAPAAAA+M////////////////8/AP7//////wHwAwAHAAAA+M////////////////AHAPAL+P///wHwMwAAAAAA8A//////////////bxwAAIADwP///wPwfwAAAAAwAAf///////////8fAB4AAGAAAP///z/gfwAAAABwYMf///////////8PAB8AAAgAAP7////5/wMAAABsQOj///////////8HAA8AAAAAgPz////5/wcAAADs+P//////////////AAcAAAAAAPj////7/wcAAADk/f//////////////AAEAAAAAAPj//////wYAAAAg/v////////////+/AAAAAAAAAPD/////Hx4AAADg//////////////+/AAAAAAAAAOD/////HxgAAADA//////////////+fAAAAAAAAAOD//////wAAAACA///P/vj///////8PAAAAAAAAAOD/////FwAAAACA//0HfPz////////HAAAAAAAAAOD/////AQAAAAD8g/MH+Pj////////gAAAAAAAAAOD/////AQAAAAD8A+b//fH//////38gAAAAAAAAAOD///9/AAAAAAD8YOT8//n//////z5gAAAAAAAAAMD///8/AAAAAAD8AMb8//H/////fzggAAAAAAAAAMD///8/AAAAAAB8fkD8/////////zE4AAAAAAAAAID///8fAAAAAADwfwAA/////////zA/AAAAAAAAAAD+//8PAAAAAAD4fwCA/////////4AHAAAAAAAAAAD8//8DAAAAAAD8/+OA/////////4EAAAAAAAAAAAD8//8DAAAAAAD+/////////////wEAAAAAAAAAAADo/wkDAAAAAAD+//////z//////wEAAAAAAAAAAADQfwAGAAAAAID///////n//////wEAAAAAAAAAAACgfwAGAAAAAMD///9//8P//////wAAAAAAAAAAAAAgfwAAAAAAAMD//////jfw////fwEAAAAAAAAAAABAfgACAAAAAOD//////H/A////PwEAAAAAAAAAAAAAfAAYAAAAAOD//////f/A/+//BwAAAAAAAAAAAAAA/DAwAAAAAOD/////+X8A/8N/AgAAAAAAAAAAAAAA/D2AAwAAAOD/////+T8A/4B/AwAAAAAAAAAAAAAA8B8AAAAAAOD/////8x8AfoB/AAMAAAAAAAAAAAAAgP4AAAAAAOD/////9wcAPoD+AQEAAAAAAAAAAAAAAPgBAAAAAPD/////7wEAPgD+AQMAAAAAAAAAAAAAAOAAAAAAAOD/////PwAAPAD8AQEAAAAAAAAAAAAAAMDAAwAAAMD/////HwMAHADkAAoAAAAAAAAAAAAAAIDhfwAAAMD//////wMAGABAAAAAAAAAAAAAAAAAAAD3/wAAAID//////wMAKAAEAAwAAAAAAAAAAAAAAADw/wMAAAD//////wEAYAAMAAwAAAAAAAAAAAAAAADw/x8AAAD++P///wAAAAAZYAAAAAAAAAAAAAAAAADw/z8AAAAAwP///wAAAAAbeAAAAAAAAAAAAAAAAADw/z8AAAAAwP//fwAAAAAefAAAAAAAAAAAAAAAAAD4/38AAAAAwP//HwAAAAAcficAAAAAAAAAAAAAAAD8//8BAAAAwP//DwAAAAAYPoMBAAAAAAAAAAAAAAD8//8HAAAAwP//BwAAAAA4vgEbAAAAAAAAAAAAAAD8//8/AAAAgP//BwAAAABwkAP/IAAAAAAAAAAAAAD8////AAAAAP//AwAAAABgAAL4EwAAAAAAAAAAAAD8////AQAAAP//AwAAAADABwDwAwAAAAAAAAAAAAD4////AQAAAP7/AwAAAAAAXAHwBgAAAAAAAAAAAADw////AAAAAP7/BwAAAAAAAAQADAAAAAAAAAAAAADw//9/AAAAAP7/BwAAAAAAAAAAAAAAAAAAAAAAAADg//9/AAAAAP7/BwEAAAAAAIDHAAAAAAAAAAAAAADg//8/AAAAAP//BwMAAAAAANDHAAAAAAAAAAAAAADA//8/AAAAAP//xwMAAAAAAPjHAYAAAAAAAAAAAAAA//8/AAAAAP//4wEAAAAAAPzfAQAAAAAAAAAAAAAA/v8/AAAAAP//4AEAAAAAAP7/AwAAAAAAAAAAAAAA/v8fAAAAAP5/4AEAAAAAgP//BwAAAAAAAAAAAAAA/v8fAAAAAP7/4AAAAAAA8P//D0AAAAAAAAAAAAAA/v8HAAAAAP7/4AAAAAAA8P//HwAAAAAAAAAAAAAA/v8BAAAAAPx/YAAAAAAA8P//PwAAAAAAAAAAAAAA/v8AAAAAAPw/AAAAAAAA8P//PwAAAAAAAAAAAAAA/v8AAAAAAPw/AAAAAAAA8P//PwAAAAAAAAAAAAAA/38AAAAAAPgfAAAAAAAA8P//PwAAAAAAAAAAAAAA/z8AAAAAAPAPAAAAAAAA4P//PwAAAAAAAAAAAAAA/x8AAAAAAPAHAAAAAAAA4B/+PwAAAAAAAAAAAAAA/x8AAAAAAPADAAAAAAAA4Af8HwAAAAAAAAAAAAAA/wMAAAAAAAAAAAAAAAAAQADwHwAIAAAAAAAAAACA/wMAAAAAAAAAAAAAAAAAAADgDwAQAAAAAAAAAACA/wEAAAAAAAAAAAAAAAAAAADAAwBwAAAAAAAAAACAfwAAAAAAAAAAAAAAAAAAAAAAAAAwAAAAAAAAAACAPwAAAAAAAAAAAAAAAAAAAAAABwA4AAAAAAAAAADAHwAAAAAAAAAAAAAAAAAAAAAABgAMAAAAAAAAAACAHwAAAAAAAAAAAAAAAAAAAAAAAAAHAAAAAAAAAADABwAAAAAAAAAAAAAAAAAAAAAAAIADAAAAAAAAAADADwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADgBwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADABwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAAwEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACABwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAYAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAOAAAAAAAAAAAAHwAAAT4P/7/AQAAAAAAAAAAAAAAGAAAAAAAAAAA4P8/4P//////BwAAAAAAAAAAAAAAPwAAAAAAABjw//8//v///////wcAAAAAAAAAAACAfwAAAAD6/v////8///////////8DAAAAAAAAeBAAfwAAAMD///////////////////8DAAAAwPcf8P//fwAAAOD///////////////////8AAADA////////DwAAAPz//////////////////x8AAMD///////8/AAAA+P///////////////////x8AADj///////8PAIAH/////////////////////38AAADA//////9/4PAH8P///////////////////wcAAAD+////////P8Dz/////////////////////w8AAAD8//////////////////////////////////8A/wfA////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////');

    function isLand(latitude, longitude) {
        const column = ((Math.floor((longitude + 180) / 360 * LAND_COLUMNS) % LAND_COLUMNS) + LAND_COLUMNS) % LAND_COLUMNS;
        const row = Math.max(0, Math.min(LAND_ROWS - 1, Math.floor((90 - latitude) / 180 * LAND_ROWS)));
        const index = row * LAND_COLUMNS + column;
        return (LAND.charCodeAt(index >> 3) >> (index & 7)) & 1;
    }

    // Latitude and longitude (degrees) to a point on a sphere of radius 1.
    // Longitude 0 faces the visitor, east is to the right, north is up.
    function place(latitude, longitude) {
        const lat = latitude * RAD, lon = longitude * RAD;
        return [Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)];
    }

    // Always the same "random" numbers, so the map looks the same on every visit.
    let seed = 7;
    const random = () => {
        seed = (seed * 16807) % 2147483647;
        return seed / 2147483647;
    };

    // ---------- The planet (WebGL) ----------

    // The maps, made from open data by docs/earth-maps/bake.py. One value per pixel:
    // - coast: distance to the coast (Natural Earth), so coastlines stay sharp at any size,
    // - borders: country borders (Natural Earth), - relief: mountains lit from the north-west,
    // - lights: city lights at night (NASA Earth Observatory / NOAA, Suomi NPP satellite, 2012).
    const MAPS = ['coast', 'borders', 'relief', 'lights'];
    const VERTEX = 'attribute vec2 p; varying vec2 v; void main() { v = p; gl_Position = vec4(p, 0., 1.); }';
    const FRAGMENT = `
        precision highp float;
        varying vec2 v;
        uniform mat3 turn;      // globe to screen
        uniform float camera, span, pixel, ready, time;
        uniform sampler2D coast, borders, relief, lights;
        float hash(vec3 p) { p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float noise(vec3 x) {
            vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
            return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                       mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
        }
        float clouds(vec3 p) {
            p += vec3(noise(p * 2.1), noise(p * 2.3 + 7.), noise(p * 1.9 + 3.)) * .55;
            return noise(p * 3.) * .5 + noise(p * 6.5) * .27 + noise(p * 14.) * .15 + noise(p * 30.) * .08;
        }
        void main() {
            vec2 s = v * span;                                   // screen, in globe radii
            float c = camera, a = dot(s, s) + c * c, d = c * c * c * c - a * (c * c - 1.);
            if (d < 0.) { gl_FragColor = vec4(0.); return; }
            float t = (c * c - sqrt(d)) / a;
            vec3 n = vec3(s * t, c - c * t);                     // the point of the sphere under this pixel
            vec3 eye = normalize(vec3(0., 0., c) - n);
            vec3 g = n * turn;                                   // the same point on the map
            vec2 uv = vec2(atan(g.x, g.z) / 6.2831853 + .5, .5 - asin(clamp(g.y, -1., 1.)) / 3.14159265);
            float facing = max(dot(n, eye), 0.);

            // Distance to the coast in map pixels; the edge is one screen pixel wide.
            float shore = (texture2D(coast, uv).r - .5) * 7.;
            float soft = clamp(pixel * 326. / max(facing, .25), .35, 2.5) * .75;
            float land = smoothstep(-soft, soft, shore);
            float edge = (1. - smoothstep(0., soft * 1.1 + .25, abs(shore)));
            float hills = (texture2D(relief, uv).r - .42) * smoothstep(.05, .5, facing);
            float city = texture2D(lights, uv).r;
            float border = smoothstep(.25, .9, texture2D(borders, uv).r);

            vec3 sun = normalize(vec3(.34, -.50, .80));          // low light from the lower right
            float day = smoothstep(-.35, 1., dot(n, sun));
            float shelf = exp(min(shore, 0.) * .62) * (1. - land);
            float swell = noise(g * 7.) * .6 + noise(g * 19.) * .4;

            vec3 sea = mix(vec3(.016, .050, .044), vec3(.112, .262, .208), day * day);
            sea *= .70 + swell * .58;
            sea += vec3(.030, .095, .072) * shelf * (.35 + day);
            float shine = pow(max(dot(reflect(-sun, n), eye), 0.), 22.);
            sea += vec3(.20, .42, .33) * shine * .42;

            vec3 ground = mix(vec3(.010, .022, .021), vec3(.032, .066, .056), day);
            ground *= 1. + hills * 2.9;
            ground += vec3(.11, .20, .165) * max(hills, 0.) * (.18 + .75 * day);
            ground += vec3(.10, .24, .19) * border * .34;

            vec3 color = mix(sea, max(ground, 0.), land);
            color += vec3(.15, .37, .29) * edge * (.20 + .42 * day);

            // Cloud veil, drifting slowly
            float veil = smoothstep(.47, .78, clouds(g * 1.15 + vec3(time * .006, 0., time * .004)));
            color = mix(color, vec3(.30, .44, .38) * (.12 + .75 * day), veil * .42);

            // City lights, warm in the middle and green at the edges like the map
            color += (vec3(1., .86, .58) * city * city * 1.15 + vec3(.40, .78, .56) * city * .42) * (1. - day * .30) * (1. - veil * .4);

            vec2 grid = abs(fract(vec2(uv.x * 24., uv.y * 12.) - .5) - .5);
            float lines = max(1. - smoothstep(0., .011, grid.x * max(.15, sqrt(1. - g.y * g.y))), 1. - smoothstep(0., .011, grid.y));
            color += vec3(.09, .22, .17) * lines * .09;

            // Air: darker towards the edge, then a thin bright haze
            color *= .34 + .66 * smoothstep(0., .55, facing);
            float haze = pow(1. - facing, 3.6);
            color += vec3(.16, .52, .40) * haze * (.16 + 1.25 * day);
            color = mix(vec3(.02, .06, .05), color, ready);
            color += (hash(vec3(gl_FragCoord.xy, 1.)) - .5) / 255.;   // avoids visible bands in the dark
            float cover = smoothstep(0., pixel * 2.5 * c * c, d / (c * c));
            gl_FragColor = vec4(color * cover, cover);
        }`;

    const planet = document.createElement('canvas');
    let gl = null, uniforms = null, ready = 0, readyAt = 0;
    function startPlanet() {
        gl = planet.getContext('webgl', { premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true, failIfMajorPerformanceCaveat: true });
        if (!gl) return;
        const program = gl.createProgram();
        for (const [kind, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
            const shader = gl.createShader(kind);
            gl.shaderSource(shader, source);
            gl.compileShader(shader);
            gl.attachShader(program, shader);
        }
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { gl = null; return; }
        gl.useProgram(program);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        const corner = gl.getAttribLocation(program, 'p');
        gl.enableVertexAttribArray(corner);
        gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
        uniforms = {};
        for (const name of ['turn', 'camera', 'span', 'pixel', 'ready', 'time', ...MAPS]) uniforms[name] = gl.getUniformLocation(program, name);
        ready = readyAt = 0;
        if (visible) loadMaps();
    }

    // The map images are fetched when the globe comes near the screen, then fade in.
    let loading = null;
    function loadMaps() {
        if (!gl || ready || loading) return;
        const current = gl;
        loading = Promise.all(MAPS.map(name => {
            const image = new Image();
            image.src = `/assets/earth/earth-${name}.webp?v=1`;
            return image.decode().then(() => image);
        })).then(images => {
            if (gl !== current) return;
            images.forEach((image, unit) => {
                gl.activeTexture(gl.TEXTURE0 + unit);
                gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, gl.LUMINANCE, gl.UNSIGNED_BYTE, image);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
                gl.uniform1i(uniforms[MAPS[unit]], unit);
            });
            ready = 1;
            readyAt = time;
        }).catch(() => {
            // The maps could not be loaded: use the simple planet.
            gl = null;
            if (!dots.length) fallbackDots();
        }).finally(() => { loading = null; if (!frame) draw(); });
    }
    planet.addEventListener('webglcontextlost', event => { event.preventDefault(); gl = null; });
    planet.addEventListener('webglcontextrestored', () => { startPlanet(); if (!frame) draw(); });

    // Without WebGL or a graphics card, the continents are drawn with points instead.
    const dots = [];
    function fallbackDots() {
        const golden = Math.PI * (3 - Math.sqrt(5)), count = 7000;
        for (let i = 0; i < count; i++) {
            const y = 1 - (i / (count - 1)) * 2, r = Math.sqrt(1 - y * y), x = Math.cos(golden * i) * r, z = Math.sin(golden * i) * r;
            if (isLand(Math.asin(y) / RAD, Math.atan2(x, z) / RAD)) dots.push([x, y, z]);
        }
    }

    // ---------- Hosts and attacks ----------

    const cities = [
        ['PARIS', 48.86, 2.35, 'PARIS'], ['FES', 34.03, -5.0, 'FÈS'], ['NEW YORK', 40.71, -74.0], ['SAN FRANCISCO', 37.77, -122.42],
        ['MEXICO', 19.43, -99.13], ['SAO PAULO', -23.55, -46.63, 'SÃO PAULO'], ['LAGOS', 6.52, 3.38], ['JOHANNESBURG', -26.2, 28.05],
        ['CAIRO', 30.04, 31.24, 'LE CAIRE'], ['HELSINKI', 60.17, 24.94], ['DUBAI', 25.2, 55.27, 'DUBAÏ'], ['MUMBAI', 19.08, 72.88],
        ['SINGAPORE', 1.35, 103.82, 'SINGAPOUR'], ['TOKYO', 35.68, 139.69], ['SYDNEY', -33.87, 151.21]
    ].map(([en, latitude, longitude, fr], index) => ({ en, fr: fr || en, latitude, longitude, home: index < 2, point: place(latitude, longitude) }));

    // Smaller hosts: 200 of the brightest places on the night map (latitude, longitude).
    const PLACES = [22.2, 69.7, 22.1, 88.3, 34.5, -118.2, 41.4, 123.1, 54.9, -2.7, 38.2, -122.6, 37.4, -87.3, 56.0, 54.2, 55.6, 12.2, -38.9, -68.3, 30.3, 31.0, 43.3, -3.3, 
        36.7, 109.4, -26.3, 28.4, 6.2, 6.8, 18.2, -65.8, 38.1, 117.0, 35.2, 118.4, 29.6, -90.6, 54.1, 86.4, 33.3, 6.8, 41.7, -72.9, 10.8, 107.8, 53.7, 52.1, 
        29.6, 91.1, 13.1, 77.8, 43.7, 6.1, 7.1, 100.6, 12.9, 101.2, 61.6, 27.2, 28.2, 75.5, 69.5, 19.1, 34.9, -85.0, 36.7, 127.2, 45.1, 124.7, 40.2, -79.9, 
        40.5, 71.8, 48.4, 57.7, 28.6, -99.2, 36.3, 59.5, 22.8, 114.0, 43.3, 10.6, 40.3, -75.3, 22.6, 54.2, 34.9, 114.0, 43.3, 45.4, 62.8, 76.7, -12.7, -38.4, 
        52.1, 11.5, 18.2, 79.7, 38.9, -0.3, -22.1, -51.4, -16.4, -54.6, 33.3, 44.0, 43.2, 2.9, 26.1, -97.5, 29.8, 105.6, 29.3, -101.0, 35.9, 103.3, 44.0, 126.5, 
        30.7, 120.7, 51.1, 18.5, 28.9, 17.5, 38.6, -77.3, 45.4, 14.3, 38.1, 23.5, 38.4, -82.0, 27.9, -15.6, 31.4, 74.1, -19.1, 126.1, -33.5, -70.9, 21.9, 72.7, 
        48.1, -96.2, 27.9, -82.2, 17.8, -93.3, 37.7, 29.1, 33.3, -111.7, 35.6, 139.3, -23.1, -46.7, 40.3, -110.1, 37.7, 112.6, 70.0, 25.0, 37.0, 30.7, -15.7, -48.1, 
        -6.9, 108.7, 40.2, -3.6, -32.1, 150.9, 45.6, 10.1, 37.5, -1.1, 52.8, -102.4, 15.6, 43.9, 19.8, -98.9, 49.0, 2.9, 34.2, -80.9, 42.3, -88.2, 35.2, 44.9, 
        51.1, 7.3, 36.3, 6.6, 68.3, -133.7, 45.3, -76.0, 39.8, 64.4, -7.8, 112.8, 9.4, 77.6, 35.4, -97.5, 36.1, -78.5, 39.8, -104.9, 22.9, 78.3, 37.7, -97.1, 
        31.9, -102.4, 26.5, 90.4, 35.1, 137.0, 29.1, 79.4, 28.7, 77.3, 66.5, 56.7, 44.6, 20.3, 45.1, 51.6, 44.2, -121.2, 31.7, 35.2, 9.9, -64.6, 39.5, -119.8, 
        37.2, 55.3, 23.5, 111.2, -19.1, -65.3, 38.6, -90.3, 43.5, -5.9, 34.9, 33.0, 27.2, 56.0, 34.0, 73.4, 55.5, 36.1, 56.2, 43.7, 35.6, 50.9, 61.3, 10.5, 
        35.2, -4.8, 31.9, 118.7, 27.0, 81.3, 33.5, 130.0, 29.8, 40.0, 45.4, -72.7, -33.0, -60.7, 25.9, 83.2, -22.8, -43.2, 42.1, -93.8, 62.1, 5.5, 14.9, 120.5, 
        47.4, 19.8, 29.1, 47.2, 42.8, 13.6, 53.5, -1.7, 29.6, 52.6, 34.9, -102.4, 36.1, -86.2, 35.2, -93.1, -6.8, -35.4, 42.6, -83.8, 40.2, -85.5, 51.8, 55.1, 
        38.9, -94.0, 71.3, -156.9, 54.1, 13.6, 44.4, -91.1, 31.7, 48.4, -27.9, -64.2, 51.2, 5.0, 37.9, 41.2, 23.6, 85.7, 31.0, 112.1, 51.1, 0.4, 25.0, 49.3, 
        37.0, -120.8, 38.8, 27.5, 54.1, -124.9, 53.9, 69.7, 33.7, -116.1, 36.5, 114.9, -5.4, 12.2, 49.3, -0.4, 38.8, 16.4, -21.9, 124.5, 37.4, -6.1, 61.6, 74.1, 
        -8.7, 115.2, 42.3, 24.9, 8.7, -63.0, 53.2, 44.9, 34.4, 126.7, 45.8, 47.5, 27.9, 22.4, 45.4, -98.5, 36.8, -76.2, 40.0, 48.4, 36.5, 53.2, 53.3, -6.6, 
        -21.0, 117.9, 34.9, -90.1, 31.6, 45.1, 32.8, -80.1, 49.0, -103.6, 23.6, 116.3, 10.5, -68.1, 49.7, 16.4];
    const hosts = [];
    for (let i = 0; i < PLACES.length; i += compact ? 4 : 2) {
        hosts.push({
            point: place(PLACES[i], PLACES[i + 1]), phase: random() * TAU, size: 0.6 + random() * 0.7,
            type: random() < 0.4 ? types[Math.floor(random() * types.length)] : null
        });
    }

    // An attack follows the shortest path on the globe and rises above the surface in
    // its middle; longer ones rise higher.
    function makeArc(a, b) {
        const angle = Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));
        const sine = Math.sin(angle) || 1, height = 0.03 + Math.min(angle, 2.2) * 0.11;
        const points = [];
        for (let step = 0; step <= ARC_STEPS; step++) {
            const t = step / ARC_STEPS;
            const fa = Math.sin((1 - t) * angle) / sine, fb = Math.sin(t * angle) / sine;
            const lift = 1 + height * Math.sin(Math.PI * t);
            points.push([(a[0] * fa + b[0] * fb) * lift, (a[1] * fa + b[1] * fb) * lift, (a[2] * fa + b[2] * fb) * lift]);
        }
        return points;
    }

    const attacks = [];
    const impacts = [];                        // rings where an attack was stopped
    function launch(progress = 0) {
        // Half of the attacks aim at Paris or Fes, the two cities where I study.
        const target = random() < 0.45 ? cities[random() < 0.65 ? 0 : 1] : cities[Math.floor(random() * cities.length)];
        const source = random() < 0.5 ? cities[Math.floor(random() * cities.length)] : hosts[Math.floor(random() * hosts.length)];
        const gap = Math.acos(Math.max(-1, Math.min(1, source.point.reduce((sum, value, i) => sum + value * target.point[i], 0))));
        if (gap < 0.25 || gap > 2.5) return;
        const type = types[Math.floor(random() * types.length)];
        attacks.push({ points: makeArc(source.point, target.point), target, type, progress, speed: 0.5 / (0.7 + gap * 0.55), hit: progress > 1 });
        type.count++;
        packets += 1 + Math.floor(random() * 4);
    }

    const stars = [...Array(90)].map(() => [random(), random(), 0.4 + random() * 0.8, random() * TAU]);

    // ---------- State ----------

    let width = 0, height = 0, radius = 0, cx = 0, cy = 0;
    let spin = -0.8, pitch = 0;                // starts facing Europe, Africa and Asia
    let velocity = 0;                          // spin speed left over after a drag
    let lookX = 0, lookY = 0, lookTX = 0, lookTY = 0; // small tilt towards the pointer
    let dragging = false, lastX = 0, lastY = 0;
    let time = 0, lastFrame = 0, frame = 0, visible = false, nextLaunch = 0;
    let packets = 0, threats = 0;
    const matrix = new Float64Array(9);

    function resize() {
        const box = stage.getBoundingClientRect();
        const size = Math.round(Math.min(box.width, box.height || box.width));
        if (!size) return;
        const dpr = Math.min(devicePixelRatio || 1, 2);
        width = height = size;
        canvas.width = canvas.height = Math.round(size * dpr);
        planet.width = planet.height = canvas.width;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        cx = cy = size / 2;
        radius = size * 0.362;
        if (!frame) draw();
    }

    // Rotation matrix: spin around the planet's axis, then the two tilts (Rz * Rx * Ry).
    function buildMatrix(out, yaw, tiltX, tiltZ) {
        const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
        const cosX = Math.cos(tiltX), sinX = Math.sin(tiltX);
        const cosZ = Math.cos(tiltZ), sinZ = Math.sin(tiltZ);
        const a = cosY, b = 0, c = sinY;
        const d = sinX * sinY, e = cosX, f = -sinX * cosY;
        out[0] = cosZ * a - sinZ * d; out[1] = cosZ * b - sinZ * e; out[2] = cosZ * c - sinZ * f;
        out[3] = sinZ * a + cosZ * d; out[4] = sinZ * b + cosZ * e; out[5] = sinZ * c + cosZ * f;
        out[6] = -cosX * sinY; out[7] = sinX; out[8] = cosX * cosY;
    }

    // Turns a globe point into a screen point: [x, y, depth, scale, hidden].
    const HORIZON = 1 / CAMERA;
    const projected = [0, 0, 0, 0, false];
    function project(p) {
        const m = matrix;
        const x = m[0] * p[0] + m[1] * p[1] + m[2] * p[2];
        const y = m[3] * p[0] + m[4] * p[1] + m[5] * p[2];
        const z = m[6] * p[0] + m[7] * p[1] + m[8] * p[2];
        const scale = CAMERA / (CAMERA - z);
        projected[0] = cx + x * radius * scale;
        projected[1] = cy - y * radius * scale;
        projected[2] = z;
        projected[3] = scale;
        // Behind the planet: past the horizon and inside its outline.
        projected[4] = z < HORIZON && Math.hypot(x, y) * scale < EDGE;
        return projected;
    }
    const EDGE = CAMERA / Math.sqrt(CAMERA * CAMERA - 1);   // radius of the planet on screen
    const facing = z => Math.max(0, Math.min(1, (z - HORIZON) / 0.3));

    function disc(x, y, r, color, alpha) {
        ctx.globalAlpha = alpha;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TAU);
        ctx.fill();
    }

    function drawPlanet(edge) {
        if (!gl) {
            const sea = ctx.createRadialGradient(cx, cy + edge * 0.5, 0, cx, cy, edge);
            sea.addColorStop(0, '#2f5f4c');
            sea.addColorStop(1, '#071411');
            disc(cx, cy, edge, sea, 1);
            for (const dot of dots) {
                const p = project(dot);
                if (p[2] > HORIZON) disc(p[0], p[1], radius * 0.013 * p[3], '#050d0c', 1);
            }
            return;
        }
        gl.viewport(0, 0, planet.width, planet.height);
        // WebGL reads matrices by column; the shader multiplies from the left to undo the turn.
        gl.uniformMatrix3fv(uniforms.turn, false, [matrix[0], matrix[3], matrix[6], matrix[1], matrix[4], matrix[7], matrix[2], matrix[5], matrix[8]]);
        gl.uniform1f(uniforms.camera, CAMERA);
        gl.uniform1f(uniforms.span, width / 2 / radius);
        gl.uniform1f(uniforms.pixel, width / radius / planet.width);
        gl.uniform1f(uniforms.time, time);
        gl.uniform1f(uniforms.ready, ready && (still.matches ? 1 : Math.min(1, (time - readyAt) / 0.9)));
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        ctx.globalAlpha = 1;
        ctx.drawImage(planet, 0, 0, width, height);
    }

    // The lit part of an attack: a head that runs along the arc, a tail that catches up.
    function drawAttack(attack, unit) {
        const head = Math.min(1, attack.progress), tail = Math.max(0, (attack.progress - 0.75) / 1.05);
        if (tail >= 1) return;
        const from = tail * ARC_STEPS, to = head * ARC_STEPS;
        const point = at => {
            const index = Math.min(Math.floor(at), ARC_STEPS - 1), mix = at - index, a = attack.points[index], b = attack.points[index + 1];
            return project([a[0] + (b[0] - a[0]) * mix, a[1] + (b[1] - a[1]) * mix, a[2] + (b[2] - a[2]) * mix]);
        };
        ctx.lineCap = 'butt';
        ctx.strokeStyle = attack.type.color;
        let previous = null;
        for (let at = from; ; at = Math.min(to, Math.floor(at) + 1)) {
            const p = point(at), now = [p[0], p[1], p[4]];
            if (previous && !now[2] && !previous[2]) {
                const strength = 0.25 + 0.75 * (to > from ? (at - from) / (to - from) : 1);
                ctx.beginPath();
                ctx.moveTo(previous[0], previous[1]);
                ctx.lineTo(now[0], now[1]);
                ctx.globalAlpha = 0.16 * strength;
                ctx.lineWidth = 5 * unit;
                ctx.stroke();
                ctx.globalAlpha = 0.92 * strength;
                ctx.lineWidth = 1.35 * unit;
                ctx.stroke();
            }
            previous = now;
            if (at >= to) break;
        }
        if (head < 1 && !previous[2]) {
            disc(previous[0], previous[1], 5 * unit, attack.type.color, 0.3);
            disc(previous[0], previous[1], 1.9 * unit, '#ffffff', 1);
        }
    }

    function draw() {
        if (!width) return;
        buildMatrix(matrix, spin + lookX, TILT_X + pitch + lookY, TILT_Z);
        ctx.clearRect(0, 0, width, height);
        const unit = radius / 170;             // keeps sizes proportional to the globe
        const edge = radius * EDGE;

        for (const [x, y, size, phase] of stars) disc(x * width, y * height, size, INK, 0.16 + 0.16 * Math.sin(time * 0.9 + phase));

        // Atmosphere: a soft glow, strongest along the lower edge
        const glow = ctx.createRadialGradient(cx, cy + edge * 0.06, edge * 0.92, cx, cy + edge * 0.06, edge * 1.24);
        glow.addColorStop(0, `rgba(${SEA}, 0.26)`);
        glow.addColorStop(0.3, `rgba(${SEA}, 0.09)`);
        glow.addColorStop(1, `rgba(${SEA}, 0)`);
        ctx.globalAlpha = 1;
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, width, height);

        drawPlanet(edge);

        // Hosts: small lights on land, some in the colour of an attack
        for (const host of hosts) {
            const p = project(host.point);
            if (p[2] < HORIZON) continue;
            const fade = facing(p[2]), blink = 0.55 + 0.45 * Math.sin(time * 1.4 + host.phase), r = host.size * unit * p[3];
            if (host.type) disc(p[0], p[1], r * 2.6, host.type.color, 0.16 * fade * blink);
            disc(p[0], p[1], r, host.type ? host.type.color : INK, (host.type ? 0.9 : 0.5) * fade * blink);
        }

        for (const attack of attacks) drawAttack(attack, unit);

        // Rings where an attack was stopped
        for (let i = impacts.length - 1; i >= 0; i--) {
            const impact = impacts[i], age = (time - impact.born) / 1.1;
            if (age >= 1) { impacts.splice(i, 1); continue; }
            const p = project(impact.point);
            if (p[2] < HORIZON) continue;
            const fade = facing(p[2]) * (1 - age);
            disc(p[0], p[1], (3 + age * 5) * unit, impact.color, 0.5 * fade);
            ctx.strokeStyle = impact.color;
            ctx.lineWidth = 1.3 * unit;
            for (const delay of [0, 0.2]) {
                ctx.globalAlpha = 0.9 * fade;
                ctx.beginPath();
                ctx.arc(p[0], p[1], (3 + Math.max(0, age - delay) * 20) * unit * p[3], 0, TAU);
                ctx.stroke();
            }
        }

        // Cities and their names; Paris and Fes stand out
        const lang = document.documentElement.lang === 'fr' ? 'fr' : 'en';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        for (const item of cities) {
            const p = project(item.point);
            if (p[2] < HORIZON) continue;
            const fade = facing(p[2]), x = p[0], y = p[1];
            disc(x, y, (item.home ? 2.5 : 1.7) * unit * p[3], '#ffffff', fade);
            if (!item.home && (compact || p[2] < 0.5)) continue;
            ctx.font = `600 ${Math.max(item.home ? 9 : 7, (item.home ? 10.5 : 7.5) * unit)}px ${FONT}`;
            ctx.textAlign = item.en === 'FES' ? 'right' : 'left';
            const dx = (item.en === 'FES' ? -7 : 7) * unit, dy = (item.home ? (item.en === 'FES' ? 8 : -9) : 0) * unit;
            ctx.globalAlpha = fade * (item.home ? 1 : 0.62);
            ctx.lineWidth = 3 * unit;
            ctx.strokeStyle = 'rgba(2, 9, 8, 0.85)';
            ctx.strokeText(item[lang], x + dx, y + dy);
            ctx.fillStyle = INK;
            ctx.fillText(item[lang], x + dx, y + dy);
        }
        ctx.globalAlpha = 1;
    }

    const padded = value => String(value).padStart(4, '0');
    function showCounters() {
        if (counters.packets) counters.packets.textContent = padded(packets);
        if (counters.threats) counters.threats.textContent = padded(threats);
        for (const type of types) if (type.output) type.output.textContent = padded(type.count);
    }

    function advance(delta) {
        let changed = false;
        if (time >= nextLaunch && attacks.length < MAX_ATTACKS) {
            launch();
            nextLaunch = time + 0.12 + random() * 0.28;
            changed = true;
        }
        for (let i = attacks.length - 1; i >= 0; i--) {
            const attack = attacks[i];
            attack.progress += attack.speed * delta;
            if (!attack.hit && attack.progress >= 1) {
                attack.hit = changed = true;
                threats++;
                impacts.push({ point: attack.target.point, color: attack.type.color, born: time });
            }
            if (attack.progress >= 1.8) attacks.splice(i, 1);
        }
        if (changed) showCounters();
    }

    function animate(now) {
        const delta = lastFrame ? Math.min((now - lastFrame) / 1000, 0.05) : 0.016;
        lastFrame = now;
        time += delta;
        if (!dragging) {
            spin += (SPIN + velocity) * delta;
            velocity *= Math.exp(-2.2 * delta);
            pitch += (0 - pitch) * (1 - Math.exp(-1.2 * delta));
        }
        const ease = 1 - Math.exp(-3 * delta);
        lookX += (lookTX - lookX) * ease;
        lookY += (lookTY - lookY) * ease;
        advance(delta);
        draw();
        frame = requestAnimationFrame(animate);
    }

    function sync() {
        cancelAnimationFrame(frame);
        frame = 0;
        lastFrame = 0;
        if (visible && !document.hidden && !still.matches) frame = requestAnimationFrame(animate);
        else draw();
    }

    // ---------- Interaction ----------

    canvas.addEventListener('pointerdown', event => {
        dragging = true;
        lastX = event.clientX;
        lastY = event.clientY;
        velocity = 0;
        canvas.setPointerCapture(event.pointerId);
        canvas.classList.add('is-dragging');
    });
    canvas.addEventListener('pointermove', event => {
        if (!dragging) return;
        const dx = event.clientX - lastX, dy = event.clientY - lastY;
        lastX = event.clientX;
        lastY = event.clientY;
        spin += dx * 0.008;
        pitch = Math.max(-0.8, Math.min(0.8, pitch + dy * 0.006));
        velocity = Math.max(-6, Math.min(6, dx * 0.35));
        if (!frame) draw();
    });
    const release = () => {
        dragging = false;
        canvas.classList.remove('is-dragging');
    };
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);

    // With a mouse, the globe leans slightly towards the pointer.
    if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
        addEventListener('pointermove', event => {
            const box = canvas.getBoundingClientRect();
            const x = (event.clientX - (box.left + box.width / 2)) / innerWidth;
            const y = (event.clientY - (box.top + box.height / 2)) / innerHeight;
            lookTX = Math.max(-1, Math.min(1, x)) * 0.3;
            lookTY = Math.max(-1, Math.min(1, y)) * 0.2;
        }, { passive: true });
    }

    // ---------- Start ----------

    startPlanet();
    if (!gl) fallbackDots();
    // Some attacks are already on their way when the globe appears.
    for (let i = 0; attacks.length < MAX_ATTACKS * 0.7 && i < 200; i++) launch(0.2 + random() * 1.1);
    showCounters();
    new MutationObserver(() => { if (!frame) draw(); })
        .observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    if ('ResizeObserver' in window) new ResizeObserver(resize).observe(stage);
    else addEventListener('resize', resize);
    if (!('IntersectionObserver' in window)) { visible = true; loadMaps(); }
    else {
        new IntersectionObserver(entries => {
            visible = entries[0].isIntersecting;
            if (visible) loadMaps();
            sync();
        }, { rootMargin: '300px' }).observe(canvas);
    }
    document.addEventListener('visibilitychange', sync);
    still.addEventListener('change', sync);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (!frame) draw(); });
    resize();
    sync();
})();
