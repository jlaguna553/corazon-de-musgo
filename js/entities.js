import { TAU, clamp, lerp, dist, angleDiff, rgba } from './utils.js';
import { STORY } from './story.js';

function blob(ctx, x, y, r, col, a = 1) {
  if (r <= 0) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(col, a));
  g.addColorStop(0.55, rgba(col, a * 0.7));
  g.addColorStop(1, rgba(col, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

// ===========================================================================
// EMMA — la exploradora de la Capa Roja
// ===========================================================================
export class Player {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.r = 11;
    this.maxHp = 100;
    this.hp = 100;
    this.speed = 204;
    this.facing = 0;
    this.aim = 0;
    this.attackCd = 0;
    this.attackAnim = 0;
    this.attackAnimMax = 0.22;
    this.attackAngle = 0;
    this.slashDir = 1;
    this.dashCd = 0;
    this.dashTime = 0;
    this.dashVx = 0;
    this.dashVy = 0;
    this.invuln = 0;
    this.hitFlash = 0;
    this.kx = 0;
    this.ky = 0;
    this.moving = false;
    this.walkPhase = 0;
    this.dead = false;
    this.ghostT = 0;
    // Sensaciones: inercia, búferes de entrada, combo y pasos
    this.vx = 0;
    this.vy = 0;
    this.attackBuffer = 0;
    this.dashBuffer = 0;
    this.comboCount = 0;
    this.comboTimer = 0;
    this.lungeTime = 0;
    this.lungeVx = 0;
    this.lungeVy = 0;
    this.stepTimer = 0;
    this.carryingSeed = false;
  }

  update(dt, game) {
    if (this.dead) return;
    const input = game.input;
    let ix = input.axisX();
    let iy = input.axisY();
    let mag = Math.hypot(ix, iy);
    if (mag > 0.001) {
      const s = Math.min(mag, 1);
      ix = (ix / mag) * s;
      iy = (iy / mag) * s;
      mag = s;
    }
    const wantsMove = mag > 0.15;
    if (wantsMove) this.facing = Math.atan2(iy, ix);

    // Entradas con colchón: pulsar un poco antes de que acabe el enfriamiento
    if (input.attackHeld) this.attackBuffer = 0.18;
    if (input.dashPressed) {
      input.dashPressed = false;
      this.dashBuffer = 0.16;
    }

    this.attackCd = Math.max(0, this.attackCd - dt);
    this.attackAnim = Math.max(0, this.attackAnim - dt);
    this.dashCd = Math.max(0, this.dashCd - dt);
    this.invuln = Math.max(0, this.invuln - dt);
    this.hitFlash = Math.max(0, this.hitFlash - dt);
    this.attackBuffer = Math.max(0, this.attackBuffer - dt);
    this.dashBuffer = Math.max(0, this.dashBuffer - dt);
    this.comboTimer = Math.max(0, this.comboTimer - dt);
    if (this.comboTimer <= 0) this.comboCount = 0;

    // Esquivar con búfer
    if (this.dashTime <= 0 && this.dashBuffer > 0 && this.dashCd <= 0) {
      this.tryDash(game, ix, iy, mag);
    }
    // Atacar con búfer (mantener pulsado encadena)
    if (this.dashTime <= 0 && this.attackBuffer > 0 && this.attackCd <= 0) {
      this.tryAttack(game, ix, iy);
      this.attackBuffer = input.attackHeld ? 0.1 : 0;
    }

    if (this.dashTime > 0) {
      this.dashTime -= dt;
      const step = 480 * dt;
      const res = game.world.moveCircle(this.x, this.y, this.dashVx * step, this.dashVy * step, this.r);
      this.x = res.x;
      this.y = res.y;
      this.ghostT -= dt;
      if (this.ghostT <= 0) {
        this.ghostT = 0.032;
        game.ghosts.push({ x: this.x, y: this.y, life: 0.24, maxLife: 0.24 });
      }
      this.vx = this.dashVx * 320;
      this.vy = this.dashVy * 320;
    } else {
      this.kx *= Math.exp(-9 * dt);
      this.ky *= Math.exp(-9 * dt);
      // Impulso corto hacia delante al atacar (peso, sin teletransporte)
      if (this.lungeTime > 0) {
        this.lungeTime -= dt;
        const lk2 = Math.min(1, Math.max(0, this.lungeTime) / 0.075 + 0.22);
        const res = game.world.moveCircle(this.x, this.y, this.lungeVx * lk2 * dt, this.lungeVy * lk2 * dt, this.r);
        this.x = res.x;
        this.y = res.y;
      }
      // Velocidad suavizada: arrancar y frenar con inercia
      const tvx = ix * this.speed + this.kx;
      const tvy = iy * this.speed + this.ky;
      const rate = wantsMove ? 12.5 : 16;
      const k = 1 - Math.exp(-rate * dt);
      this.vx += (tvx - this.vx) * k;
      this.vy += (tvy - this.vy) * k;
      if (!wantsMove && Math.hypot(this.vx, this.vy) < 2) {
        this.vx = 0;
        this.vy = 0;
      }
      const dx = this.vx * dt;
      const dy = this.vy * dt;
      if (Math.abs(dx) > 0.001 || Math.abs(dy) > 0.001) {
        const res = game.world.moveCircle(this.x, this.y, dx, dy, this.r);
        this.x = res.x;
        this.y = res.y;
      }
    }

    const spd = Math.hypot(this.vx, this.vy);
    this.moving = (wantsMove || spd > 26) && !this.dead;
    if (this.moving) this.walkPhase += dt * (5.5 + 5.6 * Math.min(1, spd / this.speed));

    // Pasos: polvo y sonido suave
    this.stepTimer = (this.stepTimer || 0) - dt;
    if (this.moving && spd > this.speed * 0.35 && this.stepTimer <= 0) {
      this.stepTimer = 0.3;
      const reg = game.world.regionIndexAt(this.x, this.y);
      if (game.audio.footstep) game.audio.footstep(reg);
      if (reg !== 3) {
        game.spawnParticle({
          x: this.x + (Math.random() - 0.5) * 10,
          y: this.y + 2,
          vx: (Math.random() - 0.5) * 16 - this.vx * 0.05,
          vy: -6 - Math.random() * 10,
          life: 0.5,
          maxLife: 0.5,
          size: 3 + Math.random() * 3,
          color: 'rgba(226,214,180,',
          grav: 0,
          glow: false,
        });
      }
    }

    this.aim = game.aimAngle(this);
  }

  tryAttack(game, ix = 0, iy = 0) {
    if (this.attackCd > 0 || this.dead) return;
    let ang = this.aim;
    const reachBase = 78;
    // Asistencia de apuntado: si hay una criatura cerca del arco, el tajo la busca
    const aimTarget = game.findAimAssist ? game.findAimAssist(this, ang, reachBase + 46, 0.85) : null;
    if (aimTarget) {
      const ta = Math.atan2(aimTarget.y - this.y, aimTarget.x - this.x);
      const recentMouse = game.time - (game.input.mouse.lastMove ?? -99) < 1.2;
      const soft = game.input.isTouch || !recentMouse ? 0.72 : 0.32;
      ang += angleDiff(ta, ang) * soft * (aimTarget.assist || 1);
    }
    this.comboCount = this.comboTimer > 0 ? (this.comboCount || 0) + 1 : 1;
    this.comboTimer = 0.86;
    const finisher = this.comboCount % 3 === 0;
    const dmg = finisher ? 25 : 18;
    const reach = finisher ? 94 : reachBase;
    const halfArc = finisher ? 1.5 : 1.2;
    this.attackCd = finisher ? 0.46 : 0.34;
    this.attackAnimMax = finisher ? 0.3 : 0.22;
    this.attackAnim = this.attackAnimMax;
    this.slashDir *= -1;
    this.attackAngle = ang;
    this.facing = ang;
    this.lungeTime = 0.085;
    this.lungeVx = Math.cos(ang) * 260;
    this.lungeVy = Math.sin(ang) * 260;
    game.audio.attack();
    game.shake(finisher ? 3.4 : 1.7);
    let hitAny = false;
    const hitTarget = (t) => {
      if (t.dead || (t.alive === false && t.maxHp !== undefined && t === game.boss)) return;
      const dx = t.x - this.x;
      const dy = t.y - this.y;
      const d = Math.hypot(dx, dy);
      if (d > reach + t.r) return;
      const diff = Math.abs(angleDiff(Math.atan2(dy, dx), ang));
      if (diff > halfArc && d > t.r + 20) return;
      t.hurt(dmg, game, this.x, this.y);
      hitAny = true;
    };
    for (const e of game.enemies) {
      if (!e.dead) hitTarget(e);
    }
    if (game.boss && game.boss.active && game.boss.alive) hitTarget(game.boss);
    if (hitAny) {
      game.hitStop = Math.max(game.hitStop, finisher ? 0.062 : 0.04);
      if (finisher) {
        if (game.audio.heavy) game.audio.heavy();
        game.spawnBurst(
          this.x + Math.cos(ang) * 52,
          this.y - 14 + Math.sin(ang) * 42,
          [255, 232, 170],
          10,
          190,
          0.5,
          0.25
        );
        game.ringEffects.push({
          x: this.x + Math.cos(ang) * 40,
          y: this.y - 10 + Math.sin(ang) * 34,
          r: 12,
          maxR: 64,
          life: 0.32,
          maxLife: 0.32,
          color: '255,228,180',
        });
      }
    }
    // chispas del arco
    const sparks = finisher ? 8 : 4;
    for (let i = 0; i < sparks; i++) {
      const a = ang + (Math.random() - 0.5) * (finisher ? 2.2 : 1.6);
      const rr = 40 + Math.random() * (finisher ? 44 : 28);
      game.spawnParticle({
        x: this.x + Math.cos(a) * rr,
        y: this.y - 12 + Math.sin(a) * rr * 0.8,
        vx: Math.cos(a) * (finisher ? 140 : 90),
        vy: Math.sin(a) * (finisher ? 140 : 90) - 20,
        life: finisher ? 0.3 : 0.22,
        maxLife: finisher ? 0.3 : 0.22,
        size: finisher ? 3.4 : 2.5,
        color: finisher ? 'rgba(255,244,206,' : 'rgba(255,238,190,',
        grav: 60,
        glow: true,
      });
    }
  }

  tryDash(game, ix, iy, mag) {
    if (this.dashCd > 0 || this.dashTime > 0 || this.dead) return;
    const ang = mag > 0.2 ? Math.atan2(iy, ix) : this.facing;
    this.dashCd = 0.88;
    this.dashTime = 0.15;
    this.dashVx = Math.cos(ang);
    this.dashVy = Math.sin(ang);
    this.invuln = Math.max(this.invuln, 0.26);
    this.dashBuffer = 0;
    this.attackBuffer = Math.max(this.attackBuffer || 0, 0.12);
    game.audio.dash();
    game.spawnBurst(this.x, this.y - 8, [255, 240, 220], 7, 100, 0.45, 0.2);
    if (game.ghosts) game.ghosts.push({ x: this.x, y: this.y, life: 0.26, maxLife: 0.26 });
  }

  takeDamage(amount, game, sx, sy) {
    if (this.dead || this.invuln > 0 || this.dashTime > 0) return false;
    this.hp = Math.max(0, this.hp - amount);
    this.invuln = 0.82;
    this.hitFlash = 0.26;
    const a = Math.atan2(this.y - sy, this.x - sx);
    this.kx = Math.cos(a) * 270;
    this.ky = Math.sin(a) * 270;
    this.vx *= 0.25;
    this.vy *= 0.25;
    game.hitStop = Math.max(game.hitStop || 0, 0.045);
    game.addFloater(this.x, this.y - 40, '-' + amount, '#ff7e6c', 22);
    game.spawnBurst(this.x, this.y - 12, [255, 110, 90], 10, 150, 0.55, 0.3);
    game.shake(9);
    game.flash = 0.42;
    game.audio.hurt();
    if (this.hp <= 0) {
      this.dead = true;
      game.onPlayerDeath();
    }
    return true;
  }

  heal(amount) {
    this.hp = Math.min(this.maxHp, this.hp + amount);
  }

  draw(ctx, game) {
    const t = game.time;
    const bob = this.moving ? Math.sin(this.walkPhase) * 1.6 : Math.sin(t * 2) * 0.8;
    const ang = this.aim;
    const adx = Math.cos(ang);
    const ady = Math.sin(ang);
    let dir;
    let flip = 1;
    if (ady > 0.55) dir = 'down';
    else if (ady < -0.55) dir = 'up';
    else {
      dir = 'side';
      flip = adx >= 0 ? 1 : -1;
    }
    const flash = this.hitFlash > 0;
    const capeCol = flash ? '#ffb0a0' : '#a82b32';
    const capeDark = flash ? '#ff9e90' : '#7c1f27';
    const capeLight = 'rgba(255,150,118,0.34)';
    const hairCol = flash ? '#ffe6de' : '#2c2338';
    const skinCol = '#f2d4b8';
    const bootCol = '#2a2432';
    const swordCol = '#ece7da';
    const guardCol = '#e8bf6a';

    ctx.save();
    ctx.translate(this.x, this.y);

    // sombra
    ctx.fillStyle = 'rgba(4,10,8,0.32)';
    ctx.beginPath();
    ctx.ellipse(0, 2, 15, 6, 0, 0, TAU);
    ctx.fill();

    let alpha = 1;
    if (this.invuln > 0 && this.dashTime <= 0 && this.hitFlash <= 0 && Math.sin(t * 46) > 0) alpha = 0.5;
    ctx.globalAlpha = alpha;

    const swing = this.moving ? Math.sin(this.walkPhase) * 4.2 : 0;
    const sway = this.moving ? Math.sin(this.walkPhase + 1) * 3 : Math.sin(t * 2.4) * 1.5;

    const drawLegs = (mode) => {
      ctx.strokeStyle = bootCol;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (mode === 'side') {
        ctx.moveTo(1, -8 + bob);
        ctx.lineTo(5 + swing, 1);
        ctx.moveTo(-2, -8 + bob);
        ctx.lineTo(-5 - swing, 1);
      } else {
        ctx.moveTo(-4.2, -8 + bob);
        ctx.lineTo(-4.2 + swing * 0.6, 1);
        ctx.moveTo(4.2, -8 + bob);
        ctx.lineTo(4.2 - swing * 0.6, 1);
      }
      ctx.stroke();
    };

    if (dir === 'up') {
      // ---- ESPALDA: la capa cubre casi todo; se ve el pelo y las botas
      drawLegs('back');
      ctx.fillStyle = capeCol;
      ctx.beginPath();
      ctx.moveTo(-9.5, -27 + bob);
      ctx.quadraticCurveTo(-16 - sway * 0.4, -14 + bob, -15 - sway, 0 + bob);
      ctx.quadraticCurveTo(-5, 4 + bob, 0, 1 + bob);
      ctx.quadraticCurveTo(6, 4 + bob, 15 - sway * 0.5, -1 + bob);
      ctx.quadraticCurveTo(16, -14 + bob, 9.5, -27 + bob);
      ctx.closePath();
      ctx.fill();
      // pliegues
      ctx.strokeStyle = capeDark;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-3, -20 + bob);
      ctx.quadraticCurveTo(-5, -10 + bob, -4, -1 + bob);
      ctx.moveTo(4, -20 + bob);
      ctx.quadraticCurveTo(6, -10 + bob, 5, -1 + bob);
      ctx.stroke();
      ctx.fillStyle = capeLight;
      ctx.beginPath();
      ctx.moveTo(-7, -24 + bob);
      ctx.quadraticCurveTo(-11, -14 + bob, -10, -4 + bob);
      ctx.quadraticCurveTo(-4, -6 + bob, -2, -12 + bob);
      ctx.closePath();
      ctx.fill();
      // cuello de la capucha
      ctx.fillStyle = flash ? '#ffc8bc' : '#c53a40';
      ctx.beginPath();
      ctx.ellipse(0, -27 + bob, 10, 5.5, 0, 0, TAU);
      ctx.fill();
      // cabeza: pelo entero (de espaldas)
      ctx.fillStyle = hairCol;
      ctx.beginPath();
      ctx.arc(0, -34 + bob, 8.4, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.beginPath();
      ctx.ellipse(-2.5, -37 + bob, 4.6, 2.4, -0.5, 0, TAU);
      ctx.fill();
      // coleta
      ctx.beginPath();
      ctx.moveTo(-2, -27 + bob);
      ctx.quadraticCurveTo(-7 - sway * 0.4, -18 + bob, -3 - sway * 0.5, -10 + bob);
      ctx.quadraticCurveTo(1, -18 + bob, 2, -27 + bob);
      ctx.closePath();
      ctx.fill();
    } else if (dir === 'down') {
      // ---- FRENTE: capa por detrás a los lados, túnica, brazos y cara
      ctx.fillStyle = capeDark;
      ctx.beginPath();
      ctx.moveTo(-9, -26 + bob);
      ctx.quadraticCurveTo(-18, -13 + bob, -14 - sway * 0.5, 1 + bob);
      ctx.quadraticCurveTo(-4, 4 + bob, 0, 0 + bob);
      ctx.quadraticCurveTo(6, 4 + bob, 14 - sway * 0.4, -1 + bob);
      ctx.quadraticCurveTo(18, -13 + bob, 9, -26 + bob);
      ctx.closePath();
      ctx.fill();
      drawLegs('front');
      // manos
      ctx.fillStyle = skinCol;
      ctx.beginPath();
      ctx.arc(-11, -15 + swing * 0.8 + bob, 2.6, 0, TAU);
      ctx.arc(11.5, -15 - swing * 0.8 + bob, 2.6, 0, TAU);
      ctx.fill();
      // espada en reposo
      ctx.strokeStyle = swordCol;
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-12, -14 + bob);
      ctx.lineTo(-20, -26 + bob);
      ctx.stroke();
      ctx.strokeStyle = guardCol;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-17.5, -19 + bob);
      ctx.lineTo(-21.5, -22.5 + bob);
      ctx.stroke();
      // túnica
      ctx.fillStyle = flash ? '#ffc8bc' : '#8f2a30';
      ctx.beginPath();
      ctx.moveTo(-8.5, -27 + bob);
      ctx.quadraticCurveTo(-10, -16 + bob, -8, -6 + bob);
      ctx.quadraticCurveTo(0, -3 + bob, 8, -6 + bob);
      ctx.quadraticCurveTo(10, -16 + bob, 8.5, -27 + bob);
      ctx.closePath();
      ctx.fill();
      // cinturón
      ctx.strokeStyle = '#3a2a22';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-8, -12 + bob);
      ctx.quadraticCurveTo(0, -9.5 + bob, 8, -12 + bob);
      ctx.stroke();
      ctx.fillStyle = guardCol;
      ctx.beginPath();
      ctx.arc(0, -10.7 + bob, 1.8, 0, TAU);
      ctx.fill();
      // cuello / capucha
      ctx.fillStyle = flash ? '#ffc8bc' : '#c53a40';
      ctx.beginPath();
      ctx.ellipse(0, -26 + bob, 10.5, 5.6, 0, 0, TAU);
      ctx.fill();
      // cabeza
      ctx.fillStyle = skinCol;
      ctx.beginPath();
      ctx.arc(0, -33 + bob, 7.6, 0, TAU);
      ctx.fill();
      // pelo: casquete superior + mechones laterales
      ctx.fillStyle = hairCol;
      ctx.beginPath();
      ctx.arc(0, -33.6 + bob, 8.2, Math.PI * 1.02, Math.PI * 1.98);
      ctx.quadraticCurveTo(9.5, -32 + bob, 8, -27.5 + bob);
      ctx.quadraticCurveTo(6.2, -31 + bob, 4.2, -30.2 + bob);
      ctx.lineTo(-4.2, -30.2 + bob);
      ctx.quadraticCurveTo(-6.2, -31 + bob, -8, -27.5 + bob);
      ctx.quadraticCurveTo(-9.5, -32 + bob, -7.6, -36 + bob);
      ctx.closePath();
      ctx.fill();
      // ojos
      ctx.fillStyle = 'rgba(48,34,44,0.85)';
      ctx.beginPath();
      ctx.arc(-3.1, -32.6 + bob, 1.25, 0, TAU);
      ctx.arc(3.1, -32.6 + bob, 1.25, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.arc(-2.7, -33.1 + bob, 0.45, 0, TAU);
      ctx.arc(3.5, -33.1 + bob, 0.45, 0, TAU);
      ctx.fill();
      // boca
      ctx.strokeStyle = 'rgba(120,64,62,0.8)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, -28.9 + bob, 1.8, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
      // rubor
      ctx.fillStyle = 'rgba(232,128,120,0.35)';
      ctx.beginPath();
      ctx.arc(-5.2, -30.2 + bob, 1.5, 0, TAU);
      ctx.arc(5.2, -30.2 + bob, 1.5, 0, TAU);
      ctx.fill();
    } else {
      // ---- PERFIL (mira hacia +x antes del flip)
      ctx.save();
      ctx.scale(flip, 1);
      // capa ondeando hacia atrás
      ctx.fillStyle = capeCol;
      ctx.beginPath();
      ctx.moveTo(2, -27 + bob);
      ctx.quadraticCurveTo(-10, -30 + bob, -22 - sway * 1.2, -16 + bob);
      ctx.quadraticCurveTo(-16 - sway, -6 + bob, -17 - sway * 1.3, 3 + bob);
      ctx.quadraticCurveTo(-6, 3 + bob, 3, -4 + bob);
      ctx.quadraticCurveTo(6, -14 + bob, 2, -27 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = capeLight;
      ctx.beginPath();
      ctx.moveTo(-1, -23 + bob);
      ctx.quadraticCurveTo(-12, -22 + bob, -17 - sway, -12 + bob);
      ctx.quadraticCurveTo(-8, -12 + bob, -1, -14 + bob);
      ctx.closePath();
      ctx.fill();
      // piernas en zancada
      drawLegs('side');
      // brazo trasero
      ctx.fillStyle = skinCol;
      ctx.beginPath();
      ctx.arc(-5, -15 - swing * 0.8 + bob, 2.4, 0, TAU);
      ctx.fill();
      // túnica de perfil
      ctx.fillStyle = flash ? '#ffc8bc' : '#8f2a30';
      ctx.beginPath();
      ctx.ellipse(0.5, -15 + bob, 6.8, 11.5, 0.08, 0, TAU);
      ctx.fill();
      // cinturón
      ctx.strokeStyle = '#3a2a22';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-5.5, -11.5 + bob);
      ctx.lineTo(6, -12 + bob);
      ctx.stroke();
      // brazo delantero con espada
      ctx.strokeStyle = flash ? '#ffc8bc' : '#c53a40';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(2, -22 + bob);
      ctx.lineTo(8.5, -15 + swing * 0.5 + bob);
      ctx.stroke();
      ctx.fillStyle = skinCol;
      ctx.beginPath();
      ctx.arc(9.5, -14.4 + swing * 0.5 + bob, 2.5, 0, TAU);
      ctx.fill();
      // espada
      ctx.strokeStyle = swordCol;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(10.5, -15 + bob);
      ctx.lineTo(23, -23 + bob);
      ctx.stroke();
      ctx.strokeStyle = guardCol;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(11.5, -19.5 + bob);
      ctx.lineTo(14.5, -12.5 + bob);
      ctx.stroke();
      // cuello / capucha
      ctx.fillStyle = flash ? '#ffc8bc' : '#c53a40';
      ctx.beginPath();
      ctx.ellipse(-0.5, -27 + bob, 8.2, 4.8, 0.05, 0, TAU);
      ctx.fill();
      // cabeza de perfil
      ctx.fillStyle = skinCol;
      ctx.beginPath();
      ctx.arc(1.6, -33 + bob, 7.4, 0, TAU);
      ctx.fill();
      // naricita
      ctx.beginPath();
      ctx.arc(8.6, -31.6 + bob, 1.7, 0, TAU);
      ctx.fill();
      // pelo cubriendo nuca y parte superior
      ctx.fillStyle = hairCol;
      ctx.beginPath();
      ctx.arc(0.4, -34.2 + bob, 8.2, Math.PI * 0.65, Math.PI * 1.95);
      ctx.quadraticCurveTo(6.5, -37 + bob, 7.4, -34.8 + bob);
      ctx.quadraticCurveTo(1, -34 + bob, -0.6, -30.5 + bob);
      ctx.quadraticCurveTo(-1.6, -27 + bob, -5.4, -26.2 + bob);
      ctx.quadraticCurveTo(-8.8, -29 + bob, -8, -34 + bob);
      ctx.closePath();
      ctx.fill();
      // coleta al viento
      ctx.beginPath();
      ctx.moveTo(-6.5, -32 + bob);
      ctx.quadraticCurveTo(-15 - sway, -31 + bob, -19 - sway * 1.4, -24 + bob);
      ctx.quadraticCurveTo(-12, -25 + bob, -6.6, -27 + bob);
      ctx.closePath();
      ctx.fill();
      // ojo y ceja
      ctx.fillStyle = 'rgba(48,34,44,0.85)';
      ctx.beginPath();
      ctx.arc(5.4, -32.8 + bob, 1.3, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = hairCol;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(3.4, -35.4 + bob);
      ctx.lineTo(7.2, -35.1 + bob);
      ctx.stroke();
      // rubor
      ctx.fillStyle = 'rgba(232,128,120,0.32)';
      ctx.beginPath();
      ctx.arc(4.6, -30 + bob, 1.6, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    // arco de espada en la dirección real del ataque
    if (this.attackAnim > 0) {
      const p = 1 - this.attackAnim / this.attackAnimMax;
      const dirS = this.slashDir;
      const baseAng = this.attackAngle + dirS * (-0.85 + p * 1.7);
      ctx.save();
      ctx.globalAlpha = (1 - p) * 0.9;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#fff2cc';
      ctx.lineWidth = 9 - p * 5;
      ctx.beginPath();
      ctx.arc(0, -14, 52, baseAng - 0.55, baseAng + 0.55);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, -14, 58, baseAng - 0.35, baseAng + 0.35);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,250,230,0.95)';
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.moveTo(Math.cos(baseAng) * 20, -14 + Math.sin(baseAng) * 20);
      ctx.lineTo(Math.cos(baseAng) * 60, -14 + Math.sin(baseAng) * 60);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }
}

// ===========================================================================
// LARVA DE MUSGO — persigue y muerde
// ===========================================================================
export class Crawler {
  constructor(x, y, region = 0) {
    this.x = x;
    this.y = y;
    this.r = 13;
    this.region = region;
    this.maxHp = 18;
    this.hp = 18;
    this.speed = 78 + (region === 3 ? 16 : region === 2 ? 7 : 0);
    this.damage = 10;
    this.attackCd = 0;
    this.hitFlash = 0;
    this.dead = false;
    this.wanderAng = Math.random() * TAU;
    this.wanderT = 0;
    this.kx = 0;
    this.ky = 0;
    this.bob = Math.random() * TAU;
    this.aggro = false;
    this.facing = Math.random() * TAU;
    this.spawnT = 0.35;
    this.summoned = false;
  }

  hurt(dmg, game, sx, sy) {
    if (this.dead) return;
    this.hp -= dmg;
    this.hitFlash = 0.15;
    const a = Math.atan2(this.y - sy, this.x - sx);
    this.kx = Math.cos(a) * 240;
    this.ky = Math.sin(a) * 240;
    game.addFloater(this.x, this.y - 28, String(dmg), '#ffe27a', 20);
    game.spawnBurst(this.x, this.y - 8, [180, 230, 150], 6, 120, 0.4, 0.2);
    game.audio.hit();
    if (this.hp <= 0) {
      this.dead = true;
      game.onEnemyKilled(this);
    }
  }

  update(dt, game) {
    if (this.dead) return;
    this.hitFlash = Math.max(0, this.hitFlash - dt);
    this.attackCd = Math.max(0, this.attackCd - dt);
    this.spawnT = Math.max(0, this.spawnT - dt);
    const p = game.player;
    const dx = p.x - this.x;
    const dy = p.y - this.y;
    const d = Math.hypot(dx, dy) || 1;
    if (!p.dead && d < 275) this.aggro = true;
    let vx = 0;
    let vy = 0;
    if (this.aggro && !p.dead && d < 560) {
      this.facing = Math.atan2(dy, dx);
      if (d > this.r + p.r - 4) {
        vx = (dx / d) * this.speed;
        vy = (dy / d) * this.speed;
      }
    } else {
      this.wanderT -= dt;
      if (this.wanderT <= 0) {
        this.wanderT = 1.6 + Math.random() * 2.2;
        this.wanderAng = Math.random() * TAU;
      }
      vx = Math.cos(this.wanderAng) * 28;
      vy = Math.sin(this.wanderAng) * 28;
    }
    this.kx *= Math.exp(-8 * dt);
    this.ky *= Math.exp(-8 * dt);
    const res = game.world.moveCircle(this.x, this.y, (vx + this.kx) * dt, (vy + this.ky) * dt, this.r);
    this.x = res.x;
    this.y = res.y;
    if (this.aggro && !p.dead && d < this.r + p.r + 7 && this.attackCd <= 0) {
      const ok = p.takeDamage(this.damage, game, this.x, this.y);
      if (ok) this.attackCd = 1.0;
    }
  }

  draw(ctx, game) {
    const t = game.time;
    const bob = Math.sin(t * 8 + this.bob) * 1.5;
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.fillStyle = 'rgba(4,8,8,0.3)';
    ctx.beginPath();
    ctx.ellipse(0, 2, 15, 6, 0, 0, TAU);
    ctx.fill();
    if (this.spawnT > 0) ctx.globalAlpha = 1 - (this.spawnT / 0.35) * 0.7;

    // patitas
    ctx.strokeStyle = '#22342c';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(s * 8, -4 + bob);
      ctx.lineTo(s * 14 + Math.sin(t * 10 + s + this.bob) * 2, 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(s * 5, -2 + bob);
      ctx.lineTo(s * 10, 4);
      ctx.stroke();
    }

    // cuerpo
    const cols = { 0: '#365c46', 1: '#3d5856', 2: '#525c3a', 3: '#264c4c' };
    ctx.fillStyle = this.hitFlash > 0 ? '#dfffd6' : cols[this.region] || cols[0];
    ctx.beginPath();
    ctx.ellipse(0, -8 + bob, 14, 10, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(150,200,120,0.45)';
    ctx.beginPath();
    ctx.ellipse(-3, -12 + bob, 8, 4, 0, 0, TAU);
    ctx.fill();

    // espinas
    ctx.fillStyle = '#1e2e28';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 7 - 2.5, -16 + bob);
      ctx.lineTo(i * 7 + 1, -25 + bob);
      ctx.lineTo(i * 7 + 4.5, -15 + bob);
      ctx.closePath();
      ctx.fill();
    }

    // ojos y colmillos orientados hacia donde mira
    const cfx = Math.cos(this.facing || 0);
    const cfy = Math.sin(this.facing || 0);
    const csx = -cfy;
    const csy = cfx;
    const cex = cfx * 8;
    const cey = -8 + cfy * 4 + bob;
    ctx.fillStyle = this.aggro ? '#ffcf5a' : '#ffedb0';
    ctx.beginPath();
    ctx.arc(cex + csx * 3.4, cey + csy * 2.6, 2.1, 0, TAU);
    ctx.arc(cex - csx * 3.4, cey - csy * 2.6, 2.1, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(18,22,18,0.9)';
    ctx.beginPath();
    ctx.arc(cex + csx * 3.4 + cfx * 0.9, cey + csy * 2.6 + cfy * 0.9, 0.95, 0, TAU);
    ctx.arc(cex - csx * 3.4 + cfx * 0.9, cey - csy * 2.6 + cfy * 0.9, 0.95, 0, TAU);
    ctx.fill();
    // colmillos delanteros
    ctx.fillStyle = '#f4ecd6';
    for (const s of [-1, 1]) {
      const bx = cex + csx * 2.4 * s + cfx * 7;
      const by = cey + csy * 2.4 * s + cfy * 5 + 2;
      ctx.beginPath();
      ctx.moveTo(bx - 1.6, by);
      ctx.lineTo(bx + cfx * 4, by + 5);
      ctx.lineTo(bx + 1.6, by);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

// ===========================================================================
// ESPORERO — planta que escupe esporas
// ===========================================================================
export class Spitter {
  constructor(x, y, region = 0) {
    this.x = x;
    this.y = y;
    this.r = 14;
    this.region = region;
    this.maxHp = 24;
    this.hp = 24;
    this.fireCd = 1.1 + Math.random();
    this.hitFlash = 0;
    this.dead = false;
    this.charge = 0;
    this.sway = Math.random() * TAU;
    this.kx = 0;
    this.ky = 0;
    this.spawnT = 0.3;
  }

  hurt(dmg, game, sx, sy) {
    if (this.dead) return;
    this.hp -= dmg;
    this.hitFlash = 0.15;
    game.addFloater(this.x, this.y - 46, String(dmg), '#ffe27a', 20);
    game.spawnBurst(this.x, this.y - 20, [190, 230, 150], 6, 120, 0.4, 0.2);
    game.audio.hit();
    if (this.hp <= 0) {
      this.dead = true;
      game.onEnemyKilled(this);
    }
  }

  update(dt, game) {
    if (this.dead) return;
    this.hitFlash = Math.max(0, this.hitFlash - dt);
    this.spawnT = Math.max(0, this.spawnT - dt);
    const p = game.player;
    const dx = p.x - this.x;
    const dy = p.y - this.y;
    const d = Math.hypot(dx, dy);
    if (!p.dead && d < 335) {
      this.charge = Math.min(1, this.charge + dt * 1.8);
      this.fireCd -= dt;
      if (this.fireCd <= 0 && d < 325) {
        this.fireCd = 1.95;
        this.charge = 0;
        const a = Math.atan2(dy, dx);
        const sp = 165;
        game.projectiles.push({
          x: this.x,
          y: this.y - 26,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          r: 6,
          damage: 8,
          life: 3.4,
          kind: 'spore',
        });
        game.audio.spore();
        game.spawnBurst(this.x, this.y - 28, [190, 236, 150], 5, 70, 0.4, 0.15);
      }
    } else {
      this.charge = Math.max(0, this.charge - dt * 1.4);
      this.fireCd = Math.max(this.fireCd, 0.8);
    }
  }

  draw(ctx, game) {
    const t = game.time;
    const sway = Math.sin(t * 1.8 + this.sway) * 3;
    const sp = game.player;
    const aimA = sp ? Math.atan2(sp.y - this.y, sp.x - this.x) : -Math.PI / 2;
    const sax = Math.cos(aimA);
    const say = Math.sin(aimA);
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.fillStyle = 'rgba(4,8,8,0.3)';
    ctx.beginPath();
    ctx.ellipse(0, 3, 14, 5, 0, 0, TAU);
    ctx.fill();
    if (this.spawnT > 0) ctx.globalAlpha = 1 - (this.spawnT / 0.3) * 0.7;

    // tallo
    ctx.strokeStyle = '#3c5c42';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(sway * 0.5, -16, sway, -28);
    ctx.stroke();
    // hojas
    ctx.fillStyle = '#4c7448';
    ctx.beginPath();
    ctx.ellipse(-10, -6, 10, 4.5, 0.5, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(10, -6, 10, 4.5, -0.5, 0, TAU);
    ctx.fill();

    // bulbo
    if (this.charge > 0.05) blob(ctx, sway, -38, 26, [255, 232, 140], 0.28 * this.charge);
    const g = ctx.createRadialGradient(sway - 3, -40, 2, sway, -36, 16);
    g.addColorStop(0, this.hitFlash > 0 ? '#f0ffe6' : '#a6c86a');
    g.addColorStop(1, '#44683c');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(sway, -38, 13, 14, 0, 0, TAU);
    ctx.fill();
    // boca (apunta hacia Emma)
    const mx = sway + sax * 8;
    const my = -38 + say * 8;
    ctx.fillStyle = 'rgba(22,34,26,0.92)';
    ctx.beginPath();
    ctx.arc(mx, my, 4.6, 0, TAU);
    ctx.fill();
    if (this.charge > 0.25) {
      ctx.fillStyle = `rgba(255,236,150,${0.45 + 0.4 * this.charge})`;
      ctx.beginPath();
      ctx.arc(mx, my, 2.4, 0, TAU);
      ctx.fill();
    }
    // hoja-pico superior
    ctx.fillStyle = '#5c8a4e';
    ctx.beginPath();
    ctx.ellipse(sway - sax * 4, -49 + say * 2, 4.5, 2.2, aimA + 1.57, 0, TAU);
    ctx.fill();
    // manchas
    ctx.fillStyle = 'rgba(232,246,180,0.55)';
    ctx.beginPath();
    ctx.arc(sway - 5, -40, 2, 0, TAU);
    ctx.arc(sway + 6, -34, 1.6, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}

// ===========================================================================
// GUARDIÁN DE MUSGO — jefe final
// ===========================================================================
export class Boss {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.r = 46;
    this.maxHp = 240;
    this.hp = 240;
    this.alive = true;
    this.dead = false;
    this.active = false;
    this.state = 'dormant';
    this.timer = 0;
    this.hitFlash = 0;
    this.phase = 1;
    this.bob = Math.random() * TAU;

    // Danza del Corazón (mecánicas de jefe tipo It Takes Two)
    this.braziers = [];
    this.seeds = [];
    this.cracks = [];
    this.thorns = [];
    this.armor = true;
    this.coreExposed = false;
    this.staggerMax = 9.5;
    this.staggerT = 0;
    this.phaseFlash = 0;

    this.slamCd = 2.4;
    this.ringCd = 5.2;
    this.volleyCd = 3.4;
    this.dashCd = 6;
    this.addCd = 9;
    this.spiralCd = 4.5;
    this.spiralTimer = 0;
    this.spiralEmit = 0;
    this.spiralAngle = 0;

    this.slamX = 0;
    this.slamY = 0;
    this.slamDur = 0.95;
    this.slamProg = 0;
    this.slamR = 108;
    this.comboLeft = 0;

    this.dashAimX = 0;
    this.dashAimY = 0;
    this.dashVx = 0;
    this.dashVy = 0;
    this.dashHits = 0;
    this.dashDropped = false;
    this._dashTrailT = 0;
    this.contactCd = 0;
  }

  setupArena(arena) {
    const R = arena.r - 46;
    const angs = [-Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6];
    this.braziers = angs.map((a, i) => ({
      id: i,
      x: arena.x + Math.cos(a) * R * 0.68,
      y: arena.y + Math.sin(a) * R * 0.68,
      lit: false,
      ph: i * 2.1,
    }));
  }

  activate(game) {
    this.active = true;
    this.state = 'chase';
    this.armor = true;
    this.coreExposed = false;
    this.phase = 1;
    this.slamCd = 2.0;
    this.ringCd = 5.2;
    this.volleyCd = 3.2;
    this.dashCd = 6;
    this.addCd = 9;
    this.spiralCd = 4.5;
    this.spiralTimer = 0;
    this.comboLeft = 0;
    game.audio.roar();
    game.shake(14);
    game.spawnBurst(this.x, this.y - 20, [84, 120, 92], 26, 190, 1.0, 0.4);
  }

  enterPhase(ph, game) {
    this.phase = ph;
    this.state = 'roar';
    this.timer = 1.25;
    this.armor = true;
    this.coreExposed = false;
    this.staggerT = 0;
    if (this.braziers) for (const b of this.braziers) b.lit = false;
    this.seeds = [];
    this.thorns = [];
    this.comboLeft = 0;
    this.spiralTimer = 0;
    this.spiralCd = ph === 3 ? 3.4 : 4.6;
    this.slamCd = 1.4;
    this.ringCd = ph === 2 ? 2.2 : 2.6;
    this.volleyCd = 1.8;
    this.dashCd = ph === 2 ? 3.4 : 2.4;
    this.addCd = ph === 2 ? 6 : 5;
    this.phaseFlash = 0.6;
    game.audio.roar();
    game.shake(15);
    game.flash = 0.28;
    game.projectiles = game.projectiles.filter((pr) => pr.kind !== 'boss');
    if (game.onBossPhase) game.onBossPhase(ph);
    game.spawnBurst(this.x, this.y - 26, ph === 3 ? [255, 160, 110] : [214, 190, 130], 26, 220, 0.9, 0.35);
  }

  dropSeed(game, x, y) {
    if (this.state === 'stagger' || this.seeds.length >= 4) return;
    const arena = game.world.arena;
    const dx = x - arena.x;
    const dy = y - arena.y;
    const d = Math.hypot(dx, dy) || 1;
    const maxR = arena.r - 76;
    if (d > maxR) {
      x = arena.x + (dx / d) * maxR;
      y = arena.y + (dy / d) * maxR;
    }
    this.seeds.push({ x, y, vx: (Math.random() - 0.5) * 70, vy: (Math.random() - 0.5) * 70, t: 0 });
    game.spawnBurst(x, y, [255, 224, 150], 10, 140, 0.45, 0.22);
    game.audio.blip();
  }

  startSlam(game, p, dur = null, cd = null) {
    this.state = 'windup';
    this.slamDur = dur || (this.phase === 3 ? 0.78 : this.phase === 2 ? 0.88 : 0.98);
    this.timer = this.slamDur;
    this.slamProg = 0;
    this.slamX = p.x;
    this.slamY = p.y;
    this.slamR = this.phase === 3 ? 122 : this.phase === 2 ? 114 : 104;
    this.slamCd = cd || (this.phase === 1 ? 2.7 : this.phase === 2 ? 2.2 : 1.75);
    game.audio.blip();
  }

  startDash(game, p) {
    const arena = game.world.arena;
    let dx = p.x - this.x;
    let dy = p.y - this.y;
    const d = Math.hypot(dx, dy) || 1;
    dx /= d;
    dy /= d;
    const reach = Math.min(360, Math.max(160, d + 60));
    let tx = this.x + dx * reach;
    let ty = this.y + dy * reach;
    const ax = tx - arena.x;
    const ay = ty - arena.y;
    const ad = Math.hypot(ax, ay);
    const maxR = arena.r - 58;
    if (ad > maxR) {
      tx = arena.x + (ax / ad) * maxR;
      ty = arena.y + (ay / ad) * maxR;
    }
    this.dashAimX = tx;
    this.dashAimY = ty;
    this.dashVx = 0;
    this.dashVy = 0;
    this.state = 'dashWindup';
    this.timer = this.phase === 3 ? 0.52 : 0.66;
    this.dashCd = this.phase === 2 ? 4.8 : 3.6;
    game.audio.dashEnemy();
  }

  onAllBraziersLit(game) {
    if (!this.active || this.state === 'stagger' || this.state === 'roar') return;
    this.coreExposed = true;
    this.armor = false;
    this.state = 'stagger';
    this.timer = this.staggerMax;
    this.staggerT = this.staggerMax;
    this.comboLeft = 0;
    this.spiralTimer = 0;
    game.audio.roar();
    if (game.audio.heavy) game.audio.heavy();
    game.shake(16);
    game.flash = 0.36;
    const arena = game.world.arena;
    for (let i = 0; i < 3; i++) {
      game.ringEffects.push({
        x: arena.x,
        y: arena.y - 10,
        r: 20 + i * 24,
        maxR: 190 + i * 80,
        life: 0.7 + i * 0.2,
        maxLife: 0.7 + i * 0.2,
        color: '255,228,170',
      });
    }
    game.spawnBurst(this.x, this.y - 30, [255, 232, 170], 40, 260, 1.1, 0.45);
    game.addFloater(this.x, this.y - 116, '¡CORAZÓN EXPUESTO!', '#9ff5e0', 24);
    game.projectiles = game.projectiles.filter((pr) => pr.kind !== 'boss');
    game.pickups.push({ x: arena.x, y: arena.y + 10, life: 26, ph: Math.random() * TAU });
    game.showToast(STORY.hints.core, 4.2);
  }

  hurt(dmg, game, sx, sy) {
    if (!this.active || !this.alive) return;
    let real = dmg;
    const crit = this.state === 'stagger' || this.coreExposed;
    if (crit) real = dmg * 1.5;
    else real = dmg * (this.armor ? 0.35 : 0.72);
    real = Math.max(1, Math.round(real));
    this.hp = Math.max(0, this.hp - real);
    this.hitFlash = 0.12;
    this.phaseFlash = Math.max(this.phaseFlash, crit ? 0.22 : 0.1);
    game.addFloater(this.x + (Math.random() - 0.5) * 34, this.y - 72, crit ? `${real}!` : String(real), crit ? '#9ff5e0' : '#ffe27a', crit ? 26 : 21);
    game.spawnBurst(this.x, this.y - 26, crit ? [170, 245, 220] : [180, 220, 150], crit ? 12 : 7, 170, 0.55, 0.25);
    game.audio.hit();
    if (crit) game.shake(4.5);
    if (this.hp <= 0) {
      this.alive = false;
      this.dead = true;
      this.active = false;
      this.state = 'dead';
      game.onBossDefeated();
    }
  }

  fireRing(game) {
    const n = this.phase === 3 ? 14 : 10;
    const off = Math.random() * TAU;
    const sp = this.phase === 3 ? 150 : 128;
    for (let i = 0; i < n; i++) {
      const a = off + (i / n) * TAU;
      game.projectiles.push({
        x: this.x + Math.cos(a) * 34,
        y: this.y - 14 + Math.sin(a) * 34,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        r: 7,
        damage: 10,
        life: 4.6,
        kind: 'boss',
      });
    }
    this.ringCd = this.phase === 3 ? 2.8 : 3.6;
    game.audio.spore();
    game.spawnBurst(this.x, this.y - 18, [190, 150, 120], 12, 130, 0.5, 0.25);
  }

  fireVolley(game, p) {
    const n = this.phase === 3 ? 5 : this.phase === 2 ? 4 : 3;
    const base = Math.atan2(p.y - this.y, p.x - this.x);
    for (let i = 0; i < n; i++) {
      const a = base + (i - (n - 1) / 2) * 0.2;
      const sp = 168 + this.phase * 14;
      game.projectiles.push({
        x: this.x + Math.cos(a) * 36,
        y: this.y - 20 + Math.sin(a) * 36,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        r: 8,
        damage: 9,
        life: 3.4,
        kind: 'boss',
      });
    }
    this.volleyCd = this.phase === 3 ? 2.6 : this.phase === 2 ? 3.2 : 3.9;
    game.audio.spore();
  }

  summonAdds(game) {
    const arena = game.world.arena;
    const maxAdds = this.phase === 3 ? 3 : 2;
    const aliveAdds = game.enemies.filter((e) => !e.dead && e.summoned).length;
    if (aliveAdds >= maxAdds) {
      this.addCd = 2.6;
      return;
    }
    const cnt = this.phase === 3 ? 2 : 1;
    for (let i = 0; i < cnt; i++) {
      const a = Math.random() * TAU;
      const rr = 100 + Math.random() * 60;
      let ax = this.x + Math.cos(a) * rr;
      let ay = this.y + Math.sin(a) * rr;
      const dx = ax - arena.x;
      const dy = ay - arena.y;
      const d = Math.hypot(dx, dy) || 1;
      const maxR = arena.r - 96;
      if (d > maxR) {
        ax = arena.x + (dx / d) * maxR;
        ay = arena.y + (dy / d) * maxR;
      }
      const e = new Crawler(ax, ay, 3);
      e.summoned = true;
      e.bulb = this.phase >= 3;
      e.aggro = true;
      e.spawnT = 0.4;
      game.enemies.push(e);
      game.spawnBurst(ax, ay, [160, 220, 170], 10, 110, 0.5, 0.25);
    }
    this.addCd = this.phase === 3 ? 7.5 : 10;
  }

  _updateSeeds(dt, game) {
    const p = game.player;
    for (let i = this.seeds.length - 1; i >= 0; i--) {
      const s = this.seeds[i];
      s.t += dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= Math.exp(-5 * dt);
      s.vy *= Math.exp(-5 * dt);
      if (!p.dead && s.t > 0.35 && !p.carryingSeed && Math.hypot(p.x - s.x, p.y - s.y) < 38) {
        p.carryingSeed = true;
        this.seeds.splice(i, 1);
        game.audio.pickup();
        game.spawnBurst(s.x, s.y, [255, 226, 150], 12, 150, 0.5, 0.25);
        game.addFloater(p.x, p.y - 52, 'SEMILLA DE AURORA', '#ffe9a8', 18);
        if (!game.hintFlags.seed) {
          game.hintFlags.seed = true;
          game.showToast(STORY.hints.seed, 3.4);
        }
      }
    }
  }

  _updateThorns(dt, game) {
    const p = game.player;
    for (let i = this.thorns.length - 1; i >= 0; i--) {
      const th = this.thorns[i];
      th.t += dt;
      if (!th.done && th.t >= th.delay) {
        th.done = true;
        th.life = 0.42;
        if (!p.dead && Math.hypot(p.x - th.x, p.y - th.y) < th.r) {
          p.takeDamage(12, game, th.x, th.y + 10);
        }
        game.spawnBurst(th.x, th.y, [110, 160, 96], 8, 150, 0.45, 0.2);
        game.audio.spore();
      } else if (th.done) {
        th.life -= dt;
        if (th.life <= 0) this.thorns.splice(i, 1);
      }
    }
  }

  update(dt, game) {
    this.hitFlash = Math.max(0, this.hitFlash - dt);
    this.phaseFlash = Math.max(0, this.phaseFlash - dt);
    this._updateSeeds(dt, game);
    this._updateThorns(dt, game);
    for (let i = this.cracks.length - 1; i >= 0; i--) {
      this.cracks[i].life -= dt;
      if (this.cracks[i].life <= 0) this.cracks.splice(i, 1);
    }
    if (!this.active || !this.alive) return;
    const p = game.player;
    const arena = game.world.arena;
    const wantPhase = this.hp > this.maxHp * 0.66 ? 1 : this.hp > this.maxHp * 0.33 ? 2 : 3;

    if (this.state === 'roar') {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.state = 'chase';
        this.slamCd = Math.min(this.slamCd, 1.3);
      }
      return;
    }

    if (this.state === 'stagger') {
      this.timer -= dt;
      this.staggerT = Math.max(0, this.timer);
      this.coreExposed = true;
      if (this.timer <= 0) {
        for (const b of this.braziers) b.lit = false;
        this.coreExposed = false;
        this.armor = true;
        this.seeds = [];
        this.thorns = [];
        if (wantPhase > this.phase) {
          this.enterPhase(wantPhase, game);
        } else {
          this.state = 'chase';
          this.slamCd = 1.5;
          this.ringCd = 2.2;
          this.dashCd = 3.0;
          this.addCd = 6.5;
          this.volleyCd = 1.8;
          game.showToast(STORY.hints.brazierWait, 3.2);
          game.audio.roar();
        }
      }
      return;
    }

    if (this.state === 'windup') {
      this.timer -= dt;
      this.slamProg = 1 - Math.max(0, this.timer) / this.slamDur;
      if (this.timer <= 0) {
        const rr = this.slamR;
        if (!p.dead && Math.hypot(p.x - this.slamX, p.y - this.slamY) < rr + p.r * 0.4) {
          p.takeDamage(this.phase === 3 ? 24 : this.phase === 2 ? 22 : 20, game, this.slamX, this.slamY);
        }
        game.shake(14);
        game.audio.slam();
        game.spawnBurst(this.slamX, this.slamY, [214, 194, 152], 26, 270, 0.8, 0.4);
        game.ringEffects.push({
          x: this.slamX,
          y: this.slamY,
          r: 26,
          maxR: rr + 24,
          life: 0.5,
          maxLife: 0.5,
          color: '255,192,130',
        });
        this.cracks.push({ x: this.slamX, y: this.slamY, r: rr * 0.92, life: 7, maxLife: 7 });
        this.dropSeed(game, this.slamX + (Math.random() - 0.5) * 26, this.slamY + (Math.random() - 0.5) * 26);
        if (this.comboLeft > 0) {
          this.comboLeft--;
          this.startSlam(game, p, 0.56, 0.5);
        } else {
          this.state = 'recover';
          this.timer = this.phase === 3 ? 0.32 : this.phase === 2 ? 0.4 : 0.5;
        }
      }
      return;
    }

    if (this.state === 'recover') {
      this.timer -= dt;
      if (this.timer <= 0) this.state = 'chase';
      return;
    }

    if (this.state === 'dashWindup') {
      this.timer -= dt;
      this.phaseFlash = Math.max(this.phaseFlash, 0.12);
      if (this.timer <= 0) {
        const dx = this.dashAimX - this.x;
        const dy = this.dashAimY - this.y;
        const d = Math.hypot(dx, dy) || 1;
        const sp = this.phase === 3 ? 540 : 470;
        this.dashVx = (dx / d) * sp;
        this.dashVy = (dy / d) * sp;
        this.timer = 0.62;
        this.dashHits = 0;
        this.dashDropped = false;
        this._dashTrailT = 0;
        this.state = 'dash';
        game.audio.dashEnemy();
      }
      return;
    }

    if (this.state === 'dash') {
      this.timer -= dt;
      this.x += this.dashVx * dt;
      this.y += this.dashVy * dt;
      if (Math.random() < 0.75) {
        game.spawnParticle({
          x: this.x + (Math.random() - 0.5) * 40,
          y: this.y + 8 + (Math.random() - 0.5) * 20,
          vx: -this.dashVx * 0.08 + (Math.random() - 0.5) * 40,
          vy: -this.dashVy * 0.08 + (Math.random() - 0.5) * 30,
          life: 0.4,
          maxLife: 0.4,
          size: 5 + Math.random() * 5,
          color: 'rgba(120,150,110,',
          grav: 0,
          glow: false,
        });
      }
      this._dashTrailT -= dt;
      if (this._dashTrailT <= 0) {
        this._dashTrailT = 0.075;
        this.thorns.push({ x: this.x, y: this.y + 6, t: 0, delay: 0.62, r: 64, done: false, life: 0.42 });
      }
      if (!p.dead && this.dashHits < 1 && Math.hypot(p.x - this.x, p.y - this.y) < this.r + p.r - 4) {
        const ok = p.takeDamage(18, game, this.x, this.y);
        if (ok) {
          this.dashHits++;
          p.kx += this.dashVx * 0.45;
          p.ky += this.dashVy * 0.45;
        }
      }
      const ax = this.x - arena.x;
      const ay = this.y - arena.y;
      const ad = Math.hypot(ax, ay) || 1;
      const maxR = arena.r - 58;
      let hitWall = false;
      if (ad > maxR) {
        this.x = arena.x + (ax / ad) * maxR;
        this.y = arena.y + (ay / ad) * maxR;
        hitWall = true;
      }
      if (this.timer <= 0 || hitWall) {
        if (!this.dashDropped) {
          this.dashDropped = true;
          this.dropSeed(game, this.x, this.y + 14);
          game.shake(9);
          game.audio.slam();
          game.spawnBurst(this.x, this.y + 6, [190, 170, 130], 14, 200, 0.6, 0.3);
        }
        this.state = 'recover';
        this.timer = 0.55;
      }
      return;
    }

    // ---- Persecución y patrones ----
    if (wantPhase > this.phase) {
      this.enterPhase(wantPhase, game);
      return;
    }
    if (this.contactCd > 0) this.contactCd -= dt;
    this.slamCd -= dt;
    this.ringCd -= dt;
    this.volleyCd -= dt;
    this.dashCd -= dt;
    this.addCd -= dt;
    this.spiralCd -= dt;
    const speed = this.phase === 1 ? 52 : this.phase === 2 ? 64 : 76;

    const dx = p.x - this.x;
    const dy = p.y - this.y;
    const d = Math.hypot(dx, dy) || 1;
    if (!p.dead && d > this.r + p.r - 10) {
      this.x += (dx / d) * speed * dt;
      this.y += (dy / d) * speed * dt;
    }
    if (!p.dead && this.contactCd <= 0 && d < this.r + p.r - 14) {
      const ang = Math.atan2(dy, dx);
      p.takeDamage(10, game, this.x - Math.cos(ang) * 20, this.y - Math.sin(ang) * 20);
      p.kx += Math.cos(ang) * 240;
      p.ky += Math.sin(ang) * 240;
      this.contactCd = 0.8;
    }

    // Espiral de esporas (fase 3)
    if (this.phase >= 3) {
      if (this.spiralCd <= 0) {
        this.spiralCd = 5.4;
        this.spiralTimer = 1.55;
        this.spiralAngle = Math.random() * TAU;
      }
      if (this.spiralTimer > 0) {
        this.spiralTimer -= dt;
        this.spiralEmit -= dt;
        if (this.spiralEmit <= 0) {
          this.spiralEmit = 0.085;
          this.spiralAngle += 0.42;
          for (let k = 0; k < 2; k++) {
            const a = this.spiralAngle + k * Math.PI;
            game.projectiles.push({
              x: this.x + Math.cos(a) * 32,
              y: this.y - 16 + Math.sin(a) * 32,
              vx: Math.cos(a) * 156,
              vy: Math.sin(a) * 156,
              r: 7,
              damage: 10,
              life: 3.4,
              kind: 'boss',
            });
          }
          if (Math.random() < 0.35) game.audio.spore();
        }
      }
    }

    // Prioridad de ataques
    if (this.slamCd <= 0 && d < 560) {
      this.comboLeft = this.phase >= 3 && Math.random() < 0.6 ? 1 : 0;
      this.startSlam(game, p);
      return;
    }
    if (this.phase >= 2 && this.dashCd <= 0 && d > 120) {
      this.startDash(game, p);
      return;
    }
    if (this.phase >= 2 && this.ringCd <= 0) {
      this.fireRing(game);
    }
    if (this.volleyCd <= 0) {
      this.fireVolley(game, p);
    }
    if (this.phase >= 2 && this.addCd <= 0) {
      this.summonAdds(game);
    }

    // Mantener al jefe dentro del claro
    const ddx = this.x - arena.x;
    const ddy = this.y - arena.y;
    const dd = Math.hypot(ddx, ddy) || 1;
    const maxR = arena.r - 60;
    if (dd > maxR) {
      this.x = arena.x + (ddx / dd) * maxR;
      this.y = arena.y + (ddy / dd) * maxR;
    }
  }

  drawGround(ctx, game) {
    const t = game.time;
    // grietas de los golpes
    for (const c of this.cracks) {
      const a = clamp(c.life / c.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = Math.min(1, a * 2.2) * 0.75;
      ctx.strokeStyle = 'rgba(24,20,18,0.85)';
      ctx.lineCap = 'round';
      const n = 9;
      for (let k = 0; k < n; k++) {
        const ang = (k / n) * TAU + c.x * 0.013;
        ctx.lineWidth = k % 2 === 0 ? 5 : 2.6;
        ctx.beginPath();
        ctx.moveTo(c.x + Math.cos(ang) * 8, c.y + Math.sin(ang) * 8);
        ctx.quadraticCurveTo(
          c.x + Math.cos(ang + 0.14) * c.r * 0.5,
          c.y + Math.sin(ang + 0.14) * c.r * 0.5,
          c.x + Math.cos(ang - 0.05) * c.r * (0.72 + (k % 3) * 0.12),
          c.y + Math.sin(ang - 0.05) * c.r * (0.72 + (k % 3) * 0.12)
        );
        ctx.stroke();
      }
      ctx.restore();
    }

    // espinas anunciadas / erupción
    for (const th of this.thorns) {
      ctx.save();
      if (!th.done) {
        const prog = clamp(th.t / th.delay, 0, 1);
        const a = 0.28 + 0.34 * prog + 0.12 * Math.sin(t * 14);
        ctx.fillStyle = `rgba(120,60,40,${0.12 + 0.15 * prog})`;
        ctx.strokeStyle = `rgba(255,140,110,${a})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(th.x, th.y, th.r, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = `rgba(255,206,150,${a})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(th.x, th.y, Math.max(4, th.r * (1 - prog)), 0, TAU);
        ctx.stroke();
      } else {
        const a = clamp(th.life / 0.42, 0, 1);
        ctx.globalAlpha = a;
        for (let k = 0; k < 7; k++) {
          const ang = (k / 7) * TAU + th.x * 0.01;
          const rr = th.r * 0.52;
          const bx = th.x + Math.cos(ang) * rr;
          const by = th.y + Math.sin(ang) * rr * 0.8;
          ctx.fillStyle = k % 2 ? '#3a5a40' : '#2c4636';
          ctx.beginPath();
          ctx.moveTo(bx - 7, by + 4);
          ctx.lineTo(bx + Math.sin(ang + k) * 4, by - 28);
          ctx.lineTo(bx + 7, by + 4);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // braseros de raíz
    for (const b of this.braziers || []) {
      ctx.save();
      ctx.fillStyle = 'rgba(4,8,8,0.42)';
      ctx.beginPath();
      ctx.ellipse(b.x, b.y + 6, 27, 9, 0, 0, TAU);
      ctx.fill();
      if (b.lit) {
        const fl = 0.72 + 0.28 * Math.sin(t * 9 + b.ph);
        ctx.globalCompositeOperation = 'lighter';
        blob(ctx, b.x, b.y - 36, 96 * fl, [255, 196, 110], 0.34);
        blob(ctx, b.x, b.y - 44, 50 * fl, [255, 236, 180], 0.5);
        ctx.globalCompositeOperation = 'source-over';
      }
      // pedestal
      ctx.fillStyle = '#4a4a44';
      ctx.beginPath();
      ctx.moveTo(b.x - 24, b.y + 6);
      ctx.lineTo(b.x - 16, b.y - 12);
      ctx.lineTo(b.x + 16, b.y - 12);
      ctx.lineTo(b.x + 24, b.y + 6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#66655c';
      ctx.fillRect(b.x - 13, b.y - 30, 26, 20);
      ctx.fillStyle = b.lit ? '#7d6a4a' : '#3d4546';
      ctx.beginPath();
      ctx.ellipse(b.x, b.y - 32, 25, 9, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = b.lit ? '#ffd27a' : '#232b2c';
      ctx.beginPath();
      ctx.ellipse(b.x, b.y - 34, 20, 6, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = b.lit ? 'rgba(255,220,150,0.95)' : 'rgba(170,190,180,0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(b.x - 6, b.y - 20);
      ctx.lineTo(b.x, b.y - 10);
      ctx.lineTo(b.x + 6, b.y - 20);
      ctx.stroke();
      if (b.lit) {
        for (let k = 0; k < 3; k++) {
          const off = Math.sin(t * 7 + k * 2 + b.ph) * 3;
          ctx.fillStyle = k === 0 ? 'rgba(255,150,80,0.85)' : k === 1 ? 'rgba(255,210,120,0.9)' : 'rgba(255,250,220,0.95)';
          const hh = [38, 27, 17][k] * (0.9 + 0.1 * Math.sin(t * 11 + k));
          const hw = [11, 8, 5][k];
          ctx.beginPath();
          ctx.moveTo(b.x - hw, b.y - 34);
          ctx.quadraticCurveTo(b.x + off, b.y - 34 - hh, b.x + hw, b.y - 34);
          ctx.closePath();
          ctx.fill();
        }
      }
      blob(ctx, b.x - 14, b.y + 2, 12, [70, 104, 68], 0.45);
      ctx.restore();
    }

    // semillas de aurora
    for (const s of this.seeds) {
      const pop = Math.min(1, s.t / 0.3);
      const bob = Math.sin(t * 4 + s.x * 0.01) * 3;
      ctx.save();
      ctx.translate(s.x, s.y - 8 + bob - (1 - pop) * 14);
      ctx.globalCompositeOperation = 'lighter';
      blob(ctx, 0, 0, 34 + 6 * Math.sin(t * 6), [255, 220, 140], 0.5);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#8fd6a0';
      ctx.beginPath();
      ctx.ellipse(6, -8, 5, 2.6, -0.5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath();
      ctx.ellipse(0, 0, 7, 11, 0.2, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#fffaee';
      ctx.beginPath();
      ctx.ellipse(-2, -3, 2.5, 4.5, 0.2, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,230,170,0.7)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, 17 + 3 * Math.sin(t * 5), 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    // telegrafía de la embestida
    if (this.active && this.state === 'dashWindup') {
      const prog = 1 - clamp(this.timer / (this.phase === 3 ? 0.52 : 0.66), 0, 1);
      ctx.save();
      ctx.strokeStyle = `rgba(255,120,90,${0.3 + 0.4 * prog})`;
      ctx.lineWidth = 6;
      ctx.setLineDash([16, 12]);
      ctx.beginPath();
      ctx.moveTo(this.x, this.y);
      ctx.lineTo(this.dashAimX, this.dashAimY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = `rgba(255,190,140,${0.5 + 0.4 * prog})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(this.dashAimX, this.dashAimY, 46 + 26 * (1 - prog), 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  }

  draw(ctx, game) {
    const t = game.time;
    const pl = game.player;
    const bob = Math.sin(t * 2.2 + this.bob) * (this.state === 'stagger' ? 0.8 : 3);
    let lift = 0;
    if (this.state === 'windup') lift = -Math.sin(Math.min(1, this.slamProg) * Math.PI) * 12;
    if (this.state === 'dashWindup') lift = -4;
    const slump = this.state === 'stagger' ? 12 : 0;
    ctx.save();
    ctx.translate(this.x, this.y);
    // sombra
    ctx.fillStyle = 'rgba(2,6,8,0.48)';
    ctx.beginPath();
    ctx.ellipse(0, 4, 64, 19, 0, 0, TAU);
    ctx.fill();

    // aura de fase
    if (this.phase >= 2) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const au = this.phase === 3 ? 0.24 + 0.08 * Math.sin(t * 5) : 0.14;
      blob(ctx, 0, -34, 96, [230, 120, 70], au);
      ctx.restore();
    }
    if (this.state === 'stagger') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      blob(ctx, 0, -42, 120, [150, 235, 210], 0.22 + 0.06 * Math.sin(t * 4));
      ctx.restore();
    }
    ctx.translate(0, bob + lift + slump);
    if (this.state === 'stagger') ctx.rotate(0.06);

    // brazos
    const armSwing = this.state === 'stagger' ? 14 : Math.sin(t * 1.6) * 6;
    const armLift = this.state === 'windup' ? -Math.sin(Math.min(1, this.slamProg) * Math.PI) * 26 : 0;
    ctx.strokeStyle = '#31483c';
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-40, -26);
    ctx.quadraticCurveTo(-74, -10 + armSwing + armLift, -64, 10 + (this.state === 'stagger' ? 14 : 0));
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(40, -26);
    ctx.quadraticCurveTo(74, -10 - armSwing + armLift, 64, 10 + (this.state === 'stagger' ? 14 : 0));
    ctx.stroke();
    // garras
    ctx.strokeStyle = '#24382f';
    ctx.lineWidth = 5;
    for (const s of [-1, 1]) {
      for (let k = -1; k <= 1; k++) {
        ctx.beginPath();
        ctx.moveTo(s * 62, 8 + (this.state === 'stagger' ? 14 : 0));
        ctx.lineTo(s * 70 + k * 6, 18 + (this.state === 'stagger' ? 14 : 0));
        ctx.stroke();
      }
    }

    // cuerpo de roca y musgo
    const body = [
      [0, -38, 54],
      [-32, -28, 34],
      [32, -28, 34],
      [-20, -56, 30],
      [20, -58, 30],
      [0, -74, 26],
    ];
    body.forEach(([bx, by, br]) => blob(ctx, bx, by, br, [28, 46, 44], 1));
    body.forEach(([bx, by, br]) => blob(ctx, bx - 6, by - 8, br * 0.78, [54, 82, 64], 0.95));
    body.forEach(([bx, by, br]) => blob(ctx, bx - 12, by - 16, br * 0.5, [92, 124, 82], 0.7));

    if (this.phase === 3) {
      blob(ctx, 0, -40, 64, [150, 50, 36], 0.24);
    }

    // placas de piedra
    ctx.strokeStyle = 'rgba(20,32,30,0.5)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-26, -62);
    ctx.lineTo(-14, -46);
    ctx.lineTo(-22, -30);
    ctx.moveTo(22, -66);
    ctx.lineTo(30, -48);
    ctx.lineTo(20, -34);
    ctx.moveTo(2, -52);
    ctx.lineTo(0, -36);
    ctx.stroke();

    // flores y brotes a los hombros
    const flowers = [
      [-30, -62, [236, 150, 180]],
      [24, -70, [150, 230, 200]],
      [46, -36, [236, 210, 120]],
      [-48, -42, [200, 160, 230]],
      [8, -88, [190, 236, 180]],
    ];
    flowers.forEach(([fx, fy, col]) => {
      blob(ctx, fx, fy, 9, col, 0.7);
      ctx.fillStyle = rgba(col, 0.95);
      ctx.beginPath();
      ctx.arc(fx, fy, 2.6, 0, TAU);
      ctx.fill();
    });

    // coraza de musgo o núcleo expuesto
    if (this.armor) {
      const plates = [
        [-18, -54, 20, 23, 0],
        [14, -56, 21, 22, 0],
        [0, -34, 24, 20, 0],
        [-26, -34, 14, 15, 0],
        [26, -36, 14, 15, 0],
      ];
      for (const [px, py, rx, ry] of plates) {
        ctx.save();
        ctx.translate(px, py);
        const pg = ctx.createLinearGradient(-rx, -ry, rx, ry);
        pg.addColorStop(0, '#5d7a4e');
        pg.addColorStop(0.55, '#3c573e');
        pg.addColorStop(1, '#263b30');
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(18,28,24,0.55)';
        ctx.lineWidth = 2.4;
        ctx.stroke();
        // musgo y brillo
        ctx.fillStyle = 'rgba(150,190,120,0.35)';
        ctx.beginPath();
        ctx.ellipse(-rx * 0.28, -ry * 0.35, rx * 0.42, ry * 0.3, -0.4, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
      // grieta luminosa del núcleo asomando
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const pulse = 0.45 + 0.25 * Math.sin(t * 3.2);
      blob(ctx, 0, -48, 18 + 3 * pulse, [140, 240, 210], 0.35 + 0.15 * pulse);
      ctx.restore();
      ctx.strokeStyle = 'rgba(160,240,214,0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-5, -52);
      ctx.lineTo(0, -46);
      ctx.lineTo(6, -53);
      ctx.stroke();
    } else {
      // placas rotas a los costados
      for (const s of [-1, 1]) {
        ctx.save();
        ctx.translate(s * 32, -40);
        ctx.rotate(s * 0.35);
        ctx.fillStyle = '#33493a';
        ctx.beginPath();
        ctx.ellipse(0, 0, 14, 19, 0, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(16,26,22,0.6)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }
      // núcleo expuesto
      const beat = 0.5 + 0.5 * Math.sin(t * 6.4);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      blob(ctx, 0, -48, 54 + 8 * beat, [120, 236, 208], 0.42 + 0.1 * beat);
      blob(ctx, 0, -48, 30 + 5 * beat, [255, 240, 190], 0.55);
      ctx.restore();
      const cg = ctx.createRadialGradient(-4, -54, 2, 0, -48, 22);
      cg.addColorStop(0, '#fff8dc');
      cg.addColorStop(0.45, '#ffe08a');
      cg.addColorStop(0.8, '#6fe0c0');
      cg.addColorStop(1, '#2c7d70');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.ellipse(0, -48, 17 + 2 * beat, 20 + 2 * beat, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,244,206,0.85)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, -48, 27 + 5 * beat, 0, TAU);
      ctx.stroke();
      // venas de luz hacia los hombros
      ctx.strokeStyle = 'rgba(160,244,214,0.7)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-12, -42);
      ctx.quadraticCurveTo(-30, -36, -40, -44);
      ctx.moveTo(12, -42);
      ctx.quadraticCurveTo(30, -36, 40, -44);
      ctx.stroke();
    }

    // ojos rojos (miran hacia Emma) o cerrados si está aturdido
    const lookA = pl ? Math.atan2(pl.y - this.y, pl.x - this.x) : 0;
    const lx = Math.cos(lookA) * 4.5;
    const ly = Math.sin(lookA) * 3;
    if (this.state === 'stagger') {
      ctx.strokeStyle = 'rgba(255,170,140,0.75)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(-15 + lx, -46 + ly, 5.5, 0.15, Math.PI - 0.15);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(12 + lx, -46 + ly, 5.5, 0.15, Math.PI - 0.15);
      ctx.stroke();
    } else {
      const glow = 0.65 + 0.35 * Math.sin(t * 3.4) + (this.phase === 3 ? 0.25 : 0);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      blob(ctx, -15 + lx, -46 + ly, 22 + glow * 6, [255, 80, 60], 0.45 + 0.2 * glow);
      blob(ctx, 12 + lx, -46 + ly, 22 + glow * 6, [255, 80, 60], 0.45 + 0.2 * glow);
      ctx.restore();
      ctx.fillStyle = this.phase === 3 ? '#ff6a4a' : '#ff5a44';
      ctx.beginPath();
      ctx.ellipse(-15 + lx, -46 + ly, 5.4, 3.7, 0.15, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(12 + lx, -46 + ly, 5.4, 3.7, -0.15, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ffd6b4';
      ctx.beginPath();
      ctx.arc(-16 + lx, -47 + ly, 1.6, 0, TAU);
      ctx.arc(11 + lx, -47 + ly, 1.6, 0, TAU);
      ctx.fill();
    }

    // boca
    ctx.strokeStyle = 'rgba(10,14,16,0.85)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-16, -26);
    ctx.quadraticCurveTo(0, this.state === 'stagger' ? -8 : -16, 16, -26);
    ctx.stroke();

    if (this.hitFlash > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      blob(ctx, 0, -44, 66, [255, 240, 220], 0.5 * (this.hitFlash / 0.12));
      ctx.restore();
    }
    if (this.phaseFlash > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      blob(ctx, 0, -48, 88, this.phase === 3 ? [255, 150, 110] : [255, 220, 160], 0.35 * this.phaseFlash);
      ctx.restore();
    }
    ctx.restore();
  }
}
