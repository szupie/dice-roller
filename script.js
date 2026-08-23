"use strict";

const ROLL_TICK_MS = 80; // update interval while rolling
const ROLL_MIN_MS = 500;
const ROLL_MAX_MS = 1000;

const DIE_RADIUS = 43;
const DIE_TYPES = [4,6,8,10,12,20];
const SHAPES = {
  4:  "triangle",
  6:  "square",
  8:  "diamond",
  10: "kite",
  12: "pentagon",
  20: "hexagon"
};

let tray = []; // {id, sides, value, rollInterval, rollTimeout}
let uidCounter = 1;
let modifier = 0;

const trayNode = document.getElementById("dice-tray");


// ===
// Die creation

function generatePolygonPoints(
  sides, { startAngle=-90, offsetY=0, scale=1 }={}
) {
  const angles = [...Array(sides).keys()].map(x => startAngle + x*360/sides);
  return angles.map(angle => {
    const rad = angle*Math.PI/180;
    const x = Number((DIE_RADIUS*scale*Math.cos(rad)).toFixed(2));
    const y = offsetY + Number((DIE_RADIUS*scale*Math.sin(rad)).toFixed(2));
    return x+','+y;
  }).join(" ");
}


function shapeMarkup(diceType) {
  let points;

  const shape = SHAPES[diceType];
  switch (shape) {
    case "triangle": {
      points = generatePolygonPoints(3, {offsetY: 4});
      break;
    }
    case "square": {
      points = generatePolygonPoints(4, {startAngle: 45, offsetY: -2, scale: 0.95});
      break;
    }
    case "diamond": {
      const ry = DIE_RADIUS*1.05;
      // proportions of 2 equilateral triangles
      const rx = ry/Math.sqrt(3);
      points = [
        [0, -ry], // top
        [rx, 0], // right
        [0, ry], // bottom
        [-rx, 0] // left
      ].map(p => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(" ");
      break;
    }
    case "kite": {
      const rx = DIE_RADIUS*.75;
      const minorAxisY = -DIE_RADIUS*.25;
      const offsetY = DIE_RADIUS*.05;
      points = [
        [0, -DIE_RADIUS+offsetY], // top
        [rx, minorAxisY], // right
        [0, DIE_RADIUS+offsetY], // bottom point
        [-rx, minorAxisY] // left
      ].map(p => `${p[0]},${p[1]}`).join(" ");
      break;
    }
    case "pentagon": {
      points = generatePolygonPoints(5, {scale: 0.95});
      break;
    }
    case "hexagon": {
      points = generatePolygonPoints(6, {startAngle: 60});
      break;
    }
    default: {
      return '<circle class="die-shape" cx="0" cy="0" r="'+DIE_RADIUS*0.8+'" />';
    }
  }
  return `<polygon class="die-shape" points="${points}" />`;
}

function buildDieSVG(sides) {
  return (
    '<svg viewBox="-50 -50 100 100" xmlns="http://www.w3.org/2000/svg">' +
      shapeMarkup(sides) +
      '<text x="0" y="1">' +
        sides +
      '</text>' +
    '</svg>'
  );
}

function dieAriaLabel(die) {
  return "d" + die.sides + " showing " + die.value + ". Tap to reroll.";
}

function createDieButton(die) {
  const buttonNode = document.createElement("button");
  buttonNode.classList.add("die");
  buttonNode.setAttribute("aria-label", dieAriaLabel(die));
  buttonNode.innerHTML = buildDieSVG(die.sides);
  buttonNode.addEventListener("click", ()=>{ rollDie(die) });
  die.node = buttonNode;
  die.textNode = buttonNode.querySelector("text");
  return buttonNode;
}


// Dice layout
// ===

let containerRatio = 1;
const resizeObserver = new ResizeObserver((entries) => {
  for (const entry of entries) {
    if (entry.contentBoxSize) {
      const containerWidth = entry.contentBoxSize[0].inlineSize;
      const containerHeight = entry.contentBoxSize[0].blockSize;

      const containerMin = Math.min(containerWidth, containerHeight);
      const containerMax = Math.max(containerWidth, containerHeight);
      trayNode.style.setProperty('--container-min', `${containerMin}px`);
      trayNode.style.setProperty('--container-max', `${containerMax}px`);

      containerRatio = containerMax/containerMin;
      
      if (containerHeight > containerWidth) {
        trayNode.classList.add('vertical');
      } else {
        trayNode.classList.remove('vertical');
      }

      relayoutDice();
      
    }
  }
});
resizeObserver.observe(trayNode);

// calculate most efficient number of rows and columns
function relayoutDice() {
  let wrapAt = Math.floor(containerRatio*2); // when to start wrapping
  if (tray.length > Math.floor(containerRatio*2)*2) { // second line is filled
    wrapAt += 1;
    // TO DO: beyond second line
  }
  const lineWidth = Math.min(tray.length, wrapAt);
  const lineCount = Math.ceil(tray.length/lineWidth);
  trayNode.style.setProperty('--line-width', lineWidth);
  trayNode.style.setProperty('--line-count', lineCount);
}


// Dice roll and readout updates
// ===

const totalValueNode = document.getElementById("total-value");
function updateTotalReadout() {
  const sum = tray.reduce(
    (acc, d) => (acc + d.value),
    modifier
  );
  if (totalValueNode.textContent !== String(sum)) {
    totalValueNode.textContent = sum;
    totalValueNode.classList.add("pulse");
    Promise.all(
      totalValueNode.getAnimations().map((animation) => animation.finished),
    ).then(()=>{
      totalValueNode.classList.remove("pulse");
    });
  }
}

const modValueNode = document.getElementById("mod-value");
function updateModifierReadout() {
  modValueNode.querySelector('.sign').textContent = (modifier >= 0 ? "+" : "−");
  modValueNode.querySelector('.magnitude').textContent = Math.abs(modifier);
}

function updateDieValue(die, value) {
  die.value = value;
  die.textNode.textContent = die.value;
  die.node.setAttribute("aria-label", dieAriaLabel(die));

  updateTotalReadout();
}

function randomRoll(range) {
  return Math.floor(Math.random() * range) + 1;
}

function rollDie(die) {
  stopDieRoll(die);

  const duration = ROLL_MIN_MS + Math.random() * (ROLL_MAX_MS - ROLL_MIN_MS);
  die.node.classList.add("rolled");

  updateDieValue(die, randomRoll(die.sides));
  die.rollInterval = setInterval(()=>{
    updateDieValue(die, randomRoll(die.sides));
  }, ROLL_TICK_MS);

  die.rollTimeout = setTimeout(()=>{
    stopDieRoll(die);
  }, duration);
}

function stopDieRoll(die) {
  die.node.classList.remove("rolled");
  if (die.rollInterval) {
    clearInterval(die.rollInterval);
    die.rollInterval = null;
  }
  if (die.rollTimeout) {
    clearTimeout(die.rollTimeout);
    die.rollTimeout = null;
  }
}


// Add die buttons
// ===

function addDie(sides) {
  tray.push({
    id: uidCounter++,
    sides: sides,
    value: sides,
    rollInterval: null,
    rollTimeout: null
  });
  trayNode.appendChild(createDieButton(tray[tray.length-1]));
  relayoutDice();
  updateTotalReadout();
}

// Create buttons for adding die
DIE_TYPES.forEach(sides => {
  const buttonNode = document.createElement("button");
  buttonNode.className = "die";
  buttonNode.setAttribute("aria-label", "Add d" + sides + " to tray");
  buttonNode.innerHTML = buildDieSVG(sides);
  buttonNode.addEventListener("click", ()=>{ addDie(sides); });

  document.getElementById("die-types").appendChild(buttonNode);
});


// Roll button
// ===

function rollAll() {
  if (tray.length === 0) return;
  tray.forEach(die => { rollDie(die); });
}

document.getElementById("roll-button").addEventListener("click", rollAll);


// Modifier adjustment buttons
// ===

function adjustModifier(delta) {
  modifier += delta;

  updateModifierReadout();
  updateTotalReadout();
}

const modifierPanelNode = document.getElementById("modifier-panel");
modifierPanelNode.querySelectorAll("button.primary").forEach(node=>{
  node.addEventListener("click", e=>{
    adjustModifier(Number(e.target.value));
  });
});


// Reset button
// ===

function resetTray() {
  tray.forEach(stopDieRoll);
  tray = [];
  trayNode.innerHTML = "";
  relayoutDice();

  modifier = 0;
  updateModifierReadout();

  updateTotalReadout();
}

const resetButtonNode = document.getElementById("reset-button");
resetButtonNode.addEventListener("click", resetTray);
