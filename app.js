/**
 * 3D Cost Studio - Core Logic File
 * Handles state management, DOM manipulation, cost calculations, and PDF generation.
 */

// ==========================================================================
// CONSTANTS & SEED DATA
// ==========================================================================

const LOCAL_STORAGE_KEY = '3d_cost_studio_state';

const DEFAULT_FILAMENTS = [
    { id: 'fil-1', name: 'PLA Genérico (Creality / Esun)', type: 'PLA', weight: 1000, price: 22000 },
    { id: 'fil-2', name: 'PETG Premium (eSUN)', type: 'PETG', weight: 1000, price: 27000 },
    { id: 'fil-3', name: 'TPU Flexible (SainSmart)', type: 'TPU', weight: 800, price: 35000 },
    { id: 'fil-4', name: 'ABS Resistente', type: 'ABS', weight: 1000, price: 24000 }
];

const DEFAULT_PRINTERS = [
    { id: 'prn-1', name: 'Creality Ender 3 V2', power: 350, cost: 320000, lifetime: 2000, overrideDepr: false, overrideDeprVal: 0 },
    { id: 'prn-2', name: 'Bambu Lab P1S', power: 350, cost: 950000, lifetime: 4000, overrideDepr: false, overrideDeprVal: 0 },
    { id: 'prn-3', name: 'Prusa i3 MK4', power: 300, cost: 1200000, lifetime: 5000, overrideDepr: false, overrideDeprVal: 0 }
];

const DEFAULT_SETTINGS = {
    electricityCost: 80.00,     // Pesos per kWh
    laborRate: 4500.00,         // Pesos per hour (prep)
    postLaborRate: 5000.00,     // Pesos per hour (post-processing)
    accessoryFailMargin: 0,
    failMargin: 10,            // % default fail rate
    profitMargin: 200          // % default profit markup
};

const DEFAULT_UI = {
    calculatorHelpVisible: true
};

// ==========================================================================
// STATE MANAGEMENT
// ==========================================================================

let state = {
    filaments: [],
    printers: [],
    settings: {},
    history: [],
    ui: {}
};

// ==========================================================================
// FORMATTING HELPERS
// ==========================================================================

function escapeHtml(value) { return String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch])); }
function formatNumber(val, decimals = 0) {
    return Intl.NumberFormat('es-AR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(val);
}

function formatCurrency(val) {
    return '$ ' + Intl.NumberFormat('es-AR', {minimumFractionDigits:2, maximumFractionDigits:2}).format(val);
}

function formatDepreciation(val) {
    return '$ ' + Intl.NumberFormat('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(val);
}

function formatWeight(val) {
    return Intl.NumberFormat('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 3 }).format(val);
}

function formatDateTimeShort(value) {
    const date = value instanceof Date ? value : new Date(value);
    return new Intl.DateTimeFormat('es-AR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    }).format(date);
}

function toNumber(value, fallback = 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
}

function cloneDefaultFilaments() {
    return DEFAULT_FILAMENTS.map(fil => ({ ...fil }));
}

function cloneDefaultPrinters() {
    return DEFAULT_PRINTERS.map(prn => ({ ...prn }));
}

function cloneDefaultSettings() {
    return { ...DEFAULT_SETTINGS };
}

function cloneDefaultUI() {
    return { ...DEFAULT_UI };
}

function normalizeFilament(filament, index) {
    if (!filament || typeof filament !== 'object') return null;

    const id = typeof filament.id === 'string' && filament.id.trim() ? filament.id.trim() : `fil-${Date.now()}-${index}`;
    const name = typeof filament.name === 'string' && filament.name.trim() ? filament.name.trim() : `Filamento ${index + 1}`;
    const type = typeof filament.type === 'string' && filament.type.trim() ? filament.type.trim() : 'Otro';

    return {
        id,
        name,
        type,
        weight: Math.max(1, toNumber(filament.weight, 1000)),
        price: Math.max(0, toNumber(filament.price, 0))
    };
}

function normalizePrinter(printer, index) {
    if (!printer || typeof printer !== 'object') return null;

    const id = typeof printer.id === 'string' && printer.id.trim() ? printer.id.trim() : `prn-${Date.now()}-${index}`;
    const name = typeof printer.name === 'string' && printer.name.trim() ? printer.name.trim() : `Impresora ${index + 1}`;

    return {
        id,
        name,
        power: Math.max(1, toNumber(printer.power, 350)),
        cost: Math.max(0, toNumber(printer.cost, 0)),
        lifetime: Math.max(1, toNumber(printer.lifetime, 2000)),
        overrideDepr: Boolean(printer.overrideDepr),
        overrideDeprVal: Math.max(0, toNumber(printer.overrideDeprVal, 0))
    };
}

function normalizeSettings(settings) {
    const source = settings && typeof settings === 'object' ? settings : {};

    return {
        rememberQuote: source.rememberQuote !== false,
        lastQuote: normalizeLastQuote(source.lastQuote),
        electricityCost: Math.max(0, toNumber(source.electricityCost, DEFAULT_SETTINGS.electricityCost)),
        accessoryFailMargin: Math.min(100, Math.max(0, toNumber(source.accessoryFailMargin, DEFAULT_SETTINGS.accessoryFailMargin))),
        failMargin: Math.max(0, toNumber(source.failMargin, DEFAULT_SETTINGS.failMargin)),
        profitMargin: Math.max(0, toNumber(source.profitMargin, DEFAULT_SETTINGS.profitMargin))
    };
}

function normalizeHistoryItem(item, index) {
    if (!item || typeof item !== 'object') return null;

    const createdAtCandidate = typeof item.createdAt === 'string' ? item.createdAt : '';
    const updatedAtCandidate = typeof item.updatedAt === 'string' ? item.updatedAt : '';
    const createdAt = Number.isNaN(new Date(createdAtCandidate).getTime()) ? new Date().toISOString() : createdAtCandidate;
    const updatedAt = Number.isNaN(new Date(updatedAtCandidate).getTime()) ? createdAt : updatedAtCandidate;
    const id = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `cot-${Date.now()}-${index}`;
    const name = typeof item.name === 'string' && item.name.trim() ? item.name.trim() : `COT: ${formatDateTimeShort(createdAt)}`;

    return {
        id,
        name,
        createdAt,
        updatedAt,
        draft: item.draft && typeof item.draft === 'object' ? {...item.draft} : {},
        referenceImage: validReferenceImage(item.referenceImage) ? item.referenceImage : null,
        result: item.result && typeof item.result === 'object' ? item.result : {},
        portable: item.portable && typeof item.portable === 'object' ? item.portable : null
    };
}

function normalizeUI(ui) {
    const source = ui && typeof ui === 'object' ? ui : {};

    return {
        calculatorHelpVisible: typeof source.calculatorHelpVisible === 'boolean' ? source.calculatorHelpVisible : DEFAULT_UI.calculatorHelpVisible
    };
}

function migrateQuote(item, settings) {
    const d = item.draft;
    if ((d.schemaVersion || 0) >= 3) return item;
    const labor = toNumber(settings?.laborRate, DEFAULT_SETTINGS.laborRate);
    const post = toNumber(settings?.postLaborRate, DEFAULT_SETTINGS.postLaborRate);
    if (!d.schemaVersion && d.timeModeVal === 'bed') d.weightVal = toNumber(d.weightVal) * (d.piecesBedVal || 1);
    d.prepTimeVal = toNumber(d.prepTimeVal) * labor / (d.schemaVersion ? 60 : 1);
    d.designVal = toNumber(d.designVal) * labor / 60;
    d.extraVal = d.extraVal ?? (!d.schemaVersion ? toNumber(d.postTimeVal)*post : 0);
    d.schemaVersion = 3;
    return item;
}
function normalizeState(rawState) {
    const source = rawState && typeof rawState === 'object' ? rawState : {};
    const filaments = Array.isArray(source.filaments) ? source.filaments.map(normalizeFilament).filter(Boolean) : [];
    const printers = Array.isArray(source.printers) ? source.printers.map(normalizePrinter).filter(Boolean) : [];
    const history = Array.isArray(source.history) ? source.history.map(normalizeHistoryItem).filter(Boolean) : [];
    history.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt) || a.name.localeCompare(b.name));

    return {
        filaments: filaments.length > 0 ? filaments : cloneDefaultFilaments(),
        printers: printers.length > 0 ? printers : cloneDefaultPrinters(),
        settings: normalizeSettings(source.settings),
        history: history.map(item => migrateQuote(item, source.settings)),
        accessories: Array.isArray(source.accessories) ? source.accessories.filter(a=>a && typeof a.name==='string').map(a=>({name:a.name,price:Math.max(0,toNumber(a.price))})) : [],
        ui: normalizeUI(source.ui)
    };
}

/**
 * Loads state from localStorage, or seeds default data if empty.
 */
function loadState() {
    try {
        const rawState = localStorage.getItem(LOCAL_STORAGE_KEY);
        if (!rawState) {
            seedDatabase();
            return;
        }

        const parsed = JSON.parse(rawState);
        state = normalizeState(parsed);
        saveState();
    } catch (e) {
        console.error('Error loading localStorage state. Seeding defaults.', e);
        // Do not overwrite potentially recoverable user data when storage is corrupted or inaccessible.
        state = {filaments:[],printers:[],settings:cloneDefaultSettings(),history:[],accessories:[],ui:cloneDefaultUI()};
        alert('No se pudieron leer los datos guardados. No se sobrescribieron. Exportá o recuperá tus datos antes de continuar.');
    }
}

/**
 * Saves current state to localStorage.
 */
function saveState() {
    try {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
        console.error('Failed to save state to localStorage:', e);
        alert('Error al guardar datos. Puede que el almacenamiento del navegador esté lleno.');
    }
}

/**
 * Seeds localStorage with default values.
 */
function seedDatabase() {
    state = {
        filaments: cloneDefaultFilaments(),
        printers: cloneDefaultPrinters(),
        settings: cloneDefaultSettings(),
        history: [],
        accessories: [],
        ui: cloneDefaultUI()
    };
    saveState();
}

// ==========================================================================
// DOM ELEMENTS & INITIALIZATION
// ==========================================================================

document.addEventListener('DOMContentLoaded', () => {
    loadState();
    initTheme();
    initTabs();
    initCalculatorForm();
    initBambuImport();
    initContextHelp();
    initAccessories();
    initSettingsForm();
    initModals();
    initHistoryAndBackup();
    
    // Initial renders
    populateDropdowns();
    renderFilamentsList();
    renderPrintersList();
    renderHistoryList();
    populateSettingsForm();
    syncCalculatorMarginControls();
    updateSaveQuoteButton();
    
    applyLastQuote();
    // Initial run of calculations
    calculateCosts();
});

// ==========================================================================
// THEME SWITCHER
// ==========================================================================

function initTheme() {
    const themeBtn = document.getElementById('theme-toggle-btn');
    const savedTheme = localStorage.getItem('theme') || 'dark';
    
    document.documentElement.setAttribute('data-theme', savedTheme);
    
    themeBtn.addEventListener('click', () => {
        const currentTheme = document.documentElement.getAttribute('data-theme');
        const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
        
        document.documentElement.setAttribute('data-theme', newTheme);
        localStorage.setItem('theme', newTheme);
    });
}

// ==========================================================================
// TAB NAVIGATION
// ==========================================================================

function initTabs() {
    const tabButtons = document.querySelectorAll('.tab-btn');
    const tabContents = document.querySelectorAll('.tab-content');

    const setActiveTab = (targetTab) => {
        tabButtons.forEach(b => b.classList.remove('active'));
        tabContents.forEach(c => c.classList.remove('active'));

        const targetButton = document.querySelector(`.tab-btn[data-tab="${targetTab}"]`);
        const targetContent = document.getElementById(targetTab);

        if (targetButton) targetButton.classList.add('active');
        if (targetContent) targetContent.classList.add('active');

        if (targetTab === 'tab-calculator') {
            populateDropdowns();
            calculateCosts();
        }

        if (targetTab === 'tab-accessories') renderAccessories();
        if (targetTab === 'tab-history') {
            renderHistoryList();
        }
    };
    
    tabButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            setActiveTab(btn.getAttribute('data-tab'));
        });
    });

    window.activateTab = setActiveTab;
}

