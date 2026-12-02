// The LED bar of the pixel mode: a 52 x 16 matrix like the Ulanzi TC002 Pixbar, drawn on a <canvas>.
// Animations register themselves in PIXEL_ANIMATIONS (see pixels/city.js); app.js starts and stops them.
// Every run gets a seed and the selected animal's sprite: the same animation with the same seed and animal shows the
// same scene, so the history only keeps { animation, seed, animal } and draws its preview from that (PixelDisplay.snapshot).
globalThis.PIXEL_ANIMATIONS ??= {};

class PixelDisplay {
    static WIDTH = 52;
    static HEIGHT = 16;
    static FPS = 30;
    static OFF = "rgb(255 255 255 / .05)"; // an LED that is off: just a hint of the grid
    static DARK = 14;                        // LEDs dimmer than this (0..255) count as off
    static PREVIEW_SECONDS = 4;              // the moment of an animation shown in the history

    #canvas;
    #pixels = new ImageData(PixelDisplay.WIDTH, PixelDisplay.HEIGHT);   // the current frame, RGBA (alpha unused)
    #buffer = new OffscreenCanvas(PixelDisplay.WIDTH, PixelDisplay.HEIGHT); // the frame scaled up and blurred: the glow
    #frame = PixelDisplay.#createFrame(this.#pixels);
    #animation;  // the registered animation object
    #scene;      // { seed, sprite }
    #draw;       // its drawing function for this run, from animation.create()
    #raf;
    #startedAt;
    #lastDraw = 0;

    constructor(canvas) {
        this.#canvas = canvas;
    }

    // Plays the animation as scene { seed, sprite }; the same scene keeps running instead of starting over
    start(animation, scene) {
        const same = this.#raf && animation === this.#animation && scene.seed === this.#scene.seed && scene.sprite === this.#scene.sprite;
        if (same) return;
        this.stop();
        this.#animation = animation;
        this.#scene = scene;
        this.#draw = animation.create(this.#frame, scene);
        this.#canvas.setAttribute("aria-label", animation.name);
        this.#startedAt = performance.now();
        this.#raf = requestAnimationFrame(this.#tick);
    }

    stop() {
        cancelAnimationFrame(this.#raf);
        this.#raf = undefined;
        this.#animation = undefined;
    }

    // One still frame of the animation on the canvas (history previews): LEDs of `cell` canvas pixels, no glow
    static snapshot(canvas, animation, scene, cell = 4) {
        const pixels = new ImageData(PixelDisplay.WIDTH, PixelDisplay.HEIGHT);
        const frame = PixelDisplay.#createFrame(pixels);
        animation.create(frame, scene)(PixelDisplay.PREVIEW_SECONDS);
        canvas.width = PixelDisplay.WIDTH * cell;
        canvas.height = PixelDisplay.HEIGHT * cell;
        PixelDisplay.#paintLeds(canvas, pixels);
    }

    #tick = now => {
        this.#raf = requestAnimationFrame(this.#tick);
        if (now - this.#lastDraw < 1000 / PixelDisplay.FPS - 2) return;
        this.#lastDraw = now;
        this.#frame.clear();
        // the first frame's time can be a little before start() was called
        this.#draw(Math.max(0, now - this.#startedAt) / 1000);

        const {WIDTH, HEIGHT} = PixelDisplay;
        const canvas = this.#canvas;
        const width = Math.round(canvas.clientWidth * devicePixelRatio);
        if (!width) return; // hidden
        if (canvas.width !== width) {
            canvas.width = width;
            canvas.height = Math.round(width * HEIGHT / WIDTH);
        }
        PixelDisplay.#paintLeds(canvas, this.#pixels);
        if (!document.body.classList.contains("calm")) this.#paintGlow();
    };

    // One rounded dot per LED
    static #paintLeds(canvas, pixels) {
        const {WIDTH, HEIGHT, OFF, DARK} = PixelDisplay;
        const ctx = canvas.getContext("2d");
        const cell = canvas.width / WIDTH;
        const size = cell * .8;
        const radius = cell * .18;
        const data = pixels.data;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        for (let y = 0; y < HEIGHT; y++) {
            for (let x = 0; x < WIDTH; x++) {
                const i = (y * WIDTH + x) * 4;
                const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
                ctx.fillStyle = Math.max(r, g, b) < DARK ? OFF : `rgb(${r} ${g} ${b})`;
                ctx.beginPath();
                ctx.roundRect(x * cell + (cell - size) / 2, y * cell + (cell - size) / 2, size, size, radius);
                ctx.fill();
            }
        }
    }

