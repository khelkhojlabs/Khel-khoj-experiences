import { Lifecycle } from "../../core/lifecycle.js";
import { InputManager } from "../../core/input-manager.js";

/*
 * Game 01
 * A 12-part perimeter lets each wall impact remove only the segment touched.
 * Openings become tunnel entrances only after they exist. Tunnels prefer the
 * corresponding gap on the opposite wall, then another existing gap.
 *
 * Every third successful cursor-ball deflection releases a moving point.
 * Collectible values compound by doubling at each three-deflection milestone:
 * 1, 2, 4, 8, ...
 */
export function createGame01({ canvas, status, storage }) {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");

  const life = new Lifecycle();
  const input = new InputManager(canvas);
  // On touch-sized screens the playfield adopts the viewport's aspect ratio.
  const mobileViewport = window.matchMedia?.("(max-width: 760px), (pointer: coarse)").matches;
  if (mobileViewport) {
    const bounds = canvas.getBoundingClientRect();
    const logicalHeight = 900;
    canvas.height = logicalHeight;
    canvas.width = Math.max(320, Math.round(logicalHeight * (bounds.width - 4) / Math.max(1, bounds.height - 4)));
  }
  let w = canvas.width;
  let h = canvas.height;

  const wall = { left: 36, right: w - 36, top: 36, bottom: h - 36 };
  const ballRadius = 12;
  // Keep the former circular deflector's diameter for this square shape.
  const deflectorRadius = ballRadius * 1.3;
  const deflectorHalfSize = deflectorRadius;
  const eaterRadius = 48;
  const wallSegments = 12;
  const sideNames = ["top", "right", "bottom", "left"];
  const oppositeSide = {
    top: "bottom",
    bottom: "top",
    left: "right",
    right: "left"
  };

  let ball = { x: w * 0.2, y: h * 0.72, vx: 2.2, vy: -1.1 };
  const deflector = {
    x: w * 0.5,
    y: h * 0.82,
    targetX: w * 0.5,
    targetY: h * 0.82,
    vx: 0,
    vy: 0,
    previousX: w * 0.5,
    previousY: h * 0.82,
    lastTime: 0,
    visible: true
  };

  let walls = makeWalls();
  let openings = [];
  let movingPoints = [];
  let totalScore = 0;
  let lives = 3;
  let consecutiveDeflections = 0;
  let tunnelCooldown = 0;
  let gameOver = false;
  let gameOverTimer = 0;

  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const random = (min, max) => min + Math.random() * (max - min);

  function resizeCanvas() {
    if (!mobileViewport) return;
    const bounds = canvas.getBoundingClientRect();
    const nextHeight = 900;
    const nextWidth = Math.max(320, Math.round(nextHeight * (bounds.width - 4) / Math.max(1, bounds.height - 4)));
    if (nextWidth === w && nextHeight === h) return;

    const scaleX = nextWidth / w;
    const scaleY = nextHeight / h;
    ball.x *= scaleX;
    ball.y *= scaleY;
    ball.vx *= scaleX;
    ball.vy *= scaleY;
    deflector.x *= scaleX;
    deflector.y *= scaleY;
    deflector.targetX *= scaleX;
    deflector.targetY *= scaleY;
    deflector.previousX *= scaleX;
    deflector.previousY *= scaleY;
    deflector.vx *= scaleX;
    deflector.vy *= scaleY;
    for (const point of movingPoints) {
      point.x *= scaleX;
      point.y *= scaleY;
      point.vx *= scaleX;
      point.vy *= scaleY;
    }

    w = nextWidth;
    h = nextHeight;
    canvas.width = w;
    canvas.height = h;
    wall.left = 36;
    wall.right = w - 36;
    wall.top = 36;
    wall.bottom = h - 36;
    draw();
  }

  function makeWalls() {
    return {
      top: Array(wallSegments).fill(true),
      right: Array(wallSegments).fill(true),
      bottom: Array(wallSegments).fill(true),
      left: Array(wallSegments).fill(true)
    };
  }

  function getWallIndex(side, fraction) {
    return clamp(Math.floor(fraction * wallSegments), 0, wallSegments - 1);
  }

  function isGap(side, index) {
    return walls[side][index] === false;
  }

  function wallFraction(side, x, y) {
    return clamp(
      side === "top" || side === "bottom"
        ? (x - wall.left) / (wall.right - wall.left)
        : (y - wall.top) / (wall.bottom - wall.top),
      0,
      0.999999
    );
  }

  function pointOnWall(side, index) {
    const fraction = (index + 0.5) / wallSegments;
    if (side === "top") {
      return { x: wall.left + fraction * (wall.right - wall.left), y: wall.top };
    }
    if (side === "bottom") {
      return { x: wall.left + fraction * (wall.right - wall.left), y: wall.bottom };
    }
    if (side === "left") {
      return { x: wall.left, y: wall.top + fraction * (wall.bottom - wall.top) };
    }
    return { x: wall.right, y: wall.top + fraction * (wall.bottom - wall.top) };
  }

  function wallBasis(side) {
    if (side === "top") return { nx: 0, ny: -1, tx: 1, ty: 0 };
    if (side === "right") return { nx: 1, ny: 0, tx: 0, ty: 1 };
    if (side === "bottom") return { nx: 0, ny: 1, tx: 1, ty: 0 };
    return { nx: -1, ny: 0, tx: 0, ty: 1 };
  }

  function breakWall(side, index) {
    if (isGap(side, index)) return null;

    // Only the segment hit by the ball is removed: 1/12 (about 8.3%) of
    // this wall's length. The remaining eleven segments stay intact.
    walls[side][index] = false;
    const opening = {
      side,
      index,
      fraction: (index + 0.5) / wallSegments
    };
    openings.push(opening);
    status.textContent =
      "A section of the " + side + " wall broke. The ball was deflected.";
    return opening;
  }

  function findTunnelDestination(source, incomingFraction) {
    const preferredSide = oppositeSide[source.side];
    const oppositeGaps = openings
      .filter((opening) => opening.side === preferredSide)
      .sort(
        (a, b) =>
          Math.abs(a.fraction - incomingFraction) -
          Math.abs(b.fraction - incomingFraction)
      );

    if (oppositeGaps.length) return oppositeGaps[0];

    // No opposite-side gap exists: choose the first other existing gap in
    // stable side/index order. Never create a new gap during tunnel travel.
    return (
      openings
        .filter((opening) => opening !== source)
        .sort((a, b) => {
          const sideDifference =
            sideNames.indexOf(a.side) - sideNames.indexOf(b.side);
          return sideDifference || a.index - b.index;
        })[0] || null
    );
  }

  function enterTunnel(source, incomingFraction) {
    const destination = findTunnelDestination(source, incomingFraction);
    if (!destination) return false;

    const sourceBasis = wallBasis(source.side);
    const destinationBasis = wallBasis(destination.side);
    const outwardSpeed =
      ball.vx * sourceBasis.nx + ball.vy * sourceBasis.ny;
    const tangentSpeed =
      ball.vx * sourceBasis.tx + ball.vy * sourceBasis.ty;
    const normalSpeed = Math.max(1.5, Math.abs(outwardSpeed));

    // Keep the same ball and its appearance; rotate its travel through the gap.
    ball.vx =
      -destinationBasis.nx * normalSpeed +
      destinationBasis.tx * tangentSpeed;
    ball.vy =
      -destinationBasis.ny * normalSpeed +
      destinationBasis.ty * tangentSpeed;

    const point = pointOnWall(destination.side, destination.index);
    ball.x = point.x - destinationBasis.nx * (ballRadius + 3);
    ball.y = point.y - destinationBasis.ny * (ballRadius + 3);
    tunnelCooldown = 0.18;
    status.textContent =
      "Tunnel crossed. The ball emerged from the " +
      destination.side +
      " wall.";
    return true;
  }

  function bounceFromWall(axis) {
    if (axis === "x") ball.vx = -ball.vx * 0.88;
    else ball.vy = -ball.vy * 0.88;
  }

  function handleWallContact(side, fraction, axis) {
    const index = getWallIndex(side, fraction);

    if (isGap(side, index)) {
      if (tunnelCooldown <= 0) {
        const source = openings.find(
          (opening) => opening.side === side && opening.index === index
        );
        if (source && enterTunnel(source, fraction)) return true;
      }

      // If this is the only gap, or the tunnel is cooling down, rebound.
      bounceFromWall(axis);
      if (openings.length < 2 && tunnelCooldown <= 0) {
        status.textContent =
          "This gap has no exit yet. Break another wall section to connect a tunnel.";
      }
      return false;
    }

    // Breaking a solid segment does not itself transport the ball.
    breakWall(side, index);
    bounceFromWall(axis);
    return false;
  }

  function drawWalls() {
    ctx.save();
    ctx.strokeStyle = "#a99d83";
    ctx.lineWidth = 5;
    ctx.lineCap = "butt";

    for (const side of sideNames) {
      for (let index = 0; index < wallSegments; index += 1) {
        if (isGap(side, index)) continue;

        const startFraction = index / wallSegments;
        const endFraction = (index + 1) / wallSegments;
        const inset = 3;
        let x1;
        let y1;
        let x2;
        let y2;

        if (side === "top" || side === "bottom") {
          const y = side === "top" ? wall.top : wall.bottom;
          const length = wall.right - wall.left;
          x1 = wall.left + startFraction * length + inset;
          x2 = wall.left + endFraction * length - inset;
          y1 = y2 = y;
        } else {
          const x = side === "left" ? wall.left : wall.right;
          const length = wall.bottom - wall.top;
          y1 = wall.top + startFraction * length + inset;
          y2 = wall.top + endFraction * length - inset;
          x1 = x2 = x;
        }

        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function moveDeflector(point, event) {
    // Keep the square visibly detached from the touching finger: above it and
    // shifted toward the centre of the playfield.
    const rect = canvas.getBoundingClientRect();
    const isTouch = event?.pointerType === "touch" && rect.width > 0 && rect.height > 0;
    const offsetX = isTouch
      ? (point.x < w / 2 ? 64 : -64) * canvas.width / rect.width
      : 0;
    const offsetY = isTouch
      ? (point.y < h / 2 ? -68 : 68) * canvas.height / rect.height
      : 0;
    deflector.targetX = clamp(
      point.x + offsetX,
      wall.left + deflectorHalfSize,
      wall.right - deflectorHalfSize
    );
    deflector.targetY = clamp(
      point.y - offsetY,
      wall.top + deflectorHalfSize,
      wall.bottom - deflectorHalfSize
    );
    deflector.visible = true;
  }

  function spawnPoint() {
    const value = Math.pow(2, Math.floor((consecutiveDeflections - 1) / 3));
    const radius = 9;
    const side = sideNames[Math.floor(Math.random() * sideNames.length)];
    const fraction = random(0.12, 0.88);
    const position = pointOnWall(side, fraction);
    const basis = wallBasis(side);
    const inwardX = -basis.nx;
    const inwardY = -basis.ny;
    const tangentDirection = Math.random() < 0.5 ? -1 : 1;
    const tangentSpeed = random(1.8, 2.8);
    const inwardSpeed = random(0.5, 1.2);

    movingPoints.push({
      x: position.x + inwardX * (radius + 6),
      y: position.y + inwardY * (radius + 6),
      vx: inwardX * inwardSpeed + basis.tx * tangentSpeed * tangentDirection,
      vy: inwardY * inwardSpeed + basis.ty * tangentSpeed * tangentDirection,
      radius,
      value,
      hits: 0
    });

    status.textContent =
      "A " + value + "-point token appeared. Keep the deflections going.";
  }

  function deflectPoint(point) {
    const left = deflector.x - deflectorHalfSize;
    const right = deflector.x + deflectorHalfSize;
    const top = deflector.y - deflectorHalfSize;
    const bottom = deflector.y + deflectorHalfSize;
    const nearestX = clamp(point.x, left, right);
    const nearestY = clamp(point.y, top, bottom);
    const dx = point.x - nearestX;
    const dy = point.y - nearestY;
    const distance = Math.hypot(dx, dy);

    if (distance >= point.radius) return false;

    let nx;
    let ny;
    if (distance > 0.0001) {
      nx = dx / distance;
      ny = dy / distance;
      point.x = nearestX + nx * (point.radius + 0.5);
      point.y = nearestY + ny * (point.radius + 0.5);
    } else {
      const fromCentreX = point.x - deflector.x;
      const fromCentreY = point.y - deflector.y;
      const sideGapX = deflectorHalfSize - Math.abs(fromCentreX);
      const sideGapY = deflectorHalfSize - Math.abs(fromCentreY);
      if (sideGapX < sideGapY) {
        nx = fromCentreX >= 0 ? 1 : -1;
        ny = 0;
        point.x = deflector.x + nx * (deflectorHalfSize + point.radius + 0.5);
      } else {
        nx = 0;
        ny = fromCentreY >= 0 ? 1 : -1;
        point.y = deflector.y + ny * (deflectorHalfSize + point.radius + 0.5);
      }
    }

    const transfer = 0.55;
    const relativeVx = point.vx - deflector.vx * transfer;
    const relativeVy = point.vy - deflector.vy * transfer;
    const normalVelocity = relativeVx * nx + relativeVy * ny;
    if (normalVelocity >= 0) return false;

    point.vx = clamp(
      relativeVx - 2 * normalVelocity * nx + deflector.vx * transfer,
      -14,
      14
    );
    point.vy = clamp(
      relativeVy - 2 * normalVelocity * ny + deflector.vy * transfer,
      -14,
      14
    );
    point.hits += 1;
    return true;
  }

  function deflectBall() {
    if (!deflector.visible) return false;

    // Circle-versus-square contact: find the nearest point on the square.
    const left = deflector.x - deflectorHalfSize;
    const right = deflector.x + deflectorHalfSize;
    const top = deflector.y - deflectorHalfSize;
    const bottom = deflector.y + deflectorHalfSize;
    const nearestX = clamp(ball.x, left, right);
    const nearestY = clamp(ball.y, top, bottom);
    const dx = ball.x - nearestX;
    const dy = ball.y - nearestY;
    const distance = Math.hypot(dx, dy);

    if (distance >= ballRadius) return false;

    let nx;
    let ny;
    if (distance > 0.0001) {
      nx = dx / distance;
      ny = dy / distance;
      ball.x = nearestX + nx * (ballRadius + 0.25);
      ball.y = nearestY + ny * (ballRadius + 0.25);
    } else {
      // If the ball centre is inside the square, eject it through the nearest side.
      const fromCentreX = ball.x - deflector.x;
      const fromCentreY = ball.y - deflector.y;
      const sideGapX = deflectorHalfSize - Math.abs(fromCentreX);
      const sideGapY = deflectorHalfSize - Math.abs(fromCentreY);
      if (sideGapX < sideGapY) {
        nx = fromCentreX >= 0 ? 1 : -1;
        ny = 0;
        ball.x = deflector.x + nx * (deflectorHalfSize + ballRadius + 0.25);
      } else {
        nx = 0;
        ny = fromCentreY >= 0 ? 1 : -1;
        ball.y = deflector.y + ny * (deflectorHalfSize + ballRadius + 0.25);
      }
    }

    const transfer = 0.55;
    const relativeVx = ball.vx - deflector.vx * transfer;
    const relativeVy = ball.vy - deflector.vy * transfer;
    const normalVelocity = relativeVx * nx + relativeVy * ny;

    if (normalVelocity >= 0) return false;

    ball.vx = clamp(
      relativeVx - 2 * normalVelocity * nx + deflector.vx * transfer,
      -14,
      14
    );
    ball.vy = clamp(
      relativeVy - 2 * normalVelocity * ny + deflector.vy * transfer,
      -14,
      14
    );

    consecutiveDeflections += 1;
    status.textContent =
      "Deflection " + consecutiveDeflections + ". Keep the streak alive.";
    if (consecutiveDeflections % 3 === 0) spawnPoint();

    deflector.vx = 0;
    deflector.vy = 0;
    return true;
  }

  function updateMovingPoints(frameScale) {
    const leftEdge = wall.left + 9;
    const rightEdge = wall.right - 9;
    const topEdge = wall.top + 9;
    const bottomEdge = wall.bottom - 9;

    for (let index = movingPoints.length - 1; index >= 0; index -= 1) {
      const point = movingPoints[index];
      point.x += point.vx * frameScale;
      point.y += point.vy * frameScale;

      // Points ricochet from the playfield perimeter before paddle contact.
      if (point.x < leftEdge) {
        point.x = leftEdge;
        point.vx = Math.abs(point.vx);
      } else if (point.x > rightEdge) {
        point.x = rightEdge;
        point.vx = -Math.abs(point.vx);
      }
      if (point.y < topEdge) {
        point.y = topEdge;
        point.vy = Math.abs(point.vy);
      } else if (point.y > bottomEdge) {
        point.y = bottomEdge;
        point.vy = -Math.abs(point.vy);
      }

      // The square can deflect each token three times; its third impact removes it.
      if (deflectPoint(point)) {
        if (point.hits >= 3) {
          movingPoints.splice(index, 1);
          continue;
        }
        status.textContent = "Point deflected " + point.hits + " of 3.";
      }

      // Hitting the central structure destroys a token without awarding it.
      if (
        Math.hypot(point.x - w / 2, point.y - h / 2) <
        eaterRadius + point.radius
      ) {
        movingPoints.splice(index, 1);
        continue;
      }

      // Only the play ball collects a token and adds its value to the score.
      if (
        Math.hypot(point.x - ball.x, point.y - ball.y) <
        point.radius + ballRadius
      ) {
        totalScore += point.value;
        status.textContent =
          "Collected +" + point.value + ". Total score: " + totalScore + ".";
        movingPoints.splice(index, 1);
      }
    }
  }

  function drawMovingPoints() {
    for (const point of movingPoints) {
      const gradient = ctx.createRadialGradient(
        point.x - 3,
        point.y - 3,
        1,
        point.x,
        point.y,
        point.radius
      );
      gradient.addColorStop(0, "#fff3bf");
      gradient.addColorStop(1, "#c58e42");
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(point.x, point.y, point.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#f2d99d";
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = "#392d1f";
      ctx.font = "bold 10px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(String(point.value), point.x, point.y + 3.5);
    }
  }

  function drawBall() {
    const gradient = ctx.createRadialGradient(
      ball.x - 4,
      ball.y - 5,
      1,
      ball.x,
      ball.y,
      ballRadius + 2
    );
    gradient.addColorStop(0, "#fff7dc");
    gradient.addColorStop(1, "#c9a96e");
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ballRadius, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawDeflector() {
    if (!deflector.visible) return;

    ctx.save();
    ctx.fillStyle = "#d8bd83";
    ctx.fillRect(
      deflector.x - deflectorHalfSize,
      deflector.y - deflectorHalfSize,
      deflectorHalfSize * 2,
      deflectorHalfSize * 2
    );
    ctx.strokeStyle = "#f5e7c6";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(
      deflector.x - deflectorHalfSize,
      deflector.y - deflectorHalfSize,
      deflectorHalfSize * 2,
      deflectorHalfSize * 2
    );
    ctx.restore();
  }

  function drawScore() {
    ctx.save();
    ctx.fillStyle = "#d9cba9";
    ctx.font = "600 13px system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(
      "SCORE " + totalScore + "     DEFLECTION STREAK " + consecutiveDeflections,
      wall.left + 4,
      wall.top + 24
    );
    ctx.restore();
  }

  function drawGameOver() {
    ctx.save();
    ctx.fillStyle = "#f1e9d9";
    ctx.textAlign = "center";
    ctx.font = "bold 30px system-ui, sans-serif";
    ctx.fillText("GAME OVER", w / 2, h / 2 - 112);
    ctx.font = "16px system-ui, sans-serif";
    ctx.fillText("Final score: " + totalScore, w / 2, h / 2 - 82);
    ctx.restore();
  }

  function draw() {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#25231d";
    ctx.fillRect(0, 0, w, h);

    drawWalls();

    ctx.fillStyle = "#70483d";
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, eaterRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ead7c2";
    ctx.textAlign = "center";
    ctx.font = "bold 34px system-ui, sans-serif";
    ctx.fillText(gameOver ? String(Math.ceil(gameOverTimer)) : String(lives), w / 2, h / 2 + 10);
    ctx.font = "600 10px system-ui, sans-serif";
    ctx.fillText(gameOver ? "RESTART IN" : "LIVES", w / 2, h / 2 + 27);

    drawScore();
    drawMovingPoints();
    drawBall();
    drawDeflector();

    if (gameOver) drawGameOver();
  }

  function reset() {
    ball = { x: w * 0.2, y: h * 0.72, vx: 2.2, vy: -1.1 };
    walls = makeWalls();
    openings = [];
    movingPoints = [];
    totalScore = 0;
    lives = 3;
    consecutiveDeflections = 0;
    tunnelCooldown = 0;
    gameOver = false;
    gameOverTimer = 0;

    deflector.x = w * 0.5;
    deflector.y = h * 0.82;
    deflector.targetX = deflector.x;
    deflector.targetY = deflector.y;
    deflector.vx = 0;
    deflector.vy = 0;
    deflector.previousX = deflector.x;
    deflector.previousY = deflector.y;
    deflector.lastTime = 0;
    deflector.visible = true;

    status.textContent = "Move the square. Deflect the ball. Collect points.";
    draw();
  }

  function update(dt) {
    if (gameOver) {
      gameOverTimer = Math.max(0, gameOverTimer - dt / 1000);
      if (gameOverTimer <= 0) {
        reset();
        canvas.dispatchEvent?.(new Event("experiencerestart"));
      }
      return;
    }

    const frameScale = dt / 16;
    tunnelCooldown = Math.max(0, tunnelCooldown - dt / 1000);
    ball.vy += 0.018 * frameScale;
    ball.x += ball.vx * frameScale;
    ball.y += ball.vy * frameScale;

    const leftEdge = wall.left + ballRadius;
    const rightEdge = wall.right - ballRadius;
    const topEdge = wall.top + ballRadius;
    const bottomEdge = wall.bottom - ballRadius;

    let teleported = false;
    if (ball.x <= leftEdge) {
      const fraction = wallFraction("left", ball.x, ball.y);
      ball.x = leftEdge;
      teleported = handleWallContact("left", fraction, "x");
    } else if (ball.x >= rightEdge) {
      const fraction = wallFraction("right", ball.x, ball.y);
      ball.x = rightEdge;
      teleported = handleWallContact("right", fraction, "x");
    }

    if (!teleported) {
      if (ball.y <= topEdge) {
        const fraction = wallFraction("top", ball.x, ball.y);
        ball.y = topEdge;
        teleported = handleWallContact("top", fraction, "y");
      } else if (ball.y >= bottomEdge) {
        const fraction = wallFraction("bottom", ball.x, ball.y);
        ball.y = bottomEdge;
        teleported = handleWallContact("bottom", fraction, "y");
      }
    }

    ball.x = clamp(ball.x, leftEdge, rightEdge);
    ball.y = clamp(ball.y, topEdge, bottomEdge);

    // Ease toward the pointer target rather than snapping to touch samples.
    const previousX = deflector.x;
    const previousY = deflector.y;
    deflector.x += (deflector.targetX - deflector.x) * 0.72;
    deflector.y += (deflector.targetY - deflector.y) * 0.72;
    deflector.vx = clamp(deflector.x - previousX, -16, 16);
    deflector.vy = clamp(deflector.y - previousY, -16, 16);

    deflectBall();
    deflector.vx *= 0.72;
    deflector.vy *= 0.72;

    updateMovingPoints(frameScale);

    if (
      Math.hypot(ball.x - w / 2, ball.y - h / 2) <
      eaterRadius + ballRadius
    ) {
      lives = Math.max(0, lives - 1);
      if (lives === 0) {
        gameOver = true;
        gameOverTimer = 3;
        status.textContent = "Game over. Restarting in 3 seconds.";
        canvas.dispatchEvent?.(new Event("experiencegameover"));
      } else {
        // A life loss resets the moving ball and deflection streak, while
        // preserving score, collected/opened progress, and active tokens.
        ball = { x: w * 0.2, y: h * 0.72, vx: 2.2, vy: -1.1 };
        consecutiveDeflections = 0;
        tunnelCooldown = 0;
        deflector.x = w * 0.5;
        deflector.y = h * 0.82;
        deflector.targetX = deflector.x;
        deflector.targetY = deflector.y;
        deflector.vx = 0;
        deflector.vy = 0;
        deflector.previousX = deflector.x;
        deflector.previousY = deflector.y;
        deflector.lastTime = 0;
        status.textContent =
          "Life lost. " + lives + " " + (lives === 1 ? "life" : "lives") + " remaining.";
      }
    }
  }

  input.on("down", (point, event) => {
    canvas.setPointerCapture?.(point.pointerId);
    moveDeflector(point, event);
  });
  input.on("move", (point, event) => {
    moveDeflector(point, event);
  });
  input.on("up", (point, event) => {
    moveDeflector(point, event);
    deflector.vx = 0;
    deflector.vy = 0;
  });

  life.listen(window, "resize", resizeCanvas);
  if (window.visualViewport) life.listen(window.visualViewport, "resize", resizeCanvas);
  reset();

  return {
    start() {
      life.start((dt) => {
        update(dt);
        draw();
      });
    },
    pause() {
      life.pause();
    },
    restart: reset,
    resize: resizeCanvas,
    async destroy() {
      life.destroy();
      input.destroy();
    },
    saveProgress(data) {
      return storage.set("game-01", data);
    },
    loadProgress() {
      return storage.get("game-01");
    }
  };
}
