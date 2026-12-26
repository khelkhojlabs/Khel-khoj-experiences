import { Lifecycle } from "../../core/lifecycle.js";
import { InputManager } from "../../core/input-manager.js";

/*
 * Game 01: breakable perimeter and random tunnel exits.
 * The existing ball acceleration, drag-to-flick input and eater behaviour
 * are retained. A solid wall hit breaks that segment and opens a second,
 * randomly selected exit. Travelling through any opening moves the ball
 * to another opening while preserving its speed and tangential momentum.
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
  const eaterRadius = 48;
  const horizontalSegments = 24;
  const verticalSegments = 16;
  const sideNames = ["top", "right", "bottom", "left"];

  let ball = { x: w * 0.2, y: h * 0.72, vx: 2.2, vy: -1.1 };
  let drag = null;
  let openings = [];
  let tunnelCooldown = 0;

  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const randomInt = (max) => Math.floor(Math.random() * max);
  const segmentCount = (side) =>
    side === "top" || side === "bottom"
      ? horizontalSegments
      : verticalSegments;

  function makeWalls() {
    return {
      top: Array(horizontalSegments).fill(true),
      right: Array(verticalSegments).fill(true),
      bottom: Array(horizontalSegments).fill(true),
      left: Array(verticalSegments).fill(true)
    };
  }

  let walls = makeWalls();

  function getSegment(side, x, y) {
    const count = segmentCount(side);
    const fraction =
      side === "top" || side === "bottom"
        ? (x - wall.left) / (wall.right - wall.left)
        : (y - wall.top) / (wall.bottom - wall.top);
    return clamp(Math.floor(fraction * count), 0, count - 1);
  }

  function openingKey(side, index) {
    return side + ":" + index;
  }

  function isOpen(side, index) {
    return walls[side][index] === false;
  }

  function addOpening(side, index) {
    if (isOpen(side, index)) return false;
    walls[side][index] = false;
    openings.push({ side, index, key: openingKey(side, index) });
    return true;
  }

  function breakWall(side, index) {
    if (!addOpening(side, index)) return null;
    const source = openings.find(
      (opening) => opening.key === openingKey(side, index)
    );

    // Every broken section creates a second, arbitrary exit elsewhere.
    const candidates = [];
    for (const candidateSide of sideNames) {
      for (let i = 0; i < segmentCount(candidateSide); i += 1) {
        if (!isOpen(candidateSide, i)) {
          candidates.push({ side: candidateSide, index: i });
        }
      }
    }

    if (candidates.length) {
      const exit = candidates[randomInt(candidates.length)];
      addOpening(exit.side, exit.index);
    }

    return source;
  }

  function pointOnWall(side, index) {
    const fraction = (index + 0.5) / segmentCount(side);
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
    // Outward normal and a consistent tangent for each side.
    if (side === "top") return { nx: 0, ny: -1, tx: 1, ty: 0 };
    if (side === "right") return { nx: 1, ny: 0, tx: 0, ty: 1 };
    if (side === "bottom") return { nx: 0, ny: 1, tx: 1, ty: 0 };
    return { nx: -1, ny: 0, tx: 0, ty: 1 };
  }

  function enterTunnel(source) {
    const destinations = openings.filter((opening) => opening.key !== source.key);
    if (!destinations.length) return false;

    const destination = destinations[randomInt(destinations.length)];
    const sourceBasis = wallBasis(source.side);
    const destinationBasis = wallBasis(destination.side);
    const outwardSpeed =
      ball.vx * sourceBasis.nx + ball.vy * sourceBasis.ny;
    const tangentSpeed =
      ball.vx * sourceBasis.tx + ball.vy * sourceBasis.ty;
    const normalSpeed = Math.max(1.5, Math.abs(outwardSpeed));

    // Carry outward momentum into the destination as inward momentum.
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
    status.textContent = "Tunnel crossed. The ball emerged from another opening.";
    return true;
  }

  function handleWallContact(side, segment, axis) {
    if (isOpen(side, segment)) {
      if (tunnelCooldown <= 0) {
        const opening = openings.find(
          (item) => item.key === openingKey(side, segment)
        );
        if (opening) return enterTunnel(opening);
      }
      // Avoid pinning the ball against an opening during the cooldown.
      if (axis === "x") ball.vx *= -0.88;
      else ball.vy *= -0.88;
      return false;
    }

    // Break on impact and use the newly created opening immediately.
    const source = breakWall(side, segment);
    if (source && enterTunnel(source)) {
      status.textContent =
        "Wall broken. The ball travelled through the new tunnel.";
      return true;
    }

    if (axis === "x") ball.vx *= -0.88;
    else ball.vy *= -0.88;
    return false;
  }

  function drawWall() {
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#a99d83";

    for (const side of sideNames) {
      const count = segmentCount(side);
      for (let i = 0; i < count; i += 1) {
        if (isOpen(side, i)) continue;
        const startFraction = i / count;
        const endFraction = (i + 1) / count;
        let start;
        let end;
        if (side === "top" || side === "bottom") {
          start = {
            x: wall.left + startFraction * (wall.right - wall.left),
            y: side === "top" ? wall.top : wall.bottom
          };
          end = {
            x: wall.left + endFraction * (wall.right - wall.left),
            y: start.y
          };
        } else {
          start = {
            x: side === "left" ? wall.left : wall.right,
            y: wall.top + startFraction * (wall.bottom - wall.top)
          };
          end = {
            x: start.x,
            y: wall.top + endFraction * (wall.bottom - wall.top)
          };
        }
        ctx.beginPath();
        ctx.moveTo(start.x, start.y);
        ctx.lineTo(end.x, end.y);
        ctx.stroke();
      }
    }

    // Openings are marked with the same warm accent used by the ball.
    ctx.strokeStyle = "#d9bd83";
    ctx.lineWidth = 5;
    ctx.shadowColor = "#d9bd83";
    ctx.shadowBlur = 7;
    for (const opening of openings) {
      const point = pointOnWall(opening.side, opening.index);
      ctx.beginPath();
      if (opening.side === "top" || opening.side === "bottom") {
        ctx.moveTo(point.x - 9, point.y);
        ctx.lineTo(point.x + 9, point.y);
      } else {
        ctx.moveTo(point.x, point.y - 9);
        ctx.lineTo(point.x, point.y + 9);
      }
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
  }

  function draw() {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#25231d";
    ctx.fillRect(0, 0, w, h);

    drawWall();

    ctx.fillStyle = "#70483d";
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, eaterRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ead7c2";
    ctx.font = "bold 12px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("EATER", w / 2, h / 2 + 4);

    ctx.fillStyle = "#d8bd83";
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ballRadius, 0, Math.PI * 2);
    ctx.fill();

    if (drag) {
      ctx.strokeStyle = "#e4c98d";
      ctx.setLineDash([7, 6]);
      ctx.beginPath();
      ctx.moveTo(ball.x, ball.y);
      ctx.lineTo(
        ball.x + (ball.x - drag.x) * 1.4,
        ball.y + (ball.y - drag.y) * 1.4
      );
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  function reset() {
    ball = { x: w * 0.2, y: h * 0.72, vx: 2.2, vy: -1.1 };
    walls = makeWalls();
    openings = [];
    tunnelCooldown = 0;
    drag = null;
    status.textContent =
      "Touch the ball, drag to aim, then release to flick. Hit a wall to break a section.";
    draw();
  }

  function update(dt) {
    if (drag) return;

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
      const segment = getSegment("left", ball.x, ball.y);
      ball.x = leftEdge;
      teleported = handleWallContact("left", segment, "x");
    } else if (ball.x >= rightEdge) {
      const segment = getSegment("right", ball.x, ball.y);
      ball.x = rightEdge;
      teleported = handleWallContact("right", segment, "x");
    }

    // A tunnel crossing changes both coordinates; don't test a second wall
    // using the ball's new position in the same frame.
    if (!teleported) {
      if (ball.y <= topEdge) {
        const segment = getSegment("top", ball.x, ball.y);
        ball.y = topEdge;
        teleported = handleWallContact("top", segment, "y");
      } else if (ball.y >= bottomEdge) {
        const segment = getSegment("bottom", ball.x, ball.y);
        ball.y = bottomEdge;
        teleported = handleWallContact("bottom", segment, "y");
      }
    }

    ball.x = clamp(ball.x, leftEdge, rightEdge);
    ball.y = clamp(ball.y, topEdge, bottomEdge);

    if (
      Math.hypot(ball.x - w / 2, ball.y - h / 2) <
      eaterRadius + ballRadius
    ) {
      reset();
      status.textContent = "Caught by the eater — prototype reset.";
    }
  }

  input.on("down", (point) => {
    if (Math.hypot(point.x - ball.x, point.y - ball.y) < 44) {
      drag = point;
      canvas.setPointerCapture?.(point.pointerId);
    }
  });
  input.on("move", (point) => {
    if (drag) drag = point;
  });
  input.on("up", (point) => {
    if (!drag) return;
    ball.vx = clamp((ball.x - point.x) * 0.075, -11, 11);
    ball.vy = clamp((ball.y - point.y) * 0.075, -11, 11);
    drag = null;
  });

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
