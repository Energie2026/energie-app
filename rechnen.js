/* Energie-App – Rechen- und Prüffunktionen (rein, ohne Bezug zur Oberfläche).
   Wird von index.html und tests.html geladen. */
'use strict';

/* =====================================================================
   Teil 1: Reine Funktionen (ohne Bezug zur Oberfläche)
   Format, Datum, Datenmodell, Migration, Prüfung, Plausibilität, CSV
   ===================================================================== */
const EA = {};

EA.SCHEMA_VERSION = 5;
EA.APP_ID = 'energie-app';

/* ---------- Zahlen ---------- */

/** Liest eine Zahl aus einer Eingabe. Komma und Punkt sind Dezimaltrenner.
 *  Kommen beide vor, ist das letzte Zeichen der Dezimaltrenner, die anderen
 *  sind Tausendertrenner. Kommt ein Zeichen mehrfach vor (z. B. 1.234.567),
 *  ist es Tausendertrenner. Gibt NaN zurück, wenn keine gültige Zahl. */
EA.parseDecimal = function (input) {
  if (typeof input === 'number') return Number.isFinite(input) ? input : NaN;
  if (typeof input !== 'string') return NaN;
  let s = input.trim().replace(/\s/g, '');
  if (s === '') return NaN;
  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  const commas = (s.match(/,/g) || []).length;
  const dots = (s.match(/\./g) || []).length;
  if (commas && dots) {
    const dec = lastComma > lastDot ? ',' : '.';
    const grp = dec === ',' ? '.' : ',';
    s = s.split(grp).join('');
    if ((s.match(dec === ',' ? /,/g : /\./g) || []).length > 1) return NaN;
    s = s.replace(',', '.');
  } else if (commas) {
    s = commas === 1 ? s.replace(',', '.') : s.split(',').join('');
  } else if (dots > 1) {
    s = s.split('.').join('');
  }
  if (!/^-?\d+(\.\d+)?$/.test(s)) return NaN;
  return Number(s);
};

/** Liest eine Zahl aus einer CSV-Datei (deutsches Format: Dezimalkomma, Punkt als Tausendertrenner).
 *  Ohne Komma gilt ein Punkt nur dann als Tausendertrenner, wenn danach genau drei Ziffern folgen
 *  (z. B. „3.210“ = 3210); sonst als Dezimalpunkt (z. B. „110.25“). */
EA.parseCsvNumber = function (input) {
  const s = String(input || '').trim().replace(/\s/g, '');
  if (!s.includes(',') && /^-?\d{1,3}(\.\d{3})+$/.test(s)) return Number(s.split('.').join(''));
  return EA.parseDecimal(s);
};

/** Deutsche Zahlenanzeige mit Tausenderpunkt und Dezimalkomma. */
EA.formatNumber = function (value, decimals) {
  if (!Number.isFinite(value)) return '–';
  return new Intl.NumberFormat('de-DE', {
    minimumFractionDigits: decimals, maximumFractionDigits: decimals
  }).format(value);
};

/** Anzeige eines Zählerstands: mindestens die eingestellten Nachkommastellen,
 *  aber nie weniger als tatsächlich erfasst (höchstens 4). */
EA.formatReading = function (value, decimals) {
  if (!Number.isFinite(value)) return '–';
  const s = String(value);
  const actual = s.includes('.') ? s.split('.')[1].length : 0;
  return EA.formatNumber(value, Math.min(4, Math.max(decimals, actual)));
};

EA.formatEuro = function (value) {
  return Number.isFinite(value) ? EA.formatNumber(value, 2) + ' €' : '–';
};

/* ---------- Datum (intern immer 'JJJJ-MM-TT') ---------- */

EA.isIsoDate = function (s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
};

/** Laufende Tagesnummer (Tage seit 01.01.1970), für Datumsrechnung ohne Zeitzonenfehler. */
EA.dayNumber = function (iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
};

EA.isoFromDayNumber = function (n) {
  const dt = new Date(n * 86400000);
  return dt.getUTCFullYear() + '-' +
    String(dt.getUTCMonth() + 1).padStart(2, '0') + '-' +
    String(dt.getUTCDate()).padStart(2, '0');
};

/** Heutiges Datum nach Ortszeit des Geräts. */
EA.todayIso = function (now) {
  const d = now || new Date();
  return d.getFullYear() + '-' +
    String(d.getMonth() + 1).padStart(2, '0') + '-' +
    String(d.getDate()).padStart(2, '0');
};

EA.formatDate = function (iso) {
  if (!EA.isIsoDate(iso)) return '–';
  const [y, m, d] = iso.split('-');
  return d + '.' + m + '.' + y;
};

EA.formatDateTime = function (isoDateTime) {
  const d = new Date(isoDateTime);
  if (isNaN(d)) return '–';
  return EA.formatDate(EA.todayIso(d)) + ', ' +
    String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ' Uhr';
};

/** Liest ein deutsches Datum (TT.MM.JJJJ, auch T.M.JJJJ). Gibt 'JJJJ-MM-TT' oder null zurück. */
EA.parseGermanDate = function (s) {
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(String(s).trim());
  if (!m) return null;
  const iso = m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
  return EA.isIsoDate(iso) ? iso : null;
};

/** Gleiches Kalenderdatum ein Jahr früher/später (29.02. wird zum 28.02.). */
EA.shiftYears = function (iso, years) {
  let [y, m, d] = iso.split('-').map(Number);
  y += years;
  let out = y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  if (!EA.isIsoDate(out)) out = y + '-02-28';
  return out;
};

/* ---------- Datenmodell ---------- */

EA.SPARTEN = ['strom', 'einspeisung', 'gas', 'wasser'];
EA.SPARTE_LABEL = {
  strom: 'Strom-Netzbezug', einspeisung: 'Einspeisung (PV)', gas: 'Gas', wasser: 'Wasser'
};
EA.UNITS = ['kWh', 'm³'];
EA.SOURCES = ['manual', 'import'];
EA.ALL_MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

EA.newId = function (prefix) {
  return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
};

/** Leerer Datenbestand mit den vier Standardzählern (Lastenheft 3). */
EA.createEmptyData = function (nowIso) {
  return {
    schemaVersion: EA.SCHEMA_VERSION,
    meta: {
      createdAt: nowIso,
      lastBackupAt: null         // Zeitpunkt des letzten JSON-Exports
    },
    meters: [
      { id: 'strom-bezug',       sparte: 'strom',       name: 'Strom Bezug (1.8.0)',       unit: 'kWh', decimals: 1, active: true },
      { id: 'strom-einspeisung', sparte: 'einspeisung', name: 'Strom Einspeisung (2.8.0)', unit: 'kWh', decimals: 1, active: true },
      { id: 'gas',               sparte: 'gas',         name: 'Gas',                       unit: 'm³',  decimals: 3, active: true },
      { id: 'wasser',            sparte: 'wasser',      name: 'Wasser',                    unit: 'm³',  decimals: 3, active: true }
    ],
    // Ablesung: { id, meterId, date, value, meterChange, newMeterStart, note, source, importId }
    //  value = abgelesener Stand; bei Zählerwechsel = Endstand des alten Zählers,
    //  newMeterStart = Anfangsstand des neuen Zählers (sonst null).
    readings: [],
    // Preise brutto, je Eintrag "gültig ab" (validFrom)
    prices: {
      strom:       [],  // { id, validFrom, workCt, baseMonth, tariff }
      gas:         [],  // { id, validFrom, workCt, baseMonth, calorificValue, stateNumber, tariff }
      wasser:      [],  // { id, validFrom, waterPerM3, sewagePerM3, baseMonth, rainAreaM2, rainPerM2Year }
      einspeisung: []   // { id, validFrom, feedInCt, feedInCt2, tierLimitKw, plantKwp } (Stufe 2 optional, Festlegung 40)
    },
    // Abschläge: { id, sparte, amount (je Zahlung), months (fällige Monate 1–12, Festlegung 23), validFrom, periodStart, periodEnd }
    advances: [],
    settings: {
      advanceDueDay: { strom: 1, einspeisung: 1, gas: 1, wasser: 1 }
    },
    // Abrechnungszeiträume ohne Zählerstände (Lastenheft 8.1 b):
    // { id, sparte, from, to, quantity, unit, amount, note, source, importId }
    billingPeriods: [],
    // Protokoll der Importe: { id, at, kind, fileName, count }
    imports: []
  };
};

/* ---------- Migration ---------- */

/** Hebt ältere Datenstände auf die aktuelle Version. Schritt je Version eintragen. */
EA.MIGRATIONS = {
  // Version 1 → 2: Abschlag je Zahlung mit fälligen Monaten (Festlegung 23),
  // Niederschlagswasser im Wasserpreis (Festlegung 24).
  1: function (d) {
    (d.advances || []).forEach(a => { a.amount = a.amountMonth; delete a.amountMonth; });
    ((d.prices && d.prices.wasser) || []).forEach(p => {
      if (p.rainAreaM2 === undefined) p.rainAreaM2 = 0;
      if (p.rainPerM2Year === undefined) p.rainPerM2Year = 0;
    });
    d.schemaVersion = 2;
    return d;
  },
  // Version 2 → 3: fällige Monate je Abschlagseintrag statt je Sparte (Festlegung 23).
  2: function (d) {
    const per = (d.settings && d.settings.advanceMonths) || {};
    (d.advances || []).forEach(a => {
      if (!Array.isArray(a.months)) a.months = Array.isArray(per[a.sparte]) ? per[a.sparte].slice() : EA.ALL_MONTHS.slice();
    });
    if (d.settings) delete d.settings.advanceMonths;
    d.schemaVersion = 3;
    return d;
  },
  // Version 3 → 4: Heizperiode (Beginn/Ende) bei Gas-Abschlägen, optional (Festlegung 39).
  3: function (d) {
    (d.advances || []).forEach(a => {
      if (a.sparte === 'gas') {
        if (a.heatStart === undefined) a.heatStart = null;
        if (a.heatEnd === undefined) a.heatEnd = null;
      }
    });
    d.schemaVersion = 4;
    return d;
  },
  // Version 4 → 5: zweistufige Einspeisevergütung (Festlegung 40), bisherige Einträge bleiben einstufig.
  4: function (d) {
    ((d.prices && d.prices.einspeisung) || []).forEach(p => {
      if (p.feedInCt2 === undefined) p.feedInCt2 = null;
      if (p.tierLimitKw === undefined) p.tierLimitKw = null;
      if (p.plantKwp === undefined) p.plantKwp = null;
    });
    d.schemaVersion = 5;
    return d;
  }
};

