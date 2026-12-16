// Flappy Bird — HD 1920x1080, crisp pixel art.
// Gameplay/physics/sprite-slicing adapted from github.com/noanonoa/flappy-bird
// Original units: canvas 300x500 (playfield 276x228 over a 112px ground).
// HD scale 3x in a 1920x1080 backing store, tiling/stretching horizontally
// so the playfield fills the full frame. Everything drawn with nearest-neighbor.

const cvs = document.getElementById('gameCanvas');
const ctx = cvs.getContext('2d');
ctx.imageSmoothingEnabled = false;

const SCALE = 3;                       // integer multiplier (spec item 4)
const S = (px) => Math.round(px * SCALE);

// --- HD canvas backing resolution (spec item 1) ---
// cvs is 1920x1080 in index.html.

// Original (1x) dimensions from reference
const ORIG = {
    WIDTH: 300, HEIGHT: 500,
    BG_W: 276, BG_H: 228, BG_DX: 0.2,
    GROUND_W: 224, GROUND_H: 112, GROUND_DX: 2,
    PIPE_SRC_W: 26, PIPE_SRC_H: 160, PIPE_W: 55, PIPE_H: 300,
    PIPE_GAP: 85, PIPE_DX: 2, PIPE_MIN_Y: -260, PIPE_MAX_Y: -40,
    BIRD_W: 34, BIRD_H: 24, BIRD_R: 12,
    BIRD_X: 50, BIRD_Y: 160, FLY: 5.25, GRAVITY: 0.32,
    SCORE_W: 15, SCORE_H: 25,
};

const W = cvs.width, H = cvs.height;

const DEGREE = Math.PI / 180;

const SFX_SCORE = new Audio(); SFX_SCORE.src = 'audio/sfx_point.wav';
const SFX_FLAP = new Audio(); SFX_FLAP.src = 'audio/sfx_wing.wav';
const SFX_COLLISION = new Audio(); SFX_COLLISION.src = 'audio/sfx_hit.wav';
const SFX_FALL = new Audio(); SFX_FALL.src = 'audio/sfx_die.wav';
const SFX_SWOOSH = new Audio(); SFX_SWOOSH.src = 'audio/sfx_swooshing.wav';

const theme1 = new Image(); theme1.src = 'img/og-theme.png';
const theme2 = new Image(); theme2.src = 'img/og-theme-2.png';

let frame = 0;

const gameState = { current: 0, getReady: 0, play: 1, gameOver: 2 };

// HD (scaled) derived sizes
const GROUND_H = S(ORIG.GROUND_H);              // 448
const PLAY_TOP = 0;
const PLAY_BOTTOM = H - GROUND_H;               // ground line y
const PLAY_H_1X = H / SCALE;                    // 270 in 1x units (stretch from 228)

function drawSprite(src, sx, sy, sw, sh, dx, dy, dw, dh) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(src, sx, sy, sw, sh, dx, dy, dw, dh);
}

// ---------------- Background ----------------
const bg = {
    imgX: 0, imgY: 0, width: ORIG.BG_W, height: ORIG.BG_H, dx: ORIG.BG_DX,
    x: 0, // HD px, scrolls slowly, wraps by tile width
    tileW: S(ORIG.BG_W), tileH: PLAY_BOTTOM, // stretched vertically to fill playfield
    render() {
        let x = this.x;
        while (x < W) {
            for (const dy of [0]) {
                drawSprite(theme1, this.imgX, this.imgY, this.width, this.height,
                    Math.round(x), dy, this.tileW, this.tileH);
            }
            x += this.tileW;
        }
        // cover left edge when x < 0
        if (this.x < 0) {
            drawSprite(theme1, this.imgX, this.imgY, this.width, this.height,
                Math.round(this.x), 0, this.tileW, this.tileH);
        }
    },
    position() {
        if (gameState.current === gameState.getReady) this.x = 0;
        if (gameState.current === gameState.play) {
            this.x = (this.x - S(this.dx)) % this.tileW;
        }
    }
};