// ==========================================================================
// CALCULATOR CORE ENGINE
// ==========================================================================

function initCalculatorForm() {
    const form = document.getElementById('calc-form');
    const resetBtn = document.getElementById('btn-reset-calc');
    const exportBtn = document.getElementById('btn-export-pdf');
    const saveQuoteBtn = document.getElementById('btn-save-quote');
    const helpToggle = document.getElementById('calc-help-toggle');
    
    // Sliders update text labels
    const failRange = document.getElementById('calc-margin-fail');
    const failVal = document.getElementById('val-margin-fail');
    const profitRange = document.getElementById('calc-margin-profit');
    const profitVal = document.getElementById('val-margin-profit');
    
    failRange.addEventListener('input', (e) => {
        failVal.textContent = e.target.value;
        calculateCosts();
    });
    
    profitRange.addEventListener('input', (e) => {
        profitVal.textContent = e.target.value;
        calculateCosts();
    });
    
    syncCalculatorHelpToggle(state.ui.calculatorHelpVisible !== false);
    applyCalculatorHelpVisibility(helpToggle.checked);
    helpToggle.addEventListener('change', (e) => {
        state.ui.calculatorHelpVisible = e.target.checked;
        applyCalculatorHelpVisibility(e.target.checked);
        saveState();
    });
    
    // Event listeners for real-time calculations on all input changes
    const inputs = form.querySelectorAll('input, select');
    inputs.forEach(input => {
        input.addEventListener('input', (e) => {
            normalizeDecimalInput(e.target);
            calculateCosts();
        });
        input.addEventListener('change', calculateCosts);
    });
    
    // Reset button
    resetBtn.addEventListener('click', () => {
        form.reset();
        applyLastQuote();
        restoredReferenceImage = null; updateReferencePreview();
        quoteAccessories=[]; renderAccessories();
        currentHistoryId = null;
        state.ui.calculatorHelpVisible = helpToggle.checked;
        
        // Reset slider text indicators
        syncCalculatorMarginControls();
        applyCalculatorHelpVisibility(helpToggle.checked);
        saveState();
        updateSaveQuoteButton();
        
        calculateCosts();
    });
    
    document.getElementById('quote-reference-image').addEventListener('change', () => { restoredReferenceImage = null; updateReferencePreview(); });
    document.getElementById('quote-image-remove').addEventListener('click', () => { document.getElementById('quote-reference-image').value=''; restoredReferenceImage=null; updateReferencePreview(); });
    document.getElementById('calc-product-name').addEventListener('input',updatePreviewName);
    const previewDialog=document.getElementById('project-preview-dialog');
    document.getElementById('project-preview-open').addEventListener('click',()=>{
        const src=document.getElementById('project-preview-image').getAttribute('src');
        if(src){document.getElementById('project-preview-large').src=src;previewDialog.showModal();}
    });
    document.getElementById('project-preview-close').addEventListener('click',()=>previewDialog.close());
    previewDialog.addEventListener('click',e=>{if(e.target===previewDialog)previewDialog.close();});
    saveQuoteBtn.addEventListener('click', saveCurrentQuote);
    // Export PDF button
    exportBtn.addEventListener('click', exportToPDF);
}

/**
 * Populates dropdown menus in the calculator with saved filaments and printers.
 */
function populateDropdowns() {
    const filamentSelect = document.getElementById('calc-filament');
    const printerSelect = document.getElementById('calc-printer');
    
    // Save selected values to preserve selections if dropdowns reload
    const prevFilament = filamentSelect.value;
    const prevPrinter = printerSelect.value;
    
    filamentSelect.innerHTML = '';
    printerSelect.innerHTML = '';
    
    // Filaments
    state.filaments.forEach(fil => {
        const opt = document.createElement('option');
        opt.value = fil.id;
        opt.textContent = `${fil.name} (${fil.type}) - ${formatCurrency(fil.price * 1000 / fil.weight)}/kg`;
        filamentSelect.appendChild(opt);
    });
    
    // Printers
    state.printers.forEach(prn => {
        const opt = document.createElement('option');
        opt.value = prn.id;
        
        const deprHour = prn.overrideDepr ? prn.overrideDeprVal : (prn.cost / prn.lifetime);
        opt.textContent = `${prn.name} (${prn.power}W) - ${formatDepreciation(deprHour)}/h`;
        printerSelect.appendChild(opt);
    });
    
    // Restore selection if they still exist in the updated state
    if (state.filaments.some(f => f.id === prevFilament)) {
        filamentSelect.value = prevFilament;
    }
    if (state.printers.some(p => p.id === prevPrinter)) {
        printerSelect.value = prevPrinter;
    }
}

// Global variable storing the latest calculation results for PDF generation
let lastCalculatedData = null;
let currentHistoryId = null;

/**
 * Evaluates the cost equations and updates the DOM in real-time.
 */
function calculateCosts() {
    const productNameInput = document.getElementById('calc-product-name').value.trim();
    const filamentId = document.getElementById('calc-filament').value;
    const weightVal = Math.max(0, toNumber(document.getElementById('calc-weight').value));
    const printerId = document.getElementById('calc-printer').value;
    const hoursVal = Math.max(0, toNumber(document.getElementById('calc-time-hours').value));
    const minutesVal = Math.max(0, toNumber(document.getElementById('calc-time-minutes').value));
    const prepTimeVal = Math.max(0, toNumber(document.getElementById('calc-prep-time').value));
    const designVal = Math.max(0,toNumber(document.getElementById('calc-design').value));
    const extraVal = Math.max(0,toNumber(document.getElementById('calc-extra').value));
    const postTimeVal = Math.max(0, toNumber(document.getElementById('calc-post-time').value));
    const postFixedVal = Math.max(0, toNumber(document.getElementById('calc-post-fixed').value));
    
    // New batch fields
    const qtyVal = Math.max(1, parseInt(document.getElementById('calc-qty').value) || 1);
    const bedInput = document.getElementById('calc-pieces-bed');
    const single = document.getElementById('calc-time-mode').value === 'piece';
    bedInput.disabled = single;
    document.getElementById('calc-pieces-bed-group').style.display = single ? 'none' : '';
    document.querySelector('label[for="calc-weight"]').textContent = single ? 'Peso neto de la pieza' : 'Peso neto de todas las piezas de la cama';
    document.querySelector('label[for="calc-waste-bed"]').textContent = single ? 'Desperdicio de impresión' : 'Desperdicio por cama';
    document.getElementById('calc-time-label').textContent = single ? 'Tiempo de impresión de una pieza' : 'Tiempo de impresión de la cama completa';
    const helpFor=(id,value)=>{const group=document.getElementById(id)?.closest?.('.form-group');if(group)group.dataset.help=value;};
    helpFor('calc-weight',single?'Peso de una unidad sin desperdicio. Si importaste el peso total del 3MF, no vuelvas a sumar sus residuos.':'Peso de todas las unidades de una cama, sin desperdicio. Si importaste el peso total del 3MF, no vuelvas a sumar sus residuos.');
    helpFor('calc-waste-bed',single?'Soportes, purgas y residuos de una unidad. Dejá cero si ya están incluidos en el peso.':'Soportes, purgas y residuos de toda la cama. Dejá cero si ya están incluidos en el peso.');
    helpFor('calc-time-hours',single?'Tiempo estimado para imprimir una unidad, sin preparación ni diseño.':'Tiempo estimado de una cama completa, sin multiplicar por el número de camas.');
    const piecesBedVal = single ? 1 : Math.max(1, parseInt(bedInput.value) || 1);
    const wasteBedVal = Math.max(0, toNumber(document.getElementById('calc-waste-bed').value));
    const timeModeVal = document.getElementById('calc-time-mode').value;
    
    const failMarginPct = Math.max(0, toNumber(document.getElementById('calc-margin-fail').value));
    const accessoryFailMarginPct = Math.max(0,toNumber(state.settings.accessoryFailMargin));
    const profitMarginPct = Math.max(0, toNumber(document.getElementById('calc-margin-profit').value));
    
    const existingQuote = currentHistoryId ? state.history.find(item => item.id === currentHistoryId) : null;
    const productName = productNameInput || (existingQuote && existingQuote.name) || '';
    
    // Fetch profiles from state
    const filament = state.filaments.find(f => f.id === filamentId);
    const printer = state.printers.find(p => p.id === printerId);
    const resultWarnings = buildCalculationWarnings({ printer, prepTimeVal, postTimeVal, postFixedVal });
    
    // If no profiles exist, cancel calculations
    if (!filament || !printer) {
        lastCalculatedData = null;
        updateResultsDOM({
            filamentCost: 0,
            printerDeprCost: 0,
            electricityCost: 0,
            laborCost: 0,
            postProcessCost: 0,
            subtotal: 0,
            failCost: 0,
            accessoryFailCost: 0,
            profitMarkup: 0,
            totalPrice: 0,
            unitPrice: 0,
            profitPerUnit: 0,
            bedsNeeded: Math.ceil(qtyVal / piecesBedVal),
            qtyVal, piecesBedVal, printTimeInHours: hoursVal + minutesVal / 60,
            warnings: resultWarnings,
            productName
        });
        updateResultNotices(resultWarnings);
        updateCalculatorFieldStates();
        return;
    }
    
    // Bed / batch count calculation
    const bedsNeeded = Math.ceil(qtyVal / piecesBedVal);
    
    // Filament used: piece weight * total qty + waste per bed * beds needed
    const totalWeightVal = (weightVal + wasteBedVal) * qtyVal / piecesBedVal;
    const filamentCost = (totalWeightVal / filament.weight) * filament.price;
    
    // Printing Time calculation (Hours)
    const printTimeInHours = hoursVal + (minutesVal / 60);
    let totalPrintTimeInHours = 0;
    if (timeModeVal === 'piece') {
        totalPrintTimeInHours = printTimeInHours * qtyVal;
    } else { // 'bed'
        totalPrintTimeInHours = printTimeInHours * qtyVal / piecesBedVal;
    }
    
    // Printer wear & depreciation
    const deprRatePerHour = printer.overrideDepr ? printer.overrideDeprVal : (printer.cost / printer.lifetime);
    const printerDeprCost = deprRatePerHour * totalPrintTimeInHours;
    
    // Electricity Cost
    const powerKw = printer.power / 1000;
    const electricityCost = powerKw * totalPrintTimeInHours * state.settings.electricityCost;
    
    // Labor Cost (Prep/design is a fixed cost per project)
    const laborCost = prepTimeVal + designVal + postFixedVal + extraVal;
    
    // Post-processing Cost (Entered as total for the batch/project)
    const postProcessCost = quoteAccessories.reduce((sum,a)=>sum+Math.max(0,toNumber(a.price))*Math.max(0,toNumber(a.count)),0)*qtyVal;
    
    // Subtotal (Production Cost)
    const subtotal = filamentCost + printerDeprCost + electricityCost + laborCost + postProcessCost;
    
    // Margins
    const failCost = (filamentCost + printerDeprCost + electricityCost) * (failMarginPct / 100);
    const accessoryFailCost = postProcessCost * accessoryFailMarginPct / 100;
    const profitMarkup = (filamentCost + printerDeprCost + electricityCost + failCost) * (profitMarginPct / 100);

    // Suggested Retail Price (round once at the end to preserve pricing semantics)
    const totalPrice = subtotal + failCost + accessoryFailCost + profitMarkup;
    const unitPrice = totalPrice / qtyVal;
    const profitPerUnit = profitMarkup / qtyVal;
    
    // Keep record of latest calculation parameters
    lastCalculatedData = {
        filament,
        weightVal,
        printer,
        printTimeInHours,
        totalPrintTimeInHours,
        hoursVal,
        minutesVal,
        prepTimeVal,
        designVal, extraVal, accessories: quoteAccessories.map(a=>({...a})),
        postTimeVal,
        postFixedVal,
        failMarginPct, accessoryFailMarginPct,
        profitMarginPct,
        qtyVal,
        piecesBedVal,
        wasteBedVal,
        timeModeVal,
        bedsNeeded,
        totalWeightVal,
        filamentCost,
        printerDeprCost,
        electricityCost,
        laborCost,
        postProcessCost,
        subtotal,
        failCost, accessoryFailCost,
        profitMarkup,
        totalPrice,
        unitPrice,
        profitPerUnit,
        warnings: resultWarnings,
        productName
    };
    
    updateResultsDOM(lastCalculatedData);
    updateResultNotices(resultWarnings);
    updateCalculatorFieldStates();
}

