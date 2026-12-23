/* ============================================================
 * MANAJEMEN UNIT & PERSONIL - KHUSUS ROOT
 * ============================================================ */
let muUnits = [];
let muPersonnel = [];

document.addEventListener("DOMContentLoaded", function() {
  initPage("manajemen-user", async function() {
    if (!isRootUser_()) {
      alert("Akses ditolak. Menu ini hanya untuk ROOT.");
      window.location.replace("beranda.html");
      return;
    }
    muBindEvents();
    await muLoad();
  });
});

function muBindEvents() {
  document.getElementById("muFormUnit").addEventListener("submit", muSaveUnit);
  document.getElementById("muFormPersonil").addEventListener("submit", muSavePersonil);
  document.getElementById("muUnitLevel").addEventListener("change", muUpdateUnitForm);
  document.getElementById("muPersonLevel").addEventListener("change", muUpdatePersonForm);
  document.getElementById("muUnitUIT").addEventListener("change", function() {
    document.getElementById("muUnitUPT").value = "";
    document.getElementById("muUnitULTG").value = "";
    muUpdateUnitForm();
  });
  document.getElementById("muUnitUPT").addEventListener("change", function() {
    document.getElementById("muUnitULTG").value = "";
    muUpdateUnitForm();
  });
  document.getElementById("muPersonUIT").addEventListener("change", function() {
    document.getElementById("muPersonUPT").value = "";
    document.getElementById("muPersonULTG").value = "";
    document.getElementById("muPersonGI").innerHTML = "";
    muUpdatePersonForm();
  });
  document.getElementById("muPersonUPT").addEventListener("change", function() {
    document.getElementById("muPersonULTG").value = "";
    document.getElementById("muPersonGI").innerHTML = "";
    muUpdatePersonForm();
  });
  document.getElementById("muPersonULTG").addEventListener("change", function() {
    document.getElementById("muPersonGI").innerHTML = "";
    muUpdatePersonForm();
  });
  document.getElementById("muCariUnit").addEventListener("input", muRenderUnits);
  document.getElementById("muCariPersonil").addEventListener("input", muRenderPersonnel);
  muUpdateUnitForm();
  muUpdatePersonForm();
}

async function muApi(action, payload = {}) {
  const result = await callApi(Object.assign({ action }, payload));
  if (!result || result.status !== "success") {
    throw new Error(result?.message || result?.pesan || "Permintaan gagal.");
  }
  return result;
}

async function muLoad(force) {
  const refreshButton = document.querySelector('button[onclick="muLoad(true)"]');
  if (refreshButton) {
    refreshButton.disabled = true;
    refreshButton.textContent = "Memuat...";
  }
  try {
    const data = await muApi("get_manajemen_user");
    muUnits = Array.isArray(data.units) ? data.units : [];
    muPersonnel = Array.isArray(data.personnel) ? data.personnel : [];
    muUpdateCounters();
    muRenderUnits();
    muRenderPersonnel();
    muUpdateUnitForm();
    muUpdatePersonForm();
    muShowAlert("Data unit dan personil berhasil dimuat.", "success");
  } catch (err) {
    muShowAlert(err.message, "danger");
  } finally {
    if (refreshButton) {
      refreshButton.disabled = false;
      refreshButton.textContent = "↻ Refresh Data";
    }
  }
}

function muShowAlert(message, type = "success") {
  const el = document.getElementById("muAlert");
  el.className = "alert alert-" + type;
  el.textContent = message;
  el.classList.remove("d-none");
  window.scrollTo({ top: 0, behavior: "smooth" });
  clearTimeout(window.muAlertTimer);
  window.muAlertTimer = setTimeout(() => el.classList.add("d-none"), 5000);
}

function muOptions(select, values, placeholder, keepValue = false) {
  const previous = keepValue ? select.value : "";
  select.innerHTML = "";
  const first = document.createElement("option");
  first.value = "";
  first.textContent = placeholder || "Pilih...";
  select.appendChild(first);
  values.forEach(value => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = value;
    select.appendChild(option);
  });
  if (previous && values.includes(previous)) select.value = previous;
}