    // The glow (effects on): the frame scaled up, blurred and added on top of the LEDs
    #paintGlow() {
        const canvas = this.#canvas;
        const ctx = canvas.getContext("2d");
        this.#buffer.getContext("2d").putImageData(this.#pixels, 0, 0);
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = .5;
        ctx.filter = `blur(${canvas.width / PixelDisplay.WIDTH * .7}px)`;
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(this.#buffer, 0, 0, canvas.width, canvas.height);
        ctx.restore();
    }

    // What an animation draws with: coordinates are LEDs (0..51, 0..15, fractions are cut off), colors are
    // [r, g, b] with 0..255; anything outside the bar is ignored
    static #createFrame(pixels) {
        const {WIDTH, HEIGHT} = PixelDisplay;
        const data = pixels.data;
        const index = (x, y) => (x < 0 || y < 0 || x >= WIDTH || y >= HEIGHT) ? -1 : (Math.floor(y) * WIDTH + Math.floor(x)) * 4;
        return {
            width: WIDTH,
            height: HEIGHT,
            set(x, y, [r, g, b]) {
                const i = index(x, y);
                if (i < 0) return;
                data[i] = r;
                data[i + 1] = g;
                data[i + 2] = b;
                data[i + 3] = 255;
            },
            get(x, y) {
                const i = index(x, y);
                return i < 0 ? [0, 0, 0] : [data[i], data[i + 1], data[i + 2]];
            },
            // blend `color` over what is there; amount 0 (nothing) .. 1 (just the color)
            mix(x, y, color, amount) {
                const old = this.get(x, y);
                this.set(x, y, old.map((value, c) => value + (color[c] - value) * amount));
            },
            // keep the brighter of the two, per channel (for lights on top of the sky)
            lighten(x, y, color) {
                const old = this.get(x, y);
                this.set(x, y, old.map((value, c) => Math.max(value, color[c])));
            },
            // draw a sprite: one string per row, characters looked up in `colors` (others are see-through)
            sprite(left, top, rows, colors) {
                rows.forEach((row, y) => [...row].forEach((character, x) => {
                    if (colors[character]) this.set(left + x, top + y, colors[character]);
                }));
            },
            // a sprite with a dark outline around it (LEDs off), so it stands out from busy backgrounds
            figure(left, top, rows, colors, outline = [0, 0, 0]) {
                rows.forEach((row, y) => [...row].forEach((character, x) => {
                    if (!colors[character]) return;
                    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
                        if (!colors[rows[y + dy]?.[x + dx] ?? "."]) this.set(left + x + dx, top + y + dy, outline);
                    }
                }));
                this.sprite(left, top, rows, colors);
            },
            clear() {
                data.fill(0);
            },
        };
    }
}

// Same pseudo random number 0..1 for the same integers: lets animations place things at random without keeping state
PixelDisplay.hash = (...numbers) => {
    let h = 2166136261;
    for (const n of numbers) {
        h = Math.imul(h ^ (n | 0), 16777619);
        h ^= h >>> 13;
    }
    h = Math.imul(h, 0x5bd1e995);
    h ^= h >>> 15;
    return (h >>> 0) / 4294967296;
};

globalThis.PixelDisplay = PixelDisplay;