EA.migrate = function (data) {
  if (!data || typeof data !== 'object') throw new Error('Die Daten sind kein gültiges Objekt.');
  if (!Number.isInteger(data.schemaVersion) || data.schemaVersion < 1) {
    throw new Error('Versionsnummer (schemaVersion) fehlt oder ist ungültig.');
  }
  if (data.schemaVersion > EA.SCHEMA_VERSION) {
    throw new Error('Die Daten stammen aus einer neueren App-Version (' + data.schemaVersion +
      '). Diese App kennt nur Version ' + EA.SCHEMA_VERSION + '.');
  }
  let d = data;
  while (d.schemaVersion < EA.SCHEMA_VERSION) {
    const step = EA.MIGRATIONS[d.schemaVersion];
    if (!step) throw new Error('Keine Umstellung für Version ' + d.schemaVersion + ' vorhanden.');
    d = step(d);
  }
  return d;
};

/* ---------- Prüfung der Datenstruktur ---------- */

/** Prüft einen Datenbestand. Gibt eine Liste verständlicher Fehlermeldungen zurück (leer = in Ordnung). */
EA.validateData = function (d) {
  const errs = [];
  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
  const isNum = v => typeof v === 'number' && Number.isFinite(v);
  const isStr = v => typeof v === 'string';
  const isNumOrNull = v => v === null || isNum(v);

  if (!isObj(d)) return ['Die Daten sind kein gültiges Objekt.'];
  if (d.schemaVersion !== EA.SCHEMA_VERSION) errs.push('Unerwartete Versionsnummer: ' + d.schemaVersion);
  if (!isObj(d.meta)) errs.push('Abschnitt „meta“ fehlt.');
  else {
    if (!isStr(d.meta.createdAt)) errs.push('meta.createdAt fehlt.');
    if (!(d.meta.lastBackupAt === null || isStr(d.meta.lastBackupAt))) errs.push('meta.lastBackupAt ist ungültig.');
  }

  const checkList = (name, list, checkItem) => {
    if (!Array.isArray(list)) { errs.push('Liste „' + name + '“ fehlt.'); return; }
    const ids = new Set();
    list.forEach((it, i) => {
      const where = name + ' Nr. ' + (i + 1);
      if (!isObj(it)) { errs.push(where + ': kein gültiger Eintrag.'); return; }
      if (!isStr(it.id) || !it.id) errs.push(where + ': ID fehlt.');
      else if (ids.has(it.id)) errs.push(where + ': ID doppelt (' + it.id + ').');
      else ids.add(it.id);
      checkItem(it, where);
    });
  };
  const date = (v, where, field) => { if (!EA.isIsoDate(v)) errs.push(where + ': ' + field + ' ist kein gültiges Datum.'); };
  const num = (v, where, field) => { if (!isNum(v)) errs.push(where + ': ' + field + ' ist keine Zahl.'); };
  const sparte = (v, where) => { if (!EA.SPARTEN.includes(v)) errs.push(where + ': unbekannte Sparte „' + v + '“.'); };
  const source = (it, where) => {
    if (!EA.SOURCES.includes(it.source)) errs.push(where + ': Herkunft ungültig.');
    if (!(it.importId === null || isStr(it.importId))) errs.push(where + ': importId ungültig.');
  };

  checkList('Zähler', d.meters, (m, w) => {
    sparte(m.sparte, w);
    if (!isStr(m.name) || !m.name.trim()) errs.push(w + ': Name fehlt.');
    if (!EA.UNITS.includes(m.unit)) errs.push(w + ': Einheit ungültig.');
    if (!Number.isInteger(m.decimals) || m.decimals < 0 || m.decimals > 4) errs.push(w + ': Nachkommastellen ungültig.');
    if (typeof m.active !== 'boolean') errs.push(w + ': aktiv/inaktiv fehlt.');
  });

  const meterIds = new Set(Array.isArray(d.meters) ? d.meters.map(m => m && m.id) : []);
  checkList('Ablesungen', d.readings, (r, w) => {
    if (!meterIds.has(r.meterId)) errs.push(w + ': unbekannter Zähler „' + r.meterId + '“.');
    date(r.date, w, 'Datum');
    num(r.value, w, 'Stand');
    if (typeof r.meterChange !== 'boolean') errs.push(w + ': Kennzeichen Zählerwechsel fehlt.');
    if (!isNumOrNull(r.newMeterStart)) errs.push(w + ': Anfangsstand neu ist ungültig.');
    if (r.meterChange && r.newMeterStart === null) errs.push(w + ': Zählerwechsel ohne Anfangsstand des neuen Zählers.');
    if (!isStr(r.note)) errs.push(w + ': Notiz ungültig.');
    source(r, w);
  });

  if (!isObj(d.prices)) errs.push('Abschnitt „Preise“ fehlt.');
  else {
    const fields = {
      strom: ['workCt', 'baseMonth'],
      gas: ['workCt', 'baseMonth', 'calorificValue', 'stateNumber'],
      wasser: ['waterPerM3', 'sewagePerM3', 'baseMonth', 'rainAreaM2', 'rainPerM2Year'],
      einspeisung: ['feedInCt']
    };
    Object.keys(fields).forEach(sp => {
      checkList('Preise ' + EA.SPARTE_LABEL[sp], d.prices[sp], (p, w) => {
        date(p.validFrom, w, 'gültig ab');
        fields[sp].forEach(f => num(p[f], w, f));
        if (sp === 'einspeisung') ['feedInCt2', 'tierLimitKw', 'plantKwp'].forEach(f => { if (p[f] !== undefined && p[f] !== null) num(p[f], w, f); });
      });
    });
  }

  checkList('Abschläge', d.advances, (a, w) => {
    sparte(a.sparte, w);
    num(a.amount, w, 'Betrag');
    if (!Array.isArray(a.months) || !a.months.every(m => Number.isInteger(m) && m >= 1 && m <= 12)) errs.push(w + ': fällige Monate ungültig.');
    date(a.validFrom, w, 'gültig ab');
    date(a.periodStart, w, 'Beginn Abrechnungszeitraum');
    date(a.periodEnd, w, 'Ende Abrechnungszeitraum');
    if (a.heatStart !== undefined && a.heatStart !== null) date(a.heatStart, w, 'Beginn Heizperiode');
    if (a.heatEnd !== undefined && a.heatEnd !== null) date(a.heatEnd, w, 'Ende Heizperiode');
  });

  if (!isObj(d.settings) || !isObj(d.settings.advanceDueDay)) errs.push('Einstellungen fehlen.');
  else EA.SPARTEN.forEach(sp => {
    const v = d.settings.advanceDueDay[sp];
    if (!Number.isInteger(v) || v < 1 || v > 31) errs.push('Fälligkeitstag ' + EA.SPARTE_LABEL[sp] + ' ist ungültig.');

  });

  checkList('Abrechnungszeiträume', d.billingPeriods, (b, w) => {
    sparte(b.sparte, w);
    date(b.from, w, 'von');
    date(b.to, w, 'bis');
    num(b.quantity, w, 'Menge');
    if (!EA.UNITS.includes(b.unit)) errs.push(w + ': Einheit ungültig.');
    if (!isNumOrNull(b.amount)) errs.push(w + ': Rechnungsbetrag ungültig.');
    if (!isStr(b.note)) errs.push(w + ': Notiz ungültig.');
    source(b, w);
  });

  checkList('Importprotokoll', d.imports, (im, w) => {
    if (!isStr(im.at)) errs.push(w + ': Zeitpunkt fehlt.');
  });

  return errs;
};

/* ---------- Zusammenfassung und Prüfsumme ---------- */

/** Kennzahlen eines Datenbestands, z. B. für die Import-Vorschau. */
EA.summarize = function (d) {
  const dates = [];
  d.readings.forEach(r => dates.push(r.date));
  d.billingPeriods.forEach(b => { dates.push(b.from); dates.push(b.to); });
  dates.sort();
  const priceCount = Object.values(d.prices).reduce((n, l) => n + l.length, 0);
  let lastReading = null;
  d.readings.forEach(r => { if (!lastReading || r.date > lastReading) lastReading = r.date; });
  return {
    meters: d.meters.length,
    activeMeters: d.meters.filter(m => m.active).length,
    readings: d.readings.length,
    billingPeriods: d.billingPeriods.length,
    prices: priceCount,
    advances: d.advances.length,
    from: dates.length ? dates[0] : null,
    to: dates.length ? dates[dates.length - 1] : null,
    lastReading: lastReading
  };
};

