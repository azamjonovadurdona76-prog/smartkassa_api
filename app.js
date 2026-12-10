const SHEETS_API_URL = "https://script.google.com/macros/s/AKfycbxels81btTEHWDV9Bip7J8WsHj0_9KiEawaGzfm1nJByBWxqrzAA_4d_cHkDW5nevfd/exec";
const CBU_API_URL = "https://cbu.uz/uz/arkhiv-kursov-valyut/json/";

let usdRate = 12850;
let eurRate = 13900;
let allTransactions = [];

const usdRateEl = document.getElementById("usdRate");
const eurRateEl = document.getElementById("eurRate");
const rateDateEl = document.getElementById("rateDate");
const errorBanner = document.getElementById("errorBanner");
const errorText = document.getElementById("errorText");
const retryBtn = document.getElementById("retryBtn");

const balansUzsEl = document.getElementById("balansUzs");
const balansUsdEl = document.getElementById("balansUsd");
const jamiKirimEl = document.getElementById("jamiKirim");
const kirimUsdEl = document.getElementById("kirimUsd");
const jamiChiqimEl = document.getElementById("jamiChiqim");
const chiqimUsdEl = document.getElementById("chiqimUsd");

const convAmount = document.getElementById("convAmount");
const convDirection = document.getElementById("convDirection");
const convResult = document.getElementById("convResult");

const txForm = document.getElementById("txForm");
const submitBtn = document.getElementById("submitBtn");
const sanaInput = document.getElementById("sana");

const searchInput = document.getElementById("searchInput");
const filterMonth = document.getElementById("filterMonth");
const filterCategory = document.getElementById("filterCategory");
const sortSelect = document.getElementById("sortSelect");
const refreshBtn = document.getElementById("refreshBtn");

const loadingBox = document.getElementById("loadingBox");
const emptyState = document.getElementById("emptyState");
const tableWrap = document.getElementById("tableWrap");
const txTableBody = document.getElementById("txTableBody");
const txCountEl = document.getElementById("txCount");
const categoryBarsEl = document.getElementById("categoryBars");

function formatUzs(num) {
  return `${Math.round(num).toLocaleString("uz-UZ")} so‘m`;
}

function formatUsd(num) {
  return `≈ $${num.toFixed(2)} USD`;
}

function showError(msg) {
  errorText.textContent = msg;
  errorBanner.hidden = false;
}

function hideError() {
  errorBanner.hidden = true;
}

// 1. CBU.uz ochiq REST API dan USD va EUR kurslarini GET orqali olish
async function fetchCbuRates() {
  try {
    const response = await fetch(CBU_API_URL, {
      method: "GET",
      headers: { Accept: "application/json" }
    });

    if (!response.ok) {
      throw new Error(`CBU.uz HTTP xatosi: ${response.status}`);
    }

    const currencies = await response.json();
    const usdObj = currencies.find((c) => c.Ccy === "USD");
    const eurObj = currencies.find((c) => c.Ccy === "EUR");

    if (usdObj) usdRate = parseFloat(usdObj.Rate);
    if (eurObj) eurRate = parseFloat(eurObj.Rate);

    usdRateEl.textContent = `${usdRate.toLocaleString("uz-UZ")} so‘m`;
    eurRateEl.textContent = `${eurRate.toLocaleString("uz-UZ")} so‘m`;
    rateDateEl.textContent = `CBU.uz • Sana: ${usdObj ? usdObj.Date : "Bugun"}`;

    updateConverter();
    renderStats();
  } catch (err) {
    console.warn("CBU API xatosi, zaxira kurs ishlatilmoqda:", err);
    usdRateEl.textContent = `${usdRate.toLocaleString("uz-UZ")} so‘m (zaxira)`;
    eurRateEl.textContent = `${eurRate.toLocaleString("uz-UZ")} so‘m (zaxira)`;
  }
}

// Valyuta konvertori hisob-kitobi
function updateConverter() {
  const amount = parseFloat(convAmount.value) || 0;
  const dir = convDirection.value;

  if (dir === "USD_TO_UZS") {
    convResult.textContent = formatUzs(amount * usdRate);
  } else if (dir === "UZS_TO_USD") {
    convResult.textContent = `$${(amount / usdRate).toFixed(2)} USD`;
  } else if (dir === "EUR_TO_UZS") {
    convResult.textContent = formatUzs(amount * eurRate);
  }
}