function muUnique(level, filter = {}) {
  const list = muUnits.filter(u => u.level === level && u.status.toUpperCase() !== "NONAKTIF" &&
    (!filter.uit || u.uit === filter.uit) &&
    (!filter.upt || u.upt === filter.upt) &&
    (!filter.ultg || u.ultg === filter.ultg));
  return [...new Set(list.map(u => u.nama))].sort((a,b) => a.localeCompare(b, "id"));
}

function muUpdateUnitForm() {
  const level = document.getElementById("muUnitLevel").value;
  const nameLabel = document.getElementById("muUnitNameLabel");
  nameLabel.textContent = "Nama " + (level === "GI" ? "Gardu Induk" : level);
  document.getElementById("muUnitName").placeholder =
    level === "UIT" ? "Contoh: UIT JBM" :
    level === "UPT" ? "Contoh: UPT Madiun" :
    level === "ULTG" ? "Contoh: ULTG Babat" : "Contoh: GI 150 kV Babat";

  const needUIT = ["UPT","ULTG","GI"].includes(level);
  const needUPT = ["ULTG","GI"].includes(level);
  const needULTG = level === "GI";
  document.getElementById("muUnitUITWrap").classList.toggle("mu-hidden", !needUIT);
  document.getElementById("muUnitUPTWrap").classList.toggle("mu-hidden", !needUPT);
  document.getElementById("muUnitULTGWrap").classList.toggle("mu-hidden", !needULTG);

  muOptions(document.getElementById("muUnitUIT"), muUnique("UIT"), "Pilih UIT", true);
  const uit = document.getElementById("muUnitUIT").value;
  muOptions(document.getElementById("muUnitUPT"), muUnique("UPT", {uit}), "Pilih UPT", true);
  const upt = document.getElementById("muUnitUPT").value;
  muOptions(document.getElementById("muUnitULTG"), muUnique("ULTG", {uit, upt}), "Pilih ULTG", true);
}

function muUpdatePersonForm() {
  const level = document.getElementById("muPersonLevel").value;
  const showUIT = ["UIT","UPT","ULTG","GI"].includes(level);
  const showUPT = ["UPT","ULTG","GI"].includes(level);
  const showULTG = ["ULTG","GI"].includes(level);
  const showGI = level === "GI";

  document.getElementById("muPersonUITWrap").classList.toggle("mu-hidden", !showUIT);
  document.getElementById("muPersonUPTWrap").classList.toggle("mu-hidden", !showUPT);
  document.getElementById("muPersonULTGWrap").classList.toggle("mu-hidden", !showULTG);
  document.getElementById("muPersonGIWrap").classList.toggle("mu-hidden", !showGI);

  const uitEl = document.getElementById("muPersonUIT");
  const uptEl = document.getElementById("muPersonUPT");
  const ultgEl = document.getElementById("muPersonULTG");
  const giEl = document.getElementById("muPersonGI");

  muOptions(uitEl, muUnique("UIT"), "Pilih UIT", true);
  const uit = uitEl.value;
  muOptions(uptEl, muUnique("UPT", {uit}), "Pilih UPT", true);
  const upt = uptEl.value;
  muOptions(ultgEl, muUnique("ULTG", {uit, upt}), "Pilih ULTG", true);

  const ultg = ultgEl.value;
  const oldSelected = Array.from(giEl.selectedOptions).map(o => o.value);
  const gis = muUnique("GI", {uit, upt, ultg});
  giEl.innerHTML = "";
  gis.forEach(gi => {
    const opt = document.createElement("option");
    opt.value = gi;
    opt.textContent = gi;
    opt.selected = oldSelected.includes(gi);
    giEl.appendChild(opt);
  });
}

