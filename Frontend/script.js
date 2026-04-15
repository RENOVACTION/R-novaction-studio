const canvas = document.getElementById("roomCanvas");
const ctx = canvas.getContext("2d");

const wallBtn = document.getElementById("wallBtn");
const doorBtn = document.getElementById("doorBtn");
const windowBtn = document.getElementById("windowBtn");
const undoBtn = document.getElementById("undoBtn");
const redoBtn = document.getElementById("redoBtn");
const statusText = document.getElementById("statusText");
const kitchenOptions = document.getElementById("kitchenOptions");
const bathroomOptions = document.getElementById("bathroomOptions");

let walls = [];
let doors = [];
let windows = [];
let undoneItems = [];
let mode = "wall";

const actionHistory = [];
const gridSize = 20;
let pendingPoint = null;

const designConfig = {
    kitchen: {
        "Styles": [
            "Moderne",
            "Contemporaine",
            "Scandinave",
            "Industrielle",
            "Rustique / Farmhouse",
            "Classique",
            "Transitionnelle",
            "Minimaliste",
            "Luxe"
        ],
        "Palettes": [
            "Blanc pur",
            "Blanc cassé",
            "Noir mat",
            "Bois clair",
            "Bois foncé",
            "Gris pâle",
            "Anthracite",
            "Bleu nuit",
            "Vert sauge",
            "Beige sable"
        ],
        "Armoires": [
            "MDF laqué",
            "Polyester",
            "Mélamine premium",
            "Bois massif",
            "Placage bois",
            "Thermoplastique",
            "Mat",
            "Ultra-mat",
            "Brillant"
        ],
        "Comptoirs": [
            "Quartz blanc veiné",
            "Quartz noir veiné",
            "Quartz gris",
            "Granit",
            "Stratifié premium",
            "Bois massif",
            "Dekton",
            "Look marbre"
        ],
        "Dosserets": [
            "Métro blanc",
            "Métro noir",
            "Hexagones",
            "Grand format",
            "Quartz assorti",
            "Verre",
            "Pierre naturelle"
        ],
        "Poignées": [
            "Noir mat",
            "Or brossé",
            "Chrome",
            "Nickel brossé",
            "Sans poignées",
            "Poignées intégrées"
        ],
        "Éclairage": [
            "DEL sous-armoires",
            "DEL au-dessus",
            "Suspensions",
            "Encastrés",
            "Chaud",
            "Neutre",
            "Froid"
        ],
        "Configurations": [
            "En L",
            "En U",
            "Avec îlot",
            "Corridor",
            "Ouverte",
            "Compacte"
        ],
        "Réfrigérateur": [
            "Standard 30-33\"",
            "Large 36\"",
            "Porte française",
            "Porte simple",
            "Avec distributeur",
            "Sans distributeur",
            "Intégré",
            "Inox",
            "Noir mat",
            "Blanc"
        ],
        "Cuisinière / Plaque": [
            "Électrique",
            "Gaz",
            "Induction",
            "Plaque séparée",
            "Four mural simple",
            "Four mural double"
        ],
        "Hotte": [
            "Murale",
            "Cheminée",
            "Intégrée",
            "Sous-armoire",
            "Plafond"
        ],
        "Lave-vaisselle": [
            "Standard",
            "Ultra-silencieux",
            "Intégré",
            "Inox"
        ],
        "Micro-ondes": [
            "Comptoir",
            "Hotte intégrée",
            "Tiroir"
        ],
        "Évier": [
            "Simple",
            "Double",
            "Sous-plan",
            "Farmhouse",
            "Inox",
            "Composite noir",
            "Composite gris"
        ]
    },
    bathroom: {
        "Styles": [
            "Moderne",
            "Spa / Zen",
            "Scandinave",
            "Industrielle",
            "Classique",
            "Minimaliste",
            "Luxe"
        ],
        "Palettes": [
            "Blanc & bois",
            "Noir & blanc",
            "Gris & blanc",
            "Beige & crème",
            "Bleu pâle",
            "Vert sauge",
            "Anthracite & bois foncé"
        ],
        "Vanités": [
            "Bois naturel",
            "Bois foncé",
            "Blanc mat",
            "Noir mat",
            "Flottante",
            "Au sol",
            "Simple lavabo",
            "Double lavabo"
        ],
        "Comptoirs": [
            "Quartz blanc",
            "Quartz gris",
            "Stratifié",
            "Bois massif",
            "Pierre naturelle"
        ],
        "Douches": [
            "Verre pleine hauteur",
            "Walk-in",
            "Niche intégrée",
            "Base acrylique",
            "Base céramique",
            "Grand format",
            "Mosaïque"
        ],
        "Bains": [
            "Autoportant",
            "Podium",
            "Bain-douche",
            "Japonais"
        ],
        "Robinetterie": [
            "Noir mat",
            "Or brossé",
            "Chrome",
            "Nickel brossé",
            "Bronze"
        ],
        "Céramiques": [
            "24x48",
            "12x24",
            "Hexagones",
            "Mosaïque",
            "Effet marbre",
            "Effet béton",
            "Effet pierre"
        ],
        "Toilettes": [
            "Standard (au sol)",
            "Murale (suspendue)",
            "Compacte",
            "Allongée",
            "Ronde"
        ],
        "Option bidet": [
            "Aucun",
            "Bidet intégré",
            "Bidet séparé",
            "Abattant bidet électronique"
        ]
    }
};

function snapToGrid(value) {
    return Math.round(value / gridSize) * gridSize;
}

function getCanvasCoordinates(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;

    return {
        x: snapToGrid((event.clientX - rect.left) * scaleX),
        y: snapToGrid((event.clientY - rect.top) * scaleY)
    };
}