/**
 * Updates DOM outputs and bar graphs with calculated data.
 */
function updateResultsDOM(data) {
    // Labels
    document.getElementById('res-total').textContent = formatCurrency(data.totalPrice);
    document.getElementById('res-subtotal').textContent = formatCurrency(data.subtotal);
    document.getElementById('res-falla-cost').textContent = formatCurrency(data.failCost);
    document.getElementById('res-accessory-fail').textContent = formatCurrency(data.accessoryFailCost || 0);
    document.getElementById('res-ganancia-cost').textContent = formatCurrency(data.profitMarkup);
    document.getElementById('res-ganancia-unit').textContent = formatCurrency(data.profitPerUnit);
    
    // New sub metrics
    document.getElementById('res-unit-price').textContent = formatCurrency(data.unitPrice);
    document.getElementById('res-beds-needed').textContent = data.bedsNeeded;
    
    // Presentation-only metrics; pricing formulas remain unchanged.
    const setText=(id,value)=>{const el=document.getElementById(id);if(el)el.textContent=value;};
    setText('res-project-caption',(data.productName||'Proyecto sin nombre')+' · '+(data.qtyVal||1)+' unidades');
    setText('res-expected-cost',formatCurrency(data.subtotal+data.failCost+(data.accessoryFailCost||0)));
    setText('res-final-breakdown',formatCurrency(data.totalPrice));
    setText('res-production-qty',data.qtyVal||1);
    setText('res-production-units',data.piecesBedVal||1);
    const seconds=Math.round((data.printTimeInHours||0)*3600);
    setText('res-production-time',Math.floor(seconds/3600)+' h '+Math.floor(seconds%3600/60)+' min '+seconds%60+' s');

    // Breakdown items
    document.getElementById('res-cost-filament').textContent = formatCurrency(data.filamentCost);
    document.getElementById('res-cost-printer').textContent = formatCurrency(data.printerDeprCost);
    document.getElementById('res-cost-electricity').textContent = formatCurrency(data.electricityCost);
    document.getElementById('res-cost-labor').textContent = formatCurrency(data.laborCost);
    document.getElementById('res-cost-post').textContent = formatCurrency(data.postProcessCost);

    // Progress Bars: Calculate ratio against subtotal (capped at 100% or 0 if subtotal is 0)
    const sub = data.subtotal || 1; // avoid divide by zero
    const pctFilament = (data.filamentCost / sub) * 100;
    const pctPrinter = (data.printerDeprCost / sub) * 100;
    const pctElectricity = (data.electricityCost / sub) * 100;
    const pctLabor = (data.laborCost / sub) * 100;
    const pctPost = (data.postProcessCost / sub) * 100;

    document.getElementById('res-pct-filament').textContent = `${Math.round(pctFilament || 0)}%`;
    document.getElementById('res-pct-printer').textContent = `${Math.round(pctPrinter || 0)}%`;
    document.getElementById('res-pct-electricity').textContent = `${Math.round(pctElectricity || 0)}%`;
    document.getElementById('res-pct-labor').textContent = `${Math.round(pctLabor || 0)}%`;
    document.getElementById('res-pct-post').textContent = `${Math.round(pctPost || 0)}%`;
    
    document.getElementById('bar-filament').style.width = `${data.subtotal > 0 ? pctFilament : 0}%`;
    document.getElementById('bar-printer').style.width = `${data.subtotal > 0 ? pctPrinter : 0}%`;
    document.getElementById('bar-electricity').style.width = `${data.subtotal > 0 ? pctElectricity : 0}%`;
    document.getElementById('bar-labor').style.width = `${data.subtotal > 0 ? pctLabor : 0}%`;
    document.getElementById('bar-post').style.width = `${data.subtotal > 0 ? pctPost : 0}%`;
}

function buildCalculationWarnings({ printer, prepTimeVal, postTimeVal, postFixedVal }) {
    const warnings = [];

    if (!printer) {
        warnings.push('No hay impresora seleccionada.');
    } else {
        if (printer.power <= 0) warnings.push('La impresora no tiene consumo eléctrico cargado.');
        if (printer.cost <= 0 || printer.lifetime <= 0) warnings.push('La impresora no tiene costo o vida util cargados.');
    }

    if (state.settings.electricityCost <= 0) warnings.push('La electricidad no tiene costo cargado.');



    return warnings;
}

function updateResultNotices(warnings) {
    const container = document.getElementById('result-notices');
    if (!container) return;

    if (!warnings || warnings.length === 0) {
        container.innerHTML = '<div class="result-notice ok">Datos principales cargados correctamente.</div>';
        return;
    }

    container.innerHTML = warnings.map(msg => `<div class="result-notice warn">${msg}</div>`).join('');
}

function applyCalculatorHelpVisibility(visible) {
    document.documentElement.classList.toggle('calculator-help-hidden', !visible);
}

function syncCalculatorHelpToggle(visible) {
    const toggle = document.getElementById('calc-help-toggle');
    if (toggle) toggle.checked = visible;
}

function updateSaveQuoteButton() {
    const btn = document.getElementById('btn-save-quote');
    if (!btn) return;
    btn.textContent = currentHistoryId ? 'Actualizar Cotización' : 'Guardar Cotización';
}

function getQuoteNameFallback() {
    return `COT: ${formatDateTimeShort(new Date())}`;
}

function buildQuoteSnapshot() {
    if (!lastCalculatedData) return null;

    const now = new Date().toISOString();
    const productNameInput = document.getElementById('calc-product-name').value.trim();
    const existingQuote = currentHistoryId ? state.history.find(item => item.id === currentHistoryId) : null;
    const productName = productNameInput || (existingQuote && existingQuote.name) || getQuoteNameFallback();

    return {
        id: currentHistoryId || `cot-${Date.now()}`,
        name: productName,
        createdAt: currentHistoryId
            ? (state.history.find(item => item.id === currentHistoryId)?.createdAt || now)
            : now,
        updatedAt: now,
        draft: {
            productName: productNameInput,
            heightMm: normalizeHeight(document.getElementById('calc-height').value),
            filamentId: lastCalculatedData.filament.id,
            printerId: lastCalculatedData.printer.id,
            weightVal: lastCalculatedData.weightVal,
            qtyVal: lastCalculatedData.qtyVal,
            piecesBedVal: lastCalculatedData.piecesBedVal,
            wasteBedVal: lastCalculatedData.wasteBedVal,
            timeModeVal: lastCalculatedData.timeModeVal,
            hoursVal: lastCalculatedData.hoursVal,
            minutesVal: lastCalculatedData.minutesVal,
            schemaVersion: 3,
            designVal: lastCalculatedData.designVal,
            extraVal: lastCalculatedData.extraVal,
            accessories: lastCalculatedData.accessories,
            prepTimeVal: lastCalculatedData.prepTimeVal,
            postTimeVal: lastCalculatedData.postTimeVal,
            postFixedVal: lastCalculatedData.postFixedVal,
            failMarginPct: lastCalculatedData.failMarginPct,
            accessoryFailMarginPct: lastCalculatedData.accessoryFailMarginPct,
            profitMarginPct: lastCalculatedData.profitMarginPct
        },
        portable: null,
        result: {
            totalPrice: lastCalculatedData.totalPrice,
            unitPrice: lastCalculatedData.unitPrice,
            subtotal: lastCalculatedData.subtotal,
            failCost: lastCalculatedData.failCost,
            accessoryFailCost: lastCalculatedData.accessoryFailCost,
            profitMarkup: lastCalculatedData.profitMarkup,
            laborCost: lastCalculatedData.laborCost,
            postProcessCost: lastCalculatedData.postProcessCost,
            printerDeprCost: lastCalculatedData.printerDeprCost,
            electricityCost: lastCalculatedData.electricityCost,
            filamentCost: lastCalculatedData.filamentCost
        }
    };
}

async function saveCurrentQuote() {
    const snapshot = buildQuoteSnapshot();
    if (!snapshot) {
        alert('Primero calcula una cotización para poder guardarla.');
        return;
    }

    try { snapshot.referenceImage = await getReferenceImage(); } catch(err) { alert('No se pudo procesar la imagen.'); return; }
    const previous = state.history.slice();
    const previousLast = state.settings.lastQuote;
    if(state.settings.rememberQuote !== false) state.settings.lastQuote = normalizeLastQuote(snapshot.draft);
    const existingIndex = state.history.findIndex(item => item.id === snapshot.id);
    if (existingIndex !== -1) {
        state.history[existingIndex] = { ...state.history[existingIndex], ...snapshot };
    } else {
        state.history.unshift(snapshot);
    }

    state.history.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt) || a.name.localeCompare(b.name));

    try { localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state)); } catch(err) { state.history = previous; state.settings.lastQuote = previousLast; alert('No hay espacio suficiente para guardar el proyecto. Exportá un respaldo o reducí la imagen.'); return; }
    currentHistoryId = snapshot.id;
    updateSaveQuoteButton();
    renderHistoryList();
    alert('Cotización guardada.');
}