// ---------------- Pipes ----------------
const pipes = {
    top: { imgX: 56, imgY: 323 },
    bot: { imgX: 84, imgY: 323 },
    srcW: ORIG.PIPE_SRC_W, srcH: ORIG.PIPE_SRC_H,
    w: S(ORIG.PIPE_W), h: S(ORIG.PIPE_H),
    gap: S(ORIG.PIPE_GAP), dx: S(ORIG.PIPE_DX),
    minY: S(ORIG.PIPE_MIN_Y), maxY: S(ORIG.PIPE_MAX_Y),
    pipeGenerator: [],
    reset() { this.pipeGenerator = []; },
    render() {
        for (const pipe of this.pipeGenerator) {
            const topPipeY = pipe.y;
            const bottomPipeY = pipe.y + this.gap + this.h;
            drawSprite(theme2, this.top.imgX, this.top.imgY, this.srcW, this.srcH,
                Math.round(pipe.x), Math.round(topPipeY), this.w, this.h);
            drawSprite(theme2, this.bot.imgX, this.bot.imgY, this.srcW, this.srcH,
                Math.round(pipe.x), Math.round(bottomPipeY), this.w, this.h);
        }
    },
    position() {
        if (gameState.current !== gameState.play) return;
        if (frame % 100 === 0) {
            this.pipeGenerator.push({
                x: W,
                y: Math.floor((Math.random() * (this.maxY - this.minY + 1)) + this.minY)
            });
        }
        for (let i = 0; i < this.pipeGenerator.length; i++) {
            const pg = this.pipeGenerator[i];
            const b = {
                left: bird.x - bird.r, right: bird.x + bird.r,
                top: bird.y - bird.r, bottom: bird.y + bird.r,
            };
            const p = {
                top: { top: pg.y, bottom: pg.y + this.h },
                bot: { top: pg.y + this.h + this.gap, bottom: pg.y + this.h * 2 + this.gap },
                left: pg.x, right: pg.x + this.w
            };
            pg.x -= this.dx;
            if (pg.x < -this.w) {
                this.pipeGenerator.shift();
                score.current++;
                SFX_SCORE.play();
            }
            if (b.left < p.right && b.right > p.left &&
                b.top < p.top.bottom && b.bottom > p.top.top) {
                gameState.current = gameState.gameOver;
                SFX_COLLISION.play();
            }
            if (b.left < p.right && b.right > p.left &&
                b.top < p.bot.bottom && b.bottom > p.bot.top) {
                gameState.current = gameState.gameOver;
                SFX_COLLISION.play();
            }
        }
    }
};

// ---------------- Ground ----------------
const ground = {
    imgX: 276, imgY: 0, width: ORIG.GROUND_W, height: ORIG.GROUND_H,
    x: 0, y: PLAY_BOTTOM,
    tileW: S(ORIG.GROUND_W), tileH: GROUND_H, dx: ORIG.GROUND_DX,
    render() {
        let x = this.x;
        while (x < W) {
            drawSprite(theme1, this.imgX, this.imgY, this.width, this.height,
                Math.round(x), this.y, this.tileW, this.tileH);
            x += this.tileW;
        }
        if (this.x < 0) {
            drawSprite(theme1, this.imgX, this.imgY, this.width, this.height,
                Math.round(this.x), this.y, this.tileW, this.tileH);
        }
    },
    position() {
        if (gameState.current === gameState.getReady) this.x = 0;
        if (gameState.current === gameState.play) {
            this.x = (this.x - S(this.dx)) % (this.tileW / 2);
        }
    }
};

// ---------------- Score number map (from theme2) ----------------
const map = [
    { imgX: 496, imgY: 60,  width: 12, height: 18 }, // 0
    { imgX: 135, imgY: 455, width: 10, height: 18 }, // 1
    { imgX: 292, imgY: 160, width: 12, height: 18 }, // 2
    { imgX: 306, imgY: 160, width: 12, height: 18 }, // 3
    { imgX: 320, imgY: 160, width: 12, height: 18 }, // 4
    { imgX: 334, imgY: 160, width: 12, height: 18 }, // 5
    { imgX: 292, imgY: 184, width: 12, height: 18 }, // 6
    { imgX: 306, imgY: 184, width: 12, height: 18 }, // 7
    { imgX: 320, imgY: 184, width: 12, height: 18 }, // 8
    { imgX: 334, imgY: 184, width: 12, height: 18 }, // 9
];

const score = {
    current: 0,
    x: W / 2,
    y: S(40),
    w: S(ORIG.SCORE_W), h: S(ORIG.SCORE_H),
    reset() { this.current = 0; },
    render() {
        if (gameState.current !== gameState.play &&
            gameState.current !== gameState.gameOver) return;
        const str = this.current.toString();
        const ones = str.charAt(str.length - 1);
        const tens = str.charAt(str.length - 2);
        const hundreds = str.charAt(str.length - 3);
        if (this.current >= 1000) {
            gameState.current = gameState.gameOver;
        } else if (this.current >= 100) {
            drawSprite(theme2, map[ones].imgX, map[ones].imgY, map[ones].width, map[ones].height,
                (this.x - this.w / 2) + this.w + S(3), this.y, this.w, this.h);
            drawSprite(theme2, map[tens].imgX, map[tens].imgY, map[tens].width, map[tens].height,
                (this.x - this.w / 2), this.y, this.w, this.h);
            drawSprite(theme2, map[hundreds].imgX, map[hundreds].imgY, map[hundreds].width, map[hundreds].height,
                (this.x - this.w / 2) - this.w - S(3), this.y, this.w, this.h);
        } else if (this.current >= 10) {
            drawSprite(theme2, map[ones].imgX, map[ones].imgY, map[ones].width, map[ones].height,
                (this.x - this.w / 2) + (this.w / 2) + S(3), this.y, this.w, this.h);
            drawSprite(theme2, map[tens].imgX, map[tens].imgY, map[tens].width, map[tens].height,
                (this.x - this.w / 2) - (this.w / 2) - S(3), this.y, this.w, this.h);
        } else {
            drawSprite(theme2, map[ones].imgX, map[ones].imgY, map[ones].width, map[ones].height,
                this.x - this.w / 2, this.y, this.w, this.h);
        }
    }
};

