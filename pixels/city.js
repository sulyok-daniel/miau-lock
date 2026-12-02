// Pixel animation "Stadt bei Nacht": a skyline scrolls by in two layers (the far one slower), windows switch
// on and off, stars twinkle, an antenna blinks, now and then a shooting star crosses the sky, and a cat walks
// over the roofs, jumping from one to the next. The seed decides skyline, stars and the cat's color.
// To add an animation: a file like this one, registering PIXEL_ANIMATIONS.<name> = { name, create(frame, seed) },
// where create returns a function (seconds) => draws one frame; plus a <script> in index.html before app.js.
// The drawing has to depend on seed and seconds only, so the history preview can draw any moment.
globalThis.PIXEL_ANIMATIONS ??= {};

PIXEL_ANIMATIONS.city = {
    name: "Stadt bei Nacht",
    create(frame, seed) {
        const {width: W, height: H} = frame;
        const random = (...numbers) => PixelDisplay.hash(seed, ...numbers);

        const SKY_TOP = [3, 5, 28];
        const SKY_HORIZON = [150, 50, 95];
        const MOON = [255, 228, 150];
        const STAR = [255, 240, 215];
        const WINDOW_WARM = [255, 186, 74];
        const WINDOW_TV = [110, 160, 255];
        const BEACON = [255, 40, 30];

        const layers = [
            {seed: 1, speed: 1.2, colors: [[48, 22, 80], [40, 18, 68]], minWidth: 3, minHeight: 6, maxHeight: 10, windows: false, buildings: [], end: 0},
            {seed: 2, speed: 3.5, colors: [[20, 17, 34], [30, 25, 48]], minWidth: 4, minHeight: 3, maxHeight: 9, windows: true, buildings: [], end: 0},
        ];
        const roofs = layers[1]; // the cat walks on the near layer

        const stars = Array.from({length: 16}, (_, i) => ({
            x: Math.floor(random(7, i) * W),
            y: Math.floor(random(8, i) * 7),
            speed: 1 + random(9, i) * 2.5,
            phase: random(10, i) * 7,
        }));

        // The cat, facing right: "#" fur, "e" eye. It stays at the same place on the bar while the roofs move
        // under it, so it walks to the right. Two tail positions, two steps and the legs for jumping
        const CAT_X = 12;
        const CAT_WIDTH = 10;
        const CAT_HEAD = [
            ["#......#.#", ".#.....#e#"],
            [".#.....#.#", ".#.....#e#"],
        ];
        const CAT_BODY = ["..#######.", "..######.."];
        const CAT_LEGS = {steps: ["..#.#.#.#.", "...#...#.."], jump: [".#......#."]};
        const CAT_FURS = [[255, 140, 40], [170, 170, 185], [255, 215, 160], [240, 240, 240]];
        const cat = {"#": CAT_FURS[Math.floor(random(20) * CAT_FURS.length)], e: [120, 255, 80]};
        const CAT_OUTLINE = [0, 0, 0];
        const JUMP = 2; // a jump starts this many LEDs before the edge of a roof and ends as far behind it

        // Buildings are made up as they scroll in and dropped once they are gone
        function buildingsOf(layer, from, to) {
            while (layer.end < to) {
                const i = layer.buildings.length ? layer.buildings.at(-1).i + 1 : 0;
                const w = layer.minWidth + Math.floor(random(layer.seed, i, 1) * 6);
                const h = layer.minHeight + Math.floor(random(layer.seed, i, 2) * (layer.maxHeight - layer.minHeight + 1));
                const gap = random(layer.seed, i, 4) < .3 ? 1 : 0;
                layer.buildings.push({i, x: layer.end, w, h, gap, antenna: h >= 8 && random(layer.seed, i, 3) < .45});
                layer.end += w + gap;
            }
            while (layer.buildings.length && layer.buildings[0].x + layer.buildings[0].w < from) layer.buildings.shift();
            return layer.buildings;
        }

        // Every window has its own rhythm: on for a while, off for a while, a few glow blue (TV)
        function windowColor(b, col, row, t) {
            const period = 5 + random(b.i, col, row, 5) * 15;
            const lit = random(b.i, col, row, Math.floor(t / period + random(b.i, col, row, 6))) < .5;
            if (!lit) return undefined;
            return random(b.i, col, row, 7) < .15 ? WINDOW_TV : WINDOW_WARM;
        }

        function drawSky() {
            for (let y = 0; y < H; y++) {
                const t = (y / (H - 1)) ** 1.8;
                const color = SKY_TOP.map((top, c) => top + (SKY_HORIZON[c] - top) * t);
                for (let x = 0; x < W; x++) frame.set(x, y, color);
            }
        }

        function drawStars(t) {
            for (const star of stars) {
                const twinkle = (.5 + .5 * Math.sin(t * star.speed + star.phase)) ** 3;
                frame.lighten(star.x, star.y, STAR.map(c => c * (.25 + .75 * twinkle)));
            }
        }

        // A crescent, drawn by hand: too small for circles
        function drawMoon() {
            frame.sprite(42, 0, ["..###", ".##..", "##...", "##...", ".##..", "..###"], {"#": MOON});
        }

        // One shooting star every 9 seconds, at a random place and moment
        function drawShootingStar(t) {
            const cycle = Math.floor(t / 9);
            const start = cycle * 9 + 1 + random(11, cycle) * 6;
            const progress = (t - start) / .9;
            if (progress < 0 || progress > 1) return;
            const headX = 18 + random(12, cycle) * 28 - progress * 20;
            const headY = progress * 7;
            const fade = Math.sin(progress * Math.PI);
            for (let k = 0; k < 6; k++) {
                const brightness = fade * (1 - k / 6);
                frame.lighten(headX + k * 1.4, headY - k * .5, STAR.map(c => c * brightness));
            }
        }

        // Neighbouring buildings alternate between two shades, so they don't melt into one block
        function drawLayer(layer, t) {
            const offset = Math.floor(t * layer.speed);
            for (const b of buildingsOf(layer, offset, offset + W + 1)) {
                const color = layer.colors[b.i % 2];
                const left = b.x - offset;
                const top = H - b.h;
                for (let col = 0; col < b.w; col++) {
                    for (let y = top; y < H; y++) {
                        const row = y - top;
                        // windows: every other column and row, leaving a frame around the building
                        const isWindow = layer.windows && col % 2 === 1 && col < b.w - 1 && row % 2 === 1 && y < H - 1;
                        frame.set(left + col, y, (isWindow && windowColor(b, col, row, t)) || color);
                    }
                }
                if (b.antenna) {
                    const x = left + Math.floor(b.w / 2);
                    frame.set(x, top - 1, color);
                    frame.set(x, top - 2, color);
                    // the near layer's antennas blink red, each at its own moment
                    const blink = (t + random(b.i, 8) * 2) % 2 < .3;
                    if (layer.windows && blink) frame.set(x, top - 3, BEACON);
                }
            }
        }

        // How high the cat's paws are (in LEDs above the bottom) when its middle is at x on the roofs, and whether
        // it is in the air. Near the edge between two roofs it jumps: a curve from one roof to the other, higher
        // than both; on even roofs without a gap it just walks on
        function catHeight(x) {
            const buildings = roofs.buildings;
            const k = buildings.findLastIndex(b => b.x <= x);
            for (const [a, b] of [[buildings[k - 1], buildings[k]], [buildings[k], buildings[k + 1]]]) {
                if (!a || !b) continue;
                const edge = a.x + a.w + a.gap / 2;
                const progress = (x - edge + JUMP) / (2 * JUMP);
                if (progress < 0 || progress > 1 || (a.h === b.h && !a.gap)) continue;
                const lift = Math.abs(a.h - b.h) / 2 + 1.5;
                return {height: a.h + (b.h - a.h) * progress + lift * 4 * progress * (1 - progress), jumping: true};
            }
            return {height: buildings[k]?.h ?? 0, jumping: false};
        }

        function drawCat(t) {
            const {height, jumping} = catHeight(t * roofs.speed + CAT_X + CAT_WIDTH / 2);
            const top = Math.max(0, Math.round(H - height) - 5); // high jumps stay on the bar
            const legs = jumping ? CAT_LEGS.jump[0] : CAT_LEGS.steps[Math.floor(t * 6) % 2];
            const head = CAT_HEAD[Math.floor(t * 1.5) % 2];
            const rows = [...head, ...CAT_BODY, legs];
            // a dark outline first (LEDs off), so the cat stands out from lit windows and the stars
            rows.forEach((row, y) => [...row].forEach((character, x) => {
                if (character === ".") return;
                for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
                    const neighbour = rows[y + dy]?.[x + dx] ?? ".";
                    if (!cat[neighbour]) frame.set(CAT_X + x + dx, top + y + dy, CAT_OUTLINE);
                }
            }));
            frame.sprite(CAT_X, top, rows, cat);
        }

        return t => {
            drawSky();
            drawStars(t);
            drawMoon();
            drawShootingStar(t);
            for (const layer of layers) drawLayer(layer, t);
            drawCat(t);
        };
    },
};
