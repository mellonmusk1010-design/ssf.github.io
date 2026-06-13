const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const moneyText = document.getElementById('moneyText');
const stageText = document.getElementById('stageText');
const timeBar = document.getElementById('timeBar');
const tipText = document.getElementById('tipText');
const messageBox = document.getElementById('messageBox');
const startScreen = document.getElementById('startScreen');
const endScreen = document.getElementById('endScreen');
const endTitle = document.getElementById('endTitle');
const endText = document.getElementById('endText');
const startButton = document.getElementById('startButton');
const restartButton = document.getElementById('restartButton');
const battleButton = document.getElementById('battleButton');
const weaponCards = [...document.querySelectorAll('.weapon-card')];

// 게임판 기본 설정
const ROWS = 5;
const COLS = 9;
const UI_H = 136;
const FIELD_RIGHT_GAP = 70;
const ROW_LEFT_RATE = [0.53, 0.44, 0.35, 0.25, 0.17];
const PREP_TIME = 22000;
const BATTLE_TIME = 36000;
const START_MONEY = 280;
const MAX_STAGE = 5;

let w = 0;
let h = 0;
let gridY = 0;
let cellH = 0;

let mode = 'start';
let stage = 1;
let money = START_MONEY;
let timer = PREP_TIME;
let spawnTimer = 0;
let selectedWeapon = 'gun';
let message = '';
let messageTime = 0;
let gameEnded = false;
let lastTime = 0;

let pandas = [];
let monsters = [];
let bullets = [];
let effects = [];

// 무기별 능력치
const WEAPONS = {
    gun: {
        name: '총',
        short: '총',
        cost: 65,
        hp: 180,
        range: 560,
        damage: 34,
        cooldown: 900,
        color: '#E8653E',
        desc: '장거리 공격',
    },
    sword: {
        name: '검',
        short: '검',
        cost: 55,
        hp: 250,
        range: 95,
        damage: 58,
        cooldown: 720,
        color: '#66C7F4',
        desc: '근거리 공격',
    },
    shield: {
        name: '방패',
        short: '방패',
        cost: 45,
        hp: 620,
        range: 0,
        damage: 0,
        cooldown: 0,
        color: '#87B95F',
        desc: '방어 담당',
    },
};

const WEAPON_KEYS = Object.keys(WEAPONS);

// 이미지를 불러오는 함수
function makeImage(src) {
    const img = new Image();
    img.loaded = false;
    img.onload = () => { img.loaded = true; };
    img.onerror = () => { img.loaded = false; };
    img.src = src;
    return img;
}

const images = {
    bg: makeImage('바뀐 배경.png'),
    panda: makeImage('래서판다.png'),
    monster: makeImage('몬스터.png'),
    ending: makeImage('엔딩.webp'),
};

// 화면 크기에 맞게 게임판 크기 조절
function resize() {
    w = Math.max(900, window.innerWidth);
    h = Math.max(560, window.innerHeight);
    canvas.width = w;
    canvas.height = h;

    gridY = UI_H + 34;
    cellH = Math.floor((h - gridY - 46) / ROWS);

    pandas.forEach(panda => {
        panda.x = cellX(panda.col, panda.row);
        panda.y = cellY(panda.row);
    });

    monsters.forEach(monster => {
        monster.y = cellY(monster.row);
    });
}

// 배경의 운동장 모양에 맞춰 줄마다 시작 위치를 다르게 잡는다.
function rowStartX(row) {
    const x = w * ROW_LEFT_RATE[row];
    return Math.max(250, Math.min(x, w - 360));
}

function rowWidth(row) {
    return Math.max(360, w - rowStartX(row) - FIELD_RIGHT_GAP);
}

function cellWidth(row) {
    return rowWidth(row) / COLS;
}

function cellX(col, row) {
    return rowStartX(row) + col * cellWidth(row) + cellWidth(row) / 2;
}

function cellY(row) {
    return gridY + row * cellH + cellH / 2;
}