async function muSaveUnit(event) {
  event.preventDefault();
  const button = document.getElementById("muBtnSaveUnit");
  button.disabled = true;
  button.textContent = "Menyimpan...";
  const level = document.getElementById("muUnitLevel").value;
  try {
    const result = await muApi("tambah_unit", {
      level,
      nama: document.getElementById("muUnitName").value.trim(),
      uit: document.getElementById("muUnitUIT").value,
      upt: document.getElementById("muUnitUPT").value,
      ultg: document.getElementById("muUnitULTG").value
    });
    document.getElementById("muFormUnit").reset();
    muUpdateUnitForm();
    await muLoad();
    muShowAlert(result.message, "success");
  } catch (err) {
    muShowAlert(err.message, "danger");
  } finally {
    button.disabled = false;
    button.textContent = "＋ Simpan Unit";
  }
}

async function muSavePersonil(event) {
  event.preventDefault();
  const button = document.getElementById("muBtnSavePersonil");
  button.disabled = true;
  button.textContent = "Membuat akun...";
  const level = document.getElementById("muPersonLevel").value;
  const selectedGI = Array.from(document.getElementById("muPersonGI").selectedOptions).map(o => o.value);
  try {
    const result = await muApi("tambah_personil", {
      nip: document.getElementById("muNip").value.trim(),
      nama: document.getElementById("muNama").value.trim(),
      jabatan: document.getElementById("muJabatan").value.trim(),
      password: document.getElementById("muPassword").value,
      levelUnit: level,
      uit: document.getElementById("muPersonUIT").value,
      upt: document.getElementById("muPersonUPT").value,
      ultg: document.getElementById("muPersonULTG").value,
      gi: selectedGI
    });
    document.getElementById("muFormPersonil").reset();
    muUpdatePersonForm();
    await muLoad();
    muShowAlert(result.message + " NIP: " + result.nip, "success");
  } catch (err) {
    muShowAlert(err.message, "danger");
  } finally {
    button.disabled = false;
    button.textContent = "＋ Buat Akun Personil";
  }
}

function muUpdateCounters() {
  document.getElementById("muTotalUnit").textContent = muUnits.length;
  document.getElementById("muTotalPersonil").textContent = muPersonnel.length;
  document.getElementById("muTotalUltg").textContent = muUnits.filter(u => u.level === "ULTG").length;
  document.getElementById("muTotalGi").textContent = muUnits.filter(u => u.level === "GI").length;
}

function muRenderUnits() {
  const q = document.getElementById("muCariUnit").value.trim().toLowerCase();
  const rows = muUnits.filter(u => [u.level,u.nama,u.uit,u.upt,u.ultg].join(" ").toLowerCase().includes(q));
  const body = document.getElementById("muTabelUnit");
  if (!rows.length) {
    body.innerHTML = '<tr><td colspan="6" class="text-center text-muted py-4">Tidak ada unit ditemukan.</td></tr>';
    return;
  }
  body.innerHTML = rows.map(u => `
    <tr>
      <td><span class="mu-pill">${esc(u.level)}</span></td>
      <td class="fw-semibold">${esc(u.nama)}</td>
      <td>${esc(u.uit || "-")}</td>
      <td>${esc(u.upt || "-")}</td>
      <td>${esc(u.ultg || "-")}</td>
      <td><span class="badge bg-success-subtle text-success">${esc(u.status || "AKTIF")}</span></td>
    </tr>`).join("");
}

function muRenderPersonnel() {
  const q = document.getElementById("muCariPersonil").value.trim().toLowerCase();
  const rows = muPersonnel.filter(p => [p.nip,p.nama,p.jabatan,p.level,p.unitLabel].join(" ").toLowerCase().includes(q));
  const body = document.getElementById("muTabelPersonil");
  if (!rows.length) {
    body.innerHTML = '<tr><td colspan="5" class="text-center text-muted py-4">Tidak ada personil ditemukan.</td></tr>';
    return;
  }
  body.innerHTML = rows.map(p => `
    <tr>
      <td class="text-nowrap">${esc(p.nip)}</td>
      <td class="fw-semibold">${esc(p.nama)}</td>
      <td>${esc(p.jabatan || "-")}</td>
      <td><span class="mu-pill">${esc(p.level)}</span></td>
      <td>${esc(p.unitLabel || "-")}</td>
    </tr>`).join("");
}