// ---------------- Bird (yellow) ----------------
const bird = {
    animation: [
        { imgX: 276, imgY: 114 },
        { imgX: 276, imgY: 140 },
        { imgX: 276, imgY: 166 },
        { imgX: 276, imgY: 140 },
    ],
    fr: 0,
    width: ORIG.BIRD_W, height: ORIG.BIRD_H,
    x: S(ORIG.BIRD_X) + 300,                 // nudge right for wide HD frame
    y: 0,                                    // set to READY_Y below
    w: S(ORIG.BIRD_W), h: S(ORIG.BIRD_H),
    r: S(ORIG.BIRD_R),
    fly: S(ORIG.FLY), gravity: S(ORIG.GRAVITY),
    velocity: 0, rotation: 0,
    render() {
        const f = this.animation[this.fr];
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.rotation);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(theme1, f.imgX, f.imgY, this.width, this.height,
            -this.w / 2, -this.h / 2, this.w, this.h);
        ctx.restore();
    },
    flap() { this.velocity = -this.fly; },
    position() {
        if (gameState.current === gameState.getReady) {
            this.y = READY_Y;
            this.rotation = 0;
            if (frame % 20 === 0) this.fr += 1;
            if (this.fr > this.animation.length - 1) this.fr = 0;
        } else {
            if (frame % 4 === 0) this.fr += 1;
            if (this.fr > this.animation.length - 1) this.fr = 0;
            this.velocity += this.gravity;
            this.y += this.velocity;
            if (this.velocity <= this.fly) {
                this.rotation = -15 * DEGREE;
            } else if (this.velocity >= this.fly + S(2)) {
                this.rotation = 70 * DEGREE;
                this.fr = 1;
            } else {
                this.rotation = 0;
            }
            if (this.y + this.h / 2 >= PLAY_BOTTOM) {
                this.y = PLAY_BOTTOM - this.h / 2;
                this.fr = 2;
                this.rotation = 70 * DEGREE;
                if (gameState.current === gameState.play) {
                    gameState.current = gameState.gameOver;
                    SFX_FALL.play();
                }
            }
            if (this.y - this.h / 2 <= 0) this.y = this.r;
        }
    }
};
// Reference bird Y (160 of 388 playfield = 41%). Map to HD playfield height.
const READY_Y = Math.round((ORIG.BIRD_Y / (ORIG.HEIGHT - ORIG.GROUND_H)) * PLAY_BOTTOM);
bird.y = READY_Y;

// ---------------- Get Ready / Game Over panels ----------------
const getReady = {
    imgX: 0, imgY: 228, width: 174, height: 160,
    w: S(174), h: S(160),
    get x() { return W / 2 - this.w / 2; },
    get y() { return Math.round((PLAY_BOTTOM - this.h) / 2); },
    render() {
        if (gameState.current === gameState.getReady) {
            drawSprite(theme1, this.imgX, this.imgY, this.width, this.height,
                Math.round(this.x), Math.round(this.y), this.w, this.h);
        }
    }
};

const gameOver = {
    imgX: 174, imgY: 228, width: 226, height: 158,
    w: S(226), h: S(160),
    get x() { return W / 2 - this.w / 2; },
    get y() { return Math.round((PLAY_BOTTOM - this.h) / 2); },
    render() {
        if (gameState.current === gameState.gameOver) {
            drawSprite(theme1, this.imgX, this.imgY, this.width, this.height,
                Math.round(this.x), Math.round(this.y), this.w, this.h);
        }
    }
};

// ---------------- Main loop (draw then update, like reference) ----------------
function draw() {
    ctx.fillStyle = '#70c5ce';
    ctx.fillRect(0, 0, W, H);
    bg.render();
    pipes.render();
    ground.render();
    score.render();
    bird.render();
    getReady.render();
    gameOver.render();
}

function update() {
    bird.position();
    bg.position();
    pipes.position();
    ground.position();
}

function loop() {
    draw();
    update();
    frame++;
}

setInterval(loop, 17);

// ---------------- Input ----------------
function handleTap() {
    if (gameState.current === gameState.getReady) {
        gameState.current = gameState.play;
    }
    if (gameState.current === gameState.play) {
        bird.flap();
        SFX_FLAP.play();
    }
    if (gameState.current === gameState.gameOver) {
        pipes.reset();
        score.reset();
        gameState.current = gameState.getReady;
        SFX_SWOOSH.play();
    }
}

cvs.addEventListener('click', handleTap);
document.body.addEventListener('keydown', (e) => {
    if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        handleTap();
    }
});

// webOS Magic Remote support
document.addEventListener('keydown', (e) => {
    // webOS typically maps select/enter to 'Enter' or 'Space'
    // Magic Remote pointer clicks are typically handled by click
    if (e.key === 'Enter' || e.key === 'Space') {
        handleTap();
    }
});
