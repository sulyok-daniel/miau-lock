// Pixel animation "Hundewiese" (the dog's): a sunny meadow scrolls by, clouds drift, trees stand on the hills behind,
// flowers in the grass, two butterflies, and the animal runs over the rolling ground after a bouncing ball,
// now and then with a happy hop. See pixels/city.js for how animations work.
globalThis.PIXEL_ANIMATIONS ??= {};

PIXEL_ANIMATIONS.park = {
    name: "Hundewiese",
    create(frame, {seed, sprite}) {
        const {width: W, height: H} = frame;
        const random = (...numbers) => PixelDisplay.hash(seed, ...numbers);

        const SKY_TOP = [60, 130, 235];
        const SKY_HORIZON = [175, 215, 255];
        const SUN = [255, 215, 50];
        const CLOUD = [245, 248, 255];
        const HILL = [45, 125, 70];
        const TREE = {"#": [25, 100, 40], t: [100, 65, 30]};
        const GRASS_TOP = [100, 205, 70];
        const GRASS = [[55, 155, 55], [45, 135, 50]];
        const FLOWERS = [[255, 80, 90], [255, 230, 60], [255, 255, 255], [190, 120, 255]];
        const BUTTERFLY = [255, 130, 210];
        const BALL = {r: [255, 60, 60], l: [255, 180, 170]};

        const SPEED = 5;     // LEDs per second the ground moves: the animal runs
        const HILL_SPEED = 1.5;
        const ANIMAL_X = 10;
        const animalWidth = Math.max(...[...sprite.top.flat(), ...sprite.body].map(row => row.length));
        const animalColors = sprite.colors[Math.floor(random(20) * sprite.colors.length)];
        const phase = random(30) * 6;

        // Height of the ground in LEDs (3..6), rolling gently
        const groundHeight = x => 3 + Math.round(1.5 + 1.5 * Math.sin(x * .13 + phase));
        const hillHeight = x => 7 + Math.round(1.5 * Math.sin(x * .09 + phase) + Math.sin(x * .23));
        // a tree on the hills every now and then, never two close together
        const isTree = x => random(32, x) < .08 && [1, 2, 3, 4, 5, 6].every(k => random(32, x - k) >= .08);

        function drawSky() {
            for (let y = 0; y < H; y++) {
                const t = Math.min(1, y / 10);
                const color = SKY_TOP.map((top, c) => top + (SKY_HORIZON[c] - top) * t);
                for (let x = 0; x < W; x++) frame.set(x, y, color);
            }
            frame.sprite(44, 1, [".##.", "####", "####", ".##."], {"#": SUN});
        }

        function drawClouds(t) {
            const cloud = ["..##....", ".####.##", "########"];
            for (let i = 0; i < 3; i++) {
                const span = W + 10;
                const x = ((i * 20 + random(33, i) * 10 - t * .8) % span + span) % span - 9;
                frame.sprite(Math.floor(x), 1 + Math.floor(random(34, i) * 4), cloud, {"#": CLOUD});
            }
        }

        function drawHills(t) {
            const offset = Math.floor(t * HILL_SPEED);
            for (let x = -3; x < W + 3; x++) {
                const wx = x + offset;
                const top = H - hillHeight(wx);
                for (let y = top; y < H; y++) frame.set(x, y, HILL);
                if (isTree(wx)) frame.sprite(x - 1, top - 6, [".##.", "####", "####", ".##.", "..t.", "..t."], TREE);
            }
        }

        function drawGround(t) {
            const offset = Math.floor(t * SPEED);
            for (let x = 0; x < W; x++) {
                const wx = x + offset;
                const top = H - groundHeight(wx);
                frame.set(x, top, GRASS_TOP);
                for (let y = top + 1; y < H; y++) frame.set(x, y, GRASS[(wx + y) % 2]);
                if (random(31, wx) < .12) frame.set(x, top - 1, FLOWERS[Math.floor(random(35, wx) * FLOWERS.length)]);
            }
        }

        function drawButterflies(t) {
            for (let i = 0; i < 2; i++) {
                const x = Math.round(14 + i * 20 + 6 * Math.sin(t * .7 + i * 3));
                const y = Math.round(6 + 2 * Math.sin(t * 1.3 + i * 2));
                frame.set(x, y, BUTTERFLY);
                if (Math.floor(t * 8 + i) % 2) frame.set(x + 1, y, BUTTERFLY); // wings open
            }
        }

        // The ball bounces a little ahead of the animal
        function drawBall(t) {
            const x = Math.round(ANIMAL_X + animalWidth + 9 + 4 * Math.sin(t * .6));
            const ground = H - groundHeight(x + Math.floor(t * SPEED));
            const bounce = Math.round(5 * Math.abs(Math.sin(t * 3.2)));
            frame.figure(x, ground - 2 - bounce, ["lr", "rr"], BALL);
        }

        // Runs on the ground; every 3 seconds a short happy hop
        function drawAnimal(t) {
            const hop = (t % 3) / .5;
            const jumping = hop < 1;
            const lift = jumping ? 3 * 4 * hop * (1 - hop) : 0;
            const ground = groundHeight(Math.floor(t * SPEED) + ANIMAL_X + Math.floor(animalWidth / 2));
            const legs = jumping ? sprite.jump : sprite.steps[Math.floor(t * 8) % 2];
            const rows = [...sprite.top[Math.floor(t * 2.5) % sprite.top.length], ...sprite.body, legs];
            const top = Math.max(0, Math.round(H - ground - lift) - rows.length);
            frame.figure(ANIMAL_X, top, rows, animalColors);
        }

        return t => {
            drawSky();
            drawClouds(t);
            drawHills(t);
            drawGround(t);
            drawButterflies(t);
            drawBall(t);
            drawAnimal(t);
        };
    },
};