// 처음 실행될 때 필요한 이벤트 연결
function startGame() {
    resize();
    window.addEventListener('resize', resize);
    canvas.addEventListener('pointerdown', onPointerDown);
    startButton.addEventListener('click', startPrep);
    restartButton.addEventListener('click', reset);
    battleButton.addEventListener('click', beginBattle);
    weaponCards.forEach(card => {
        card.addEventListener('click', () => {
            selectedWeapon = card.dataset.weapon;
            updateUi();
        });
    });
    setMessage('시작 버튼을 눌러 주세요.');
    updateUi();
    requestAnimationFrame(loop);
}

function startPrep() {
    mode = 'prep';
    timer = PREP_TIME;
    startScreen.classList.add('hidden');
    setMessage('준비 시간입니다. 방어 인원을 배치하세요.');
    updateUi();
}

function onPointerDown(e) {
    if (gameEnded) {
        reset();
        return;
    }

    const rect = canvas.getBoundingClientRect();
    const mx = (e.clientX - rect.left) * (canvas.width / rect.width);
    const my = (e.clientY - rect.top) * (canvas.height / rect.height);

    // 시작 화면에서는 시작 버튼만 확인한다.
    if (mode === 'start') {
        if (mx >= w / 2 - 110 && mx <= w / 2 + 110 && my >= h / 2 + 88 && my <= h / 2 + 138) {
            mode = 'prep';
            timer = PREP_TIME;
            setMessage('준비 시간입니다. 방어 인원을 배치하세요.');
        }
        return;
    }

    if (handleUi(mx, my)) return;
    if (mode !== 'prep') {
        setMessage('전투 중에는 배치할 수 없습니다.');
        return;
    }

    const cell = getCell(mx, my);
    if (!cell) return;
    const already = pandas.some(d => d.row === cell.row && d.col === cell.col);
    const cfg = WEAPONS[selectedWeapon];

    // 이미 레서판다가 있는 칸을 누르면 강화한다.
    if (already) {
        const target = pandas.find(d => d.row === cell.row && d.col === cell.col);
        const upgradeCost = 45 + target.level * 25;
        if (money < upgradeCost) {
            setMessage('강화할 돈이 부족합니다.');
            return;
        }
        money -= upgradeCost;
        target.level += 1;
        target.maxHp += 55;
        target.hp = target.maxHp;
        target.damage = Math.round(target.damage * 1.18 + 6);
        setMessage(`${target.name} 강화 완료!`);
        return;
    }

    if (money < cfg.cost) {
        setMessage('돈이 부족합니다.');
        return;
    }

    // 빈 칸이면 선택한 무기를 가진 레서판다를 배치한다.
    money -= cfg.cost;
    pandas.push({
        type: selectedWeapon,
        name: cfg.name,
        row: cell.row,
        col: cell.col,
        x: cellX(cell.col, cell.row),
        y: cellY(cell.row),
        hp: cfg.hp,
        maxHp: cfg.hp,
        range: cfg.range,
        damage: cfg.damage,
        cooldown: cfg.cooldown,
        attackTimer: 250,
        anim: 0,
        level: 1,
    });
}

function handleUi(mx, my) {
    if (my > UI_H) return false;

    for (let i = 0; i < WEAPON_KEYS.length; i++) {
        const x = 190 + i * 152;
        if (mx >= x && mx <= x + 136 && my >= 50 && my <= 118) {
            selectedWeapon = WEAPON_KEYS[i];
            return true;
        }
    }

    if (mode === 'prep' && mx >= w - 190 && mx <= w - 30 && my >= 72 && my <= 116) {
        beginBattle();
        return true;
    }

    return my < UI_H;
}

function getCell(mx, my) {
    const row = Math.floor((my - gridY) / cellH);
    if (row < 0 || row >= ROWS) return null;

    const col = Math.floor((mx - rowStartX(row)) / cellWidth(row));
    if (col < 0 || col >= COLS) return null;

    return { row, col };
}

function beginBattle() {
    // 준비 시간이 끝나면 전투 모드로 바뀐다.
    mode = 'battle';
    timer = BATTLE_TIME;
    spawnTimer = 900;
    setMessage(`${stage}단계 방어 시작`);
}