/** JSON mit sortierten Schlüsseln, damit gleiche Daten immer gleich aussehen. */
EA.canonicalJson = function (v) {
  if (Array.isArray(v)) return '[' + v.map(EA.canonicalJson).join(',') + ']';
  if (v && typeof v === 'object') {
    return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + EA.canonicalJson(v[k])).join(',') + '}';
  }
  return JSON.stringify(v);
};

/** Kurze Prüfsumme (FNV-1a, 32 Bit) über den Datenbestand. Gleiche Daten = gleiche Prüfsumme. */
EA.checksum = function (d) {
  const s = EA.canonicalJson(d);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  const hex = h.toString(16).toUpperCase().padStart(8, '0');
  return hex.slice(0, 4) + '-' + hex.slice(4);
};

/* ---------- Sicherungsdatei ---------- */

EA.backupFileName = function (todayIso) {
  return 'energie-backup-' + todayIso + '.json';
};

/** Verpackt den Datenbestand für die Sicherungsdatei. */
EA.wrapBackup = function (data, exportedAt, reason) {
  return { app: EA.APP_ID, exportedAt: exportedAt, reason: reason || 'export', data: data };
};

/** Liest eine Sicherungsdatei (Text) und gibt { data, exportedAt, errors } zurück. */
EA.parseBackup = function (text) {
  let obj;
  try { obj = JSON.parse(text); }
  catch (e) { return { data: null, errors: ['Die Datei ist keine gültige JSON-Datei.'] }; }
  if (!obj || obj.app !== EA.APP_ID || !obj.data) {
    return { data: null, errors: ['Die Datei ist keine Sicherung dieser Energie-App.'] };
  }
  let data;
  try { data = EA.migrate(obj.data); }
  catch (e) { return { data: null, errors: [e.message] }; }
  const errors = EA.validateData(data);
  return { data: errors.length ? null : data, exportedAt: obj.exportedAt || null, errors: errors };
};

/** Tage seit der letzten Sicherung (null = noch nie gesichert). */
EA.daysSinceBackup = function (data, todayIso) {
  if (!data.meta.lastBackupAt) return null;
  const last = EA.todayIso(new Date(data.meta.lastBackupAt));
  return EA.dayNumber(todayIso) - EA.dayNumber(last);
};

/* ---------- Ablesungen und Verbrauchszeiträume ---------- */

/** Stand, ab dem nach einer Ablesung weitergezählt wird (bei Zählerwechsel der Anfangsstand des neuen Zählers). */
EA.endValue = function (r) {
  return r.meterChange ? r.newMeterStart : r.value;
};

/** Ablesungen eines Zählers, nach Datum aufsteigend sortiert. */
EA.readingsOf = function (readings, meterId) {
  return readings.filter(r => r.meterId === meterId).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
};

/** Verbrauchszeiträume aus sortierten Ablesungen.
 *  Ein Zeitraum reicht vom Ablesetag (einschließlich) bis zum Vortag der nächsten Ablesung (einschließlich).
 *  Ergebnis: [{ from, to, days, qty }] mit 'to' = Tag der nächsten Ablesung (nicht mehr enthalten). */
EA.intervals = function (sorted) {
  const out = [];
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1], cur = sorted[i];
    const days = EA.dayNumber(cur.date) - EA.dayNumber(prev.date);
    if (days <= 0) continue;
    out.push({ from: prev.date, to: cur.date, days: days, qty: cur.value - EA.endValue(prev) });
  }
  return out;
};

/** Menge innerhalb eines Fensters [from, to) bei gleichmäßiger Verteilung auf die Tage.
 *  Gibt { qty, covered } zurück; covered = Anzahl Tage im Fenster, für die Daten vorliegen. */
EA.qtyInWindow = function (intervals, fromIso, toIso) {
  const a = EA.dayNumber(fromIso), b = EA.dayNumber(toIso);
  let qty = 0, covered = 0;
  intervals.forEach(iv => {
    const o = Math.min(b, EA.dayNumber(iv.to)) - Math.max(a, EA.dayNumber(iv.from));
    if (o > 0) { qty += iv.qty * o / iv.days; covered += o; }
  });
  return { qty: qty, covered: covered };
};

EA.MIN_DAYS_FOR_WARNING = 30;

/** Vergleichswert für die Verbrauchswarnung (Festlegung 9):
 *  Tagesdurchschnitt im gleichen Zeitraum des Vorjahres; fehlt dieser (ganz oder teilweise),
 *  Durchschnitt der letzten 365 Tage vor prevDate (bzw. aller Daten, wenn weniger).
 *  Erst ab 30 Tagen Verbrauchsdaten. Gibt { avg, basis } oder null zurück. */
EA.referenceDaily = function (intervals, prevDate, newDate) {
  const total = intervals.reduce((n, iv) => n + iv.days, 0);
  if (total < EA.MIN_DAYS_FOR_WARNING) return null;
  const pyFrom = EA.shiftYears(prevDate, -1), pyTo = EA.shiftYears(newDate, -1);
  const pyDays = EA.dayNumber(pyTo) - EA.dayNumber(pyFrom);
  if (pyDays > 0) {
    const w = EA.qtyInWindow(intervals, pyFrom, pyTo);
    if (w.covered >= pyDays) return { avg: w.qty / pyDays, basis: 'gleicher Zeitraum im Vorjahr' };
  }
  const from = EA.isoFromDayNumber(EA.dayNumber(prevDate) - 365);
  const w2 = EA.qtyInWindow(intervals, from, prevDate);
  if (w2.covered <= 0) return null;
  return {
    avg: w2.qty / w2.covered,
    basis: w2.covered >= 365 ? 'letzte 365 Tage' : 'bisherige Daten (' + w2.covered + ' Tage)'
  };
};

/** Prüft eine neue oder geänderte Ablesung (Lastenheft 6).
 *  cand = { meterId, date, value, meterChange, newMeterStart }
 *  opts = { today, excludeId } (excludeId: die gerade bearbeitete Ablesung)
 *  Ergebnis: { errors: [...], warnings: [...], duplicate: Ablesung am selben Tag oder null, prev, next } */
EA.checkReading = function (readings, meter, cand, opts) {
  const errors = [], warnings = [];
  const dec = meter.decimals, unit = meter.unit;
  const fv = v => EA.formatReading(v, dec) + ' ' + unit;
  const res = { errors: errors, warnings: warnings, duplicate: null, prev: null, next: null };

  if (!EA.isIsoDate(cand.date)) errors.push('Bitte ein gültiges Datum angeben.');
  else if (cand.date > opts.today) errors.push('Das Ablesedatum liegt in der Zukunft.');
  if (!Number.isFinite(cand.value)) errors.push('Bitte den Stand als Zahl eingeben.');
  else if (cand.value < 0) errors.push('Der Stand darf nicht negativ sein.');
  if (cand.meterChange) {
    if (!Number.isFinite(cand.newMeterStart)) errors.push('Bitte den Anfangsstand des neuen Zählers eingeben.');
    else if (cand.newMeterStart < 0) errors.push('Der Anfangsstand darf nicht negativ sein.');
  }
  if (errors.length) return res;

  let list = EA.readingsOf(readings, meter.id).filter(r => r.id !== opts.excludeId);
  res.duplicate = list.find(r => r.date === cand.date) || null;
  list = list.filter(r => r.date !== cand.date);           // die doppelte würde überschrieben
  const before = list.filter(r => r.date < cand.date);
  const prev = before.length ? before[before.length - 1] : null;
  const next = list.find(r => r.date > cand.date) || null;
  res.prev = prev; res.next = next;

  if (prev && cand.value < EA.endValue(prev)) {
    errors.push(cand.meterChange
      ? 'Der Endstand des alten Zählers (' + fv(cand.value) + ') liegt unter dem Vorwert ' +
        fv(EA.endValue(prev)) + ' vom ' + EA.formatDate(prev.date) + '.'
      : 'Der Stand ' + fv(cand.value) + ' liegt unter dem Vorwert ' + fv(EA.endValue(prev)) +
        ' vom ' + EA.formatDate(prev.date) + '. Das ist nur bei einem Zählerwechsel zulässig – ' +
        'dann bitte „Zählerwechsel“ ankreuzen.');
  }
  const candEnd = cand.meterChange ? cand.newMeterStart : cand.value;
  if (next && next.value < candEnd) {
    errors.push((cand.meterChange ? 'Der Anfangsstand des neuen Zählers' : 'Der Stand') + ' ' + fv(candEnd) +
      ' liegt über der späteren Ablesung vom ' + EA.formatDate(next.date) + ' (' + fv(next.value) + ').');
  }
  if (errors.length || !prev) return res;

  const days = EA.dayNumber(cand.date) - EA.dayNumber(prev.date);
  const daily = (cand.value - EA.endValue(prev)) / days;
  const ref = EA.referenceDaily(EA.intervals(before), prev.date, cand.date);
  if (ref && ref.avg > 0 && daily > 3 * ref.avg) {
    warnings.push('Der Tagesverbrauch seit ' + EA.formatDate(prev.date) + ' (' +
      EA.formatNumber(daily, 2) + ' ' + unit + '/Tag) ist mehr als dreimal so hoch wie der Durchschnitt (' +
      EA.formatNumber(ref.avg, 2) + ' ' + unit + '/Tag, ' + ref.basis + ').');
  }
  return res;
};

/* ---------- CSV ---------- */

EA.CSV_COLUMNS = ['Datum', 'Zähler', 'Stand', 'Zählerwechsel', 'Anfangsstand neu', 'Notiz'];