function addWall(x1, y1, x2, y2) {
    const wall = { type: "wall", x1, y1, x2, y2 };
    walls.push(wall);
    actionHistory.push(wall);
    undoneItems = [];
}

function addDoor(x1, y1, x2, y2) {
    const door = { type: "door", x1, y1, x2, y2 };
    doors.push(door);
    actionHistory.push(door);
    undoneItems = [];
}

function addWindow(x1, y1, x2, y2) {
    const windowItem = { type: "window", x1, y1, x2, y2 };
    windows.push(windowItem);
    actionHistory.push(windowItem);
    undoneItems = [];
}

function removeLastByType(item) {
    if (item.type === "wall") {
        walls.pop();
        return;
    }

    if (item.type === "door") {
        doors.pop();
        return;
    }

    windows.pop();
}

function restoreByType(item) {
    if (item.type === "wall") {
        walls.push(item);
        return;
    }

    if (item.type === "door") {
        doors.push(item);
        return;
    }

    windows.push(item);
}

function handleUndo() {
    if (actionHistory.length === 0) {
        return;
    }

    const lastItem = actionHistory.pop();
    removeLastByType(lastItem);
    undoneItems.push(lastItem);
    pendingPoint = null;
    updateStatusText();
    draw();
}

function handleRedo() {
    if (undoneItems.length === 0) {
        return;
    }

    const restoredItem = undoneItems.pop();
    restoreByType(restoredItem);
    actionHistory.push(restoredItem);
    pendingPoint = null;
    updateStatusText();
    draw();
}

function drawGrid() {
    ctx.save();
    ctx.strokeStyle = "#e6e6e6";
    ctx.lineWidth = 1;

    for (let x = 0; x <= canvas.width; x += gridSize) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
    }

    for (let y = 0; y <= canvas.height; y += gridSize) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
        ctx.stroke();
    }

    ctx.restore();
}

function drawSegments(items, color, lineWidth) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = "round";

    items.forEach((item) => {
        ctx.beginPath();
        ctx.moveTo(item.x1, item.y1);
        ctx.lineTo(item.x2, item.y2);
        ctx.stroke();
    });

    ctx.restore();
}

function drawPendingPoint() {
    if (!pendingPoint) {
        return;
    }

    ctx.save();
    ctx.fillStyle = "#333333";
    ctx.beginPath();
    ctx.arc(pendingPoint.x, pendingPoint.y, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawGrid();
    drawSegments(walls, "#000000", 2);
    drawSegments(doors, "#FF0000", 4);
    drawSegments(windows, "#00AA00", 4);
    drawPendingPoint();
    updateButtons();
}

function getModeLabel() {
    if (mode === "door") {
        return "Porte";
    }

    if (mode === "window") {
        return "Fenêtre";
    }

    return "Mur";
}

function updateStatusText() {
    if (pendingPoint) {
        statusText.textContent = `Mode actif : ${getModeLabel()}. Point de départ sélectionné (${pendingPoint.x}, ${pendingPoint.y}). Cliquez pour terminer le segment.`;
        return;
    }

    statusText.textContent = `Mode actif : ${getModeLabel()}. Cliquez une première fois pour définir le début du segment.`;
}

function updateButtons() {
    wallBtn.classList.toggle("active", mode === "wall");
    doorBtn.classList.toggle("active", mode === "door");
    windowBtn.classList.toggle("active", mode === "window");
    undoBtn.disabled = actionHistory.length === 0;
    redoBtn.disabled = undoneItems.length === 0;
}

function setMode(nextMode) {
    mode = nextMode;
    pendingPoint = null;
    updateStatusText();
    draw();
}

function handleCanvasClick(event) {
    const point = getCanvasCoordinates(event);

    if (!pendingPoint) {
        pendingPoint = point;
        updateStatusText();
        draw();
        return;
    }

    if (mode === "wall") {
        addWall(pendingPoint.x, pendingPoint.y, point.x, point.y);
    } else if (mode === "door") {
        addDoor(pendingPoint.x, pendingPoint.y, point.x, point.y);
    } else if (mode === "window") {
        addWindow(pendingPoint.x, pendingPoint.y, point.x, point.y);
    }

    pendingPoint = null;
    updateStatusText();
    draw();
}

function slugify(text) {
    return text
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
}

function createSelectField(sectionName, categoryName, values) {
    const field = document.createElement("div");
    const label = document.createElement("label");
    const select = document.createElement("select");
    const selectId = `${slugify(sectionName)}-${slugify(categoryName)}`;

    field.className = "field";
    label.htmlFor = selectId;
    label.textContent = categoryName;
    select.id = selectId;

    values.forEach((value) => {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = value;
        select.appendChild(option);
    });

    select.addEventListener("change", () => {
        console.log(`[${sectionName}] ${categoryName}: ${select.value}`);
    });

    field.appendChild(label);
    field.appendChild(select);

    return field;
}

function renderOptions(container, sectionName, config) {
    Object.entries(config).forEach(([categoryName, values]) => {
        container.appendChild(createSelectField(sectionName, categoryName, values));
    });
}

wallBtn.addEventListener("click", () => setMode("wall"));
doorBtn.addEventListener("click", () => setMode("door"));
windowBtn.addEventListener("click", () => setMode("window"));
undoBtn.addEventListener("click", handleUndo);
redoBtn.addEventListener("click", handleRedo);
canvas.addEventListener("click", handleCanvasClick);

renderOptions(kitchenOptions, "Cuisine", designConfig.kitchen);
renderOptions(bathroomOptions, "Salle de bain", designConfig.bathroom);
updateStatusText();
draw();