function loadQuoteIntoCalculator(quote) {
    if (!quote) return;
    if (quote.portable && !confirm('Proyecto importado: precio original '+formatCurrency(quote.result.totalPrice || 0)+'.\n\nSi continuás, se recalculará con los recursos de este dispositivo. ¿Querés recalcular ahora?')) return;
    document.getElementById('quote-reference-image').value = '';
    restoredReferenceImage = quote.referenceImage || null;
    updateReferencePreview();
    currentHistoryId = quote.id;
    const draft = quote.draft || {};

    document.getElementById('calc-product-name').value = draft.productName || '';
    document.getElementById('calc-height').value = normalizeHeight(draft.heightMm) ?? '';
    document.getElementById('calc-filament').value = draft.filamentId || document.getElementById('calc-filament').value;
    document.getElementById('calc-printer').value = draft.printerId || document.getElementById('calc-printer').value;
    document.getElementById('calc-weight').value = draft.weightVal ?? 0;
    document.getElementById('calc-qty').value = draft.qtyVal ?? 1;
    document.getElementById('calc-pieces-bed').value = draft.piecesBedVal ?? 1;
    document.getElementById('calc-waste-bed').value = draft.wasteBedVal ?? 0;
    document.getElementById('calc-time-mode').value = draft.timeModeVal || 'piece';
    document.getElementById('calc-time-hours').value = draft.hoursVal ?? 0;
    document.getElementById('calc-time-minutes').value = draft.minutesVal ?? 0;
    document.getElementById('calc-prep-time').value = draft.prepTimeVal ?? 0;
    document.getElementById('calc-design').value = draft.designVal ?? 0;
    document.getElementById('calc-extra').value = draft.extraVal ?? 0;
    quoteAccessories = Array.isArray(draft.accessories) ? draft.accessories.map(a=>{const current=a.catalogName ? state.accessories.find(x=>x.name===a.catalogName) : null;return {...a,price:current?current.price:a.price};}) : [];
    renderAccessories();
    document.getElementById('calc-post-time').value = draft.postTimeVal ?? 0;
    document.getElementById('calc-post-fixed').value = draft.postFixedVal ?? 0;
    document.getElementById('calc-margin-fail').value = state.settings.failMargin;
    document.getElementById('val-margin-fail').textContent = state.settings.failMargin;
    document.getElementById('calc-margin-profit').value = state.settings.profitMargin;
    document.getElementById('val-margin-profit').textContent = state.settings.profitMargin;

    updateSaveQuoteButton();
    activateTab('tab-calculator');
    calculateCosts();
}

function deleteHistoryQuote(id) {
    const item = state.history.find(entry => entry.id === id);
    if (!item) return;

    if (confirm(`¿Eliminar la cotización "${item.name}"?`)) {
        state.history = state.history.filter(entry => entry.id !== id);
        if (currentHistoryId === id) {
            currentHistoryId = null;
            updateSaveQuoteButton();
        }
        saveState();
        renderHistoryList();
    }
}

function clearHistory() {
    if (confirm('¿Borrar todo el historial de cotizaciones?')) {
        state.history = [];
        currentHistoryId = null;
        saveState();
        updateSaveQuoteButton();
        renderHistoryList();
    }
}

function renderHistoryList() {
    const container = document.getElementById('history-container');
    if (!container) return;

    if (!state.history.length) {
        container.innerHTML = '<div class="card glass empty-state"><p>No hay cotizaciones guardadas todavía.</p></div>';
        return;
    }

    const items = [...state.history].sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt) || a.name.localeCompare(b.name));
    container.innerHTML = items.map(item => `
        <article class="card glass history-item ${currentHistoryId === item.id ? 'active' : ''}" data-id="${escapeHtml(item.id)}">
            <div class="history-item-main">
                <div>
                    <h3>${escapeHtml(item.name)}</h3>
                    <p>${formatDateTimeShort(item.updatedAt)}${normalizeHeight(item.draft?.heightMm) ? ' · Altura: '+normalizeHeight(item.draft.heightMm).toLocaleString('es-AR')+' mm' : ''}</p>
                </div>
                <div class="history-item-total">${formatCurrency(item.result.totalPrice || 0)}</div>
            </div>
            <div class="history-item-actions">
                <button type="button" class="btn btn-secondary history-open-btn" data-id="${escapeHtml(item.id)}">Abrir</button>
                <button type="button" class="btn btn-secondary history-export-btn" data-id="${escapeHtml(item.id)}">Exportar proyecto</button>
                <button type="button" class="btn btn-danger history-delete-btn" data-id="${escapeHtml(item.id)}">Borrar</button>
            </div>
        </article>
    `).join('');

    container.querySelectorAll('.history-open-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const quote = state.history.find(item => item.id === btn.getAttribute('data-id'));
            if (quote) loadQuoteIntoCalculator(quote);
        });
    });

    container.querySelectorAll('.history-item').forEach(card => {
        card.addEventListener('click', (e) => {
            if (e.target.closest('button')) return;
            const quote = state.history.find(item => item.id === card.getAttribute('data-id'));
            if (quote) loadQuoteIntoCalculator(quote);
        });
    });

    container.querySelectorAll('.history-export-btn').forEach(btn => {
        btn.addEventListener('click', () => exportIndividualProject(btn.getAttribute('data-id')));
    });
    container.querySelectorAll('.history-delete-btn').forEach(btn => {
        btn.addEventListener('click', () => deleteHistoryQuote(btn.getAttribute('data-id')));
    });
}

// ==========================================================================
// FILAMENTS MANAGEMENT (TAB & CRUD)
// ==========================================================================

function renderFilamentsList() {
    const container = document.getElementById('filaments-container');
    container.innerHTML = '';
    
    state.filaments.forEach(fil => {
        const card = document.createElement('div');
        card.className = 'card glass profile-card';
        card.innerHTML = `
            <h3>${escapeHtml(fil.name)}</h3>
            <span class="profile-type">${escapeHtml(fil.type)}</span>
            <div class="profile-details">
                <span>Costo del Rollo: <strong>${formatCurrency(fil.price)}</strong></span>
                <span>Cantidad de filamento en el rollo: <strong>${fil.weight}g</strong></span>
                <span>Costo por gramo: <strong>${formatDepreciation(fil.price / fil.weight)}</strong></span>
            </div>
            <div class="profile-actions">
                <button class="icon-btn edit-fil-btn" data-id="${escapeHtml(fil.id)}" title="Editar">
                    <svg viewBox="0 0 24 24" style="width:18px;height:18px;"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z" fill="currentColor"/></svg>
                </button>
                <button class="icon-btn delete-fil-btn" data-id="${escapeHtml(fil.id)}" title="Eliminar">
                    <svg viewBox="0 0 24 24" style="width:18px;height:18px;"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z" fill="currentColor"/></svg>
                </button>
            </div>
        `;
        container.appendChild(card);
    });
    
    // Attach event listeners to newly rendered buttons
    document.querySelectorAll('.edit-fil-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const id = btn.getAttribute('data-id');
            openFilamentModal(id);
        });
    });
    
    document.querySelectorAll('.delete-fil-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const id = btn.getAttribute('data-id');
            deleteFilament(id);
        });
    });
}

function openFilamentModal(id = null) {
    const modal = document.getElementById('modal-filament');
    const form = document.getElementById('modal-filament-form');
    const title = document.getElementById('modal-filament-title');
    
    form.reset();
    
    if (id) {
        title.textContent = 'Editar Filamento';
        const fil = state.filaments.find(f => f.id === id);
        if (fil) {
            document.getElementById('modal-filament-id').value = fil.id;
            document.getElementById('modal-filament-name').value = fil.name;
            document.getElementById('modal-filament-type').value = fil.type;
            document.getElementById('modal-filament-weight').value = fil.weight;
            document.getElementById('modal-filament-price').value = fil.price;
        }
    } else {
        title.textContent = 'Añadir Filamento';
        document.getElementById('modal-filament-id').value = '';
    }
    
    modal.classList.add('active');
}

function closeFilamentModal() {
    document.getElementById('modal-filament').classList.remove('active');
}

function saveFilament(e) {
    e.preventDefault();
    const id = document.getElementById('modal-filament-id').value;
    const name = document.getElementById('modal-filament-name').value.trim();
    const type = document.getElementById('modal-filament-type').value;
    const weight = parseFloat(document.getElementById('modal-filament-weight').value) || 1000;
    const price = parseFloat(document.getElementById('modal-filament-price').value) || 0;
    
    if (!name) {
        alert('Por favor ingresa un nombre válido.');
        return;
    }
    
    if (id) {
        // Edit existing
        const index = state.filaments.findIndex(f => f.id === id);
        if (index !== -1) {
            state.filaments[index] = { id, name, type, weight, price };
        }
    } else {
        // Create new
        const newId = 'fil-' + Date.now();
        state.filaments.push({ id: newId, name, type, weight, price });
    }
    
    saveState();
    closeFilamentModal();
    renderFilamentsList();
    populateDropdowns();
}

function deleteFilament(id) {
    const fil = state.filaments.find(f => f.id === id);
    if (!fil) return;
    
    if (confirm(`¿Estás seguro de que deseas eliminar el filamento "${fil.name}"?`)) {
        state.filaments = state.filaments.filter(f => f.id !== id);
        saveState();
        renderFilamentsList();
        populateDropdowns();
    }
}

// ==========================================================================
// PRINTERS MANAGEMENT (TAB & CRUD)
// ==========================================================================

function renderPrintersList() {
    const container = document.getElementById('printers-container');
    container.innerHTML = '';
    
    state.printers.forEach(prn => {
        const deprHour = prn.overrideDepr ? prn.overrideDeprVal : (prn.cost / prn.lifetime);
        const card = document.createElement('div');
        card.className = 'card glass profile-card';
        card.innerHTML = `
            <h3>${escapeHtml(prn.name)}</h3>
            <span class="profile-type">${prn.power} W</span>
            <div class="profile-details">
                <span>Costo de Compra: <strong>${formatCurrency(prn.cost)}</strong></span>
                <span>Vida útil estimada: <strong>${prn.lifetime} horas</strong></span>
                <span>Costo de depreciación: <strong>${formatDepreciation(deprHour)} / hora</strong> ${prn.overrideDepr ? '<em style="font-size:11px;color:var(--primary);">(Tarifa Fija)</em>' : ''}</span>
            </div>
            <div class="profile-actions">
                <button class="icon-btn edit-prn-btn" data-id="${escapeHtml(prn.id)}" title="Editar">
                    <svg viewBox="0 0 24 24" style="width:18px;height:18px;"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z" fill="currentColor"/></svg>
                </button>
                <button class="icon-btn delete-prn-btn" data-id="${escapeHtml(prn.id)}" title="Eliminar">
                    <svg viewBox="0 0 24 24" style="width:18px;height:18px;"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z" fill="currentColor"/></svg>
                </button>
            </div>
        `;
        container.appendChild(card);
    });
    
    // Attach events
    document.querySelectorAll('.edit-prn-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const id = btn.getAttribute('data-id');
            openPrinterModal(id);
        });
    });
    
    document.querySelectorAll('.delete-prn-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const id = btn.getAttribute('data-id');
            deletePrinter(id);
        });
    });
}

function openPrinterModal(id = null) {
    const modal = document.getElementById('modal-printer');
    const form = document.getElementById('modal-printer-form');
    const title = document.getElementById('modal-printer-title');
    const deprPreview = document.getElementById('modal-depr-calc-preview');
    const overrideCheckbox = document.getElementById('modal-printer-override-depr');
    const overrideValGroup = document.getElementById('modal-printer-override-val-group');
    
    form.reset();
    overrideValGroup.style.display = 'none';
    deprPreview.textContent = '$0.00 / hora de uso';
    
    // Realtime preview calculation in modal
    const costInput = document.getElementById('modal-printer-cost');
    const lifetimeInput = document.getElementById('modal-printer-lifetime');
    
    const updateModalDeprPreview = () => {
        const cost = parseFloat(costInput.value) || 0;
        const lifetime = parseFloat(lifetimeInput.value) || 0;
        if (lifetime > 0) {
            deprPreview.textContent = `${formatDepreciation(cost / lifetime)} / hora de uso`;
        } else {
            deprPreview.textContent = '$ 0 / hora de uso';
        }
    };
    
    costInput.addEventListener('input', updateModalDeprPreview);
    lifetimeInput.addEventListener('input', updateModalDeprPreview);
    
    overrideCheckbox.addEventListener('change', (e) => {
        if (e.target.checked) {
            overrideValGroup.style.display = 'block';
        } else {
            overrideValGroup.style.display = 'none';
        }
    });
    
    if (id) {
        title.textContent = 'Editar Impresora';
        const prn = state.printers.find(p => p.id === id);
        if (prn) {
            document.getElementById('modal-printer-id').value = prn.id;
            document.getElementById('modal-printer-name').value = prn.name;
            document.getElementById('modal-printer-power').value = prn.power;
            document.getElementById('modal-printer-cost').value = prn.cost;
            document.getElementById('modal-printer-lifetime').value = prn.lifetime;
            
            overrideCheckbox.checked = prn.overrideDepr || false;
            if (prn.overrideDepr) {
                overrideValGroup.style.display = 'block';
                document.getElementById('modal-printer-override-val').value = prn.overrideDeprVal;
            }
            updateModalDeprPreview();
        }
    } else {
        title.textContent = 'Añadir Impresora';
        document.getElementById('modal-printer-id').value = '';
    }
    
    modal.classList.add('active');
}