function beginPrep() {
    // 한 단계를 막으면 다음 단계 준비 시간으로 넘어간다.
    stage += 1;
    if (stage > MAX_STAGE) {
        gameEnded = true;
        mode = 'win';
        setMessage('엔딩: 레서판다 숲을 지켰습니다!');
        return;
    }
    mode = 'prep';
    timer = PREP_TIME;
    money += 145 + stage * 35;
    monsters = [];
    bullets = [];
    effects = [];
    pandas.forEach(d => {
        d.hp = Math.min(d.maxHp, d.hp + 120);
    });
    setMessage(`${stage}단계 준비 시간입니다.`);
}

function reset() {
    // 게임을 처음 상태로 되돌린다.
    mode = 'start';
    stage = 1;
    money = START_MONEY;
    timer = PREP_TIME;
    spawnTimer = 0;
    selectedWeapon = 'gun';
    gameEnded = false;
    pandas = [];
    monsters = [];
    bullets = [];
    effects = [];
    setMessage('시작 버튼을 눌러 주세요.');
}

function setMessage(text) {
    message = text;
    messageTime = 2600;
}

function loop(now) {
    const dt = Math.min(40, now - lastTime || 16);
    lastTime = now;
    update(dt);
    draw();
    requestAnimationFrame(loop);
}

function update(dt) {
    // 시작 화면과 엔딩 화면에서는 게임 시간이 흐르지 않는다.
    if (gameEnded || mode === 'start') return;

    if (messageTime > 0) messageTime -= dt;
    timer -= dt;

    if (mode === 'prep' && timer <= 0) beginBattle();
    if (mode === 'battle') {
        updateBattle(dt);
        if (timer <= 0 && monsters.length === 0) beginPrep();
    }

    effects = effects.filter(f => {
        f.life -= dt;
        return f.life > 0;
    });
}

function updateBattle(dt) {
    // 일정 시간마다 몬스터를 생성한다.
    spawnTimer -= dt;
    if (spawnTimer <= 0 && timer > 2500) {
        spawnMonster();
        const next = 3100 - stage * 220 + Math.random() * 1300;
        spawnTimer = Math.max(1250, next);
    }

    // 레서판다가 같은 줄에 있는 몬스터를 공격한다.
    for (const d of pandas) {
        d.attackTimer -= dt;
        d.anim = Math.max(0, d.anim - dt / 180);
        if (d.type === 'shield') continue;

        const target = monsters
            .filter(e => e.row === d.row && e.x > d.x - 20 && e.x - d.x <= d.range)
            .sort((a, b) => a.x - b.x)[0];

        if (!target || d.attackTimer > 0) continue;

        if (d.type === 'gun') {
            bullets.push({
                x: d.x + 24,
                y: d.y - 10,
                row: d.row,
                vx: 10,
                damage: d.damage,
                life: 1400,
            });
            effects.push({ kind: 'flash', x: d.x + 30, y: d.y - 12, life: 130, maxLife: 130 });
        } else if (d.type === 'sword') {
            target.hp -= d.damage;
            d.anim = 1;
            effects.push({ kind: 'slash', x: d.x + 34, y: d.y - 6, life: 190, maxLife: 190 });
            if (target.hp <= 0) killMonster(target);
        }
        d.attackTimer = Math.max(260, d.cooldown - d.level * 35);
    }

    // 총알이 몬스터에게 닿으면 데미지를 준다.
    for (const b of bullets) {
        b.x += b.vx * (dt / 16);
        b.life -= dt;
        const hit = monsters.find(e => e.row === b.row && b.x > e.x && b.x < e.x + e.w);
        if (hit) {
            hit.hp -= b.damage;
            b.life = 0;
            effects.push({ kind: 'hit', x: b.x, y: b.y, life: 160, maxLife: 160 });
            if (hit.hp <= 0) killMonster(hit);
        }
    }
    bullets = bullets.filter(b => b.life > 0 && b.x < w + 40);

    // 몬스터는 앞으로 이동하고, 가까운 레서판다가 있으면 공격한다.
    for (const e of monsters) {
        const target = pandas
            .filter(d => d.row === e.row && Math.abs(e.x - d.x) < 50)
            .sort((a, b) => b.col - a.col)[0];

        if (target) {
            e.attackTimer -= dt;
            e.anim = Math.max(0, e.anim - dt / 160);
            if (e.attackTimer <= 0) {
                target.hp -= e.damage;
                e.attackTimer = e.cooldown;
                e.anim = 1;
                effects.push({ kind: 'bite', x: target.x, y: target.y, life: 150, maxLife: 150 });
                if (target.hp <= 0) target.dead = true;
            }
        } else {
            e.x -= e.speed * (dt / 16);
        }

        if (e.x < rowStartX(e.row) - 70) {
            gameEnded = true;
            mode = 'lose';
            setMessage('담비들이 숲으로 들어왔습니다.');
        }
    }

    pandas = pandas.filter(d => !d.dead);
    monsters = monsters.filter(e => !e.dead);
}