/** Wandelt Dateibytes in Text um: UTF-8 (mit oder ohne BOM), sonst Windows-1252 (ältere Excel-CSV). */
EA.decodeText = function (buffer) {
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(buffer); }
  catch (e) { text = new TextDecoder('windows-1252').decode(buffer); }
  return text.replace(/^﻿/, '');
};

/** Zerlegt CSV-Text (Semikolon, Anführungszeichen wie Excel). Ergebnis: [{ line, cells }]. */
EA.parseCsv = function (text, sep) {
  sep = sep || ';';
  const rows = [];
  let cells = [], cell = '', inQ = false, line = 1, startLine = 1;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; } else inQ = false;
      } else {
        if (c === '\n') line++;
        cell += c;
      }
    } else if (c === '"') {
      inQ = true;
    } else if (c === sep) {
      cells.push(cell); cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      cells.push(cell);
      rows.push({ line: startLine, cells: cells });
      cells = []; cell = ''; line++; startLine = line;
    } else {
      cell += c;
    }
  }
  if (cell !== '' || cells.length) { cells.push(cell); rows.push({ line: startLine, cells: cells }); }
  return rows;
};

EA.csvCell = function (v) {
  const s = v === null || v === undefined ? '' : String(v);
  return /[;"\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};

/** Baut eine CSV-Datei für Excel: Semikolon, UTF-8 mit BOM, Zeilenende CRLF. */
EA.buildCsv = function (rows) {
  return '﻿' + rows.map(r => r.map(EA.csvCell).join(';')).join('\r\n') + '\r\n';
};

/** Zahl für CSV: Dezimalkomma, ohne Tausenderpunkt. */
EA.csvNumber = function (v) {
  return Number.isFinite(v) ? String(v).replace('.', ',') : '';
};

/** Liest ja/nein. Gibt true/false oder null (unbekannt) zurück. */
EA.parseYesNo = function (s) {
  const v = String(s || '').trim().toLowerCase();
  if (['', 'nein', 'n', '0', 'falsch', 'no'].includes(v)) return false;
  if (['ja', 'j', 'x', '1', 'wahr', 'yes'].includes(v)) return true;
  return null;
};

/** CSV-Vorlage: Kopfzeile und je Zähler eine Zeile mit der genauen Bezeichnung. */
EA.readingTemplateRows = function (meters) {
  return [EA.CSV_COLUMNS].concat(meters.map(m => ['', m.name, '', 'nein', '', '']));
};

/** Alle Ablesungen als CSV-Zeilen (gleiches Format wie die Vorlage). */
EA.readingExportRows = function (data) {
  const byId = {};
  data.meters.forEach(m => { byId[m.id] = m; });
  const sorted = data.readings.slice().sort((a, b) =>
    a.date < b.date ? -1 : a.date > b.date ? 1 : (a.meterId < b.meterId ? -1 : 1));
  return [EA.CSV_COLUMNS].concat(sorted.map(r => [
    EA.formatDate(r.date), byId[r.meterId].name, EA.csvNumber(r.value),
    r.meterChange ? 'ja' : 'nein', r.meterChange ? EA.csvNumber(r.newMeterStart) : '', r.note
  ]));
};

/** Liest die Zeilen einer Zählerstands-CSV (Lastenheft 8.1 a, Festlegung 1).
 *  Ergebnis: { headerError, rows: [{ line, cand, note }], errors: [{ line, msg }] }
 *  Zeilen ohne Datum und ohne Stand (z. B. unbefüllte Vorlagezeilen) werden übersprungen. */
EA.parseReadingCsv = function (text, meters) {
  const out = { headerError: null, rows: [], errors: [] };
  const recs = EA.parseCsv(text).filter(r => r.cells.some(c => c.trim() !== ''));
  if (!recs.length) { out.headerError = 'Die Datei ist leer.'; return out; }
  const norm = s => s.trim().toLowerCase();
  const head = recs[0].cells.map(norm);
  const col = {};
  EA.CSV_COLUMNS.forEach(c => { col[c] = head.indexOf(norm(c)); });
  const missing = ['Datum', 'Zähler', 'Stand'].filter(c => col[c] < 0);
  if (missing.length) {
    out.headerError = 'Die Kopfzeile ist nicht wie erwartet. Fehlende Spalte(n): ' + missing.join(', ') +
      '. Erwartet wird: ' + EA.CSV_COLUMNS.join(';') +
      (recs[0].cells.length === 1 ? ' (Trennzeichen muss ein Semikolon sein).' : '.');
    return out;
  }
  const byName = {};
  meters.forEach(m => { byName[norm(m.name)] = m; byName[norm(m.id)] = m; });
  const get = (cells, c) => col[c] >= 0 && cells[col[c]] !== undefined ? cells[col[c]].trim() : '';

  recs.slice(1).forEach(rec => {
    const c = rec.cells;
    const dateS = get(c, 'Datum'), meterS = get(c, 'Zähler'), valS = get(c, 'Stand');
    if (!dateS && !valS) return;                                   // unbefüllte Zeile
    const errs = [];
    const date = EA.parseGermanDate(dateS);
    if (!date) errs.push('Datum „' + dateS + '“ ist kein gültiges Datum im Format TT.MM.JJJJ');
    const meter = byName[norm(meterS)];
    if (!meter) errs.push('unbekannter Zähler „' + meterS + '“');
    const value = EA.parseCsvNumber(valS);
    if (!Number.isFinite(value)) errs.push('Stand „' + valS + '“ ist keine Zahl');
    const chg = EA.parseYesNo(get(c, 'Zählerwechsel'));
    if (chg === null) errs.push('Zählerwechsel „' + get(c, 'Zählerwechsel') + '“ – bitte ja oder nein');
    const startS = get(c, 'Anfangsstand neu');
    let start = null;
    if (chg) {
      start = EA.parseCsvNumber(startS);
      if (!Number.isFinite(start)) errs.push('bei Zählerwechsel fehlt der Anfangsstand des neuen Zählers');
    }
    if (errs.length) { out.errors.push({ line: rec.line, msg: errs.join('; ') + '.' }); return; }
    out.rows.push({
      line: rec.line, note: get(c, 'Notiz'),
      cand: { meterId: meter.id, date: date, value: value, meterChange: chg, newMeterStart: chg ? start : null }
    });
  });
  return out;
};

/** Prüft die gelesenen CSV-Zeilen gegen den Datenbestand (Plausibilität, Doppelte).
 *  mode: 'skip' (vorhandene behalten) oder 'replace' (vorhandene ersetzen).
 *  Ergebnis: { accepted: [Ablesung], replacedIds, errors, warnings, skipped, duplicates } */
EA.analyzeReadingImport = function (data, parsed, mode, today, importId) {
  const meters = {};
  data.meters.forEach(m => { meters[m.id] = m; });
  const work = data.readings.slice();
  const existingKeys = new Set(data.readings.map(r => r.meterId + '|' + r.date));
  const seen = {};
  const res = { accepted: [], replacedIds: [], errors: parsed.errors.slice(), warnings: [], skipped: 0, duplicates: 0 };
  const rows = parsed.rows.slice().sort((a, b) =>
    a.cand.date < b.cand.date ? -1 : a.cand.date > b.cand.date ? 1 : a.line - b.line);

  rows.forEach(row => {
    const key = row.cand.meterId + '|' + row.cand.date;
    if (seen[key]) {
      res.errors.push({ line: row.line, msg: 'Doppelt in der Datei (gleicher Zähler und gleiches Datum wie Zeile ' + seen[key] + ').' });
      return;
    }
    seen[key] = row.line;
    if (existingKeys.has(key)) {
      res.duplicates++;
      if (mode === 'skip') { res.skipped++; return; }
    }
    const chk = EA.checkReading(work, meters[row.cand.meterId], row.cand, { today: today });
    if (chk.errors.length) { res.errors.push({ line: row.line, msg: chk.errors.join(' ') }); return; }
    chk.warnings.forEach(w => res.warnings.push({ line: row.line, msg: w }));
    if (chk.duplicate) {
      work.splice(work.indexOf(chk.duplicate), 1);
      res.replacedIds.push(chk.duplicate.id);
    }
    const reading = Object.assign({ id: EA.newId('r') }, row.cand,
      { note: row.note, source: 'import', importId: importId });
    work.push(reading);
    res.accepted.push(reading);
  });
  res.errors.sort((a, b) => a.line - b.line);
  res.warnings.sort((a, b) => a.line - b.line);
  return res;
};


/* =====================================================================
   Rechenlogik (Lastenheft 5) und Abrechnungszeiträume (Lastenheft 8.1 b)
   Alle Werte ungerundet; gerundet wird nur in der Anzeige.
   ===================================================================== */

EA.isLeapYear = function (y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; };

/** 365 oder 366 – Tage des Jahres, in dem der Tag liegt (für Grundpreis × 12 / Jahrestage). */
EA.daysInYearOf = function (iso) { return EA.isLeapYear(Number(iso.slice(0, 4))) ? 366 : 365; };

EA.pad2 = function (n) { return String(n).padStart(2, '0'); };

/** Erster Tag des Monats und erster Tag des Folgemonats (Ende ausschließlich). */
EA.monthRange = function (year, month) {
  const next = month === 12 ? (year + 1) + '-01-01' : year + '-' + EA.pad2(month + 1) + '-01';
  return [year + '-' + EA.pad2(month) + '-01', next];
};

EA.sortByValidFrom = function (list) {
  return list.slice().sort((a, b) => a.validFrom < b.validFrom ? -1 : a.validFrom > b.validFrom ? 1 : 0);
};

/** Eintrag, der an einem Tag gilt: jüngstes „gültig ab“ ≤ Tag. sorted: aufsteigend nach validFrom. */
EA.priceAt = function (sorted, iso) {
  let found = null;
  for (let i = 0; i < sorted.length; i++) {
    if (sorted[i].validFrom <= iso) found = sorted[i]; else break;
  }
  return found;
};

EA.meterForSparte = function (data, sparte) {
  return data.meters.find(m => m.sparte === sparte) || null;
};

/** Tage eines Abrechnungszeitraums (von und bis jeweils einschließlich). */
EA.billingDays = function (b) {
  return EA.dayNumber(b.to) - EA.dayNumber(b.from) + 1;
};

/** Zulässige Einheiten für Abrechnungszeiträume je Sparte (Gas wahlweise kWh). */
EA.billingUnits = function (sparte) {
  return sparte === 'gas' ? ['m³', 'kWh'] : sparte === 'wasser' ? ['m³'] : ['kWh'];
};

/** Tagesmengen einer Sparte im Fenster [fromIso, toIso). Zählerstände haben Vorrang vor
 *  Abrechnungszeiträumen (Lastenheft 8.1 b). Ergebnis: Map Tagesnummer → { qty, unit, src, amount }
 *  amount = anteiliger Rechnungsbetrag des Tages (nur bei Abrechnungszeitraum mit Betrag). */
EA.dailyQuantities = function (data, sparte, fromIso, toIso) {
  const a = EA.dayNumber(fromIso), b = EA.dayNumber(toIso);
  const map = new Map();
  const meter = EA.meterForSparte(data, sparte);
  if (meter) {
    EA.intervals(EA.readingsOf(data.readings, meter.id)).forEach(iv => {
      const s = Math.max(a, EA.dayNumber(iv.from)), e = Math.min(b, EA.dayNumber(iv.to));
      const per = iv.qty / iv.days;
      for (let d = s; d < e; d++) map.set(d, { qty: per, unit: meter.unit, src: 'reading', amount: null });
    });
  }
  data.billingPeriods.filter(bp => bp.sparte === sparte).forEach(bp => {
    const days = EA.billingDays(bp);
    if (days <= 0) return;
    const s = Math.max(a, EA.dayNumber(bp.from)), e = Math.min(b, EA.dayNumber(bp.to) + 1);
    for (let d = s; d < e; d++) {
      if (map.has(d)) continue;
      map.set(d, { qty: bp.quantity / days, unit: bp.unit, src: 'billing', billingId: bp.id,
        amount: bp.amount === null ? null : bp.amount / days });
    }
  });
  return map;
};

/** Kosten eines Tages aus Menge und dem an diesem Tag gültigen Preis (Lastenheft 5.1–5.4).
 *  qty: Strom/Einspeisung kWh, Wasser m³; Gas: kwh. Gibt { work, base } oder null (kein Preis). */
EA.dayCost = function (sparte, p, iso, qty, kwh) {
  if (!p) return null;
  const yd = EA.daysInYearOf(iso);
  let base = sparte === 'einspeisung' ? 0 : p.baseMonth * 12 / yd;
  // Niederschlagswasser: versiegelte Fläche × Gebühr je m² und Jahr, tagesgenau (Festlegung 24)
  if (sparte === 'wasser') base += p.rainAreaM2 * p.rainPerM2Year / yd;
  let work;
  if (sparte === 'strom') work = qty * p.workCt / 100;
  else if (sparte === 'einspeisung') work = qty * EA.feedInRate(p) / 100;
  else if (sparte === 'gas') work = kwh * p.workCt / 100;
  else work = qty * (p.waterPerM3 + p.sewagePerM3);
  return { work: work, base: base };
};

/** Tageswerte einer Sparte im Fenster [fromIso, toIso).
 *  Je Tag: { date, covered, src, qty (Zählereinheit), kwh (Strom/Gas), work, base, cost, missingPrice }
 *  Bei der Einspeisung ist cost der Erlös. */
EA.dailySeries = function (data, sparte, fromIso, toIso) {
  const qmap = EA.dailyQuantities(data, sparte, fromIso, toIso);
  const prices = EA.sortByValidFrom(data.prices[sparte]);
  const out = [];
  for (let d = EA.dayNumber(fromIso), e = EA.dayNumber(toIso); d < e; d++) {
    const iso = EA.isoFromDayNumber(d);
    const q = qmap.get(d);
    const day = { date: iso, covered: !!q, src: q ? q.src : null, qty: null, kwh: null,
      work: null, base: null, cost: null, missingPrice: false };
    out.push(day);
    if (!q) continue;
    const p = EA.priceAt(prices, iso);
    if (sparte === 'gas') {
      const f = p ? p.calorificValue * p.stateNumber : null;
      if (q.unit === 'kWh') { day.kwh = q.qty; day.qty = f ? q.qty / f : null; }
      else { day.qty = q.qty; day.kwh = f !== null ? q.qty * f : null; }
    } else {
      day.qty = q.qty;
      if (sparte !== 'wasser') day.kwh = q.qty;
    }
    if (q.amount !== null) { day.cost = q.amount; continue; }      // Rechnungsbetrag gilt als Ist-Kosten
    const c = EA.dayCost(sparte, p, iso, day.qty, day.kwh);
    if (!c) { day.missingPrice = true; continue; }
    day.work = c.work; day.base = c.base; day.cost = c.work + c.base;
  }
  return out;
};

/** Summen über Tageswerte. */
EA.sumDays = function (days) {
  const s = { days: days.length, covered: 0, fromBilling: 0, qty: 0, qtyKnown: 0, kwh: 0, kwhKnown: 0,
    work: 0, base: 0, cost: 0, missingPrice: 0, amountDays: 0, firstCovered: null, lastCovered: null };
  days.forEach(d => {
    if (!d.covered) return;
    s.covered++;
    if (!s.firstCovered) s.firstCovered = d.date;
    s.lastCovered = d.date;
    if (d.src === 'billing') s.fromBilling++;
    if (d.qty !== null) { s.qty += d.qty; s.qtyKnown++; }
    if (d.kwh !== null) { s.kwh += d.kwh; s.kwhKnown++; }
    if (d.missingPrice) { s.missingPrice++; return; }
    s.cost += d.cost;
    if (d.work !== null) { s.work += d.work; s.base += d.base; } else s.amountDays++;   // Kosten aus Rechnungsbetrag
  });
  return s;
};

/** Verbrauch und Kosten einer Sparte im Zeitraum [fromIso, toIso). */
EA.periodValues = function (data, sparte, fromIso, toIso) {
  return EA.sumDays(EA.dailySeries(data, sparte, fromIso, toIso));
};

/** Monatswerte eines Jahres: Array mit 12 Summen (Index 0 = Januar). */
EA.monthlyValues = function (data, sparte, year) {
  const series = EA.dailySeries(data, sparte, year + '-01-01', (year + 1) + '-01-01');
  const months = [];
  for (let m = 1; m <= 12; m++) {
    const prefix = year + '-' + EA.pad2(m);
    months.push(EA.sumDays(series.filter(d => d.date.slice(0, 7) === prefix)));
  }
  return months;
};

/** Zeitraum, für den Verbrauchsdaten vorliegen: { from, to } mit to = erster Tag ohne Daten. */
EA.dataRange = function (data, sparte) {
  let from = null, to = null;
  const upd = (a, b) => { if (!from || a < from) from = a; if (!to || b > to) to = b; };
  const meter = EA.meterForSparte(data, sparte);
  if (meter) {
    const list = EA.readingsOf(data.readings, meter.id);
    if (list.length >= 2) upd(list[0].date, list[list.length - 1].date);
  }
  data.billingPeriods.filter(b => b.sparte === sparte).forEach(b =>
    upd(b.from, EA.isoFromDayNumber(EA.dayNumber(b.to) + 1)));
  return from ? { from: from, to: to } : null;
};

/** Tagesdurchschnitt für die Hochrechnung (5.6, Festlegung 7): letzte 365 Tage vor endIso,
 *  bei weniger Daten seit Beginn der Erfassung. Ergebnis: { qty, kwh, days } oder null. */
EA.averageDaily = function (data, sparte, endIso) {
  const start = EA.isoFromDayNumber(EA.dayNumber(endIso) - 365);
  const s = EA.periodValues(data, sparte, start, endIso);
  if (!s.covered) return null;
  return {
    qty: s.qtyKnown ? s.qty / s.qtyKnown : null,
    kwh: s.kwhKnown ? s.kwh / s.kwhKnown : null,
    days: s.covered
  };
};

/** Fälligkeitstermine und Beträge der Abschläge im Zeitraum (Festlegungen 6 und 23):
 *  maßgeblich ist der am Fälligkeitstag gültige Abschlagseintrag: ist der Monat dort angekreuzt,
 *  wird dessen Betrag je Zahlung fällig (Fälligkeitstag je Sparte, in kurzen Monaten am Monatsletzten). */
EA.advancePayments = function (data, sparte, startIso, endIso) {
  const list = EA.sortByValidFrom(data.advances.filter(a => a.sparte === sparte));
  const dueDay = data.settings.advanceDueDay[sparte];

  const out = [];
  let [y, m] = startIso.split('-').map(Number);
  const [ey, em] = endIso.split('-').map(Number);
  while (y < ey || (y === ey && m <= em)) {
    const dim = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const due = y + '-' + EA.pad2(m) + '-' + EA.pad2(Math.min(dueDay, dim));
    if (due >= startIso && due <= endIso) {
      const a = EA.priceAt(list, due);
      if (a && a.months.includes(m)) out.push({ date: due, amount: a.amount });
    }
    m++;
    if (m > 12) { m = 1; y++; }
  }
  return out;
};

/** Abrechnungszeitraum, der den Tag enthält (aus den Abschlagseinträgen der Sparte). */
EA.billingCycleFor = function (data, sparte, iso) {
  const c = data.advances.filter(a => a.sparte === sparte && a.periodStart <= iso && a.periodEnd >= iso)
    .sort((a, b) => a.periodStart < b.periodStart ? 1 : -1);
  return c.length ? { start: c[0].periodStart, end: c[0].periodEnd } : null;
};

/** Abschlagsprognose (Lastenheft 5.6):
 *  Ist-Kosten der Tage mit Daten + Hochrechnung aller übrigen Tage des Abrechnungszeitraums
 *  (Tagesdurchschnitt × an diesem Tag gültiger Preis + Grundpreis) = prognostizierte Kosten.
 *  balance: bei Kosten Abschläge − Prognose (> 0 Guthaben, < 0 Nachzahlung);
 *           bei Einspeisung Prognose − Abschläge (> 0 Nachzahlung an den Nutzer, < 0 Rückforderung). */
EA.forecast = function (data, sparte, todayIso) {
  const cycle = EA.billingCycleFor(data, sparte, todayIso);
  if (!cycle) return { ok: false, reason: 'Kein Abrechnungszeitraum mit Abschlag hinterlegt.' };
  const range = EA.dataRange(data, sparte);
  if (!range) return { ok: false, cycle: cycle, reason: 'Noch keine Verbrauchsdaten.' };
  const avg = EA.averageDaily(data, sparte, range.to);
  const endEx = EA.isoFromDayNumber(EA.dayNumber(cycle.end) + 1);
  const series = EA.dailySeries(data, sparte, cycle.start, endEx);
  const prices = EA.sortByValidFrom(data.prices[sparte]);
  const r = { ok: true, sparte: sparte, cycle: cycle, lastReading: range.to, basisDays: avg ? avg.days : 0,
    actualCost: 0, actualDays: 0, estimatedCost: 0, estimatedDays: 0, missingDays: 0, days: [] };
  // days: je Tag { date, cost, kind: 'actual' | 'estimated' | 'missing' } für den Abschlags-Check
  series.forEach(d => {
    if (d.covered) {
      if (d.missingPrice) { r.missingDays++; r.days.push({ date: d.date, cost: 0, kind: 'missing' }); }
      else { r.actualCost += d.cost; r.actualDays++; r.days.push({ date: d.date, cost: d.cost, kind: 'actual' }); }
      return;
    }
    const p = EA.priceAt(prices, d.date);
    const qty = avg ? avg.qty : null, kwh = avg ? avg.kwh : null;
    const c = (sparte === 'gas' ? kwh !== null : qty !== null) ? EA.dayCost(sparte, p, d.date, qty, kwh) : null;
    if (!c) { r.missingDays++; r.days.push({ date: d.date, cost: 0, kind: 'missing' }); return; }
    r.estimatedCost += c.work + c.base;
    r.estimatedDays++;
    r.days.push({ date: d.date, cost: c.work + c.base, kind: 'estimated' });
  });
  r.forecastCost = r.actualCost + r.estimatedCost;
  r.payments = EA.advancePayments(data, sparte, cycle.start, cycle.end);
  r.advancesTotal = r.payments.reduce((s, p) => s + p.amount, 0);
  r.balance = sparte === 'einspeisung' ? r.forecastCost - r.advancesTotal : r.advancesTotal - r.forecastCost;
  return r;
};

/** Werte aller Sparten für [fromIso, toIso) und „Strom netto nach Einspeisung“
 *  = Stromkosten − Einspeiseerlös (Festlegung 10, ersetzt die Gesamtsumme aus Lastenheft 5.5). */
EA.totals = function (data, fromIso, toIso) {
  const t = {};
  EA.SPARTEN.forEach(sp => { t[sp] = EA.periodValues(data, sp, fromIso, toIso); });
  t.stromNet = t.strom.cost - t.einspeisung.cost;
  return t;
};

/** Zahlungen zusammengefasst nach Betrag, z. B. [{ count: 11, amount: 135 }]. */
EA.groupPayments = function (payments) {
  const out = [];
  payments.forEach(p => {
    const g = out.find(x => x.amount === p.amount);
    if (g) g.count++; else out.push({ count: 1, amount: p.amount });
  });
  return out;
};

/* ---------- Abrechnungszeiträume: Prüfung und CSV ---------- */

/** Prüft einen Abrechnungszeitraum.
 *  cand = { sparte, from, to, quantity, unit, amount }   opts = { today, excludeId }
 *  Ergebnis: { errors, warnings, duplicate } – duplicate: gleicher Zeitraum derselben Sparte. */
EA.checkBillingPeriod = function (data, cand, opts) {
  const errors = [], warnings = [];
  const res = { errors: errors, warnings: warnings, duplicate: null };
  if (!EA.SPARTEN.includes(cand.sparte)) errors.push('Bitte eine Sparte wählen.');
  if (!EA.isIsoDate(cand.from)) errors.push('Bitte ein gültiges Datum „von“ angeben.');
  if (!EA.isIsoDate(cand.to)) errors.push('Bitte ein gültiges Datum „bis“ angeben.');
  if (EA.isIsoDate(cand.from) && EA.isIsoDate(cand.to)) {
    if (cand.to < cand.from) errors.push('„bis“ liegt vor „von“.');
    if (cand.to > opts.today) errors.push('Der Zeitraum reicht in die Zukunft.');
  }
  if (!Number.isFinite(cand.quantity)) errors.push('Bitte die Menge als Zahl angeben.');
  else if (cand.quantity < 0) errors.push('Die Menge darf nicht negativ sein.');
  if (EA.SPARTEN.includes(cand.sparte) && !EA.billingUnits(cand.sparte).includes(cand.unit)) {
    errors.push('Einheit „' + cand.unit + '“ passt nicht zu ' + EA.SPARTE_LABEL[cand.sparte] + ' (zulässig: ' +
      EA.billingUnits(cand.sparte).join(', ') + ').');
  }
  if (cand.amount !== null && !Number.isFinite(cand.amount)) errors.push('Der Rechnungsbetrag ist keine Zahl.');
  else if (cand.amount !== null && cand.amount < 0) errors.push('Der Rechnungsbetrag darf nicht negativ sein.');
  if (errors.length) return res;

  const others = data.billingPeriods.filter(b => b.sparte === cand.sparte && b.id !== opts.excludeId);
  res.duplicate = others.find(b => b.from === cand.from && b.to === cand.to) || null;
  others.filter(b => b !== res.duplicate && b.from <= cand.to && b.to >= cand.from).forEach(b => {
    errors.push('Überschneidet sich mit dem Abrechnungszeitraum ' + EA.formatDate(b.from) + ' – ' +
      EA.formatDate(b.to) + '. Zeiträume derselben Sparte dürfen sich nicht überschneiden.');
  });
  const meter = EA.meterForSparte(data, cand.sparte);
  if (meter && !errors.length) {
    const ivs = EA.intervals(EA.readingsOf(data.readings, meter.id));
    const toEx = EA.isoFromDayNumber(EA.dayNumber(cand.to) + 1);
    const cov = EA.qtyInWindow(ivs, cand.from, toEx).covered;
    if (cov > 0) {
      warnings.push('Für ' + cov + ' von ' + EA.billingDays(cand) + ' Tagen liegen Zählerstände vor. ' +
        'Für diese Tage gelten die Zählerstände; der Abrechnungszeitraum zählt nur für die übrigen Tage.');
    }
  }
  return res;
};

EA.BILLING_CSV_COLUMNS = ['Sparte', 'Von', 'Bis', 'Menge', 'Einheit', 'Rechnungsbetrag', 'Notiz'];

/** Sparte aus Text (z. B. „Strom-Netzbezug“, „Strom“, „Einspeisung“, „PV“, „Gas“, „Wasser“). */
EA.parseSparte = function (s) {
  const v = String(s || '').trim().toLowerCase().replace(/[\s_-]+/g, ' ');
  if (['strom', 'strom netzbezug', 'netzbezug', 'strom bezug', 'stromnetzbezug'].includes(v)) return 'strom';
  if (['einspeisung', 'einspeisung (pv)', 'pv', 'strom einspeisung', 'pv einspeisung'].includes(v)) return 'einspeisung';
  if (v === 'gas') return 'gas';
  if (v === 'wasser') return 'wasser';
  return null;
};

/** Einheit aus Text; leer = Standardeinheit der Sparte. */
EA.parseUnit = function (s, sparte) {
  const v = String(s || '').trim().toLowerCase();
  if (!v) return sparte ? EA.billingUnits(sparte)[0] : null;
  if (v === 'kwh') return 'kWh';
  if (['m³', 'm3', 'cbm', 'kubikmeter'].includes(v)) return 'm³';
  return null;
};

EA.billingTemplateRows = function () {
  return [EA.BILLING_CSV_COLUMNS].concat(EA.SPARTEN.map(sp =>
    [EA.SPARTE_LABEL[sp], '', '', '', EA.billingUnits(sp)[0], '', '']));
};

/** Liest eine CSV mit Abrechnungszeiträumen. Ergebnis wie EA.parseReadingCsv. */
EA.parseBillingCsv = function (text) {
  const out = { headerError: null, rows: [], errors: [] };
  const recs = EA.parseCsv(text).filter(r => r.cells.some(c => c.trim() !== ''));
  if (!recs.length) { out.headerError = 'Die Datei ist leer.'; return out; }
  const norm = s => s.trim().toLowerCase();
  const head = recs[0].cells.map(norm);
  const col = {};
  EA.BILLING_CSV_COLUMNS.forEach(c => { col[c] = head.indexOf(norm(c)); });
  const missing = ['Sparte', 'Von', 'Bis', 'Menge'].filter(c => col[c] < 0);
  if (missing.length) {
    out.headerError = 'Die Kopfzeile ist nicht wie erwartet. Fehlende Spalte(n): ' + missing.join(', ') +
      '. Erwartet wird: ' + EA.BILLING_CSV_COLUMNS.join(';') +
      (recs[0].cells.length === 1 ? ' (Trennzeichen muss ein Semikolon sein).' : '.');
    return out;
  }
  const get = (cells, c) => col[c] >= 0 && cells[col[c]] !== undefined ? cells[col[c]].trim() : '';
  recs.slice(1).forEach(rec => {
    const c = rec.cells;
    const fromS = get(c, 'Von'), toS = get(c, 'Bis'), qtyS = get(c, 'Menge');
    if (!fromS && !toS && !qtyS) return;                       // unbefüllte Vorlagezeile
    const errs = [];
    const sparte = EA.parseSparte(get(c, 'Sparte'));
    if (!sparte) errs.push('unbekannte Sparte „' + get(c, 'Sparte') + '“ (Strom-Netzbezug, Einspeisung, Gas oder Wasser)');
    const from = EA.parseGermanDate(fromS), to = EA.parseGermanDate(toS);
    if (!from) errs.push('Von „' + fromS + '“ ist kein gültiges Datum im Format TT.MM.JJJJ');
    if (!to) errs.push('Bis „' + toS + '“ ist kein gültiges Datum im Format TT.MM.JJJJ');
    const qty = EA.parseCsvNumber(qtyS);
    if (!Number.isFinite(qty)) errs.push('Menge „' + qtyS + '“ ist keine Zahl');
    const unit = EA.parseUnit(get(c, 'Einheit'), sparte);
    if (!unit && (sparte || get(c, 'Einheit'))) errs.push('Einheit „' + get(c, 'Einheit') + '“ – bitte kWh oder m³');
    const amtS = get(c, 'Rechnungsbetrag').replace(/€/g, '').trim();
    const amount = amtS === '' ? null : EA.parseCsvNumber(amtS);
    if (amount !== null && !Number.isFinite(amount)) errs.push('Rechnungsbetrag „' + amtS + '“ ist keine Zahl');
    if (errs.length) { out.errors.push({ line: rec.line, msg: errs.join('; ') + '.' }); return; }
    out.rows.push({ line: rec.line, note: get(c, 'Notiz'),
      cand: { sparte: sparte, from: from, to: to, quantity: qty, unit: unit, amount: amount } });
  });
  return out;
};

/** Prüft gelesene Abrechnungszeiträume gegen den Datenbestand (wie EA.analyzeReadingImport). */
EA.analyzeBillingImport = function (data, parsed, mode, today, importId) {
  const work = { meters: data.meters, readings: data.readings, billingPeriods: data.billingPeriods.slice() };
  const existingKeys = new Set(data.billingPeriods.map(b => b.sparte + '|' + b.from + '|' + b.to));
  const seen = {};
  const res = { accepted: [], replacedIds: [], errors: parsed.errors.slice(), warnings: [], skipped: 0, duplicates: 0 };
  const rows = parsed.rows.slice().sort((a, b) =>
    a.cand.from < b.cand.from ? -1 : a.cand.from > b.cand.from ? 1 : a.line - b.line);
  rows.forEach(row => {
    const key = row.cand.sparte + '|' + row.cand.from + '|' + row.cand.to;
    if (seen[key]) {
      res.errors.push({ line: row.line, msg: 'Doppelt in der Datei (gleiche Sparte und gleicher Zeitraum wie Zeile ' + seen[key] + ').' });
      return;
    }
    seen[key] = row.line;
    if (existingKeys.has(key)) {
      res.duplicates++;
      if (mode === 'skip') { res.skipped++; return; }
    }
    const chk = EA.checkBillingPeriod(work, row.cand, { today: today });
    if (chk.errors.length) { res.errors.push({ line: row.line, msg: chk.errors.join(' ') }); return; }
    chk.warnings.forEach(w => res.warnings.push({ line: row.line, msg: w }));
    if (chk.duplicate) {
      work.billingPeriods.splice(work.billingPeriods.indexOf(chk.duplicate), 1);
      res.replacedIds.push(chk.duplicate.id);
    }
    const bp = Object.assign({ id: EA.newId('b') }, row.cand, { note: row.note, source: 'import', importId: importId });
    work.billingPeriods.push(bp);
    res.accepted.push(bp);
  });
  res.errors.sort((a, b) => a.line - b.line);
  res.warnings.sort((a, b) => a.line - b.line);
  return res;
};

/* =====================================================================
   Phase 4: Auswertung (Lastenheft 7.1), Vorjahresvergleich, CSV-Export (8)
   ===================================================================== */

/** Sparten des Dashboards: die vier Sparten und „Strom netto“ (Festlegung 29, nur Euro). */
EA.DASH_SPARTEN = ['strom', 'einspeisung', 'net', 'gas', 'wasser'];
EA.DASH_LABEL = { strom: 'Strom-Netzbezug', einspeisung: 'Einspeisung', net: 'Strom netto', gas: 'Gas', wasser: 'Wasser' };

/** Erster Tag ohne Daten (exklusives Ende) für eine Dashboard-Sparte, oder null.
 *  „Strom netto“ braucht Netzbezug und Einspeisung, daher das frühere Ende von beiden. */
EA.dashDataEnd = function (data, sparte) {
  if (sparte === 'net') {
    const a = EA.dataRange(data, 'strom'), b = EA.dataRange(data, 'einspeisung');
    if (!a || !b) return null;
    return a.to < b.to ? a.to : b.to;
  }
  const r = EA.dataRange(data, sparte);
  return r ? r.to : null;
};

/** Wert eines Zeitfensters [fromIso, toIso) in der gewählten Ansicht.
 *  view 'qty': Menge (Gas in kWh, zusätzlich m³), view 'eur': Kosten bzw. Erlös.
 *  complete: alle Tage des Fensters haben Daten (und Preise bzw. Gas-Umrechnung). */
EA.windowValue = function (data, sparte, view, fromIso, toIso) {
  const days = EA.dayNumber(toIso) - EA.dayNumber(fromIso);
  if (sparte === 'net') {
    const a = EA.periodValues(data, 'strom', fromIso, toIso), b = EA.periodValues(data, 'einspeisung', fromIso, toIso);
    const covered = Math.min(a.covered, b.covered);
    return { days: days, covered: covered, value: covered ? a.cost - b.cost : null, qty: null,
      complete: days > 0 && a.covered === days && b.covered === days && !a.missingPrice && !b.missingPrice,
      missingPrice: a.missingPrice + b.missingPrice };
  }
  const s = EA.periodValues(data, sparte, fromIso, toIso);
  let value = null, known = s.covered;
  if (s.covered) {
    if (view === 'eur') { value = s.cost; known = s.covered - s.missingPrice; }
    else if (sparte === 'gas') { value = s.kwh; known = s.kwhKnown; }
    else { value = s.qty; known = s.qtyKnown; }
  }
  return { days: days, covered: s.covered, value: value, qty: sparte === 'gas' && s.qtyKnown ? s.qty : null,
    complete: days > 0 && s.covered === days && known === days, missingPrice: s.missingPrice };
};

/** Vergleich eines Zeitraums [fromIso, toIso) mit dem gleich langen Vorjahreszeitraum (7.1, Festlegung 11).
 *  Laufende Zeiträume werden nur bis zum Ende der Daten (letzte Ablesung) verglichen.
 *  status: 'ok' | 'noCurrent' | 'currentIncomplete' | 'noPrev' | 'prevIncomplete'
 *  until: Datum der letzten Ablesung, wenn der Zeitraum abgeschnitten wurde, sonst null. */
EA.compareWindow = function (data, sparte, view, fromIso, toIso, dataEnd) {
  if (dataEnd === undefined) dataEnd = EA.dashDataEnd(data, sparte);
  let curTo = toIso, until = null;
  if (dataEnd && dataEnd > fromIso && dataEnd < toIso) { curTo = dataEnd; until = dataEnd; }
  const hasCur = !!dataEnd && dataEnd > fromIso;
  const prevFrom = EA.shiftYears(fromIso, -1), prevTo = EA.shiftYears(hasCur ? curTo : toIso, -1);
  const cur = hasCur ? EA.windowValue(data, sparte, view, fromIso, curTo) : null;
  const prev = EA.windowValue(data, sparte, view, prevFrom, prevTo);
  const r = { from: fromIso, to: curTo, until: until, prevFrom: prevFrom, prevTo: prevTo,
    current: cur && cur.covered ? cur : null, prev: prev.covered ? prev : null, diff: null, pct: null };
  if (!r.current) r.status = 'noCurrent';
  else if (!cur.complete) r.status = 'currentIncomplete';
  else if (!r.prev) r.status = 'noPrev';
  else if (!prev.complete) r.status = 'prevIncomplete';
  else r.status = 'ok';
  if (r.status === 'ok') {
    r.diff = cur.value - prev.value;
    r.pct = prev.value !== 0 ? r.diff / Math.abs(prev.value) * 100 : null;
  }
  return r;
};

/** Bewertung einer Differenz (Farbregel 7.1): mehr ist schlecht (rot), weniger gut (grün);
 *  bei der Einspeisung umgekehrt. Gibt 'bad', 'good' oder 'same' zurück. */
EA.diffTone = function (sparte, diff) {
  if (diff === null || Math.abs(diff) < 1e-9) return 'same';
  const more = diff > 0;
  return (sparte === 'einspeisung' ? !more : more) ? 'bad' : 'good';
};

/** Zwölf Monatsvergleiche eines Jahres für Grafik und Tabelle. */
EA.monthlyCompare = function (data, sparte, view, year) {
  const end = EA.dashDataEnd(data, sparte);
  const out = [];
  for (let m = 1; m <= 12; m++) {
    const [f, t] = EA.monthRange(year, m);
    out.push(Object.assign({ month: m }, EA.compareWindow(data, sparte, view, f, t, end)));
  }
  return out;
};

/** Jahre, für die eine Auswertung möglich ist: vom ersten Datenjahr bis zum Jahr von today. */
EA.dataYears = function (data, todayIso) {
  let first = Number(todayIso.slice(0, 4));
  EA.SPARTEN.forEach(sp => {
    const r = EA.dataRange(data, sp);
    if (r) first = Math.min(first, Number(r.from.slice(0, 4)));
  });
  const ys = [];
  for (let y = first; y <= Number(todayIso.slice(0, 4)); y++) ys.push(y);
  return ys;
};

/** CSV-Export Monatsauswertung (Lastenheft 8, Festlegung 30): eine Zeile je Monat und Sparte mit Daten. */
EA.MONTHLY_CSV_COLUMNS = ['Jahr', 'Monat', 'Sparte', 'Menge', 'Einheit', 'Gas m³', 'Arbeitspreis €', 'Grundpreis €',
  'Kosten bzw. Erlös €', 'Tage mit Daten', 'Tage ohne Preis'];

EA.monthlyExportRows = function (data, todayIso) {
  const rows = [EA.MONTHLY_CSV_COLUMNS];
  const r2 = v => EA.csvNumber(Math.round(v * 100) / 100);
  EA.dataYears(data, todayIso).forEach(y => {
    const per = {};
    EA.SPARTEN.forEach(sp => { per[sp] = EA.monthlyValues(data, sp, y); });
    for (let m = 1; m <= 12; m++) {
      EA.SPARTEN.forEach(sp => {
        const s = per[sp][m - 1];
        if (!s.covered) return;
        const meter = EA.meterForSparte(data, sp);
        const dec = meter ? meter.decimals : 3;
        const rq = v => EA.csvNumber(Number(v.toFixed(dec)));
        const gas = sp === 'gas';
        const qty = gas ? (s.kwhKnown ? EA.csvNumber(Math.round(s.kwh)) : '') : (s.qtyKnown ? rq(s.qty) : '');
        const split = s.amountDays === 0;   // Aufteilung nur, wenn kein Rechnungsbetrag enthalten ist
        rows.push([String(y), EA.pad2(m), EA.SPARTE_LABEL[sp], qty, gas ? 'kWh' : (meter ? meter.unit : ''),
          gas && s.qtyKnown ? rq(s.qty) : '', split ? r2(s.work) : '', split ? r2(s.base) : '', r2(s.cost),
          String(s.covered), String(s.missingPrice)]);
      });
    }
  });
  return rows;
};

/* ---------- Erweiterungen des Dashboards (Festlegungen 31–36) ---------- */

/** Effektiver Preis (Festlegung 34): Kosten inkl. Grundpreis je Mengeneinheit.
 *  Strom, Gas (je kWh) und Einspeisung in ct/kWh, Wasser in €/m³. null, wenn nicht sinnvoll. */
EA.effectivePrice = function (sparte, cost, qty) {
  if (sparte === 'net' || cost === null || qty === null || !(qty > 0)) return null;
  return sparte === 'wasser' ? cost / qty : cost / qty * 100;
};
EA.effectiveUnit = function (sparte) { return sparte === 'wasser' ? '€/m³' : 'ct/kWh'; };

/** Menge und Euro eines Fensters zusammen (für Kostenlinie und effektiven Preis). */
EA.windowBoth = function (data, sparte, fromIso, toIso) {
  const q = EA.windowValue(data, sparte, 'qty', fromIso, toIso);
  const e = EA.windowValue(data, sparte, 'eur', fromIso, toIso);
  return { qty: q.value, eur: e.value, qtyComplete: q.complete, eurComplete: e.complete, covered: q.covered, days: q.days,
    m3: q.qty, price: e.complete && q.complete ? EA.effectivePrice(sparte, e.value, q.value) : null };
};

/** Mehrjahresansicht (Festlegung 33): je Jahr Menge, Euro, effektiver Preis.
 *  Das laufende Jahr geht bis zum Ende der Daten (until). complete: ganzes Jahr mit Daten und Preisen. */
EA.yearSeries = function (data, sparte, todayIso) {
  const end = EA.dashDataEnd(data, sparte);
  return EA.dataYears(data, todayIso).map(y => {
    const from = y + '-01-01', to = (y + 1) + '-01-01';
    let wTo = to, until = null;
    if (end && end > from && end < to) { wTo = end; until = end; }
    const b = (!end || end <= from) ? null : EA.windowBoth(data, sparte, from, wTo);
    return { year: y, until: until, values: b && b.covered ? b : null,
      complete: !!(b && b.covered && !until && b.qtyComplete && (sparte === 'net' || b.eurComplete)) };
  });
};

/** Abschlags-Check (Festlegung 35): kumulierte Kosten je Tag im laufenden Abrechnungszeitraum
 *  (ist bzw. hochgerechnet wie 5.6) und kumulierte Abschläge. */
EA.cycleTimeline = function (data, sparte, todayIso) {
  const f = EA.forecast(data, sparte, todayIso);
  if (!f.ok) return f;
  let sum = 0;
  const cost = f.days.map(d => { sum += d.cost; return { date: d.date, total: sum, kind: d.kind }; });
  let paid = 0;
  const payments = f.payments.map(p => { paid += p.amount; return { date: p.date, total: paid }; });
  return { ok: true, cycle: f.cycle, lastReading: f.lastReading, cost: cost, payments: payments, forecast: f };
};

/** Rekorde (Festlegung 36): höchster und niedrigster vollständiger Monat seit Beginn in der Ansicht. */
EA.records = function (data, sparte, view, todayIso) {
  let max = null, min = null;
  EA.dataYears(data, todayIso).forEach(y => {
    for (let m = 1; m <= 12; m++) {
      const [f, t] = EA.monthRange(y, m);
      const v = EA.windowValue(data, sparte, view, f, t);
      if (!v.complete) continue;
      if (!max || v.value > max.value) max = { year: y, month: m, value: v.value };
      if (!min || v.value < min.value) min = { year: y, month: m, value: v.value };
    }
  });
  return { max: max, min: min };
};

/* ---------- Heizperiode und Achsen (Festlegungen 37–39) ---------- */

/** Heizperioden aus den Gas-Abschlägen (nur vollständige Angaben): [{ start, end }] (end einschließlich). */
EA.heatingPeriods = function (data) {
  const seen = new Set(), out = [];
  data.advances.filter(a => a.sparte === 'gas' && EA.isIsoDate(a.heatStart) && EA.isIsoDate(a.heatEnd) && a.heatEnd >= a.heatStart)
    .forEach(a => {
      const k = a.heatStart + '|' + a.heatEnd;
      if (!seen.has(k)) { seen.add(k); out.push({ start: a.heatStart, end: a.heatEnd }); }
    });
  return out.sort((a, b) => a.start < b.start ? -1 : 1);
};

/** Überschneidet [fromIso, toExclusive) eine Heizperiode? */
EA.inHeating = function (periods, fromIso, toExclusive) {
  return periods.some(p => p.start < toExclusive && p.end >= fromIso);
};

/** Vorbelegung der Heizperiode (Festlegung 39): 01.11. im Jahr des Abrechnungsbeginns bis 28.02. des Folgejahres. */
EA.defaultHeating = function (periodStartIso, todayIso) {
  const y = Number((EA.isIsoDate(periodStartIso) ? periodStartIso : todayIso).slice(0, 4));
  return { heatStart: y + '-11-01', heatEnd: (y + 1) + '-02-28' };
};

/** Nächster „schöner“ Wert ≥ x (1; 1,2; 1,5; 2; 2,5; 3; 4; 5; 6; 8 × 10^n), z. B. für den Euro-je-Mengeneinheit-Maßstab. */
EA.niceCeil = function (x) {
  if (!(x > 0)) return 1;
  const mag = Math.pow(10, Math.floor(Math.log10(x)));
  const n = x / mag;
  const steps = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
  return steps.find(s => s >= n - 1e-9) * mag;
};

/* ---------- Zweistufige Einspeisevergütung (Festlegung 40) ---------- */

/**
 * Vergütungssatz in ct/kWh. Zweistufig (EEG): Mischsatz anteilig nach Anlagenleistung,
 * z. B. 15 kWp, Grenze 10 kW: (10 × 8,11 + 5 × 7,03) / 15 = 7,75 ct. Ohne Stufe 2 oder Anlage ≤ Grenze: Satz Stufe 1.
 */
EA.feedInRate = function (p) {
  const kwp = p.plantKwp, ct2 = p.feedInCt2;
  const limit = Number.isFinite(p.tierLimitKw) && p.tierLimitKw > 0 ? p.tierLimitKw : 10;
  if (!Number.isFinite(kwp) || !Number.isFinite(ct2) || kwp <= limit) return p.feedInCt;
  return (limit * p.feedInCt + (kwp - limit) * ct2) / kwp;
};