function closePrinterModal() {
    document.getElementById('modal-printer').classList.remove('active');
}

function savePrinter(e) {
    e.preventDefault();
    const id = document.getElementById('modal-printer-id').value;
    const name = document.getElementById('modal-printer-name').value.trim();
    const power = parseFloat(document.getElementById('modal-printer-power').value) || 350;
    const cost = parseFloat(document.getElementById('modal-printer-cost').value) || 0;
    const lifetime = parseFloat(document.getElementById('modal-printer-lifetime').value) || 2000;
    const overrideDepr = document.getElementById('modal-printer-override-depr').checked;
    const overrideDeprVal = parseFloat(document.getElementById('modal-printer-override-val').value) || 0;
    
    if (!name) {
        alert('Por favor ingresa un nombre/modelo válido.');
        return;
    }
    
    if (id) {
        // Edit existing
        const index = state.printers.findIndex(p => p.id === id);
        if (index !== -1) {
            state.printers[index] = { id, name, power, cost, lifetime, overrideDepr, overrideDeprVal };
        }
    } else {
        // Create new
        const newId = 'prn-' + Date.now();
        state.printers.push({ id: newId, name, power, cost, lifetime, overrideDepr, overrideDeprVal });
    }
    
    saveState();
    closePrinterModal();
    renderPrintersList();
    populateDropdowns();
}

function deletePrinter(id) {
    const prn = state.printers.find(p => p.id === id);
    if (!prn) return;
    
    if (confirm(`¿Estás seguro de que deseas eliminar la impresora "${prn.name}"?`)) {
        state.printers = state.printers.filter(p => p.id !== id);
        saveState();
        renderPrintersList();
        populateDropdowns();
    }
}

// ==========================================================================
// SETTINGS MANAGEMENT (TAB)
// ==========================================================================

function populateSettingsForm() {
    document.getElementById('set-remember-quote').checked = state.settings.rememberQuote !== false;
    document.getElementById('set-electricity').value = state.settings.electricityCost;
    document.getElementById('set-margin-fail').value = state.settings.failMargin;
    document.getElementById('set-accessory-fail').value = state.settings.accessoryFailMargin;
    document.getElementById('set-margin-profit').value = state.settings.profitMargin;
}

function syncCalculatorMarginControls() {
    const failMargin = state.settings.failMargin ?? DEFAULT_SETTINGS.failMargin;
    const profitMargin = state.settings.profitMargin ?? DEFAULT_SETTINGS.profitMargin;

    document.getElementById('calc-margin-fail').value = failMargin;
    document.getElementById('val-margin-fail').textContent = failMargin;
    document.getElementById('calc-margin-profit').value = profitMargin;
    document.getElementById('val-margin-profit').textContent = profitMargin;
}

function updateCalculatorFieldStates() {
    const form = document.getElementById('calc-form');
    const groups = form.querySelectorAll('.form-group[data-help]');

    groups.forEach(group => {
        const controls = group.querySelectorAll('input, select, textarea');
        const hasInvalidRequired = Array.from(controls).some(control => {
            if (control.disabled || control.type === 'hidden' || !control.required) return false;
            return !control.checkValidity();
        });

        group.classList.toggle('is-missing', hasInvalidRequired);
    });
}

function normalizeDecimalInput(target) {
    if (!target || target.type !== 'number') return;
    if (typeof target.value === 'string' && target.value.includes(',')) {
        target.value = target.value.replace(',', '.');
    }
}

function initSettingsForm() {
    const form = document.getElementById('settings-form');
    const resetDbBtn = document.getElementById('btn-reset-db');
    
    form.addEventListener('submit', (e) => {
        e.preventDefault();
        
        state.settings.rememberQuote = document.getElementById('set-remember-quote').checked;
        state.settings.electricityCost = parseFloat(document.getElementById('set-electricity').value) || 0;
        state.settings.failMargin = parseFloat(document.getElementById('set-margin-fail').value) || 0;
        state.settings.accessoryFailMargin = Math.min(100,Math.max(0,toNumber(document.getElementById('set-accessory-fail').value)));
        state.settings.profitMargin = parseFloat(document.getElementById('set-margin-profit').value) || 0;
        
        saveState();
        
        // Update quick sliders in calculator form as well
        syncCalculatorMarginControls();
        
        alert('Ajustes guardados correctamente.');
        calculateCosts();
    });
    
    resetDbBtn.addEventListener('click', () => {
        if (confirm('¡Cuidado! Esto eliminará permanentemente tus filamentos, impresoras, ajustes e historial guardado y restablecerá los valores semilla por defecto. ¿Quieres continuar?')) {
            seedDatabase();
            loadState();
            currentHistoryId = null;
            populateDropdowns();
            renderFilamentsList();
            renderPrintersList();
            renderAccessories();
            populateSettingsForm();
            renderHistoryList();
            
            // Sync quick sliders in calc
            syncCalculatorMarginControls();
            syncCalculatorHelpToggle(state.ui.calculatorHelpVisible !== false);
            applyCalculatorHelpVisibility(state.ui.calculatorHelpVisible !== false);
            updateSaveQuoteButton();
            
            alert('Base de datos restablecida correctamente.');
            calculateCosts();
        }
    });
}

// ==========================================================================
// MODALS LOGIC
// ==========================================================================

function initModals() {
    // Buttons to open modals
    const openFilBtn = document.getElementById('btn-add-filament-modal');
    const openPrnBtn = document.getElementById('btn-add-printer-modal');
    const quickAddFilBtn = document.getElementById('quick-add-filament-btn');
    const quickAddPrnBtn = document.getElementById('quick-add-printer-btn');
    
    // Cancel / Close buttons
    const cancelFilBtn = document.getElementById('btn-cancel-filament');
    const cancelPrnBtn = document.getElementById('btn-cancel-printer');
    const closeFilModal = document.getElementById('btn-close-filament-modal');
    const closePrnModal = document.getElementById('btn-close-printer-modal');
    
    // Event listeners opening
    openFilBtn.addEventListener('click', () => openFilamentModal());
    openPrnBtn.addEventListener('click', () => openPrinterModal());
    quickAddFilBtn.addEventListener('click', () => openFilamentModal());
    quickAddPrnBtn.addEventListener('click', () => openPrinterModal());
    
    // Event listeners closing
    cancelFilBtn.addEventListener('click', closeFilamentModal);
    cancelPrnBtn.addEventListener('click', closePrinterModal);
    closeFilModal.addEventListener('click', closeFilamentModal);
    closePrnModal.addEventListener('click', closePrinterModal);
    
    // Form submissions
    document.getElementById('modal-filament-form').addEventListener('submit', saveFilament);
    document.getElementById('modal-printer-form').addEventListener('submit', savePrinter);
    
    // Click outside modal content closes modal
    window.addEventListener('click', (e) => {
        const filModal = document.getElementById('modal-filament');
        const prnModal = document.getElementById('modal-printer');
        if (e.target === filModal) closeFilamentModal();
        if (e.target === prnModal) closePrinterModal();
    });
}


const PROJECT_FORMAT = '3d-cost-studio-project';
function projectResources(quote) {
    const draft = quote.draft || {};
    return {
        filament: state.filaments.find(x => x.id === draft.filamentId) || null,
        printer: state.printers.find(x => x.id === draft.printerId) || null,
        settings: {...state.settings},
        accessories: Array.isArray(draft.accessories) ? draft.accessories.map(x => ({...x})) : []
    };
}
function makeIndividualProject(quote) {
    if (!quote || !quote.draft || !quote.result) throw Error('Cotización incompleta');
    return {format: PROJECT_FORMAT, version: 1, exportedAt: new Date().toISOString(),
        project: {...quote, portable: null}, resources: quote.portable?.resources || projectResources(quote)};
}
function parseIndividualProject(raw) {
    if (!raw || raw.format !== PROJECT_FORMAT || raw.version !== 1 || !raw.project || !raw.resources)
        throw Error('No es un proyecto individual compatible');
    const q = raw.project, r = raw.resources;
    if (Array.isArray(q) || Array.isArray(r) || Array.isArray(q.draft) || Array.isArray(q.result) ||
        (r.accessories != null && (!Array.isArray(r.accessories) || r.accessories.length > 500)) ||
        JSON.stringify(raw).length > 15 * 1024 * 1024 ||
        (typeof q.name === 'string' && q.name.length > 300) ||
        (typeof q.id === 'string' && q.id.length > 150) ||
        (typeof q.draft?.productName === 'string' && q.draft.productName.length > 300) ||
        Object.values(q.result || {}).some(v => typeof v === 'number' && !Number.isFinite(v))) throw Error('Datos o tamaño de proyecto inválidos');
    if (typeof q.name !== 'string' || !q.name.trim() || !q.draft || typeof q.draft !== 'object' ||
        !q.result || !Number.isFinite(q.result.totalPrice) || q.result.totalPrice < 0 ||
        !r.settings || typeof r.settings !== 'object' ||
        (r.filament && typeof r.filament.name !== 'string') ||
        (r.printer && typeof r.printer.name !== 'string') ||
        (q.referenceImage && !validReferenceImage(q.referenceImage)))
        throw Error('Datos del proyecto inválidos');
    return {project: normalizeHistoryItem(q, 0), resources: r};
}
function projectDifferences(resources) {
    const differences = [];
    const compare = (label, old, current) => {
        if (old !== current) differences.push(label+': archivo '+String(old ?? 'sin dato')+' / dispositivo '+String(current ?? 'no encontrado'));
    };
    for (const [key,label] of [['filament','Filamento'],['printer','Impresora']]) {
        const old = resources[key];
        if (!old) continue;
        const collection = key === 'filament' ? state.filaments : state.printers;
        const current = collection.find(x => x.id === old.id) || collection.find(x => x.name === old.name);
        if (!current) { differences.push(label+' no encontrado: '+old.name); continue; }
        for (const prop of (key === 'filament' ? ['price','weight'] : ['power','cost','lifetime','overrideDepr','overrideDeprVal']))
            compare(label+' '+prop,old[prop],current[prop]);
    }
    for (const prop of ['electricityCost','accessoryFailMargin','failMargin','profitMargin'])
        compare('Ajustes '+prop,resources.settings[prop],state.settings[prop]);
    for (const a of (resources.accessories || [])) {
        if (!a.catalogName) continue;
        const local = state.accessories.find(x => x.name === a.catalogName);
        compare('Accesorio '+a.catalogName, a.price, local?.price);
    }
    return differences;
}
function exportIndividualProject(id) {
    const quote = state.history.find(x => x.id === id);
    if (!quote) return;
    const data = JSON.stringify(makeIndividualProject(quote),null,2);
    const url = URL.createObjectURL(new Blob([data],{type:'application/json'}));
    const a = document.createElement('a');
    a.href=url;
    a.download=(quote.name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9_-]+/g,'_').slice(0,65)||'proyecto')+'.3dc.json';
    a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function importIndividualProject(file) {
    if (file.size > 15 * 1024 * 1024) throw Error('Archivo demasiado grande (máximo 15 MB)');
    const parsed = parseIndividualProject(JSON.parse(await file.text()));
    const differences = projectDifferences(parsed.resources);
    const q = parsed.project;
    const message = 'Proyecto: '+q.name+'\nPrecio original: '+formatCurrency(q.result.totalPrice)+
        '\n\n'+(differences.length ? 'Diferencias con este dispositivo:\n'+differences.slice(0,20).join('\n')+
        (differences.length>20?'\n... y '+(differences.length-20)+' más':'') :
        'No se detectaron diferencias en los recursos comparables.')+
        '\n\nSe conservará la cotización original y NO se modificarán tus catálogos. ¿Importar?';
    if (!confirm(message)) return false;
    const alreadyImported = state.history.some(x => x.portable?.sourceId === q.id && x.portable?.sourceCreatedAt === q.createdAt);
    if (alreadyImported && !confirm('Este proyecto ya fue importado anteriormente. ¿Querés crear otra copia?')) return false;
    const existing = state.history.find(x => x.id === q.id);
    if (existing && !confirm('Ya existe un proyecto con este identificador. ¿Importarlo como copia independiente?')) return false;
    const sourceId = q.id;
    const now = new Date().toISOString();
    q.id = 'cot-import-'+Date.now()+'-'+Math.random().toString(36).slice(2,8);
    q.updatedAt=now;
    q.portable={resources:parsed.resources, importedAt:now, differences, sourceId, sourceCreatedAt:q.createdAt};
    const next = {...state,history:[q,...state.history]};
    localStorage.setItem(LOCAL_STORAGE_KEY,JSON.stringify(next));
    state=next;
    renderHistoryList();
    return true;
}