function spawnMonster() {
    // 단계가 올라갈수록 몬스터가 조금 더 강해진다.
    const row = Math.floor(Math.random() * ROWS);
    const hard = stage >= 3 && Math.random() < stage * 0.08;
    const hp = hard ? 160 + stage * 30 : 82 + stage * 18;
    monsters.push({
        row,
        x: w + 40,
        y: cellY(row),
        w: hard ? 72 : 60,
        h: hard ? 86 : 76,
        hp,
        maxHp: hp,
        speed: hard ? 0.34 + stage * 0.035 : 0.42 + stage * 0.035,
        damage: hard ? 25 + stage * 3 : 14 + stage * 2,
        cooldown: hard ? 850 : 760,
        attackTimer: 350,
        hard,
        anim: 0,
    });
}

function killMonster(monster) {
    // 몬스터를 잡으면 재화를 얻는다.
    if (monster.dead) return;
    monster.dead = true;
    const gain = monster.hard ? 65 : 42;
    money += gain;
    effects.push({ kind: 'coin', x: monster.x, y: monster.y - 30, life: 700, maxLife: 700, text: `+${gain}` });
}

function draw() {
    // 매 프레임마다 화면 전체를 다시 그린다.
    ctx.clearRect(0, 0, w, h);
    drawBackground();
    drawGrid();
    drawPandas();
    drawMonsters();
    drawBullets();
    drawEffects();
    drawUi();
    if (mode === 'start') drawStartScreen();
    if (gameEnded) drawEnding();
}

function drawBackground() {
    // 새로 넣은 배경 이미지가 있으면 그 이미지를 사용한다.
    if (images.bg.loaded) {
        ctx.drawImage(images.bg, 0, 0, w, h);
        ctx.fillStyle = 'rgba(8, 14, 10, 0.18)';
        ctx.fillRect(0, UI_H, w, h - UI_H);
        ctx.fillStyle = 'rgba(255, 248, 220, 0.10)';
        ctx.fillRect(0, UI_H, w, h - UI_H);
    } else {
        const grad = ctx.createLinearGradient(0, UI_H, 0, h);
        grad.addColorStop(0, '#87BE61');
        grad.addColorStop(1, '#456D35');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
    }
}

function drawGrid() {
    // 배치 가능한 칸을 그린다.
    ctx.save();
    for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
            const nowCellW = cellWidth(r);
            const x = rowStartX(r) + c * nowCellW;
            const y = gridY + r * cellH;
            ctx.fillStyle = (r + c) % 2 === 0 ? 'rgba(44, 91, 55, 0.28)' : 'rgba(30, 69, 43, 0.22)';
            roundRect(x + 4, y + 4, nowCellW - 8, cellH - 8, 8, true);
            ctx.strokeStyle = 'rgba(237, 224, 174, 0.22)';
            ctx.lineWidth = 1;
            roundRect(x + 4, y + 4, nowCellW - 8, cellH - 8, 8, false);
        }
    }
    ctx.restore();
}

