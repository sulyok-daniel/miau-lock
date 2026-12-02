// Pixel animation "Onsen im Schnee" (the capybara's): a hot spring at night between snowy rocks and mountains.
// The animal sits in the warm water with a yuzu on its head, bobs gently and blinks slowly; steam rises, snow
// falls, ripples spread and a stone lantern flickers. See pixels/city.js for how animations work.
globalThis.PIXEL_ANIMATIONS ??= {};

PIXEL_ANIMATIONS.onsen = {
    name: "Onsen im Schnee",
    create(frame, {seed, sprite}) {
        const {width: W, height: H} = frame;
        const random = (...numbers) => PixelDisplay.hash(seed, ...numbers);

        const SKY_TOP = [3, 4, 20];
        const SKY_LOW = [22, 26, 62];
        const STAR = [220, 225, 255];
        const MOUNTAIN = [40, 48, 92];
        const MOUNTAIN_SNOW = [170, 180, 210];
        const ROCKS = [[85, 85, 98], [65, 66, 80]];
        const ROCK_SNOW = [225, 230, 245];
        const WATER_DEEP = [12, 60, 110];
        const WATER = [25, 100, 150];
        const SHIMMER = [100, 180, 225];
        const STEAM = [215, 215, 230];
        const SNOW = [235, 240, 255];
        const LIGHT = [255, 170, 60];
        const YUZU = {o: [255, 150, 20], l: [80, 200, 60]};

        const WATERLINE = 11;
        const ANIMAL_X = 18;
        const animalColors = sprite.colors[Math.floor(random(20) * sprite.colors.length)];
        // the same colors with the eyes closed (fur where the eye is)
        const sleepyColors = {...animalColors, e: animalColors["#"]};
        const phase = random(30) * 6;

        // Rocks around the pool: heights in LEDs, left and right edge
        const LEFT_ROCKS = [6, 5, 5, 4, 3];
        const RIGHT_ROCKS = [3, 5, 5, 5, 6]; // the lantern stands on the flat part
        const rockHeight = x => LEFT_ROCKS[x] ?? RIGHT_ROCKS[x - (W - RIGHT_ROCKS.length)] ?? 0;
        const mountainHeight = x => 8 + Math.round(3 * Math.sin(x * .21 + phase) + 1.5 * Math.sin(x * .5 + phase * 2));

        const stars = Array.from({length: 10}, (_, i) => ({
            x: Math.floor(random(7, i) * W),
            y: Math.floor(random(8, i) * 5),
            phase: random(10, i) * 7,
        }));

        function drawSky(t) {
            for (let y = 0; y < H; y++) {
                const share = Math.min(1, y / 10);
                const color = SKY_TOP.map((top, c) => top + (SKY_LOW[c] - top) * share);
                for (let x = 0; x < W; x++) frame.set(x, y, color);
            }
            for (const star of stars) {
                const twinkle = (.5 + .5 * Math.sin(t * 1.5 + star.phase)) ** 3;
                frame.lighten(star.x, star.y, STAR.map(c => c * (.2 + .6 * twinkle)));
            }
        }

        // Mountains behind the pool, snow on the high parts
        function drawMountains() {
            for (let x = 0; x < W; x++) {
                const height = mountainHeight(x);
                for (let y = H - height; y < WATERLINE; y++) frame.set(x, y, MOUNTAIN);
                if (height >= 10) frame.set(x, H - height, MOUNTAIN_SNOW);
                if (height >= 11) frame.set(x, H - height + 1, MOUNTAIN_SNOW);
            }
        }

        function drawRocks() {
            for (let x = 0; x < W; x++) {
                const height = rockHeight(x);
                if (!height) continue;
                for (let y = H - height; y < H; y++) frame.set(x, y, ROCKS[(x + y) % 2]);
                frame.set(x, H - height, ROCK_SNOW);
            }
        }

        // Water from rock to rock; light ripples wander over it
        function drawWater(t) {
            for (let y = WATERLINE; y < H; y++) {
                const depth = (y - WATERLINE) / (H - 1 - WATERLINE);
                const base = WATER.map((c, i) => c + (WATER_DEEP[i] - c) * depth);
                for (let x = 0; x < W; x++) {
                    if (rockHeight(x) && y >= H - rockHeight(x)) continue;
                    const shimmer = Math.sin(x * .7 - t * 2 + y * 1.3) + Math.sin(x * .23 + t * 1.1);
                    frame.set(x, y, shimmer > 1.5 ? SHIMMER : base);
                }
            }
        }

        // Sits in the water up to its belly: upper rows and two body rows show, the rest is under water.
        // Bobs gently and blinks slowly; a yuzu rests on the middle of its back or head
        function drawAnimal(t) {
            const bob = Math.round(.6 * Math.sin(t * 1.2));
            const upper = sprite.top[Math.floor(t * .7) % sprite.top.length];
            const rows = [...upper, ...sprite.body];
            const top = WATERLINE - upper.length - 2 + bob;
            const blinking = (t + random(21) * 4) % 4 < .3;
            frame.figure(ANIMAL_X, top, rows, blinking ? sleepyColors : animalColors);

            const first = upper[0].indexOf("#");
            const last = upper[0].lastIndexOf("#");
            frame.figure(ANIMAL_X + Math.floor((first + last) / 2), top - 3, ["..l", "oo.", "oo."], YUZU);
            return {left: ANIMAL_X, right: ANIMAL_X + Math.max(...rows.map(row => row.length)) - 1};
        }

        // Rings spreading from the animal over the water line
        function drawRipples(t, {left, right}) {
            const step = Math.floor(t * 2) % 4;
            const strength = 1 - step / 4;
            frame.mix(left - 1 - step, WATERLINE, SHIMMER, strength);
            frame.mix(right + 1 + step, WATERLINE, SHIMMER, strength);
        }

        // Puffs rising from the water, drifting and fading; each starts somewhere new
        function drawSteam(t) {
            for (let i = 0; i < 12; i++) {
                const period = 3.5 + random(40, i) * 2;
                const time = t + random(44, i) * period;
                const cycle = Math.floor(time / period);
                const progress = time / period - cycle;
                const x = 6 + random(41, i, cycle) * 38 + 1.5 * Math.sin(progress * 6 + i);
                const y = WATERLINE - 1 - progress * 9;
                frame.mix(x, y, STEAM, .55 * Math.sin(progress * Math.PI));
            }
        }

        // Flakes falling slowly, swaying, melting on the water
        function drawSnow(t) {
            for (let i = 0; i < 18; i++) {
                const speed = 1.2 + random(42, i);
                const fall = t * speed + random(43, i) * WATERLINE;
                const cycle = Math.floor(fall / WATERLINE);
                const y = fall - cycle * WATERLINE;
                const x = random(45, i, cycle) * W + Math.sin(t * .8 + i);
                frame.lighten(x, y, SNOW.map(c => c * .9));
            }
        }

        // A stone lantern on the right rocks, its light flickering and warming its surroundings
        function drawLantern(t) {
            const flicker = .75 + .15 * Math.sin(t * 9) + .1 * Math.sin(t * 23);
            const light = LIGHT.map(c => c * flicker);
            for (const [dx, dy] of [[0, 1], [2, 1], [-1, 2], [3, 2], [0, 3], [2, 3], [-1, 1], [3, 1]]) {
                frame.mix(48 + dx, 6 + dy, LIGHT, .18 * flicker);
            }
            frame.sprite(48, 6, ["s#s", "###", "#o#", ".#.", "###"], {"#": [115, 115, 128], s: ROCK_SNOW, o: light});
        }

        return t => {
            drawSky(t);
            drawMountains();
            drawRocks();
            const animal = drawAnimal(t);
            drawWater(t);
            drawRipples(t, animal);
            drawSteam(t);
            drawSnow(t);
            drawLantern(t);
        };
    },
};