// 2. Google Sheets bazasidan barcha tranzaksiyalarni GET orqali o'qish
async function loadTransactions() {
  hideError();
  loadingBox.hidden = false;
  tableWrap.hidden = true;
  emptyState.hidden = true;

  try {
    const response = await fetch(SHEETS_API_URL, {
      method: "GET",
      headers: { Accept: "application/json" }
    });

    if (!response.ok) {
      throw new Error(`Server HTTP xatosi: ${response.status} (${response.statusText})`);
    }

    const result = await response.json();
    if (result.status !== "success") {
      throw new Error(result.message || "Google Sheets javobida xatolik");
    }

    allTransactions = Array.isArray(result.data) ? result.data : [];
    renderAll();
  } catch (err) {
    console.error("GET xatoligi:", err);
    showError(`Ma'lumotlarni yuklab bo'lmadi: ${err.message}`);
  } finally {
    loadingBox.hidden = true;
  }
}

// 3. Yangi tranzaksiyani Google Sheets bazasiga POST orqali yuborish
txForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  hideError();

  const tur = document.getElementById("tur").value;
  const kategoriya = document.getElementById("kategoriya").value;
  const summa = parseFloat(document.getElementById("summa").value);
  const valyuta = document.getElementById("valyuta").value;
  const sana = document.getElementById("sana").value;
  const izoh = document.getElementById("izoh").value.trim();

  if (!summa || summa <= 0 || !izoh || !sana) {
    showError("Barcha majburiy maydonlarni to‘g‘ri to‘ldiring.");
    return;
  }

  const summaUzs = valyuta === "USD" ? Math.round(summa * usdRate) : Math.round(summa);

  const payload = {
    id: "TX-" + Date.now(),
    tur,
    kategoriya,
    summa,
    valyuta,
    summaUzs,
    kursUsd: usdRate,
    izoh,
    sana,
    yaratilganVaqt: new Date().toISOString()
  };

  submitBtn.disabled = true;
  submitBtn.textContent = "Bulutga saqlanmoqda...";

  try {
    const response = await fetch(SHEETS_API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      throw new Error(`POST xatosi: ${response.status}`);
    }

    const resData = await response.json();
    if (resData.status !== "success") {
      throw new Error(resData.message || "Saqlashda xatolik yuz berdi");
    }

    txForm.reset();
    sanaInput.value = new Date().toISOString().split("T")[0];
    await loadTransactions();
  } catch (err) {
    console.error("POST xatoligi:", err);
    showError(`Tranzaksiyani saqlab bo'lmadi: ${err.message}`);
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = "Google Sheets’ga saqlash";
  }
});

// 4. Tranzaksiyani ID bo'yicha Google Sheets bazasidan DELETE qilish
async function deleteTransaction(id) {
  if (!confirm("Ushbu tranzaksiyani bazadan o‘chirmoqchimisiz?")) return;
  hideError();

  try {
    const response = await fetch(SHEETS_API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "DELETE", _method: "DELETE", id })
    });

    if (!response.ok) {
      throw new Error(`DELETE HTTP xatosi: ${response.status}`);
    }

    const resData = await response.json();
    if (resData.status !== "success") {
      throw new Error(resData.message || "O‘chirish amalga oshmadi");
    }

    await loadTransactions();
  } catch (err) {
    console.error("DELETE xatoligi:", err);
    showError(`O'chirishda xatolik: ${err.message}`);
  }
}

// Statistik kartochkalarni yangilash
function renderStats() {
  let kirim = 0;
  let chiqim = 0;

  allTransactions.forEach((tx) => {
    const uzs = Number(tx.summaUzs) || 0;
    if (tx.tur === "Kirim") kirim += uzs;
    else chiqim += uzs;
  });

  const balans = kirim - chiqim;

  balansUzsEl.textContent = formatUzs(balans);
  balansUsdEl.textContent = formatUsd(balans / usdRate);

  jamiKirimEl.textContent = formatUzs(kirim);
  kirimUsdEl.textContent = formatUsd(kirim / usdRate);

  jamiChiqimEl.textContent = formatUzs(chiqim);
  chiqimUsdEl.textContent = formatUsd(chiqim / usdRate);
}