function drawUi() {
    // 상단 정보창과 장비 선택창을 그린다.
    const topGrad = ctx.createLinearGradient(0, 0, 0, UI_H);
    topGrad.addColorStop(0, '#151B21');
    topGrad.addColorStop(0.55, '#222B34');
    topGrad.addColorStop(1, '#101419');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, w, UI_H);
    ctx.fillStyle = 'rgba(242, 213, 119, 0.9)';
    ctx.fillRect(0, 0, w, 3);
    ctx.fillStyle = '#0A0D11';
    ctx.fillRect(0, UI_H - 8, w, 8);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
    roundRect(18, 18, 142, 98, 12, true);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    roundRect(18, 18, 142, 98, 12, false);

    ctx.fillStyle = '#F2F2F2';
    ctx.font = 'bold 23px Arial';
    ctx.fillText('레서판다 방어 작전', 24, 36);

    ctx.font = 'bold 17px Arial';
    ctx.fillStyle = '#F5D56E';
    ctx.fillText(`재화 ${money}`, 28, 70);
    ctx.fillStyle = '#BFD7EA';
    ctx.fillText(`단계 ${stage}/${MAX_STAGE}`, 28, 98);

    const timePct = Math.max(0, timer / (mode === 'prep' ? PREP_TIME : BATTLE_TIME));
    ctx.fillStyle = '#0C1014';
    roundRect(28, 110, 126, 11, 5, true);
    ctx.fillStyle = mode === 'prep' ? '#78D66D' : '#E85E45';
    roundRect(30, 112, 122 * timePct, 7, 4, true);

    ctx.fillStyle = '#D8DEE6';
    ctx.font = 'bold 14px Arial';
    ctx.fillText('장비 선택', 190, 33);

    for (let i = 0; i < WEAPON_KEYS.length; i++) {
        const key = WEAPON_KEYS[i];
        const cfg = WEAPONS[key];
        const x = 190 + i * 152;
        const isSelected = selectedWeapon === key;
        const canBuy = money >= cfg.cost;

        ctx.fillStyle = isSelected ? '#34475E' : '#20272F';
        roundRect(x, 50, 136, 68, 10, true);
        ctx.fillStyle = isSelected ? '#F5D56E' : '#4C5663';
        roundRect(x + 8, 56, 120, 4, 2, true);
        ctx.strokeStyle = isSelected ? '#E8F3FF' : 'rgba(255,255,255,0.13)';
        ctx.lineWidth = isSelected ? 2.5 : 1.5;
        roundRect(x, 50, 136, 68, 10, false);

        ctx.globalAlpha = canBuy ? 1 : 0.45;
        drawTypeIcon(key, x + 22, 83, 0.6);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 16px Arial';
        ctx.fillText(cfg.short, x + 50, 74);
        ctx.fillStyle = canBuy ? '#FFD15A' : '#FF8888';
        ctx.font = '13px Arial';
        ctx.fillText(`비용 ${cfg.cost}`, x + 50, 96);
        ctx.globalAlpha = 1;
    }

    if (mode === 'prep') {
        const btnGrad = ctx.createLinearGradient(w - 190, 72, w - 30, 116);
        btnGrad.addColorStop(0, '#F0D06A');
        btnGrad.addColorStop(1, '#B8862E');
        ctx.fillStyle = btnGrad;
        roundRect(w - 190, 72, 160, 44, 10, true);
        ctx.strokeStyle = '#0E1116';
        ctx.lineWidth = 2;
        roundRect(w - 190, 72, 160, 44, 10, false);
        ctx.fillStyle = '#101317';
        ctx.font = 'bold 17px Arial';
        ctx.fillText('전투 시작', w - 150, 100);
    } else {
        ctx.fillStyle = '#F0C75E';
        ctx.font = 'bold 19px Arial';
        ctx.fillText('전투 중', w - 128, 98);
    }

    if (messageTime > 0) {
        ctx.fillStyle = 'rgba(22, 27, 33, 0.88)';
        ctx.fillRect(w / 2 - 230, UI_H + 12, 460, 38);
        ctx.strokeStyle = '#BFD7EA';
        ctx.lineWidth = 2;
        ctx.strokeRect(w / 2 - 230, UI_H + 12, 460, 38);
        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'center';
        ctx.font = 'bold 17px Arial';
        ctx.fillText(message, w / 2, UI_H + 37);
        ctx.textAlign = 'left';
    }

    ctx.fillStyle = '#BBC6D1';
    ctx.font = '13px Arial';
    ctx.fillText(`${WEAPONS[selectedWeapon].desc} / 이미 배치한 칸을 누르면 강화`, 590, 33);
}