function makeBackup(data, theme) {
    return {format:'3d-cost-studio',version:1,exportedAt:new Date().toISOString(),theme:theme==='light'?'light':'dark',data};
}
function parseBackup(raw) {
    if(!raw || typeof raw!=='object' || Array.isArray(raw)) throw Error('Formato inválido');
    if(raw.format && (raw.format!=='3d-cost-studio'||raw.version!==1)) throw Error('Versión de respaldo no compatible');
    const data=raw.format?raw.data:raw;
    if(!data || !Array.isArray(data.filaments)||!Array.isArray(data.printers)||!Array.isArray(data.history)||!data.settings||typeof data.settings!=='object'||Array.isArray(data.settings)) throw Error('No es un respaldo de 3D Cost Studio');
    for(const key of ['filaments','printers','history','accessories']){
        if(key==='accessories' && data[key]===undefined) continue;
        if(!Array.isArray(data[key]) || data[key].some(x=>!x||typeof x!=='object'||typeof x.name!=='string'||(key!=='accessories'&&typeof x.id!=='string')||(key==='history'&&(!x.draft||typeof x.draft!=='object')))) throw Error('Datos inválidos: '+key);
        if(key!=='accessories' && new Set(data[key].map(x=>x.id)).size!==data[key].length) throw Error('Identificadores duplicados: '+key);
    }
    return {data:normalizeState(data),theme:raw.theme==='light'||raw.theme==='dark'?raw.theme:null};
}
function mergeBackup(current,incoming) {
    const merge=(a,b,key)=>{const m=new Map(a.map(x=>[key(x),x]));for(const x of b){const k=key(x);if(!m.has(k)||!x.updatedAt||x.updatedAt>=m.get(k).updatedAt)m.set(k,x);}return [...m.values()];};
    return normalizeState({...current,filaments:merge(current.filaments,incoming.filaments,x=>x.id),printers:merge(current.printers,incoming.printers,x=>x.id),accessories:merge(current.accessories,incoming.accessories,x=>x.name.trim().toLowerCase()),history:merge(current.history,incoming.history,x=>x.id)});
}
function downloadBackup(data=state) {
    const payload=JSON.stringify(makeBackup(data,localStorage.getItem('theme')),null,2);
    const url=URL.createObjectURL(new Blob([payload],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='3d_cost_studio_backup_'+Date.now()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}

function initHistoryAndBackup() {
    const individualBtn=document.getElementById('btn-import-project');
    const individualInput=document.getElementById('import-project-input');
    if (individualBtn && individualInput) {
        individualBtn.addEventListener('click',()=>individualInput.click());
        individualInput.addEventListener('change',async e=>{
            const file=e.target.files?.[0];
            try {if(file && await importIndividualProject(file)) alert('Proyecto importado. Su precio original se conserva en el historial. Abrirlo para recalcular es opcional.');}
            catch(err){alert('No se pudo importar el proyecto: '+err.message);}
            finally {e.target.value='';}
        });
    }
    const clearHistoryBtn = document.getElementById('btn-clear-history');
    const exportJsonBtn = document.getElementById('btn-export-json');
    const importJsonBtn = document.getElementById('btn-import-json');
    const importJsonInput = document.getElementById('import-json-input');

    if (clearHistoryBtn) clearHistoryBtn.addEventListener('click', clearHistory);

    if (exportJsonBtn) {
        exportJsonBtn.addEventListener('click', () => {
            downloadBackup();
        });
    }

    if (importJsonBtn && importJsonInput) {
        importJsonBtn.addEventListener('click', () => importJsonInput.click());
        importJsonInput.addEventListener('change', async (e) => {
            const file = e.target.files && e.target.files[0];
            if (!file) return;

            try {
                if (file.size > 25 * 1024 * 1024) throw Error('Respaldo demasiado grande (máximo 25 MB)');
                const text = await file.text();
                const parsed = JSON.parse(text);
                const backup=parseBackup(parsed);
                const mode=prompt('Escribí COMBINAR para incorporar datos conservando los existentes y los ajustes locales, o RESTAURAR para reemplazar todo. Cancelar no modifica nada.','COMBINAR');
                if(mode===null) return;
                const action=mode.trim().toUpperCase();
                if(!['COMBINAR','RESTAURAR'].includes(action)) throw Error('Modo de importación inválido');
                if(!confirm('Se importarán '+backup.data.history.length+' proyectos. Los catálogos coincidentes se actualizarán con el respaldo al combinar. ¿Continuar?')) return;
                const next=action==='COMBINAR'?mergeBackup(state,backup.data):backup.data;
                downloadBackup();
                localStorage.setItem(LOCAL_STORAGE_KEY,JSON.stringify(next));
                state=next;
                if(action==='RESTAURAR'&&backup.theme){localStorage.setItem('theme',backup.theme);document.documentElement.setAttribute('data-theme',backup.theme);}
                currentHistoryId = null;
                document.getElementById('calc-form').reset();
                restoredReferenceImage=null;updateReferencePreview();quoteAccessories=[];
                populateDropdowns();
                renderFilamentsList();
                renderPrintersList();
                renderAccessories();
                populateSettingsForm();
                syncCalculatorMarginControls();
                syncCalculatorHelpToggle(state.ui.calculatorHelpVisible !== false);
                applyCalculatorHelpVisibility(state.ui.calculatorHelpVisible !== false);
                renderHistoryList();
                updateSaveQuoteButton();
                alert('Datos importados correctamente.');
                calculateCosts();
            } catch (err) {
                console.error('Error importando JSON:', err);
                alert('No se pudo importar el respaldo: '+err.message);
            } finally {
                e.target.value = '';
            }
        });
    }
}

// ==========================================================================
// PDF EXPORT (html2pdf.js)
// ==========================================================================

// Direct A4 vector PDF: independent of browser layout and theme.
let pdfLibraryPromise;
function loadPDFLibrary() {
    if (window.jspdf?.jsPDF) return Promise.resolve(window.jspdf.jsPDF);
    if (!pdfLibraryPromise) pdfLibraryPromise = (async () => {
        for (const url of [
            'https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js',
            'https://unpkg.com/jspdf@2.5.2/dist/jspdf.umd.min.js',
            'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'
        ]) {
            await new Promise(resolve => {
                const script = document.createElement('script');
                const finish = () => { clearTimeout(timer); script.onload = script.onerror = null; resolve(); };
                const timer = setTimeout(() => { script.remove(); finish(); }, 8000);
                script.onload = finish; script.onerror = () => { script.remove(); finish(); };
                script.src = url; document.head.appendChild(script);
            });
            if (window.jspdf?.jsPDF) return window.jspdf.jsPDF;
        }
        throw new Error('No se pudo cargar la biblioteca PDF desde ninguno de los servidores. Verificá la conexión o los bloqueadores y volvé a intentar.');
    })().catch(err => { pdfLibraryPromise = null; throw err; });
    return pdfLibraryPromise;
}

async function exportToPDF() {
    if (!lastCalculatedData) { alert('Primero calcula una cotización.'); return; }
    const d = lastCalculatedData;
    const button = document.getElementById('btn-export-pdf');
    button.disabled = true;
    try {
        const PDF = await loadPDFLibrary();
        const doc = new PDF({unit:'mm',format:'a4',orientation:'portrait'});
        const ink = '#17243a', muted = '#52627a', accent = '#4338ca';
        const font = (size, bold=false, color=ink) => { doc.setFont('helvetica',bold?'bold':'normal'); doc.setFontSize(size); doc.setTextColor(color); };
        const money = v => 'ARS ' + Number(v).toLocaleString('es-AR',{minimumFractionDigits:2,maximumFractionDigits:2});
        const clean = v => String(v ?? '').replace(/[\r\n\t]+/g,' ').trim();
        const fit = (value,x,y,width,maxLines,size=12,bold=false) => {
            let lines;
            for(let n=size;n>=8;n--) { font(n,bold); lines=doc.splitTextToSize(clean(value),width); if(lines.length<=maxLines){doc.text(lines,x,y);return;} }
            throw new Error('El texto del proyecto o accesorios es demasiado extenso para una hoja. Acortalo antes de exportar.');
        };
        doc.setFillColor(accent); doc.rect(0,0,210,5,'F');
        font(11,true,accent); doc.text('3D COST STUDIO',16,19);
        font(10,false,muted); doc.text(new Date().toLocaleDateString('es-AR'),194,19,{align:'right'});
        font(25,true); doc.text('Cotización de impresión 3D',16,33);
        doc.setDrawColor('#d7deea'); doc.line(16,39,194,39);
        font(10,true,muted); doc.text('PROYECTO',16,48);
        fit(d.productName || 'Proyecto de impresión 3D',16,57,178,3,19,true);
        const file = await getReferenceImage();
        let y=81;
        if(file) {
            const url=file;
            try {
                const img=new Image(); img.src=url; await img.decode();
                const scale=Math.min(1,1600/Math.max(img.naturalWidth,img.naturalHeight));
                const canvas=document.createElement('canvas'); canvas.width=Math.max(1,Math.round(img.naturalWidth*scale)); canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
                const ctx=canvas.getContext('2d'); ctx.fillStyle='#ffffff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
                const ratio=Math.min(178/canvas.width,65/canvas.height), w=canvas.width*ratio,h=canvas.height*ratio;
                doc.addImage(canvas.toDataURL('image/jpeg',0.9),'JPEG',16+(178-w)/2,y,w,h);
                font(9,false,muted);doc.text('Imagen de referencia',105,y+69,{align:'center'}); y+=77;
            } finally { /* data URL requires no revocation */ }
        }
        font(11,true,accent);doc.text('DETALLES DEL PEDIDO',16,y);
        doc.setDrawColor('#d7deea');doc.line(16,y+4,194,y+4);
        font(10,false,muted);doc.text('Material',16,y+12);doc.text('Cantidad',143,y+12);
        const height=normalizeHeight(document.getElementById('calc-height').value);
        fit(d.filament.name,16,y+19,height?76:118,2,13,true);
        if(height){font(10,false,muted);doc.text('Altura',98,y+12);fit(height.toLocaleString('es-AR')+' mm',98,y+19,42,2,12,true);}
        fit(String(d.qtyVal)+' unidades',143,y+19,51,2,13,true);
        y+=34;
        const accessories=(d.accessories||[]).filter(a=>Number(a.count)>0);
        if(accessories.length){
            font(10,true,muted);doc.text('ACCESORIOS INCLUIDOS POR PIEZA',16,y);
            fit(accessories.map(a=>clean(a.name)+' × '+a.count).join('  |  '),16,y+7,178,file?3:7,11);
            y+=file?22:38;
        }
        const boxY=Math.max(y+5,218);
        if(boxY>237) throw new Error('La ficha excede el espacio de una hoja.');
        doc.setFillColor('#eef2ff');doc.roundedRect(16,boxY,178,36,3,3,'F');
        font(10,true,muted);doc.text('PRECIO UNITARIO',23,boxY+10);doc.text('PRECIO TOTAL',187,boxY+10,{align:'right'});
        const price=(value,x,width,size,align)=>{for(let n=size;n>=9;n--){font(n,true,accent);if(doc.getTextWidth(money(value))<=width){doc.text(money(value),x,boxY+24,{align});return;}}throw new Error('Importe demasiado largo para la ficha.');};
        price(d.unitPrice,23,78,16,'left'); price(d.totalPrice,187,82,21,'right');
        doc.setDrawColor('#d7deea');doc.line(16,282,194,282);
        font(9,false,muted);doc.text('Cotización comercial · Importes en pesos argentinos',16,288);
        doc.text('1 / 1',194,288,{align:'right'});
        const name=clean(d.productName||'proyecto').replace(/[^a-zA-Z0-9_-]+/g,'_').slice(0,70);
        doc.save('cotizacion_'+name+'.pdf');
    } catch(err) { console.error(err); alert(err.message || 'No se pudo generar el PDF.'); }
    finally { button.disabled=false; }
}

let restoredReferenceImage = null;
function validReferenceImage(value) { return typeof value === 'string' && value.length <= 350000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(value); }
let previewRevision=0;
async function updateReferencePreview() {
    const revision=++previewRevision;
    const el=document.getElementById('quote-image-preview');
    const card=document.getElementById('project-preview-card');
    const image=document.getElementById('project-preview-image');
    if(!el || !card || !image) return;
    card.hidden=true; el.hidden=true;
    image.removeAttribute('src'); el.removeAttribute('src');
    const dialog=document.getElementById('project-preview-dialog');
    if(dialog.open) dialog.close();
    try {
        const data=await getReferenceImage();
        if(revision!==previewRevision || !data) return;
        el.src=data;el.hidden=false;
        image.src=data;card.hidden=false;
        updatePreviewName();
    } catch(err) { if(revision===previewRevision) console.error('Imagen de referencia:',err); }
}
function updatePreviewName() {
    const el=document.getElementById('project-preview-name');
    if(el) el.textContent=document.getElementById('calc-product-name').value.trim() || 'Imagen de referencia';
}
async function getReferenceImage() {
    const file=document.getElementById('quote-reference-image')?.files?.[0];
    if(!file) return restoredReferenceImage;
    const url=URL.createObjectURL(file);
    try {
        const img=new Image();img.src=url;await img.decode();
        const canvas=document.createElement('canvas');
        let scale=Math.min(1,1000/Math.max(img.naturalWidth,img.naturalHeight));
        for(let i=0;i<8;i++){
            canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
            const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
            const data=canvas.toDataURL('image/jpeg',0.72);
            if(validReferenceImage(data)) return data;
            scale*=0.7;
        }
        throw Error('Imagen demasiado grande');
    } finally { URL.revokeObjectURL(url); }
}
let quoteAccessories = [];
function initAccessories(){
 const $=id=>document.getElementById(id);
 $('accessory-add').onclick=()=>{const selected=$('accessory-select').value; const a=selected===''?null:(state.accessories||[])[Number(selected)];if(a){quoteAccessories.push({...a,catalogName:a.name,count:1});renderAccessories();calculateCosts();}};
 $('accessory-manual').onclick=()=>{quoteAccessories.push({name:'',price:0,count:1});renderAccessories();calculateCosts();};
 let editing = null;
 const modal=$('modal-accessory'), form=$('modal-accessory-form');
 const close=()=>modal.classList.remove('active');
 window.openAccessoryModal=(index=null)=>{
 editing=index;form.reset();
 const a=index===null?null:state.accessories[index];
 $('modal-accessory-title').textContent=a?'Editar Accesorio':'Añadir Accesorio';
 $('modal-accessory-name').value=a?a.name:'';
 $('modal-accessory-price').value=a?a.price:'';
 modal.classList.add('active');$('modal-accessory-name').focus();
 };
 $('btn-add-accessory-modal').onclick=()=>window.openAccessoryModal();
 $('btn-close-accessory-modal').onclick=close;
 $('btn-cancel-accessory').onclick=close;
 window.addEventListener('click',e=>{if(e.target===modal)close();});
 form.onsubmit=e=>{e.preventDefault();const name=$('modal-accessory-name').value.trim(),price=Number($('modal-accessory-price').value);if(!name||!Number.isFinite(price)||price<0)return;const catalog=state.accessories ||= [];if(editing===null)catalog.push({name,price});else catalog[editing]={name,price};saveState();close();renderAccessories();calculateCosts();};
 renderAccessories();
}
function renderAccessories(){
 const $=id=>document.getElementById(id);
 if(!$('accessory-rows'))return;
 const catalog=state.accessories||[];
 $('accessory-select').replaceChildren(new Option('Seleccionar accesorio',''),...catalog.map((a,i)=>new Option(a.name+' — '+formatCurrency(a.price),String(i))));
 function rows(host,items,isCatalog){
 host.replaceChildren();
 items.forEach((a,i)=>{
 const row=document.createElement('div');row.className='form-group';row.style.marginBottom='8px';
 const name=document.createElement('input');name.type='text';name.value=a.name;name.placeholder='Descripción';name.setAttribute('aria-label','Descripción');
 const price=document.createElement('input');price.type='number';price.min='0';price.step='any';price.value=a.price;price.setAttribute('aria-label','Precio unitario');price.placeholder='Precio';
 const grid=document.createElement('div');grid.className='grid-2-col';
 const wrap=(caption,input,help)=>{const label=document.createElement('label');label.className='form-group';label.dataset.help=help;label.textContent=caption;label.append(input);return label;};
 grid.append(wrap('Descripción',name,'Nombre del accesorio incluido en la cotización.'),wrap('Costo unitario ($)',price,'Costo de una unidad del accesorio; puede incluir colocación o montaje.'));
 const change=()=>{if(isCatalog){saveState();const opt=$('accessory-select').options[i+1];if(opt)opt.textContent=a.name+' — '+formatCurrency(a.price);}else calculateCosts();};
 name.oninput=()=>{a.name=name.value;change();};price.oninput=()=>{a.price=Math.max(0,Number(price.value)||0);if(!isCatalog)delete a.catalogName;change();};
 row.append(grid);
 if(!isCatalog){const count=document.createElement('input');count.type='number';count.min='0';count.step='any';count.value=a.count;count.setAttribute('aria-label','Cantidad por pieza');count.oninput=()=>{a.count=Math.max(0,Number(count.value)||0);change();};const label=document.createElement('label');label.textContent='Cantidad por pieza';label.className='form-group';label.dataset.help='Cantidad de este accesorio por unidad del producto terminado.';label.append(count);row.append(label);}
 const del=document.createElement('button');del.type='button';del.className='btn btn-secondary';del.textContent='Eliminar';del.onclick=()=>{items.splice(i,1);if(isCatalog)saveState();renderAccessories();calculateCosts();};row.append(del);host.append(row);
 });
 }
 rows($('accessory-rows'),quoteAccessories,false);
 const host=$('accessory-catalog');host.replaceChildren();
 if(!catalog.length){const empty=document.createElement('p');empty.textContent='No hay accesorios cargados todavía.';host.append(empty);}
 catalog.forEach((a,i)=>{
 const card=document.createElement('div');card.className='card glass profile-card';
 const title=document.createElement('h3');title.textContent=a.name;
 const type=document.createElement('span');type.className='profile-type';type.textContent='Accesorio';
 const details=document.createElement('div');details.className='profile-details';
 const cost=document.createElement('span');cost.textContent='Costo unitario: ';const strong=document.createElement('strong');strong.textContent=formatDepreciation(a.price);cost.append(strong);details.append(cost);
 const actions=document.createElement('div');actions.className='profile-actions';
 const edit=document.createElement('button');edit.type='button';edit.className='icon-btn';edit.title='Editar';edit.setAttribute('aria-label','Editar');edit.innerHTML='<svg viewBox="0 0 24 24" style="width:18px;height:18px"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z" fill="currentColor"/></svg>';edit.onclick=()=>window.openAccessoryModal(i);
 const del=document.createElement('button');del.type='button';del.className='icon-btn';del.title='Eliminar';del.setAttribute('aria-label','Eliminar');del.innerHTML='<svg viewBox="0 0 24 24" style="width:18px;height:18px"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z" fill="currentColor"/></svg>';del.onclick=()=>{if(confirm('¿Eliminar el accesorio "'+a.name+'"?')){catalog.splice(i,1);saveState();renderAccessories();}};
 actions.append(edit,del);card.append(title,type,details,actions);host.append(card);
 });
}

/* Local Bambu 3MF import. Only selected ZIP entries are decompressed. */
function openBambuZip(buffer) {
    const v=new DataView(buffer), bytes=new Uint8Array(buffer), decoder=new TextDecoder();
    const u16=i=>v.getUint16(i,true), u32=i=>v.getUint32(i,true);
    let end=-1;
    for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--) if(u32(i)===0x06054b50 && i+22+u16(i+20)===bytes.length){end=i;break;}
    if(end<0 || u16(end+4)||u16(end+6)) throw Error('ZIP inválido o dividido');
    const count=u16(end+10), size=u32(end+12), start=u32(end+16), entries=new Map();
    if(count>10000 || start+size>end || count===65535) throw Error('ZIP no compatible');
    let p=start;
    for(let i=0;i<count;i++){
        if(p+46>start+size || u32(p)!==0x02014b50) throw Error('Directorio ZIP inválido');
        const n=u16(p+28), x=u16(p+30), c=u16(p+32), next=p+46+n+x+c;
        if(next>start+size) throw Error('Directorio ZIP truncado');
        const name=decoder.decode(bytes.subarray(p+46,p+46+n));
        if(entries.has(name)) throw Error('Entrada ZIP duplicada');
        entries.set(name,{flags:u16(p+8),method:u16(p+10),packed:u32(p+20),size:u32(p+24),offset:u32(p+42)});
        p=next;
    }
    return {names:[...entries.keys()],async read(name,limit){
        const e=entries.get(name);
        if(!e || e.size>limit || e.packed>limit || e.flags&1 || ![0,8].includes(e.method)) throw Error('Entrada ZIP no compatible o demasiado grande');
        const p=e.offset;
        if(p+30>start || u32(p)!==0x04034b50) throw Error('Entrada ZIP inválida');
        const a=p+30+u16(p+26)+u16(p+28);
        if(a+e.packed>start) throw Error('Entrada ZIP truncada');
        const raw=bytes.subarray(a,a+e.packed);
        if(e.method===0){if(raw.length!==e.size)throw Error('Tamaño ZIP incorrecto');return raw;}
        const reader=new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
        const out=new Uint8Array(e.size);let pos=0;
        try{while(true){const {done,value}=await reader.read();if(done)break;if(pos+value.length>out.length)throw Error('Límite de descompresión excedido');out.set(value,pos);pos+=value.length;}}
        finally{await reader.cancel();}
        if(pos!==out.length)throw Error('Tamaño ZIP incorrecto');return out;
    }};
}
function parseBambuSlice(xml,names) {
    if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('XML no permitido');
    const doc=new DOMParser().parseFromString(xml,'application/xml');
    if(doc.querySelector('parsererror') || doc.documentElement.nodeName!=='config')throw Error('Metadatos XML inválidos');
    const plates=[];
    for(const plate of doc.querySelectorAll('config > plate')){
        const m=Object.fromEntries([...plate.querySelectorAll(':scope > metadata')].map(e=>[e.getAttribute('key'),e.getAttribute('value')]));
        const index=Number(m.index), seconds=Number(m.prediction), weight=Number(m.weight);
        if(!Number.isSafeInteger(index)||index<1||!names.includes('Metadata/plate_'+index+'.gcode'))continue;
        const objects=[...plate.querySelectorAll(':scope > object')].filter(e=>e.getAttribute('skipped')==='false').map(e=>e.getAttribute('name')||'');
        if(!Number.isFinite(seconds)||seconds<=0||!Number.isFinite(weight)||weight<=0||!objects.length)throw Error('Estadísticas de impresión incompletas');
        const filaments=[...plate.querySelectorAll(':scope > filament')].map(e=>e.getAttribute('type')||'');
        plates.push({index,seconds,weight,objects,filaments,model:m.printer_model_id||''});
    }
    if(!plates.length)throw Error('No se encontró una cama laminada');
    return plates;
}
function initBambuImport(){
    const $=id=>document.getElementById(id), input=$('bambu-file'), status=$('bambu-status'), dialog=$('bambu-dialog'), plateSelect=$('bambu-plate'), imageSelect=$('bambu-image');
    let zip,plates,name;
    function showPlate(){
        const p=plates[Number(plateSelect.value)];
        $('bambu-summary').textContent=( {N2S:'Bambu Lab A1',N9:'Bambu Lab A2L'}[p.model]||p.model||'Impresora desconocida')+' · '+p.weight+' g · '+Math.floor(p.seconds/3600)+' h '+Math.floor(p.seconds%3600/60)+' min '+p.seconds%60+' s · '+p.objects.length+' objetos · '+[...new Set(p.filaments)].join(', ');
        if(p.heightMm) $('bambu-summary').textContent+=' · Altura máxima: '+p.heightMm.toLocaleString('es-AR')+' mm';
        $('bambu-units').value=p.objects.length;
        $('bambu-warning').textContent=p.objects.length>1?'Confirmá las unidades comerciales por cama: los objetos pueden ser distintos o partes de un conjunto.':'';
        imageSelect.replaceChildren(new Option('Sin imagen',''));
        const images=zip.names.filter(n=>n==='Metadata/plate_'+p.index+'.png'||n==='Metadata/top_'+p.index+'.png'||(/^Auxiliaries\/Model Pictures\//i.test(n)&&/\.(png|jpe?g|webp)$/i.test(n))).slice(0,30);
        for(const n of images)imageSelect.add(new Option(n.split('/').pop(),n));
        if(images.length)imageSelect.value=images[0];
    }
    plateSelect.onchange=showPlate;
    $('bambu-cancel').onclick=()=>dialog.close();
    dialog.addEventListener('close',()=>{zip=null;plates=null;input.value='';});
    async function importFile(file){
        if(!file || input.disabled || dialog.open)return;
        input.disabled=true;status.textContent='Leyendo archivo local…';
        try{
            if(!/\.3mf$/i.test(file.name)||file.size>150*1024*1024)throw Error('Seleccioná un 3MF de hasta 150 MB');
            zip=openBambuZip(await file.arrayBuffer());
            plates=parseBambuSlice(new TextDecoder().decode(await zip.read('Metadata/slice_info.config',2*1024*1024)),zip.names);
            for(const p of plates){try{p.heightMm=extractBambuHeight(new TextDecoder().decode(await zip.read('Metadata/plate_'+p.index+'.gcode',64*1024*1024)));}catch{p.heightMm=null;}}
            name=file.name.replace(/(?:\.gcode)?\.3mf$/i,'');
            plateSelect.replaceChildren(...plates.map((p,i)=>new Option('Cama '+p.index,i)));
            showPlate();dialog.showModal();status.textContent='';
        }catch(e){status.textContent='No se pudo importar: '+e.message;input.value='';zip=null;}
        finally{input.disabled=false;}
    }
    input.onchange=()=>importFile(input.files[0]);
    const overlay=$('bambu-drop-overlay');
    let dragDepth=0;
    const isFiles=e=>Array.from(e.dataTransfer?.types||[]).includes('Files');
    const clearDrag=()=>{dragDepth=0;overlay.hidden=true;};
    document.addEventListener('dragenter',e=>{if(!isFiles(e))return;e.preventDefault();dragDepth++;if(!dialog.open&&!input.disabled)overlay.hidden=false;});
    document.addEventListener('dragover',e=>{if(!isFiles(e))return;e.preventDefault();e.dataTransfer.dropEffect=dialog.open||input.disabled?'none':'copy';});
    document.addEventListener('dragleave',e=>{if(!isFiles(e))return;if(--dragDepth<=0)clearDrag();});
    window.addEventListener('blur',clearDrag);
    document.addEventListener('drop',e=>{
        if(!isFiles(e))return;e.preventDefault();clearDrag();
        if(dialog.open||input.disabled)return;
        const files=Array.from(e.dataTransfer.files);
        if(files.length===1 && /\.3mf$/i.test(files[0].name)){
            document.querySelector('[data-tab="tab-calculator"]').click();importFile(files[0]);
        }else if(files.length===1 && /^image\/(png|jpeg|webp)$/.test(files[0].type) && e.target.closest('#quote-reference-image')){
            const target=$('quote-reference-image');target.files=e.dataTransfer.files;target.dispatchEvent(new Event('change',{bubbles:true}));
        }else{document.querySelector('[data-tab="tab-calculator"]').click();status.textContent='Arrastrá un solo archivo .gcode.3mf laminado.';}
    });
    $('bambu-apply').onclick=async()=>{
        const p=plates?.[Number(plateSelect.value)], units=Number($('bambu-units').value);
        if(!p||!Number.isSafeInteger(units)||units<1||units>100000){$('bambu-warning').textContent='Ingresá una cantidad válida de unidades.';return;}
        const button=$('bambu-apply');button.disabled=true;$('bambu-cancel').disabled=true;
        try{
            let image=null;
            if(imageSelect.value){
                const data=await zip.read(imageSelect.value,8*1024*1024);
                const url=URL.createObjectURL(new Blob([data]));
                try{
                    const img=new Image();img.src=url;await img.decode();
                    const canvas=document.createElement('canvas');let scale=Math.min(1,1000/Math.max(img.naturalWidth,img.naturalHeight));
                    for(let i=0;i<8;i++){canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);const candidate=canvas.toDataURL('image/jpeg',.72);if(validReferenceImage(candidate)){image=candidate;break;}scale*=.7;}
                    if(!image)throw Error('No se pudo comprimir la imagen');
                }finally{URL.revokeObjectURL(url);}
            }
            if(!confirm('Se iniciará una cotización nueva con los datos importados. ¿Continuar?'))return;
            $('btn-reset-calc').click();
            $('calc-product-name').value=name;
            $('calc-height').value=p.heightMm??'';
            $('calc-time-mode').value=units===1?'piece':'bed';
            $('calc-pieces-bed').value=units;
            $('calc-weight').value=Math.round(p.weight*100)/100;
            $('calc-waste-bed').value=0;
            const roundedMinutes=Math.ceil(p.seconds/60);
            $('calc-time-hours').value=Math.floor(roundedMinutes/60);
            $('calc-time-minutes').value=roundedMinutes%60;
            const model={N2S:'a1',N9:'a2l'}[p.model];
            const matches=state.printers.filter(r=>model&&r.name.toLowerCase().split(/[^a-z0-9]+/).includes(model));
            $('calc-printer').value=matches.length===1?matches[0].id:'';
            restoredReferenceImage=image;updateReferencePreview();calculateCosts();
            dialog.close();
            status.textContent='Importado: peso total con desperdicio incluido. Seleccioná el filamento y la cantidad solicitada.'+(matches.length===1?'':' Seleccioná también la impresora.');
        }catch(e){$('bambu-warning').textContent='No se pudo aplicar: '+e.message+'. Podés elegir Sin imagen e intentar nuevamente.';}
        finally{button.disabled=false;$('bambu-cancel').disabled=false;}
    };
    dialog.addEventListener('cancel',e=>{if($('bambu-apply').disabled)e.preventDefault();});
}

function initContextHelp(){
 const root=document.documentElement;
 const bubble=document.createElement('div');bubble.className='context-help-bubble';bubble.hidden=true;bubble.setAttribute('role','status');document.body.append(bubble);
 let active=null;
 const hide=()=>{active=null;bubble.hidden=true;};
 const show=target=>{
  const el=target?.closest?.('[data-help]');
  if(!el||root.classList.contains('calculator-help-hidden')){hide();return;}
  active=el;bubble.textContent=el.dataset.help;bubble.hidden=false;
  const rect=el.getBoundingClientRect(),w=bubble.offsetWidth,h=bubble.offsetHeight;
  bubble.style.left=Math.max(8,Math.min(rect.left,innerWidth-w-8))+'px';
  bubble.style.top=Math.max(8,rect.bottom+h+8<innerHeight?rect.bottom+6:rect.top-h-6)+'px';
 };
 document.addEventListener('pointerover',e=>{if(e.pointerType==='mouse'&&e.target.closest?.('[data-help]'))show(e.target);});
 document.addEventListener('pointerout',e=>{if(active&&!active.contains(e.relatedTarget))hide();});
 document.addEventListener('focusin',e=>show(e.target));
 document.addEventListener('focusout',hide);
 document.addEventListener('click',e=>{if(e.target.closest?.('[data-help]'))show(e.target);else hide();});
 document.addEventListener('scroll',hide,true);window.addEventListener('resize',hide);
 document.getElementById('calc-help-toggle').addEventListener('change',hide);
}

function normalizeHeight(value){const n=Number(value);return Number.isFinite(n)&&n>0&&n<=100000?Math.round(n*100)/100||null:null;}
function extractBambuHeight(gcode){const m=gcode.match(/^\s*;\s*max_z\s*[:=]\s*(\d+(?:\.\d+)?)\s*(?:mm)?\s*$/mi);return normalizeHeight(m?.[1]);}
function normalizeLastQuote(value){const d=value||{};return {filamentId:typeof d.filamentId==='string'?d.filamentId:'',printerId:typeof d.printerId==='string'?d.printerId:'',prepTimeVal:Math.max(0,toNumber(d.prepTimeVal)),postFixedVal:Math.max(0,toNumber(d.postFixedVal))};}
function applyLastQuote(){if(state.settings.rememberQuote===false)return;const d=normalizeLastQuote(state.settings.lastQuote);const $=id=>document.getElementById(id);if(state.filaments.some(f=>f.id===d.filamentId))$('calc-filament').value=d.filamentId;if(state.printers.some(p=>p.id===d.printerId))$('calc-printer').value=d.printerId;$('calc-prep-time').value=d.prepTimeVal;$('calc-post-fixed').value=d.postFixedVal;}
