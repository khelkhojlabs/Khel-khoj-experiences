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
  const baseWallSegments = 12;
  const northSouthWallGap = 18;
  let level = 1;
  let gameStarted = false;
  let levelComplete = false;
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
  let pointBallsGenerated = 0;
  let specialBallsGenerated = 0;
  let magnetUntil = 0;
  let magnetSlotCounter = 0;
  let slowUntil = 0;
  let levelStartedAt = 0;
  let roundTimeMs = 0;
  const powerUpSequence = ["magnet", "slow", "wallEater", "life"];
  let powerUpBag = [];
  let lastPowerUp = null;
  const powerUpColours = {
    magnet: "#a978d6",
    slow: "#62b8cf",
    wallEater: "#e58b4c",
    life: "#75b77a"
  };

  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const random = (min, max) => min + Math.random() * (max - min);

  function resizeCanvas() {
    const bounds = canvas.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    const nextHeight = mobileViewport ? 900 : 600;
    const nextWidth = Math.max(320, Math.round(nextHeight * bounds.width / Math.max(1, bounds.height)));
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

  function getWallSegments(side) {
    return baseWallSegments;
  }

  function makeWalls() {
    return {
      top: Array(baseWallSegments).fill(true),
      right: Array(baseWallSegments).fill(true),
      bottom: Array(baseWallSegments).fill(true),
      left: Array(baseWallSegments).fill(true),
      topInner: level >= 2 ? Array(baseWallSegments).fill(true) : [],
      bottomInner: level >= 2 ? Array(baseWallSegments).fill(true) : []
    };
  }

  function getWallIndex(side, fraction) {
    return clamp(Math.floor(fraction * baseWallSegments), 0, baseWallSegments - 1);
  }

  function getWallLayer(side, layer = "outer") {
    if (layer === "inner") {
      if (side === "top") return walls.topInner;
      if (side === "bottom") return walls.bottomInner;
      return [];
    }
    return walls[side];
  }

  function isGap(side, index, layer = "outer") {
    const segments = getWallLayer(side, layer);
    return !segments.length || segments[index] === false;
  }

  function areAllWallsBroken() {
    const outerBroken = sideNames.every(side => walls[side].every(segment => !segment));
    if (!outerBroken) return false;
    if (level < 2) return true;
    return walls.topInner.every(segment => !segment) &&
      walls.bottomInner.every(segment => !segment);
  }

  function getRoundSummary() {
    const elapsed = roundTimeMs || (levelStartedAt ? performance.now() - levelStartedAt : 0);
    return {
      points: totalScore,
      lives,
      level,
      timeMs: Math.max(0, elapsed)
    };
  }

  function captureRoundTime() {
    if (levelStartedAt) roundTimeMs = Math.max(0, performance.now() - levelStartedAt);
    levelStartedAt = 0;
    return getRoundSummary();
  }

  function completeLevelIfReady() {
    if (levelComplete || lives < 1 || !areAllWallsBroken()) return;
    levelComplete = true;
    gameStarted = false;
    lives += 1;
    const summary = captureRoundTime();
    const eventName = level >= 3
      ? "experiencecampaigncomplete"
      : "experiencelevelcomplete";
    canvas.dispatchEvent?.(new CustomEvent(eventName, { detail: { level, summary } }));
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
    const fraction = (index + 0.5) / getWallSegments(side);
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

  function areAllWallsBroken() {
    return sideNames.every((side) => walls[side].every((segment) => !segment));
  }

  function getRoundSummary() {
    const elapsed = roundTimeMs || (levelStartedAt ? performance.now() - levelStartedAt : 0);
    return {
      points: totalScore,
      lives,
      level,
      timeMs: Math.max(0, elapsed)
    };
  }

  function captureRoundTime() {
    if (levelStartedAt) roundTimeMs = Math.max(0, performance.now() - levelStartedAt);
    levelStartedAt = 0;
    return getRoundSummary();
  }

  function completeLevelIfReady() {
    if (levelComplete || lives < 1 || !areAllWallsBroken()) return;
    levelComplete = true;
    gameStarted = false;
    lives += 1;
    const summary = captureRoundTime();
    const eventName = level >= 3
      ? "experiencecampaigncomplete"
      : "experiencelevelcomplete";
    canvas.dispatchEvent?.(new CustomEvent(eventName, { detail: { level, summary } }));
  }

  function wallBasis(side) {
    if (side === "top") return { nx: 0, ny: -1, tx: 1, ty: 0 };
    if (side === "right") return { nx: 1, ny: 0, tx: 0, ty: 1 };
    if (side === "bottom") return { nx: 0, ny: 1, tx: 1, ty: 0 };
    return { nx: -1, ny: 0, tx: 0, ty: 1 };
  }

  function breakWall(side, index, layer = "outer") {
    if (isGap(side, index, layer)) return null;
    const segments = getWallLayer(side, layer);
    segments[index] = false;

    let opening = null;
    if (layer === "outer") {
      opening = {
        side,
        index,
        layer,
        fraction: (index + 0.5) / getWallSegments(side)
      };
      openings.push(opening);
    }
    completeLevelIfReady();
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
    return true;
  }

  function bounceFromWall(axis) {
    if (axis === "x") ball.vx = -ball.vx * 0.88;
    else ball.vy = -ball.vy * 0.88;
  }

  function handleWallContact(side, fraction, axis, layer = "outer") {
    const index = getWallIndex(side, fraction);

    if (layer === "inner") {
      if (isGap(side, index, "inner")) return "pass";
      breakWall(side, index, "inner");
      bounceFromWall(axis);
      return "blocked";
    }

    // An outer north/south gap is usable only after its inner rail is also open.
    if (isGap(side, index, "outer")) {
      const innerStillBlocks =
        level >= 2 &&
        (side === "top" || side === "bottom") &&
        !isGap(side, index, "inner");
      if (innerStillBlocks) {
        bounceFromWall(axis);
        return "blocked";
      }

      if (tunnelCooldown <= 0) {
        const source = openings.find(
          opening => opening.side === side && opening.index === index
        );
        if (source && enterTunnel(source, fraction)) return "tunnel";
      }

      bounceFromWall(axis);
      return "blocked";
    }

    breakWall(side, index, "outer");
    bounceFromWall(axis);
    return "blocked";
  }

  function drawWallLayer(side, segmentsState, layer = "outer") {
    const segments = segmentsState.length;
    if (!segments) return;

    for (let index = 0; index < segments; index += 1) {
      if (segmentsState[index] === false) continue;
      const startFraction = index / segments;
      const endFraction = (index + 1) / segments;
      const inset = 3;
      let x1, y1, x2, y2;

      if (side === "top" || side === "bottom") {
        const offset = layer === "inner" ? northSouthWallGap : 0;
        const y = side === "top" ? wall.top + offset : wall.bottom - offset;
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

      ctx.strokeStyle = layer === "inner" ? "#d7c69d" : "#a99d83";
      ctx.lineWidth = layer === "inner" ? 4 : 5;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
  }

  function drawWalls() {
    ctx.save();
    ctx.lineCap = "butt";
    for (const side of sideNames) {
      drawWallLayer(side, walls[side], "outer");
    }
    if (level >= 2) {
      drawWallLayer("top", walls.topInner, "inner");
      drawWallLayer("bottom", walls.bottomInner, "inner");
    }
    ctx.restore();
  }

    function moveDeflector(point, event) {
    // Always place the deflector at the latest pointer coordinate. Do not
    // interpolate toward the touch point: the finger may begin anywhere.
    deflector.directInput = true;
    const extentX = deflectorHalfSize * (level >= 3 ? 1.35 : 1);
    const extentY = deflectorHalfSize * (level >= 3 ? 1.28 : 1);
    deflector.targetX = clamp(
      point.x,
      wall.left + extentX,
      wall.right - extentX
    );
    deflector.targetY = clamp(
      point.y,
      wall.top + extentY,
      wall.bottom - extentY
    );
    deflector.visible = true;
  }

  function createPointBall(value, specialPower = null) {
    const radius = 9;
    const side = sideNames[Math.floor(Math.random() * sideNames.length)];
    const segmentIndex = Math.floor(random(0.12, 0.88) * getWallSegments(side));
    const position = pointOnWall(side, segmentIndex);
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
      touches: 0,
      aimedAtCore: false,
      specialPower,
      colour: specialPower ? powerUpColours[specialPower] : null,
      magnetStuck: false,
      magnetSlot: performance.now() < magnetUntil ? magnetSlotCounter++ : null
    });
  }

  function nextRandomPowerUp() {
    if (!powerUpBag.length) {
      powerUpBag = [...powerUpSequence];
      for (let index = powerUpBag.length - 1; index > 0; index -= 1) {
        const swapIndex = Math.floor(Math.random() * (index + 1));
        [powerUpBag[index], powerUpBag[swapIndex]] =
          [powerUpBag[swapIndex], powerUpBag[index]];
      }
      // Avoid an identical power on either side of a shuffle-bag boundary.
      if (powerUpBag.length > 1 && powerUpBag[powerUpBag.length - 1] === lastPowerUp) {
        const swapIndex = Math.floor(Math.random() * (powerUpBag.length - 1));
        [powerUpBag[swapIndex], powerUpBag[powerUpBag.length - 1]] =
          [powerUpBag[powerUpBag.length - 1], powerUpBag[swapIndex]];
      }
    }
    lastPowerUp = powerUpBag.pop();
    return lastPowerUp;
  }

  function spawnPoint() {
    const value = Math.pow(2, Math.floor((consecutiveDeflections - 1) / 3));
    createPointBall(value);

    // An extra special ball appears after every fifth ordinary point ball.
    pointBallsGenerated += 1;
    if (pointBallsGenerated % 5 === 0) {
      createPointBall(value, nextRandomPowerUp());
    }
  }

    function destroyThreeWallSegments() {
    const groups = sideNames.map(side => ({ side, layer: "outer", segments: walls[side] }));
    if (level >= 2) {
      groups.push(
        { side: "top", layer: "inner", segments: walls.topInner },
        { side: "bottom", layer: "inner", segments: walls.bottomInner }
      );
    }

    const triples = [];
    for (const group of groups) {
      for (let start = 0; start <= group.segments.length - 3; start += 1) {
        if (group.segments[start] && group.segments[start + 1] && group.segments[start + 2]) {
          triples.push({ side: group.side, layer: group.layer, start });
        }
      }
    }

    let targets = [];
    if (triples.length) {
      const chosen = triples[Math.floor(Math.random() * triples.length)];
      targets = [0, 1, 2].map(offset => ({
        side: chosen.side, layer: chosen.layer, index: chosen.start + offset
      }));
    } else {
      const remaining = [];
      for (const group of groups) {
        group.segments.forEach((intact, index) => {
          if (intact) remaining.push({ side: group.side, layer: group.layer, index });
        });
      }
      for (let index = remaining.length - 1; index > 0; index -= 1) {
        const swapIndex = Math.floor(Math.random() * (index + 1));
        [remaining[index], remaining[swapIndex]] = [remaining[swapIndex], remaining[index]];
      }
      targets = remaining.slice(0, 3);
    }

    for (const target of targets) {
      if (levelComplete) break;
      breakWall(target.side, target.index, target.layer);
    }
  }

    function activatePowerUp(power) {
    const now = performance.now();
    if (power === "magnet") {
      magnetUntil = now + 5000;
      magnetSlotCounter = 0;
      movingPoints.forEach((point, index) => {
        point.magnetSlot = index;
        point.magnetStuck = false;
      });
    } else if (power === "slow") {
      slowUntil = now + 3000;
    } else if (power === "wallEater") {
      destroyThreeWallSegments();
    } else if (power === "life") {
      lives += 1;
    }
  }

  function deflectorVertices() {
    const size = deflectorHalfSize;
    if (level >= 3) {
      // Level 3 changes only the deflector: square to triangle.
      return [
        { x: deflector.x, y: deflector.y - size * 1.28 },
        { x: deflector.x + size * 1.35, y: deflector.y + size },
        { x: deflector.x - size * 1.35, y: deflector.y + size }
      ];
    }
    return [
      { x: deflector.x - size, y: deflector.y - size },
      { x: deflector.x + size, y: deflector.y - size },
      { x: deflector.x + size, y: deflector.y + size },
      { x: deflector.x - size, y: deflector.y + size }
    ];
  }

  function pointInPolygon(x, y, vertices) {
    let inside = false;
    for (let i = 0, j = vertices.length - 1; i < vertices.length; j = i++) {
      const a = vertices[i];
      const b = vertices[j];
      const crosses = (a.y > y) !== (b.y > y) &&
        x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y + 1e-9) + a.x;
      if (crosses) inside = !inside;
    }
    return inside;
  }

  function circlePolygonContact(circle, radius) {
    const vertices = deflectorVertices();
    let nearest = null;
    let minDistanceSquared = Infinity;
    let nearestOutward = { x: 0, y: -1 };

    // Positive signed area in canvas coordinates uses the right-hand edge normal as outward.
    let area = 0;
    for (let i = 0; i < vertices.length; i += 1) {
      const a = vertices[i];
      const b = vertices[(i + 1) % vertices.length];
      area += a.x * b.y - b.x * a.y;
    }
    const orientation = area >= 0 ? 1 : -1;

    for (let i = 0; i < vertices.length; i += 1) {
      const a = vertices[i];
      const b = vertices[(i + 1) % vertices.length];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const lengthSquared = dx * dx + dy * dy || 1;
      const t = clamp(
        ((circle.x - a.x) * dx + (circle.y - a.y) * dy) / lengthSquared,
        0,
        1
      );
      const qx = a.x + t * dx;
      const qy = a.y + t * dy;
      const ex = circle.x - qx;
      const ey = circle.y - qy;
      const distanceSquared = ex * ex + ey * ey;
      if (distanceSquared < minDistanceSquared) {
        minDistanceSquared = distanceSquared;
        nearest = { x: qx, y: qy };
        const length = Math.sqrt(lengthSquared);
        nearestOutward = orientation > 0
          ? { x: dy / length, y: -dx / length }
          : { x: -dy / length, y: dx / length };
      }
    }

    const inside = pointInPolygon(circle.x, circle.y, vertices);
    if (!inside && minDistanceSquared >= radius * radius) return null;

    let nx;
    let ny;
    if (inside) {
      nx = nearestOutward.x;
      ny = nearestOutward.y;
      circle.x = nearest.x + nx * (radius + 0.5);
      circle.y = nearest.y + ny * (radius + 0.5);
    } else {
      const distance = Math.sqrt(minDistanceSquared);
      nx = distance > 0.0001 ? (circle.x - nearest.x) / distance : nearestOutward.x;
      ny = distance > 0.0001 ? (circle.y - nearest.y) / distance : nearestOutward.y;
      circle.x = nearest.x + nx * (radius + 0.5);
      circle.y = nearest.y + ny * (radius + 0.5);
    }
    return { nx, ny };
  }

  function deflectPoint(point) {
    const contact = circlePolygonContact(point, point.radius);
    if (!contact) return false;

    const relativeVx = point.vx - deflector.vx * 0.55;
    const relativeVy = point.vy - deflector.vy * 0.55;
    const normalVelocity = relativeVx * contact.nx + relativeVy * contact.ny;
    if (!point.magnetStuck && normalVelocity >= 0) return false;

    point.magnetStuck = false;
    point.touches += 1;
    point.aimedAtCore = true;

    // A player touch changes its destination: steer it into the centre to score.
    const dx = w / 2 - point.x;
    const dy = h / 2 - point.y;
    const distance = Math.hypot(dx, dy) || 1;
    const speed = clamp(Math.hypot(relativeVx, relativeVy) + 1.2, 3.2, 7.5);
    point.vx = (dx / distance) * speed;
    point.vy = (dy / distance) * speed;
    return true;
  }

  function deflectBall() {
    if (!deflector.visible) return false;
    const contact = circlePolygonContact(ball, ballRadius);
    if (!contact) return false;

    const transfer = 0.55;
    const relativeVx = ball.vx - deflector.vx * transfer;
    const relativeVy = ball.vy - deflector.vy * transfer;
    const normalVelocity = relativeVx * contact.nx + relativeVy * contact.ny;
    if (normalVelocity >= 0) return false;

    ball.vx = clamp(
      relativeVx - 2 * normalVelocity * contact.nx + deflector.vx * transfer,
      -14,
      14
    );
    ball.vy = clamp(
      relativeVy - 2 * normalVelocity * contact.ny + deflector.vy * transfer,
      -14,
      14
    );

    consecutiveDeflections += 1;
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
    const coreX = w / 2;
    const coreY = h / 2;
    const coreContactRadius = eaterRadius;
    const magnetActive = performance.now() < magnetUntil;
    const ringRadius = coreContactRadius + 3;
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));

    for (let index = movingPoints.length - 1; index >= 0; index -= 1) {
      const point = movingPoints[index];

      if (!magnetActive && point.magnetStuck) {
        // Release tokens gently when the five-second field expires.
        const angle = point.magnetAngle ?? 0;
        point.magnetStuck = false;
        point.vx = Math.cos(angle) * 2.1;
        point.vy = Math.sin(angle) * 2.1;
      }

      if (magnetActive && !point.aimedAtCore) {
        if (point.magnetSlot == null) point.magnetSlot = magnetSlotCounter++;
        const angle = point.magnetSlot * goldenAngle;
        const targetX = coreX + Math.cos(angle) * ringRadius;
        const targetY = coreY + Math.sin(angle) * ringRadius;
        const dx = targetX - point.x;
        const dy = targetY - point.y;
        const distance = Math.hypot(dx, dy);

        point.magnetAngle = angle;
        if (distance <= 2.5) {
          point.x = targetX;
          point.y = targetY;
          point.vx = 0;
          point.vy = 0;
          point.magnetStuck = true;
        } else {
          // Gently curve every token towards its own place on the central ring.
          const speed = Math.min(7, Math.max(1.4, distance * 0.085));
          point.vx = (dx / distance) * speed;
          point.vy = (dy / distance) * speed;
          point.x += point.vx * frameScale;
          point.y += point.vy * frameScale;
          const remaining = Math.hypot(targetX - point.x, targetY - point.y);
          if (remaining <= 2.5) {
            point.x = targetX;
            point.y = targetY;
            point.vx = 0;
            point.vy = 0;
            point.magnetStuck = true;
          }
        }
      } else if (point.magnetStuck) {
        const angle = point.magnetAngle ?? 0;
        point.x = coreX + Math.cos(angle) * ringRadius;
        point.y = coreY + Math.sin(angle) * ringRadius;
        point.vx = 0;
        point.vy = 0;
      } else {
        point.x += point.vx * frameScale;
        point.y += point.vy * frameScale;
      }

      if (point.magnetStuck && !point.aimedAtCore) {
        point.x = coreX + Math.cos(point.magnetAngle ?? 0) * ringRadius;
        point.y = coreY + Math.sin(point.magnetAngle ?? 0) * ringRadius;
      } else {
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
      }

      if (deflectPoint(point)) {
        if (point.touches >= 3) {
          movingPoints.splice(index, 1);
          continue;
        }
      }

      const dx = point.x - coreX;
      const dy = point.y - coreY;
      const distance = Math.hypot(dx, dy);
      if (distance < coreContactRadius + point.radius) {
        if (point.aimedAtCore) {
          totalScore += point.value;
          if (point.specialPower) activatePowerUp(point.specialPower);
          movingPoints.splice(index, 1);
          continue;
        }

        // Untouched point balls bounce off the central structure outside a magnet.
        const nx = distance > 0.0001 ? dx / distance : 1;
        const ny = distance > 0.0001 ? dy / distance : 0;
        point.x = coreX + nx * (coreContactRadius + point.radius + 0.75);
        point.y = coreY + ny * (coreContactRadius + point.radius + 0.75);
        const normalVelocity = point.vx * nx + point.vy * ny;
        if (normalVelocity < 0) {
          point.vx -= 2 * normalVelocity * nx;
          point.vy -= 2 * normalVelocity * ny;
        }
        point.touches += 1;
        if (point.touches >= 3) {
          movingPoints.splice(index, 1);
          continue;
        }
      }
    }
  }

    function drawMovingPoints() {
    for (const point of movingPoints) {
      const colour = point.colour;
      const gradient = ctx.createRadialGradient(
        point.x - 3,
        point.y - 3,
        1,
        point.x,
        point.y,
        point.radius + (colour ? 2 : 0)
      );
      gradient.addColorStop(0, colour ? "#fff5e9" : "#fff3bf");
      gradient.addColorStop(1, colour || "#c58e42");
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(point.x, point.y, point.radius + (colour ? 1.5 : 0), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = colour || "#f2d99d";
      ctx.lineWidth = colour ? 2 : 1;
      ctx.stroke();
      if (point.specialPower) {
        const marks = { magnet: "M", slow: "S", wallEater: "W", life: "+" };
        ctx.fillStyle = "#25231d";
        ctx.font = "bold 10px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(marks[point.specialPower], point.x, point.y + 3.5);
      } else {
        ctx.fillStyle = "#392d1f";
        ctx.font = "bold 10px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(String(point.value), point.x, point.y + 3.5);
      }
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
    const vertices = deflectorVertices();
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(vertices[0].x, vertices[0].y);
    for (let index = 1; index < vertices.length; index += 1) {
      ctx.lineTo(vertices[index].x, vertices[index].y);
    }
    ctx.closePath();
    ctx.fillStyle = "#d8bd83";
    ctx.fill();
    ctx.strokeStyle = "#f5e7c6";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  function drawScore() {
    ctx.save();
    ctx.fillStyle = "#d9cba9";
    ctx.font = "600 13px system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(
      "LEVEL " + level + "     SCORE " + totalScore + "     DEFLECTION STREAK " + consecutiveDeflections,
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
    ctx.fillText(String(lives), w / 2, h / 2 + 10);
    ctx.font = "600 10px system-ui, sans-serif";
    ctx.fillText("LIVES", w / 2, h / 2 + 27);

    if (performance.now() < magnetUntil) {
      ctx.save();
      ctx.strokeStyle = "rgba(169,120,214,.88)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, eaterRadius + 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    drawScore();
    drawMovingPoints();
    drawBall();
    drawDeflector();

    if (gameOver) drawGameOver();
  }

  function placeBallAtStart() {
    ball = {
      x: random(wall.left + 48, wall.right - 48),
      y: wall.top + ballRadius + 8,
      vx: random(-1.35, 1.35),
      vy: random(2.2, 3.1)
    };
  }

  function resetDeflector() {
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
  }

  function reset() {
    level = 1;
    gameStarted = false;
    levelComplete = false;
    placeBallAtStart();
    walls = makeWalls();
    openings = [];
    movingPoints = [];
    totalScore = 0;
    lives = 3;
    consecutiveDeflections = 0;
    tunnelCooldown = 0;
    gameOver = false;
    pointBallsGenerated = 0;
    powerUpBag = [];
    lastPowerUp = null;
    specialBallsGenerated = 0;
    magnetUntil = 0;
    magnetSlotCounter = 0;
    slowUntil = 0;
    levelStartedAt = 0;
    roundTimeMs = 0;
    resetDeflector();
    status.textContent = "";
    draw();
  }

  function launch() {
    if (gameOver || levelComplete) return false;
    placeBallAtStart();
    gameStarted = true;
    levelStartedAt = performance.now();
    roundTimeMs = 0;
    draw();
    return true;
  }

  function nextLevel() {
    if (!levelComplete || level >= 3 || lives < 1) return false;
    level += 1;
    walls = makeWalls();
    openings = [];
    movingPoints = [];
    consecutiveDeflections = 0;
    tunnelCooldown = 0;
    gameOver = false;
    levelComplete = false;
    gameStarted = true;
    placeBallAtStart();
    resetDeflector();
    levelStartedAt = performance.now();
    roundTimeMs = 0;
    draw();
    return level;
  }

  function update(dt) {
    if (levelComplete || !gameStarted || gameOver) return;

    const frameScale = dt / 16;
    const now = performance.now();
    const ballTimeScale = now < slowUntil ? 0.52 : 1;
    tunnelCooldown = Math.max(0, tunnelCooldown - dt / 1000);
    ball.vy += 0.018 * frameScale * ballTimeScale;
    ball.x += ball.vx * frameScale * ballTimeScale;
    ball.y += ball.vy * frameScale * ballTimeScale;

    const leftEdge = wall.left + ballRadius;
    const rightEdge = wall.right - ballRadius;
    const topOuterEdge = wall.top + ballRadius;
    const bottomOuterEdge = wall.bottom - ballRadius;
    const topInnerEdge = wall.top + northSouthWallGap + ballRadius;
    const bottomInnerEdge = wall.bottom - northSouthWallGap - ballRadius;

    let teleported = false;
    if (ball.x <= leftEdge && ball.vx < 0) {
      const fraction = wallFraction("left", ball.x, ball.y);
      ball.x = leftEdge;
      teleported = handleWallContact("left", fraction, "x") === "tunnel";
      if (levelComplete) return;
    } else if (ball.x >= rightEdge && ball.vx > 0) {
      const fraction = wallFraction("right", ball.x, ball.y);
      ball.x = rightEdge;
      teleported = handleWallContact("right", fraction, "x") === "tunnel";
      if (levelComplete) return;
    }

    if (!teleported) {
      // The inner rail is encountered first. A broken inner block lets the ball
      // continue through the 18px channel toward the outer rail.
      if (level >= 2 && ball.vy < 0 && ball.y <= topInnerEdge) {
        const fraction = wallFraction("top", ball.x, ball.y);
        const contact = handleWallContact("top", fraction, "y", "inner");
        if (contact !== "pass") ball.y = topInnerEdge;
        if (levelComplete) return;
      }

      if (ball.vy < 0 && ball.y <= topOuterEdge) {
        const fraction = wallFraction("top", ball.x, ball.y);
        ball.y = topOuterEdge;
        teleported = handleWallContact("top", fraction, "y") === "tunnel";
        if (levelComplete) return;
      }

      if (level >= 2 && ball.vy > 0 && ball.y >= bottomInnerEdge) {
        const fraction = wallFraction("bottom", ball.x, ball.y);
        const contact = handleWallContact("bottom", fraction, "y", "inner");
        if (contact !== "pass") ball.y = bottomInnerEdge;
        if (levelComplete) return;
      }

      if (!teleported && ball.vy > 0 && ball.y >= bottomOuterEdge) {
        const fraction = wallFraction("bottom", ball.x, ball.y);
        ball.y = bottomOuterEdge;
        teleported = handleWallContact("bottom", fraction, "y") === "tunnel";
        if (levelComplete) return;
      }
    }

    ball.x = clamp(ball.x, leftEdge, rightEdge);
    ball.y = clamp(ball.y, topOuterEdge, bottomOuterEdge);

    const previousX = deflector.x;
    const previousY = deflector.y;
    deflector.x = deflector.targetX;
    deflector.y = deflector.targetY;
    deflector.vx = clamp(deflector.x - previousX, -16, 16);
    deflector.vy = clamp(deflector.y - previousY, -16, 16);

    deflectBall();
    deflector.vx *= 0.72;
    deflector.vy *= 0.72;

    updateMovingPoints(frameScale);
    if (levelComplete) return;

    if (
      Math.hypot(ball.x - w / 2, ball.y - h / 2) <
      eaterRadius + ballRadius
    ) {
      lives = Math.max(0, lives - 1);
      if (lives === 0) {
        gameOver = true;
        gameStarted = false;
        const summary = captureRoundTime();
        status.textContent = "";
        canvas.dispatchEvent?.(new CustomEvent("experiencegameover", { detail: summary }));
      } else {
        placeBallAtStart();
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
        status.textContent = "";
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
  resizeCanvas();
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
    launch,
    nextLevel,
    getLevel() { return level; },
    getSummary: getRoundSummary,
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