function drawPandas() {
    // 배치된 레서판다들을 그린다.
    const sorted = [...pandas].sort((a, b) => a.y - b.y);
    for (const d of sorted) {
        ctx.save();
        ctx.translate(d.x, d.y);
        drawRedPanda(d);
        if (d.type === 'gun') drawGun(d);
        if (d.type === 'sword') drawSword(d);
        if (d.type === 'shield') drawShield(d);
        ctx.restore();

        drawHealth(d.x - 30, d.y - 58, 60, 7, d.hp / d.maxHp);
        ctx.fillStyle = '#FFF3C2';
        ctx.font = 'bold 12px Arial';
        ctx.textAlign = 'center';
        ctx.fillText(`Lv.${d.level}`, d.x, d.y + 54);
        ctx.textAlign = 'left';
    }
}

function drawRedPanda(d) {
    // 이미지가 없어도 보이도록 직접 그린 레서판다 캐릭터
    const bob = Math.sin(performance.now() * 0.004 + d.col) * 2;
    ctx.translate(0, bob);

    if (images.panda.loaded) {
        const size = d.type === 'shield' ? 76 : 70;
        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.38)';
        ctx.shadowBlur = 10;
        ctx.shadowOffsetY = 6;
        ctx.drawImage(images.panda, -size / 2, -size / 2 - 11, size, size * 1.25);
        ctx.restore();
        return;
    }

    ctx.fillStyle = '#9B4C2C';
    ctx.beginPath();
    ctx.ellipse(0, 10, 26, 31, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#D86D3B';
    ctx.beginPath();
    ctx.arc(0, -18, 24, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#5A2D22';
    ctx.beginPath();
    ctx.moveTo(-18, -34);
    ctx.lineTo(-31, -50);
    ctx.lineTo(-8, -42);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(18, -34);
    ctx.lineTo(31, -50);
    ctx.lineTo(8, -42);
    ctx.fill();

    ctx.fillStyle = '#FFF0D7';
    ctx.beginPath();
    ctx.ellipse(-9, -18, 9, 12, -0.2, 0, Math.PI * 2);
    ctx.ellipse(9, -18, 9, 12, 0.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#1E1B1A';
    ctx.beginPath();
    ctx.arc(-8, -20, 3, 0, Math.PI * 2);
    ctx.arc(8, -20, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#3B1D18';
    ctx.beginPath();
    ctx.arc(0, -9, 4, 0, Math.PI * 2);
    ctx.fill();
}

function drawGun(d) {
    const kick = d.attackTimer > d.cooldown - 130 ? -5 : 0;
    ctx.fillStyle = '#191D23';
    roundRect(18 + kick, -18, 40, 10, 4, true);
    ctx.fillStyle = '#05070A';
    roundRect(50 + kick, -16, 26, 6, 3, true);
    ctx.fillStyle = '#795A35';
    roundRect(21 + kick, -8, 11, 18, 3, true);
    ctx.strokeStyle = '#D9B44A';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(24 + kick, -19);
    ctx.lineTo(54 + kick, -19);
    ctx.stroke();
}

function drawSword(d) {
    const swing = d.anim;
    ctx.save();
    ctx.rotate(-0.6 - swing * 1.15);
    ctx.fillStyle = '#F4FBFF';
    roundRect(20, -46, 8, 58, 4, true);
    ctx.fillStyle = 'rgba(119, 197, 255, 0.55)';
    roundRect(26, -44, 3, 52, 2, true);
    ctx.fillStyle = '#415066';
    roundRect(12, 6, 25, 6, 3, true);
    ctx.fillStyle = '#735436';
    roundRect(20, 10, 8, 18, 3, true);
    ctx.restore();
}

function drawShield(d) {
    // 방패 체력이 낮아질수록 금이 더 많이 보인다.
    const pct = d.hp / d.maxHp;
    ctx.fillStyle = '#3E4B55';
    roundRect(22, -31, 35, 58, 9, true);
    ctx.fillStyle = '#8CAA64';
    roundRect(27, -25, 25, 46, 7, true);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    roundRect(30, -20, 6, 33, 3, true);
    ctx.strokeStyle = '#3F4B54';
    ctx.lineWidth = 3;
    roundRect(22, -31, 35, 58, 9, false);

    if (pct < 0.7) drawCrack(34, -17, 10);
    if (pct < 0.45) drawCrack(44, 3, 14);
    if (pct < 0.25) drawCrack(31, 13, 12);
}

function drawCrack(x, y, size) {
    ctx.strokeStyle = '#1F272C';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + size * 0.4, y + size * 0.35);
    ctx.lineTo(x - size * 0.1, y + size * 0.8);
    ctx.lineTo(x + size * 0.5, y + size);
    ctx.stroke();
}

function drawMonsters() {
    // 오른쪽에서 오는 몬스터를 그린다.
    const sorted = [...monsters].sort((a, b) => a.y - b.y);
    for (const e of sorted) {
        ctx.save();
        ctx.translate(e.x, e.y);
        const lean = e.anim * 0.15;
        ctx.rotate(lean);

        if (images.monster.loaded) {
            const size = e.hard ? 96 : 82;
            ctx.save();
            ctx.shadowColor = 'rgba(0, 0, 0, 0.36)';
            ctx.shadowBlur = 9;
            ctx.shadowOffsetY = 6;
            ctx.drawImage(images.monster, -size / 2, -size / 2 - 18, size * 0.62, size * 1.35);
            ctx.restore();
            ctx.restore();
            drawHealth(e.x - 30, e.y - 58, 58, 6, e.hp / e.maxHp);
            continue;
        }

        ctx.fillStyle = e.hard ? '#5C4638' : '#7A583D';
        ctx.beginPath();
        ctx.ellipse(0, 8, e.w / 2.4, e.h / 2.2, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = e.hard ? '#2E241E' : '#3F2D22';
        ctx.beginPath();
        ctx.arc(-4, -25, e.w / 2.8, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#F6E2C5';
        ctx.beginPath();
        ctx.ellipse(7, -22, 12, 15, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#111';
        ctx.beginPath();
        ctx.arc(12, -26, 3, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#1B1715';
        ctx.fillRect(-18, 37, 13, 11);
        ctx.fillRect(7, 37, 13, 11);
        ctx.restore();

        drawHealth(e.x - 30, e.y - 58, 58, 6, e.hp / e.maxHp);
    }
}

function drawBullets() {
    // 총에서 발사된 총알을 그린다.
    for (const b of bullets) {
        ctx.fillStyle = '#FFE07A';
        ctx.beginPath();
        ctx.arc(b.x, b.y, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 224, 122, 0.35)';
        ctx.fillRect(b.x - 24, b.y - 2, 20, 4);
    }
}

function drawEffects() {
    // 공격, 피격, 재화 획득 효과를 그린다.
    for (const f of effects) {
        const pct = f.life / f.maxLife;
        ctx.save();
        ctx.globalAlpha = Math.max(0, pct);
        if (f.kind === 'flash') {
            ctx.fillStyle = '#FFF2A8';
            ctx.beginPath();
            ctx.arc(f.x, f.y, 20 * (1 - pct) + 5, 0, Math.PI * 2);
            ctx.fill();
        } else if (f.kind === 'hit') {
            ctx.strokeStyle = '#FFE07A';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(f.x, f.y, 18 * (1 - pct), 0, Math.PI * 2);
            ctx.stroke();
        } else if (f.kind === 'slash') {
            ctx.strokeStyle = '#DDEBFF';
            ctx.lineWidth = 6;
            ctx.beginPath();
            ctx.arc(f.x, f.y, 34, -1.2, 0.9);
            ctx.stroke();
        } else if (f.kind === 'bite') {
            ctx.fillStyle = '#FF705A';
            ctx.beginPath();
            ctx.arc(f.x + 16, f.y - 18, 8, 0, Math.PI * 2);
            ctx.arc(f.x + 26, f.y - 9, 5, 0, Math.PI * 2);
            ctx.fill();
        } else if (f.kind === 'coin') {
            ctx.fillStyle = '#FFD15A';
            ctx.font = 'bold 20px Arial';
            ctx.fillText(f.text, f.x, f.y - (1 - pct) * 30);
        }
        ctx.restore();
    }
}

function drawEnding() {
    // 승리 또는 패배 화면
    if (images.ending.loaded) {
        ctx.drawImage(images.ending, 0, 0, w, h);
    }
    ctx.fillStyle = 'rgba(8, 12, 16, 0.68)';
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(10, 14, 18, 0.72)';
    roundRect(w / 2 - 270, h / 2 - 96, 540, 188, 18, true);
    ctx.strokeStyle = 'rgba(240, 209, 106, 0.55)';
    ctx.lineWidth = 2;
    roundRect(w / 2 - 270, h / 2 - 96, 540, 188, 18, false);
    ctx.fillStyle = mode === 'win' ? '#F0D16A' : '#D8675D';
    ctx.font = 'bold 52px Arial';
    ctx.fillText(mode === 'win' ? '방어 성공' : '방어 실패', w / 2, h / 2 - 42);
    ctx.fillStyle = '#E8EEF5';
    ctx.font = '21px Arial';
    ctx.fillText(mode === 'win' ? '작전 구역을 끝까지 지켜냈습니다.' : '방어선이 돌파되었습니다.', w / 2, h / 2 + 12);
    ctx.font = '18px Arial';
    ctx.fillStyle = '#AEB8C4';
    ctx.fillText('화면을 클릭하면 처음 화면으로 돌아갑니다.', w / 2, h / 2 + 54);
    ctx.textAlign = 'left';
}

function drawStartScreen() {
    // 시작 화면
    ctx.fillStyle = 'rgba(7, 10, 14, 0.66)';
    ctx.fillRect(0, 0, w, h);

    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(12, 16, 21, 0.72)';
    roundRect(w / 2 - 330, h / 2 - 150, 660, 320, 22, true);
    ctx.strokeStyle = 'rgba(240, 209, 106, 0.52)';
    ctx.lineWidth = 2;
    roundRect(w / 2 - 330, h / 2 - 150, 660, 320, 22, false);

    ctx.fillStyle = '#F2F2F2';
    ctx.font = 'bold 54px Arial';
    ctx.fillText('레서판다 방어 작전', w / 2, h / 2 - 92);

    ctx.fillStyle = '#BFD7EA';
    ctx.font = '20px Arial';
    ctx.fillText('전략 방어 게임 프로젝트', w / 2, h / 2 - 48);

    ctx.fillStyle = '#D8DEE6';
    ctx.font = '17px Arial';
    ctx.fillText('총, 검, 방패를 배치해서 몰려오는 적을 막는 방식입니다.', w / 2, h / 2 - 8);

    const startGrad = ctx.createLinearGradient(w / 2 - 110, h / 2 + 88, w / 2 + 110, h / 2 + 138);
    startGrad.addColorStop(0, '#F4D878');
    startGrad.addColorStop(1, '#B9842E');
    ctx.fillStyle = startGrad;
    roundRect(w / 2 - 110, h / 2 + 88, 220, 50, 12, true);
    ctx.strokeStyle = '#11161B';
    ctx.lineWidth = 3;
    roundRect(w / 2 - 110, h / 2 + 88, 220, 50, 12, false);
    ctx.fillStyle = '#11161B';
    ctx.font = 'bold 21px Arial';
    ctx.fillText('시작하기', w / 2, h / 2 + 120);

    ctx.textAlign = 'left';
}

function drawTypeIcon(type, x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = WEAPONS[type].color;
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFF';
    ctx.font = 'bold 23px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(WEAPONS[type].short[0], 0, 1);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.restore();
}

function drawHealth(x, y, bw, bh, pct) {
    const p = Math.max(0, Math.min(1, pct));
    ctx.fillStyle = 'rgba(30, 20, 20, 0.75)';
    roundRect(x, y, bw, bh, bh / 2, true);
    ctx.fillStyle = p > 0.55 ? '#6FE06F' : p > 0.28 ? '#FFD15A' : '#FF655C';
    roundRect(x, y, bw * p, bh, bh / 2, true);
}

function roundRect(x, y, rw, rh, r, fill) {
    const rr = Math.min(r, rw / 2, rh / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + rw - rr, y);
    ctx.quadraticCurveTo(x + rw, y, x + rw, y + rr);
    ctx.lineTo(x + rw, y + rh - rr);
    ctx.quadraticCurveTo(x + rw, y + rh, x + rw - rr, y + rh);
    ctx.lineTo(x + rr, y + rh);
    ctx.quadraticCurveTo(x, y + rh, x, y + rh - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    if (fill) ctx.fill();
    else ctx.stroke();
}

window.addEventListener('load', startGame);

