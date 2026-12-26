import { Lifecycle } from "../../core/lifecycle.js";
import { InputManager } from "../../core/input-manager.js";

/*
 * Game 01
 * - The cursor/touch position controls a circular deflector.
 * - A solid wall hit breaks that entire side and deflects the ball.
 * - Tunnel travel happens only when the ball later hits an open side.
 * - Tunnel destinations prefer the opposite open side, then any other
 *   open side. Destination selection is deterministic.
 * - The eater ends the game immediately; there are no lives.
 */
export function createGame01({ canvas, status, storage }) {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");

  const life = new Lifecycle();
  const input = new InputManager(canvas);
  const w = canvas.width;
  const h = canvas.height;

  const wall = { left: 36, right: w - 36, top: 36, bottom: h - 36 };
  const ballRadius = 12;
  const deflectorRadius = ballRadius * 1.3;
  const eaterRadius = 48;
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
    vx: 0,
    vy: 0,
    lastTime: 0,
    visible: true
  };
  let walls = makeWalls();
  let openings = [];
  let tunnelCooldown = 0;
  let gameOver = false;

  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  function makeWalls() {
    return { top: true, right: true, bottom: true, left: true };
  }

  function isOpen(side) {
    return walls[side] === false;
  }

  function wallFraction(side, x, y) {
    return clamp(
      side === "top" || side === "bottom"
        ? (x - wall.left) / (wall.right - wall.left)
        : (y - wall.top) / (wall.bottom - wall.top),
      0,
      1
    );
  }

  function pointOnWall(side, fraction) {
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

  function breakWall(side, fraction) {
    if (isOpen(side)) return null;

    // A hit removes the entire wall, not just a small section.
    walls[side] = false;
    const opening = { side, fraction };
    openings.push(opening);
    status.textContent =
      "The " + side + " wall broke completely. The ball was deflected.";
    return opening;
  }

  function enterTunnel(source, incomingFraction) {
    const preferredSide = oppositeSide[source.side];
    let destination = openings.find(
      (opening) => opening.side === preferredSide
    );

    // If the opposite wall has no opening, use the first other open wall.
    if (!destination) {
      destination = openings.find(
        (opening) => opening.side !== source.side
      );
    }
    if (!destination) return false;

    const sourceBasis = wallBasis(source.side);
    const destinationBasis = wallBasis(destination.side);
    const outwardSpeed =
      ball.vx * sourceBasis.nx + ball.vy * sourceBasis.ny;
    const tangentSpeed =
      ball.vx * sourceBasis.tx + ball.vy * sourceBasis.ty;
    const normalSpeed = Math.max(1.5, Math.abs(outwardSpeed));

    // Reorient the velocity through the tunnel without changing the ball's
    // appearance or choosing a random destination.
    ball.vx =
      -destinationBasis.nx * normalSpeed +
      destinationBasis.tx * tangentSpeed;
    ball.vy =
      -destinationBasis.ny * normalSpeed +
      destinationBasis.ty * tangentSpeed;

    const targetFraction =
      destination.side === preferredSide
        ? incomingFraction
        : destination.fraction;
    const point = pointOnWall(destination.side, targetFraction);

    // Place the ball just inside the destination wall.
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
    if (isOpen(side)) {
      if (tunnelCooldown <= 0) {
        const source = openings.find((opening) => opening.side === side);
        if (source && enterTunnel(source, fraction)) return true;
      }

      // An isolated opening has no connected destination yet.
      bounceFromWall(axis);
      if (tunnelCooldown <= 0 && openings.length < 2) {
        status.textContent =
          "This wall is open. Break another wall to create a tunnel exit.";
      }
      return false;
    }

    // First impact destroys the complete side but reflects the ball.
    breakWall(side, fraction);
    bounceFromWall(axis);
    return false;
  }

  function drawWalls() {
    ctx.save();
    ctx.strokeStyle = "#a99d83";
    ctx.lineWidth = 5;
    ctx.lineCap = "butt";
    ctx.lineJoin = "miter";

    const segments = {
      top: [wall.left, wall.top, wall.right, wall.top],
      right: [wall.right, wall.top, wall.right, wall.bottom],
      bottom: [wall.left, wall.bottom, wall.right, wall.bottom],
      left: [wall.left, wall.top, wall.left, wall.bottom]
    };

    for (const side of sideNames) {
      if (isOpen(side)) continue;
      const [x1, y1, x2, y2] = segments[side];
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function moveDeflector(point, event) {
    deflector.x = clamp(
      point.x,
      wall.left + deflectorRadius,
      wall.right - deflectorRadius
    );
    deflector.y = clamp(
      point.y,
      wall.top + deflectorRadius,
      wall.bottom - deflectorRadius
    );

    const now = Number(event?.timeStamp) || 0;
    const elapsed =
      deflector.lastTime && now > deflector.lastTime
        ? Math.max(1, now - deflector.lastTime)
        : 16;
    const frameScale = elapsed / 16;

    deflector.vx = clamp(
      (deflector.x - (deflector.previousX ?? deflector.x)) / frameScale,
      -16,
      16
    );
    deflector.vy = clamp(
      (deflector.y - (deflector.previousY ?? deflector.y)) / frameScale,
      -16,
      16
    );
    deflector.previousX = deflector.x;
    deflector.previousY = deflector.y;
    deflector.lastTime = now;
    deflector.visible = true;
  }

  function deflectBall() {
    if (!deflector.visible) return false;

    let dx = ball.x - deflector.x;
    let dy = ball.y - deflector.y;
    let distance = Math.hypot(dx, dy);
    const minimumDistance = ballRadius + deflectorRadius;

    if (distance >= minimumDistance) return false;

    let nx;
    let ny;
    if (distance > 0.0001) {
      nx = dx / distance;
      ny = dy / distance;
    } else {
      const speed = Math.hypot(ball.vx, ball.vy) || 1;
      nx = -ball.vx / speed;
      ny = -ball.vy / speed;
    }

    // Separate the circles so the ball cannot remain embedded in the
    // deflector. Only reflect when the ball is moving into it.
    ball.x = deflector.x + nx * (minimumDistance + 0.25);
    ball.y = deflector.y + ny * (minimumDistance + 0.25);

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
    status.textContent = "Deflected. Move the cursor-ball to steer.";
    deflector.vx = 0;
    deflector.vy = 0;
    return true;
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

    const gradient = ctx.createRadialGradient(
      deflector.x - 5,
      deflector.y - 6,
      1,
      deflector.x,
      deflector.y,
      deflectorRadius
    );
    gradient.addColorStop(0, "#fff0c4");
    gradient.addColorStop(0.65, "#dfbd79");
    gradient.addColorStop(1, "#9f7c49");

    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.35)";
    ctx.shadowBlur = 8;
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(
      deflector.x,
      deflector.y,
      deflectorRadius,
      0,
      Math.PI * 2
    );
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "#f0dfb6";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  function drawGameOver() {
    ctx.save();
    ctx.fillStyle = "rgba(20, 18, 15, 0.72)";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#f1e9d9";
    ctx.textAlign = "center";
    ctx.font = "bold 34px system-ui, sans-serif";
    ctx.fillText("GAME OVER", w / 2, h / 2 - 10);
    ctx.font = "17px system-ui, sans-serif";
    ctx.fillText("The eater caught the ball.", w / 2, h / 2 + 22);
    ctx.fillText("Press Restart to play again.", w / 2, h / 2 + 49);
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
    ctx.font = "bold 12px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("EATER", w / 2, h / 2 + 4);

    drawBall();
    drawDeflector();

    if (gameOver) drawGameOver();
  }

  function reset() {
    ball = { x: w * 0.2, y: h * 0.72, vx: 2.2, vy: -1.1 };
    walls = makeWalls();
    openings = [];
    tunnelCooldown = 0;
    gameOver = false;

    deflector.x = w * 0.5;
    deflector.y = h * 0.82;
    deflector.vx = 0;
    deflector.vy = 0;
    deflector.previousX = deflector.x;
    deflector.previousY = deflector.y;
    deflector.lastTime = 0;
    deflector.visible = true;

    status.textContent =
      "Move the cursor-ball or touch point into the ball's path to deflect it.";
    draw();
  }

  function update(dt) {
    if (gameOver) return;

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

    deflectBall();
    deflector.vx *= 0.72;
    deflector.vy *= 0.72;

    if (
      Math.hypot(ball.x - w / 2, ball.y - h / 2) <
      eaterRadius + ballRadius
    ) {
      gameOver = true;
      status.textContent = "Game over. The eater caught the ball.";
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