// Kategoriyalar bo'yicha xarajat progress-barlarini chizish
function renderCategoryBars() {
  const expenses = allTransactions.filter((tx) => tx.tur === "Chiqim");
  const totalExpense = expenses.reduce((acc, tx) => acc + (Number(tx.summaUzs) || 0), 0);

  if (totalExpense === 0) {
    categoryBarsEl.innerHTML = `<small class="stat-sub">Hali chiqimlar kiritilmagan.</small>`;
    return;
  }

  const byCat = {};
  expenses.forEach((tx) => {
    byCat[tx.kategoriya] = (byCat[tx.kategoriya] || 0) + (Number(tx.summaUzs) || 0);
  });

  const sortedCats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);

  categoryBarsEl.innerHTML = sortedCats
    .map(([cat, amount]) => {
      const pct = ((amount / totalExpense) * 100).toFixed(1);
      return `
        <div>
          <div class="bar-item-top">
            <span><strong>${cat}</strong> (${pct}%)</span>
            <span>${formatUzs(amount)}</span>
          </div>
          <div class="bar-track">
            <div class="bar-fill" style="width: ${pct}%"></div>
          </div>
        </div>
      `;
    })
    .join("");
}

// Qidiruv, filtrlash va saralash bilan jadvalni qurish
function renderTable() {
  const q = searchInput.value.trim().toLowerCase();
  const monthVal = filterMonth.value; // YYYY-MM
  const catVal = filterCategory.value;
  const sortVal = sortSelect.value;

  let filtered = allTransactions.filter((tx) => {
    const matchText =
      !q ||
      tx.izoh.toLowerCase().includes(q) ||
      tx.kategoriya.toLowerCase().includes(q);
    const matchMonth = !monthVal || String(tx.sana).startsWith(monthVal);
    const matchCat = catVal === "ALL" || tx.kategoriya === catVal;
    return matchText && matchMonth && matchCat;
  });

  filtered.sort((a, b) => {
    if (sortVal === "DATE_DESC") return String(b.sana).localeCompare(String(a.sana));
    if (sortVal === "DATE_ASC") return String(a.sana).localeCompare(String(b.sana));
    if (sortVal === "AMOUNT_DESC") return Number(b.summaUzs) - Number(a.summaUzs);
    if (sortVal === "AMOUNT_ASC") return Number(a.summaUzs) - Number(b.summaUzs);
    return 0;
  });

  txCountEl.textContent = String(filtered.length);

  if (filtered.length === 0) {
    tableWrap.hidden = true;
    emptyState.hidden = false;
    txTableBody.innerHTML = "";
    return;
  }

  emptyState.hidden = true;
  tableWrap.hidden = false;

  txTableBody.innerHTML = filtered
    .map((tx) => {
      const isKirim = tx.tur === "Kirim";
      const origBadge =
        tx.valyuta === "USD" ? ` ($${Number(tx.summa).toFixed(2)})` : "";
      return `
        <tr>
          <td>${tx.sana}</td>
          <td><span class="${isKirim ? "pill-kirim" : "pill-chiqim"}">${tx.tur}</span></td>
          <td>${tx.kategoriya}</td>
          <td><strong>${isKirim ? "+" : "-"}${formatUzs(tx.summaUzs)}</strong>${origBadge}</td>
          <td>${tx.izoh}</td>
          <td><button type="button" class="btn-del" onclick="deleteTransaction('${tx.id}')">O‘chirish</button></td>
        </tr>
      `;
    })
    .join("");
}

function renderAll() {
  renderStats();
  renderCategoryBars();
  renderTable();
}

// Hodisalar
convAmount.addEventListener("input", updateConverter);
convDirection.addEventListener("change", updateConverter);
searchInput.addEventListener("input", renderTable);
filterMonth.addEventListener("change", renderTable);
filterCategory.addEventListener("change", renderTable);
sortSelect.addEventListener("change", renderTable);
refreshBtn.addEventListener("click", loadTransactions);
retryBtn.addEventListener("click", () => {
  fetchCbuRates();
  loadTransactions();
});

// Boshlang'ich ishga tushirish
sanaInput.value = new Date().toISOString().split("T")[0];
(async function init() {
  await fetchCbuRates();
  await loadTransactions();
})();