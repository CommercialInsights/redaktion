/**
 * Redaktion + leads – backend för Commercial Insights
 * ----------------------------------------------------
 * Ligger i Google Sheet "Redaktion + leads – CI" (Tillägg → Apps Script).
 * Sidan på GitHub Pages pratar med den här koden via webbappens URL.
 *
 * FÖRSTA GÅNGEN:
 *   1. Kör funktionen  setup  (välj den i listan ovanför koden, tryck Kör).
 *      Den skapar flikarna och ber dig välja en teamkod.
 *   2. Distribuera → Ny distribution → Webbapp
 *        Kör som: Jag   ·   Åtkomst: Alla
 *   3. Kopiera webbappens URL och lägg in den i config.js i repot.
 *
 * VID UPPDATERING AV KODEN:
 *   Distribuera → Hantera distributioner → redigera (pennan) → Version: Ny version.
 *   Då behåller webbappen samma URL.
 */

var TABELLER = {
  artiklar: {
    flik: 'Redaktionsplan',
    kolumner: ['id', 'skapad', 'publikation', 'rubrik', 'kundAmne', 'format', 'planeratDatum',
      'ansvarig', 'typ', 'status', 'klar', 'url', 'publiceradDatum', 'bolag', 'kontakter',
      'tillLeads', 'uppdaterad']
  },
  leads: {
    flik: 'Leads',
    kolumner: ['id', 'skapad', 'artikelId', 'publikation', 'artikelRubrik', 'url', 'publiceradDatum',
      'foretag', 'kontaktNamn', 'kontaktRoll', 'mejl', 'telefon', 'meddelad', 'linkedin', 'ringt',
      'mejlat', 'ansvarig', 'anteckning', 'varm', 'uppdaterad',
      'avvisad']
  },
  varma: {
    flik: 'Varma leads',
    kolumner: ['id', 'skapad', 'leadId', 'foretag', 'kontaktNamn', 'kontaktRoll', 'publikation',
      'artikelRubrik', 'steg', 'belopp', 'nastaSteg', 'nastaDatum', 'ansvarig', 'anteckning', 'uppdaterad']
  },
  kunder: {
    flik: 'Kunder',
    kolumner: ['id', 'skapad', 'kund', 'kontakt', 'mejl', 'telefon', 'kanal', 'saljare', 'underlag',
      'senasteAktivitet', 'medverkan', 'notering', 'artikelUrler', 'sajtbesok', 'linkedinVisningar',
      'skickaRapport', 'rapportSkickad', 'bearbetas', 'belopp', 'nastaSteg', 'nastaDatum', 'uppdaterad',
      'lage']
  },
  prospekt: {
    flik: 'Prospekt',
    kolumner: ['id', 'skapad', 'kalla', 'datum', 'rubrik', 'url', 'bolag', 'sajt', 'kontaktText',
      'pmAntal', 'nyhetsAntal', 'synlighet', 'mejlat', 'tillLeads', 'dold', 'uppdaterad']
  },
  sparr: {
    flik: 'Spärrlista',
    kolumner: ['id', 'skapad', 'bolag', 'uppdaterad']
  }
};

// Kolumner som lagras som sant/falskt
var BOOL = ['dold', 'klar', 'tillLeads', 'meddelad', 'linkedin', 'ringt', 'mejlat', 'varm', 'skickaRapport', 'rapportSkickad', 'bearbetas'];

var DOMANER = {
  'hallbaromstallning.se': 'HO',
  'dagensmedarbetare.se': 'DM',
  'dagensrapport.se': 'DR',
  'lokalpolitiker.se': 'LP'
};

/* ============================== SETUP ============================== */

function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(TABELLER).forEach(function (namn) {
    var t = TABELLER[namn];
    var sh = ss.getSheetByName(t.flik) || ss.insertSheet(t.flik);
    sh.getRange(1, 1, 1, t.kolumner.length).setValues([t.kolumner]).setFontWeight('bold');
    sh.setFrozenRows(1);
  });
  // Ta bort standardfliken om den är tom
  var std = ss.getSheetByName('Blad1') || ss.getSheetByName('Sheet1');
  if (std && std.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(std);

  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('TEAMKOD')) {
    var ui = SpreadsheetApp.getUi();
    var svar = ui.prompt('Teamkod', 'Välj en kod som du, Kalle, Johan och Andreas anger första gången de öppnar verktyget:', ui.ButtonSet.OK);
    var kod = (svar.getResponseText() || '').trim();
    if (kod) props.setProperty('TEAMKOD', kod);
  }
  SpreadsheetApp.getActive().toast('Klart! Flikarna är skapade.');
}

/**
 * Spara inloggningen till WordPress (applikationslösenord) för publiceringsverktyget.
 * Enklast: Projektinställningar (kugghjulet) → Skriptegenskaper → lägg till
 *   WP_HO_USER, WP_HO_PASS, WP_DM_USER, WP_DM_PASS, WP_DR_USER, WP_DR_PASS.
 * Alternativ: kör den här funktionen med Kör (inte Felsök) och svara i kalkylarkets flik. Lösenorden sparas i Script Properties och syns aldrig på GitHub
 * eller i webbläsaren. Tryck Avbryt för en sajt du inte vill ändra.
 */
function sparaWordPress() {
  var ui = SpreadsheetApp.getUi();
  var props = PropertiesService.getScriptProperties();
  var sparade = [];
  Object.keys(WP_SAJTER).forEach(function (s) {
    var namn = WP_SAJTER[s].namn;
    var u = ui.prompt(namn + ' – användarnamn', 'Användarnamnet på WordPress-kontot (t.ex. Redaktor). Avbryt = hoppa över ' + namn + '.', ui.ButtonSet.OK_CANCEL);
    if (u.getSelectedButton() !== ui.Button.OK || !u.getResponseText().trim()) return;
    var l = ui.prompt(namn + ' – applikationslösenord', 'Klistra in applikationslösenordet för ' + u.getResponseText().trim() + '.', ui.ButtonSet.OK_CANCEL);
    if (l.getSelectedButton() !== ui.Button.OK || !l.getResponseText().trim()) return;
    props.setProperty('WP_' + s.toUpperCase() + '_USER', u.getResponseText().trim());
    props.setProperty('WP_' + s.toUpperCase() + '_PASS', l.getResponseText().trim());
    sparade.push(namn);
  });
  ui.alert(sparade.length ? 'Sparat för: ' + sparade.join(', ') + '.' : 'Inget ändrades.');
}

/** Testar inloggningen mot alla sajter. Resultatet visas i Körningsloggen. */
function testaWordPress() {
  Object.keys(WP_SAJTER).forEach(function (s) {
    var namn = WP_SAJTER[s].namn;
    var a = wpAuth_(s);
    if (!a) { console.log(namn + ': ingen inloggning sparad (WP_' + s.toUpperCase() + '_USER / _PASS saknas)'); return; }
    try {
      var r = UrlFetchApp.fetch(WP_SAJTER[s].api + '/users/me?context=edit', { headers: { Authorization: a }, muteHttpExceptions: true });
      var k = r.getResponseCode();
      if (k !== 200) { console.log(namn + ': FEL ' + k + ' – ' + r.getContentText().slice(0, 150)); return; }
      var u = JSON.parse(r.getContentText());
      console.log(namn + ': OK – inloggad som ' + u.name + ' (' + (u.roles || []).join(', ') + ')');
    } catch (e) {
      console.log(namn + ': kunde inte nås – ' + e.message);
    }
  });
}

/** Byt teamkod i efterhand: kör den här funktionen. */
function bytTeamkod() {
  var ui = SpreadsheetApp.getUi();
  var svar = ui.prompt('Ny teamkod', 'Ange ny kod:', ui.ButtonSet.OK_CANCEL);
  if (svar.getSelectedButton() === ui.Button.OK && svar.getResponseText().trim()) {
    PropertiesService.getScriptProperties().setProperty('TEAMKOD', svar.getResponseText().trim());
    ui.alert('Teamkoden är bytt.');
  }
}

/* ============================== WEBBAPP ============================== */

function doGet(e) {
  return hantera_(e.parameter || {});
}

function doPost(e) {
  var data = {};
  try { data = JSON.parse(e.postData.contents); } catch (err) { return svara_({ ok: false, fel: 'Ogiltig förfrågan' }); }
  return hantera_(data);
}

function hantera_(req) {
  try {
    var kod = PropertiesService.getScriptProperties().getProperty('TEAMKOD');
    if (!kod || req.kod !== kod) return svara_({ ok: false, fel: 'fel_kod' });

    switch (req.action) {
      case 'ping': return svara_({ ok: true });
      case 'list': return svara_({ ok: true, data: listaAllt_() });
      case 'add': return svara_({ ok: true, rad: medLas_(function () { return laggTill_(req.tabell, req.rad); }) });
      case 'addMany': return svara_({ ok: true, rader: medLas_(function () {
        return (req.rader || []).map(function (r) { return laggTill_(req.tabell, r); });
      }) });
      case 'update': return svara_({ ok: true, rad: medLas_(function () { return uppdatera_(req.tabell, req.id, req.andringar); }) });
      case 'delete': medLas_(function () { taBort_(req.tabell, req.id); }); return svara_({ ok: true });
      case 'tillLeads': return svara_({ ok: true, rader: medLas_(function () { return tillLeads_(req.id); }) });
      case 'tillVarm': return svara_({ ok: true, rad: medLas_(function () { return tillVarm_(req.id, req.steg); }) });
      case 'hamta': return svara_({ ok: true, artiklar: hamtaMeta_(req.urls || []) });
      case 'publicera': return svara_(publicera_(req));
      case 'hamtaProspekt': return svara_({ ok: true, nya: hamtaProspekt() });
      default: return svara_({ ok: false, fel: 'Okänd åtgärd' });
    }
  } catch (err) {
    return svara_({ ok: false, fel: String(err && err.message || err) });
  }
}

function svara_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function medLas_(fn) {
  var las = LockService.getScriptLock();
  las.waitLock(20000);
  try { return fn(); } finally { las.releaseLock(); }
}

/* ============================== DATA ============================== */

function flik_(tabell) {
  var t = TABELLER[tabell];
  if (!t) throw new Error('Okänd tabell: ' + tabell);
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(t.flik);
  if (!sh && (tabell === 'kunder' || tabell === 'prospekt' || tabell === 'sparr')) {
    // Fliken skapas automatiskt första gången
    sh = ss.insertSheet(t.flik);
    sh.getRange(1, 1, 1, t.kolumner.length).setValues([t.kolumner]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  if (!sh) throw new Error('Fliken "' + t.flik + '" saknas – kör setup.');
  // Nya kolumner läggs till sist – se till att rubrikraden är med
  if (sh.getLastColumn() < t.kolumner.length) {
    sh.getRange(1, 1, 1, t.kolumner.length).setValues([t.kolumner]).setFontWeight('bold');
  }
  return { sh: sh, kol: t.kolumner };
}

function lasRader_(tabell) {
  var f = flik_(tabell);
  var n = f.sh.getLastRow() - 1;
  if (n < 1) return [];
  var varden = f.sh.getRange(2, 1, n, f.kol.length).getValues();
  return varden.map(function (rad) {
    var o = {};
    f.kol.forEach(function (k, i) {
      var v = rad[i];
      if (v instanceof Date) v = Utilities.formatDate(v, 'Europe/Stockholm', 'yyyy-MM-dd');
      if (BOOL.indexOf(k) >= 0) v = v === true || v === 'TRUE' || v === 'true';
      o[k] = v;
    });
    return o;
  }).filter(function (o) { return o.id; });
}

function listaAllt_() {
  try { gorAllaPublicerade_(); } catch (e) {}
  // Prospekt: bara de senaste 30 dagarna och inte dolda, så att sidan laddar snabbt
  var grans = Utilities.formatDate(new Date(Date.now() - 30 * 86400000), 'Europe/Stockholm', 'yyyy-MM-dd');
  var prospekt = lasRader_('prospekt').filter(function (p) { return !p.dold && String(p.datum || p.skapad) >= grans; });
  return { artiklar: lasRader_('artiklar'), leads: lasRader_('leads'), varma: lasRader_('varma'), kunder: lasRader_('kunder'),
    prospekt: prospekt, sparr: lasRader_('sparr') };
}

function tillCell_(k, v) {
  if (BOOL.indexOf(k) >= 0) return v === true || v === 'true';
  if (v === undefined || v === null) return '';
  if (typeof v === 'object') return JSON.stringify(v);
  // Hindra att Sheets tolkar text som formel
  if (typeof v === 'string' && /^[=+\-@]/.test(v)) return "'" + v;
  return v;
}

function laggTill_(tabell, rad) {
  var f = flik_(tabell);
  rad = rad || {};
  rad.id = rad.id || Utilities.getUuid().slice(0, 8);
  rad.skapad = rad.skapad || nu_();
  rad.uppdaterad = nu_();
  f.sh.appendRow(f.kol.map(function (k) { return tillCell_(k, rad[k]); }));
  return rad;
}

function hittaRad_(f, id) {
  var n = f.sh.getLastRow() - 1;
  if (n < 1) return -1;
  var ids = f.sh.getRange(2, 1, n, 1).getValues();
  for (var i = 0; i < ids.length; i++) if (String(ids[i][0]) === String(id)) return i + 2;
  return -1;
}

function uppdatera_(tabell, id, andringar) {
  var f = flik_(tabell);
  var r = hittaRad_(f, id);
  if (r < 0) throw new Error('Raden finns inte längre');
  andringar = andringar || {};
  andringar.uppdaterad = nu_();
  Object.keys(andringar).forEach(function (k) {
    var c = f.kol.indexOf(k);
    if (c > 0) f.sh.getRange(r, c + 1).setValue(tillCell_(k, andringar[k]));
  });
  var rad = f.sh.getRange(r, 1, 1, f.kol.length).getValues()[0];
  var o = {};
  f.kol.forEach(function (k, i) { o[k] = rad[i] instanceof Date ? Utilities.formatDate(rad[i], 'Europe/Stockholm', 'yyyy-MM-dd') : rad[i]; });
  return o;
}

function taBort_(tabell, id) {
  var f = flik_(tabell);
  var r = hittaRad_(f, id);
  if (r > 0) f.sh.deleteRow(r);
}

function nu_() {
  return Utilities.formatDate(new Date(), 'Europe/Stockholm', "yyyy-MM-dd'T'HH:mm:ss");
}

/** Allt i planen är publicerat: rättar rader som har annan status eller saknar datum. */
function gorAllaPublicerade_() {
  var f = flik_('artiklar');
  var n = f.sh.getLastRow() - 1;
  if (n < 1) return;
  var cS = f.kol.indexOf('status'), cD = f.kol.indexOf('publiceradDatum'), cSk = f.kol.indexOf('skapad');
  if (cS < 0 || cD < 0) return;
  var varden = f.sh.getRange(2, 1, n, f.kol.length).getValues();
  varden.forEach(function (rad, i) {
    if (!rad[0]) return;
    if (rad[cS] !== 'Publicerad') f.sh.getRange(i + 2, cS + 1).setValue('Publicerad');
    if (!rad[cD]) {
      var sk = rad[cSk];
      var d = sk instanceof Date ? Utilities.formatDate(sk, 'Europe/Stockholm', 'yyyy-MM-dd') : String(sk || '').slice(0, 10);
      if (d) f.sh.getRange(i + 2, cD + 1).setValue(d);
    }
  });
}

/* ============================== FLÖDET ============================== */

/** "→ Leads": gör artikelns kontaktpersoner till rader på Leads-fliken. */
function tillLeads_(artikelId) {
  var artikel = lasRader_('artiklar').filter(function (a) { return String(a.id) === String(artikelId); })[0];
  if (!artikel) throw new Error('Artikeln finns inte');
  if (artikel.typ === 'Betald') throw new Error('Betalda artiklar går inte vidare till Leads');

  var kontakter = [];
  try { kontakter = JSON.parse(artikel.kontakter || '[]'); } catch (e) { kontakter = []; }
  if (!kontakter.length) kontakter = [{}]; // en tom rad att fylla i på Leads-fliken

  var bolag = String(artikel.bolag || '').split(',').map(function (s) { return s.trim(); }).filter(String);
  var nya = kontakter.map(function (k) {
    return laggTill_('leads', {
      artikelId: artikel.id,
      publikation: artikel.publikation,
      artikelRubrik: artikel.rubrik,
      url: artikel.url,
      publiceradDatum: artikel.publiceradDatum,
      foretag: k.foretag || bolag[0] || artikel.kundAmne || '',
      kontaktNamn: k.namn || '',
      kontaktRoll: k.roll || '',
      mejl: k.mejl || '',
      telefon: k.telefon || '',
      ansvarig: artikel.ansvarig
    });
  });
  uppdatera_('artiklar', artikel.id, { tillLeads: true });
  return nya;
}

/** "→ Varm": gör en lead till ett kort på Varma leads. */
function tillVarm_(leadId, steg) {
  var lead = lasRader_('leads').filter(function (l) { return String(l.id) === String(leadId); })[0];
  if (!lead) throw new Error('Leaden finns inte');
  var rad = laggTill_('varma', {
    leadId: lead.id,
    foretag: lead.foretag,
    kontaktNamn: lead.kontaktNamn,
    kontaktRoll: lead.kontaktRoll,
    publikation: lead.publikation,
    artikelRubrik: lead.artikelRubrik,
    steg: steg || 'Möte bokat',
    ansvarig: lead.ansvarig
  });
  uppdatera_('leads', lead.id, { varm: true });
  return rad;
}

/* ============================== HÄMTA FRÅN LÄNK ============================== */

/** Hämtar rubrik, datum och publikation för en eller flera länkar. */
function hamtaMeta_(urls) {
  var befintliga = {};
  lasRader_('artiklar').forEach(function (a) { if (a.url) befintliga[normUrl_(a.url)] = a.rubrik || true; });

  var unika = [];
  urls.forEach(function (u) {
    u = String(u || '').trim();
    if (/^https?:\/\//i.test(u) && unika.indexOf(u) < 0) unika.push(u);
  });

  var svar = UrlFetchApp.fetchAll(unika.map(function (u) {
    return { url: u, muteHttpExceptions: true, followRedirects: true,
      headers: { 'User-Agent': 'Mozilla/5.0 (CI Redaktion)' } };
  }));

  return unika.map(function (u, i) {
    var res = { url: u, publikation: publikationFranUrl_(u), finnsRedan: !!befintliga[normUrl_(u)] };
    try {
      var kod = svar[i].getResponseCode();
      if (kod >= 400) { res.fel = 'Sidan svarade ' + kod; return res; }
      var html = svar[i].getContentText();
      res.rubrik = rensa_(meta_(html, 'og:title') || tagg_(html, 'title'))
        .replace(/\s*[|–-]\s*(Hållbar Omställning|Dagens Medarbetare|Dagens Rapport).*$/i, '');
      var datum = meta_(html, 'article:published_time') || jsonLdDatum_(html);
      if (datum) res.publiceradDatum = String(datum).slice(0, 10);
    } catch (e) {
      res.fel = 'Kunde inte läsa sidan';
    }
    return res;
  });
}

function publikationFranUrl_(u) {
  var m = String(u).match(/^https?:\/\/(?:www\.)?([^\/:]+)/i);
  return m ? (DOMANER[m[1].toLowerCase()] || '') : '';
}

function normUrl_(u) {
  return String(u).trim().toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
}

function meta_(html, prop) {
  var re1 = new RegExp('<meta[^>]+(?:property|name)=["\']' + prop + '["\'][^>]*content=["\']([^"\']*)["\']', 'i');
  var re2 = new RegExp('<meta[^>]+content=["\']([^"\']*)["\'][^>]*(?:property|name)=["\']' + prop + '["\']', 'i');
  var m = html.match(re1) || html.match(re2);
  return m ? m[1] : '';
}

function tagg_(html, namn) {
  var m = html.match(new RegExp('<' + namn + '[^>]*>([\\s\\S]*?)</' + namn + '>', 'i'));
  return m ? m[1] : '';
}

function jsonLdDatum_(html) {
  var m = html.match(/"datePublished"\s*:\s*"([^"]+)"/);
  return m ? m[1] : '';
}

function rensa_(s) {
  return String(s || '')
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'")
    .replace(/&#8211;|&ndash;/g, '–').replace(/&#8212;|&mdash;/g, '—')
    .replace(/&#8217;|&rsquo;/g, '’').replace(/&#8220;|&#8221;|&ldquo;|&rdquo;/g, '"')
    .replace(/&nbsp;/g, ' ').replace(/&#(\d+);/g, function (_, n) { return String.fromCharCode(n); })
    .replace(/&#x([0-9a-f]+);/gi, function (_, n) { return String.fromCharCode(parseInt(n, 16)); })
    .replace(/&(a|o|A|O)uml;/g, function (_, b) { return { a: 'ä', o: 'ö', A: 'Ä', O: 'Ö' }[b]; })
    .replace(/&aring;/g, 'å').replace(/&Aring;/g, 'Å').replace(/&eacute;/g, 'é').replace(/&Eacute;/g, 'É')
    .replace(/&uuml;/g, 'ü').replace(/&middot;/g, '·').replace(/&bull;/g, '•').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ').trim();
}


/* ============================== PUBLICERA TILL WORDPRESS ============================== */
/* Publiceringsverktyget (rapportering/publicera.html) skickar artiklar hit. Lösenorden till
 * WordPress ligger i Script Properties (kör sparaWordPress) och lämnar aldrig Google. */

var WP_SAJTER = {
  ho: { namn: 'Hållbar Omställning', api: 'https://hallbaromstallning.se/wp-json/wp/v2', pub: 'HO' },
  dm: { namn: 'Dagens Medarbetare', api: 'https://dagensmedarbetare.se/wp-json/wp/v2', pub: 'DM' },
  dr: { namn: 'Dagens Rapport', api: 'https://dagensrapport.se/wp-json/wp/v2', pub: 'DR' },
  lp: { namn: 'Lokalpolitiker', api: 'https://lokalpolitiker.se/wp-json/wp/v2', pub: 'LP' }
};

/* Lokalpolitiker: formatet (Reportage, Tre snabba, Debatt, Krönika) letas upp på sajten.
 * Finns en egen inläggstyp med det namnet används den, annars ett vanligt inlägg i rätt kategori.
 * Kör visaLokalpolitiker för att se vad sajten har. */
var LP_FORMAT = {
  'Reportage':  ['reportage', 'report', 'reportages'],
  'Tre snabba': ['tre-snabba', 'tre_snabba', 'tresnabba', 'quick-three', 'quick_three'],
  'Debatt':     ['debatt', 'debate', 'debatter', 'debattartikel'],
  'Krönika':    ['kronika', 'kronikor', 'chronicle', 'chronicles', 'kronikan']
};

function lpNorm_(t) {
  return String(t || '').toLowerCase().replace(/[åä]/g, 'a').replace(/ö/g, 'o').replace(/é/g, 'e')
    .replace(/&amp;/g, '&').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function lpMal_(format) {
  var nycklar = LP_FORMAT[format];
  if (!nycklar) throw new Error('Okänt format för Lokalpolitiker: ' + format);
  var cache = CacheService.getScriptCache();
  var cKey = 'lpmal_' + lpNorm_(format);
  var c = cache.get(cKey);
  if (c) return JSON.parse(c);
  var traff = function (txt) { var n = lpNorm_(txt); return n && nycklar.indexOf(n) >= 0; };

  var mal = { endpoint: 'posts', kategori: null, typ: '' };
  // 1. Egen inläggstyp?
  var typer = wpFetch_('lp', '/types') || {};
  Object.keys(typer).forEach(function (k) {
    var t = typer[k];
    if (mal.typ || !t.rest_base || ['post', 'page', 'attachment'].indexOf(k) >= 0) return;
    if (traff(k) || traff(t.rest_base) || traff(t.slug) || traff(t.name)) {
      mal.endpoint = t.rest_base; mal.typ = k; mal.taxonomier = t.taxonomies || [];
    }
  });
  // 2. Kategori (om inläggstypen har kategorier)
  if (!mal.typ || (mal.taxonomier || []).indexOf('category') >= 0) {
    var kat = wpFetch_('lp', '/categories?per_page=100&hide_empty=false') || [];
    var k2 = kat.filter(function (k) { return traff(k.slug) || traff(k.name); })[0];
    if (k2) mal.kategori = k2.id;
  }
  // 3. Annan taxonomi på vanliga inlägg (t.ex. Artikeltyp: Reportage)?
  if (!mal.typ && !mal.kategori) {
    var tax = wpFetch_('lp', '/taxonomies?type=post') || {};
    Object.keys(tax).forEach(function (k) {
      if (mal.tax || ['category', 'post_tag', 'post_format'].indexOf(k) >= 0 || !tax[k].rest_base) return;
      try {
        var termer = wpFetch_('lp', '/' + tax[k].rest_base + '?per_page=100&hide_empty=false') || [];
        var t = termer.filter(function (x) { return traff(x.slug) || traff(x.name); })[0];
        if (t) mal.tax = { rest_base: tax[k].rest_base, id: t.id };
      } catch (e) {}
    });
  }
  // 4. Inget hittat: vanligt inlägg (Reportage ligger som nyheter på sajten)
  if (!mal.typ && !mal.kategori && !mal.tax) mal.vanligt = true;
  cache.put(cKey, JSON.stringify(mal), 21600);
  return mal;
}

/* Märkning på Lokalpolitiker: politiker, kommun, region, parti och ämne.
 * Politikern slås upp i registret (skapas aldrig). Kommun, parti och region hämtas från politikern
 * om de inte anges. lp: { politiker: ['Namn, Kommun'], kommun: [], region: [], parti: [], amne: [] } */
var LP_PARTIKORT = { s: 'socialdemokraterna', m: 'moderaterna', sd: 'sverigedemokraterna', c: 'centerpartiet',
  v: 'vansterpartiet', kd: 'kristdemokraterna', l: 'liberalerna', mp: 'miljopartiet' };

function lpSokTerm_(tax, text) {
  var n = lpNorm_(text);
  if (!n) return null;
  var kandidater = [n];
  if (tax === 'parti' && LP_PARTIKORT[n]) kandidater.unshift(LP_PARTIKORT[n]);
  if (tax === 'region') kandidater.push('region-' + n, n.replace(/^region-/, ''));
  for (var i = 0; i < kandidater.length; i++) {
    var r = wpFetch_('lp', '/' + tax + '?slug=' + encodeURIComponent(kandidater[i])) || [];
    if (r[0]) return r[0];
  }
  var sok = String(text).replace(/^region\s+/i, '');
  var hitt = wpFetch_('lp', '/' + tax + '?per_page=50&search=' + encodeURIComponent(sok)) || [];
  return hitt.filter(function (t) { return kandidater.indexOf(lpNorm_(t.name)) >= 0 || kandidater.indexOf(t.slug) >= 0; })[0] || null;
}

function lpSokPolitiker_(text) {
  var delar = String(text).split(',').map(function (x) { return x.trim(); });
  var namn = delar[0], plats = delar.slice(1).join(' ');
  if (!namn) return { fel: 'tomt namn' };
  if (plats) {
    var r = wpFetch_('lp', '/politiker?slug=' + encodeURIComponent(lpNorm_(namn + ' ' + plats))) || [];
    if (r[0]) return { term: r[0] };
  }
  var hitt = (wpFetch_('lp', '/politiker?per_page=50&search=' + encodeURIComponent(namn)) || [])
    .filter(function (t) { return lpNorm_(t.name) === lpNorm_(namn); });
  if (plats) hitt = hitt.filter(function (t) {
    var m = t.meta || {};
    return [m.lp_pol_plats, m.lp_pol_plats_namn, t.slug].some(function (v) { return lpNorm_(v).indexOf(lpNorm_(plats)) >= 0; });
  });
  if (hitt.length === 1) return { term: hitt[0] };
  if (hitt.length > 1) return { fel: hitt.length + ' politiker heter ' + namn + ' – skriv "' + namn + ', Kommun"' };
  return { fel: namn + (plats ? ' i ' + plats : '') + ' finns inte i registret' };
}

function lpMarkera_(lp, post, taxonomier, varningar) {
  if (!lp) return;
  var ut = { politiker: [], kommun: [], region: [], parti: [], amne: [] };
  var har = function (t) { return !taxonomier || taxonomier.indexOf(t) >= 0; };
  var lagg = function (tax, id) { if (id && ut[tax].indexOf(id) < 0) ut[tax].push(id); };
  var fran = { kommun: [], parti: [], region: [] };
  (lp.politiker || []).forEach(function (p) {
    try {
      var s = lpSokPolitiker_(p);
      if (!s.term) { varningar.push('Politiker: ' + s.fel + '. Märk för hand i WordPress.'); return; }
      lagg('politiker', s.term.id);
      var m = s.term.meta || {};
      if (m.lp_pol_plats_typ !== 'region' && m.lp_pol_plats) fran.kommun.push(m.lp_pol_plats);
      if (m.lp_pol_parti) fran.parti.push(m.lp_pol_parti);
      if (m.lp_pol_region) fran.region.push(m.lp_pol_region);
    } catch (e) { varningar.push('Politiker ' + p + ': ' + e.message); }
  });
  ['kommun', 'region', 'parti', 'amne'].forEach(function (tax) {
    var lista = (lp[tax] && lp[tax].length) ? lp[tax] : (fran[tax] || []);
    lista.forEach(function (v) {
      try {
        var t = lpSokTerm_(tax, v);
        if (t) lagg(tax, t.id);
        else if (lp[tax] && lp[tax].length) varningar.push({ kommun: 'Kommun', region: 'Region', parti: 'Parti', amne: 'Ämne' }[tax] + ' "' + v + '" finns inte på sajten.');
      } catch (e) {}
    });
  });
  Object.keys(ut).forEach(function (tax) {
    if (!ut[tax].length) return;
    if (har(tax)) post[tax] = ut[tax];
  });
}

/** Visar Lokalpolitikers inläggstyper och kategorier, och vart varje format hamnar. Resultatet i Körningsloggen. */
function visaLokalpolitiker() {
  var typer = wpFetch_('lp', '/types') || {};
  console.log('Inläggstyper: ' + Object.keys(typer).map(function (k) { return k + ' (' + typer[k].name + ', /' + typer[k].rest_base + ')'; }).join(' · '));
  var kat = wpFetch_('lp', '/categories?per_page=100&hide_empty=false') || [];
  console.log('Kategorier: ' + kat.map(function (k) { return k.name + ' [' + k.id + ', ' + k.slug + ']'; }).join(' · '));
  var tax = wpFetch_('lp', '/taxonomies?type=post') || {};
  Object.keys(tax).forEach(function (k) {
    if (['category', 'post_tag', 'post_format'].indexOf(k) >= 0 || !tax[k].rest_base) return;
    try {
      var termer = wpFetch_('lp', '/' + tax[k].rest_base + '?per_page=30&hide_empty=false') || [];
      console.log('Taxonomi ' + k + ' (' + tax[k].name + ', /' + tax[k].rest_base + '): ' + termer.map(function (t) { return t.name; }).join(', '));
    } catch (e) { console.log('Taxonomi ' + k + ': ' + e.message); }
  });
  Object.keys(LP_FORMAT).forEach(function (f) {
    CacheService.getScriptCache().remove('lpmal_' + lpNorm_(f));
    try { var m = lpMal_(f); console.log(f + ' → /' + m.endpoint + (m.kategori ? ', kategori ' + m.kategori : '') + (m.tax ? ', ' + m.tax.rest_base + ' ' + m.tax.id : '') + (m.vanligt ? ' (vanligt inlägg)' : '')); }
    catch (e) { console.log(f + ' → ' + e.message); }
  });
}
var WP_ENDPOINTS = ['posts', 'featured-article', 'quick-three', 'chronicle', 'report', 'tre-snabba'];

function wpAuth_(sajt) {
  var p = PropertiesService.getScriptProperties();
  var u = p.getProperty('WP_' + sajt.toUpperCase() + '_USER');
  var l = p.getProperty('WP_' + sajt.toUpperCase() + '_PASS');
  return (u && l) ? 'Basic ' + Utilities.base64Encode(u + ':' + l, Utilities.Charset.UTF_8) : '';
}

function wpFetch_(sajt, sokvag, opt) {
  opt = opt || {};
  var params = {
    method: opt.method || 'get',
    headers: Object.assign(wpAuth_(sajt) ? { Authorization: wpAuth_(sajt) } : {}, opt.headers || {}),
    muteHttpExceptions: true
  };
  if (opt.json !== undefined) { params.contentType = 'application/json'; params.payload = JSON.stringify(opt.json); }
  if (opt.blob) { params.payload = opt.blob; params.contentType = opt.blob.getContentType(); }
  var r = UrlFetchApp.fetch(WP_SAJTER[sajt].api + sokvag, params);
  var kod = r.getResponseCode(), text = r.getContentText(), data = null;
  try { data = JSON.parse(text); } catch (e) {}
  if (kod >= 300) {
    var msg = (data && data.message) ? data.message : text.slice(0, 200);
    throw new Error(WP_SAJTER[sajt].namn + ' svarade ' + kod + ': ' + msg);
  }
  return data;
}

/**
 * req: { sajt: 'ho'|'dm'|'dr', endpoint, post: {...WordPress-fält},
 *        bild: { namn, typ, data (base64), titel, alt, bildtext },
 *        bolag: 'Namn' (bara DR: hämtas eller skapas),
 *        redaktion: { ...rad till Redaktionsplan } }
 */
function publicera_(req) {
  var sajt = req.sajt;
  if (!WP_SAJTER[sajt]) return { ok: false, fel: 'Okänd sajt' };
  if (!wpAuth_(sajt)) return { ok: false, fel: 'Inloggningen till ' + WP_SAJTER[sajt].namn + ' saknas. Mikael: kör sparaWordPress i Apps Script.' };
  var post = req.post || {};
  var varningar = [];
  var endpoint = req.endpoint;
  if (sajt === 'lp') {
    var mal = lpMal_(req.lpFormat);
    endpoint = mal.endpoint;
    if (mal.kategori) post.categories = [mal.kategori];
    if (mal.tax) post[mal.tax.rest_base] = [mal.tax.id];
    lpMarkera_(req.lp, post, null, varningar);
    if (mal.vanligt) varningar.push('Sparat som vanligt inlägg. Markera det som ' + req.lpFormat.toLowerCase() + ' i WordPress om sajten kräver det.');
  } else if (WP_ENDPOINTS.indexOf(endpoint) < 0) return { ok: false, fel: 'Okänt format' };


  // 1. Bild
  if (req.bild && req.bild.data) {
    try {
      var blob = Utilities.newBlob(Utilities.base64Decode(req.bild.data), req.bild.typ || 'image/jpeg', req.bild.namn || 'bild.jpg');
      var media = wpFetch_(sajt, '/media', {
        method: 'post', blob: blob,
        headers: { 'Content-Disposition': 'attachment; filename="' + String(req.bild.namn || 'bild.jpg').replace(/"/g, '') + '"' }
      });
      var upd = {};
      if (req.bild.titel) { upd.title = req.bild.titel; upd.alt_text = req.bild.alt || req.bild.titel; }
      if (req.bild.bildtext) { upd.caption = req.bild.bildtext; upd.description = req.bild.bildtext; }
      if (Object.keys(upd).length) { try { wpFetch_(sajt, '/media/' + media.id, { method: 'post', json: upd }); } catch (e) {} }
      post.featured_media = media.id;
    } catch (e) {
      varningar.push('Bilden kunde inte laddas upp: ' + e.message);
    }
  }

  // 2. Bolag (Dagens Rapport)
  if (sajt === 'dr' && req.bolag) {
    try {
      var hitt = wpFetch_(sajt, '/bolag?per_page=20&search=' + encodeURIComponent(req.bolag)) || [];
      var term = hitt.filter(function (t) { return String(t.name).toLowerCase() === String(req.bolag).toLowerCase(); })[0];
      if (!term) term = wpFetch_(sajt, '/bolag', { method: 'post', json: { name: req.bolag } });
      post.bolag = [term.id];
    } catch (e) {
      varningar.push('Bolaget kunde inte kopplas: ' + e.message);
    }
  }

  // 3. Inlägget (alltid utkast)
  post.status = 'draft';
  var skapat = wpFetch_(sajt, '/' + endpoint, { method: 'post', json: post });

  // 4. Redaktion + leads
  var redaktion = false;
  if (req.redaktion) {
    try {
      var rad = req.redaktion;
      rad.publikation = WP_SAJTER[sajt].pub;
      rad.url = skapat.link || '';
      rad.status = 'Publicerad';
      rad.publiceradDatum = Utilities.formatDate(new Date(), 'Europe/Stockholm', 'yyyy-MM-dd');
      rad.wpId = skapat.id;
      medLas_(function () { laggTill_('artiklar', rad); });
      redaktion = true;
    } catch (e) {
      varningar.push('Kunde inte läggas in i Redaktion + leads: ' + e.message);
    }
  }

  return {
    ok: true,
    post: { id: skapat.id, link: skapat.link },
    redigera: WP_SAJTER[sajt].api.replace('/wp-json/wp/v2', '') + '/wp-admin/post.php?action=edit&post=' + skapat.id,
    redaktion: redaktion,
    varningar: varningar
  };
}


/* ============================== PROSPEKT ============================== */
/*
 * Samlar in pressmeddelanden från Via TT och Cision som säljprospekt.
 * Kör  startaProspekt  en gång: då hämtas pressmeddelanden var 30:e minut.
 * Rapporter, insynshandel och stämmor sorteras bort (de går till DR).
 * Stora bolag sorteras bort med PROSPEKT_SPARR nedan och fliken Spärrlista.
 */

var PROSPEKT_KALLOR = [
  { namn: 'Via TT', rss: 'https://via.tt.se/rss/releases/latest' },
  { namn: 'Cision', rss: 'https://news.cision.com/se/ListItems?format=rss' }
];

var PROSPEKT_MAX_PER_KORNING = 25;

// Rubriker som sorteras bort (rapporter, börsmeddelanden m.m. – de hör till DR)
var PROSPEKT_BORT = /delårsrapport|kvartalsrapport|bokslutskommuniké|årsredovisning|årsrapport|hållbarhetsrapport|halvårsrapport|interim report|quarterly report|annual report|year-end report|transaktion|ledande ställning|managers.? transactions|insyn|kallelse|årsstämma|bolagsstämma|annual general meeting|extra stämma|kommuniké från|återköp|share buy.?back|emission|teckningsoptio|teckningsperiod|flaggning|flagging|prospekt|listning|notering på|utdelning|dividend|antal aktier|aktier och röster|total number of shares|valberedning|nomination committee|kursutveckling|finansiell kalender|financial calendar|invites to|bjuder in till presentation|webcast/i;

// Stora bolag vi inte har något att hämta hos. Fyll på här eller i fliken Spärrlista.
var PROSPEKT_SPARR = ['Volvo', 'Ericsson', 'H&M', 'Hennes & Mauritz', 'Atlas Copco', 'Investor', 'ABB', 'AstraZeneca',
  'Sandvik', 'SEB', 'Swedbank', 'Handelsbanken', 'Nordea', 'Essity', 'SCA', 'Skanska', 'SKF', 'Telia', 'Tele2',
  'Hexagon', 'Assa Abloy', 'Alfa Laval', 'Epiroc', 'Boliden', 'SSAB', 'Electrolux', 'Husqvarna', 'Saab', 'Securitas',
  'Kinnevik', 'Industrivärden', 'Getinge', 'Elekta', 'Swedish Match', 'Scania', 'Vattenfall', 'IKEA', 'Spotify',
  'Ica', 'Coop', 'Axfood', 'Systembolaget', 'Postnord', 'SJ', 'Fortum', 'E.ON', 'Stora Enso', 'Holmen', 'Billerud',
  'Trelleborg', 'Lifco', 'Indutrade', 'Nibe', 'Evolution', 'Embracer', 'Castellum', 'Fabege', 'Balder', 'Sagax',
  'Wallenstam', 'Viking Line', 'Regeringskansliet', 'Polisen', 'Försvarsmakten', 'Skatteverket', 'Försäkringskassan'];

var PROSPEKT_HO = /industri|transport|logistik|frakt|gods|hamn|åkeri|lastbil|järnväg|tåg|flyg|sjöfart|rederi|bygg|fastighet|anläggning|infrastruktur|energi|elnät|elektrifi|el-|vätgas|batteri|solcell|solpark|vindkraft|kärnkraft|fjärrvärme|klimat|utsläpp|koldioxid|hållbar|cirkulär|återvinn|återbruk|fossilfri|miljö|stål|cement|tillverk|fabrik|produktion|laddinfra|laddstation|elbil|biogas|drivmedel/i;
var PROSPEKT_DM = /rekryter|anställ|ny vd|ny .{0,25}chef|utses till|utsedd|tillträder|utnämn|\bhr\b|medarbetar|arbetsmiljö|arbetsliv|arbetsplats|kompetens|personal|ledarskap|jobb|praktik|utbildning|lön|sjukfrånvaro|friskvård|arbetsgivar|employer|talang|kollektivavtal|varsel|nyanställ|ledningsgrupp|styrelse/i;

/** Kör en gång: startar hämtningen var 30:e minut och hämtar direkt. */
function startaProspekt() {
  ScriptApp.getProjectTriggers().forEach(function (tr) {
    if (tr.getHandlerFunction() === 'hamtaProspekt') ScriptApp.deleteTrigger(tr);
  });
  ScriptApp.newTrigger('hamtaProspekt').timeBased().everyMinutes(30).create();
  var n = hamtaProspekt();
  console.log('Prospekt startat. ' + n + ' nya pressmeddelanden hämtades.');
}

/** Stoppar den schemalagda hämtningen. */
function stoppaProspekt() {
  ScriptApp.getProjectTriggers().forEach(function (tr) {
    if (tr.getHandlerFunction() === 'hamtaProspekt') ScriptApp.deleteTrigger(tr);
  });
}

function hamtaProspekt() {
  var f = flik_('prospekt');
  var befintliga = {};
  var perBolag = {};
  var grans90 = Utilities.formatDate(new Date(Date.now() - 90 * 86400000), 'Europe/Stockholm', 'yyyy-MM-dd');
  lasRader_('prospekt').forEach(function (p) {
    befintliga[normUrl_(p.url)] = true;
    if (String(p.datum) >= grans90) { var k = normBolag_(p.bolag); perBolag[k] = (perBolag[k] || 0) + 1; }
  });
  var sparr = PROSPEKT_SPARR.concat(lasRader_('sparr').map(function (s) { return s.bolag; })).map(normBolag_).filter(String);

  // 1. Läs flödena
  var poster = [];
  PROSPEKT_KALLOR.forEach(function (k) {
    try {
      var r = UrlFetchApp.fetch(k.rss, { muteHttpExceptions: true, headers: { 'User-Agent': 'Mozilla/5.0 (CI Prospekt)' } });
      if (r.getResponseCode() >= 400) { console.log(k.namn + ': svarade ' + r.getResponseCode()); return; }
      var kanal = XmlService.parse(r.getContentText()).getRootElement().getChild('channel');
      kanal.getChildren('item').forEach(function (it) {
        var url = rensaUtm_(it.getChildText('link') || '');
        var rubrik = rensa_(it.getChildText('title') || '');
        if (!url || !rubrik || befintliga[normUrl_(url)]) return;
        if (PROSPEKT_BORT.test(rubrik)) return;
        var d = new Date(it.getChildText('pubDate') || Date.now());
        poster.push({ kalla: k.namn, url: url, rubrik: rubrik, beskr: rensa_(String(it.getChildText('description') || '').replace(/<[^>]+>/g, ' ')),
          datum: Utilities.formatDate(isNaN(d) ? new Date() : d, 'Europe/Stockholm', 'yyyy-MM-dd') });
      });
    } catch (e) { console.log(k.namn + ': ' + e.message); }
  });

  // 2. Läs varje pressmeddelande: bolag och kontakter
  var nya = 0;
  poster.slice(0, PROSPEKT_MAX_PER_KORNING).forEach(function (p) {
    try {
      var r = UrlFetchApp.fetch(p.url, { muteHttpExceptions: true, followRedirects: true, headers: { 'User-Agent': 'Mozilla/5.0 (CI Prospekt)' } });
      if (r.getResponseCode() >= 400) return;
      var html = r.getContentText();
      p.bolag = bolagUrSida_(html, p.url);
      befintliga[normUrl_(p.url)] = true;
      var nb = normBolag_(p.bolag);
      if (nb && sparr.some(function (s) { return nb === s || nb.indexOf(s + ' ') === 0; })) return;

      var text = htmlTillText_(html);
      p.kontaktText = kontaktUrText_(text);
      p.sajt = sajtFor_(p.rubrik + ' ' + p.beskr + ' ' + text.slice(0, 3000));

      // Synlighet: pressmeddelanden senaste 90 dagarna och nyhetsträffar senaste 30 dagarna
      perBolag[nb] = (perBolag[nb] || 0) + 1;
      p.pmAntal = pmAntal_(p.url + ' ' + (html.match(/publisherId=\d+/i) || [''])[0], perBolag[nb]);
      p.nyhetsAntal = nyhetsAntal_(p.bolag);
      p.synlighet = synlighet_(p.pmAntal, p.nyhetsAntal);

      laggTill_('prospekt', { kalla: p.kalla, datum: p.datum, rubrik: p.rubrik, url: p.url, bolag: p.bolag, sajt: p.sajt,
        kontaktText: p.kontaktText, pmAntal: p.pmAntal, nyhetsAntal: p.nyhetsAntal === null ? '' : p.nyhetsAntal,
        synlighet: p.synlighet });
      nya++;
    } catch (e) { console.log(p.url + ': ' + e.message); }
  });

  rensaGamlaProspekt_();
  return nya;
}

function rensaUtm_(u) {
  return String(u).trim().replace(/[?&]utm_[^&]+/g, '').replace(/\?&/, '?').replace(/[?&]$/, '');
}

function normBolag_(s) {
  return String(s || '').toLowerCase().replace(/\(publ\)/g, '').replace(/\b(ab|abp|asa|oyj|oy|as|a\/s|group|sverige|sweden|nordic|koncernen)\b/g, '')
    .replace(/[^a-zåäöé0-9& ]/g, ' ').replace(/\s+/g, ' ').trim();
}

function bolagUrSida_(html, url) {
  // Via TT: "Rubrik | Bolag". Cision: oftast samma, annars namnet i adressen.
  var titel = rensa_(meta_(html, 'og:title') || tagg_(html, 'title'));
  var delar = titel.split(' | ');
  var sista = delar.length > 1 ? delar[delar.length - 1].trim() : '';
  if (sista && !/cision|via tt|news|pressmeddelande/i.test(sista)) return sista;
  var m = String(url).match(/news\.cision\.com\/(?:se\/)?([^\/]+)\/r\//i);
  if (m) return m[1].split('-').map(function (o) { return o.charAt(0).toUpperCase() + o.slice(1); }).join(' ');
  return rensa_(meta_(html, 'og:site_name')) || '';
}

function htmlTillText_(html) {
  return String(html)
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<br\s*\/?>|<\/(p|div|li|h[1-6]|tr|section|article|dd|dt)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .split('\n').map(function (r) { return rensa_(r); }).filter(String).join('\n');
}

// Plockar ut kontaktavsnittet (rubriken "Kontakter", "För mer information" osv.).
// Ett avsnitt räknas bara om det har mejl eller telefon strax under rubriken.
var KONTAKT_TEL = /(\+46|\b0)[\s(]*\d{1,3}\)?[\s-]*\d{2,3}[\s-]*\d{2}[\s-]*\d{2}/;
var KONTAKT_MEJL = /[\w.+-]+@[\w-]+\.[\w.]+/;
var SYSTEMMEJL = /noreply|no-reply|@cision|@tt\.se|@mynewsdesk|@globenewswire|kundservice@|support@/i;

function kontaktUrText_(text) {
  var rader = text.split('\n');
  var rubrik = /^(kontakt|presskontakt|mediekontakt|för (mer|ytterligare) information|mer information|ytterligare information|for (more|further) information|media contacts?|press contacts?|frågor (besvaras|om)|vid frågor)/i;
  var harKontakt = function (r) { return (KONTAKT_MEJL.test(r) && !SYSTEMMEJL.test(r)) || KONTAKT_TEL.test(r); };
  var stopp = /^(om |about |bilagor|bilder|taggar|nyckelord|prenumerera|abonnera|följ |dela|relaterat|läs mer|tillbaka|länkar|media$|citat$)/i;
  for (var i = rader.length - 1; i >= 0; i--) {
    if (!rubrik.test(rader[i]) || rader[i].length >= 120) continue;
    var ut = [rader[i]];
    for (var j = i + 1; j < rader.length && ut.length < 14; j++) {
      if (stopp.test(rader[j]) || rader[j].length > 220) break;
      ut.push(rader[j]);
    }
    if (ut.some(harKontakt)) return ut.join('\n').slice(0, 900);
  }
  // Ingen rubrik (vanligt hos Cision): ta raderna runt den sista riktiga mejladressen eller telefonen
  for (var k = rader.length - 1; k >= 0; k--) {
    if (/^(prenumerera|om |about |media$)/i.test(rader[k])) continue;
    if (rader[k].length < 220 && harKontakt(rader[k])) {
      var slut = k;
      while (slut + 1 < rader.length && slut - k < 3 && harKontakt(rader[slut + 1])) slut++;
      var borj = k;
      while (borj > 0 && k - borj < 4 && rader[borj - 1].length < 120 && !/[.!?]$/.test(rader[borj - 1])) borj--;
      return rader.slice(borj, slut + 1).join('\n').slice(0, 900);
    }
  }
  return '';
}

/** Kör en gång: hämtar kontakter på nytt för prospekt som saknar mejl och telefon. */
function uppdateraProspektKontakter() {
  var f = flik_('prospekt');
  var cK = f.kol.indexOf('kontaktText'), cU = f.kol.indexOf('url');
  var n = f.sh.getLastRow() - 1;
  if (n < 1) return;
  var varden = f.sh.getRange(2, 1, n, f.kol.length).getValues();
  var antal = 0;
  varden.forEach(function (rad, i) {
    var kt = String(rad[cK] || '');
    if ((KONTAKT_MEJL.test(kt) || KONTAKT_TEL.test(kt)) && !/&[a-z]+;/i.test(kt)) return;
    try {
      var r = UrlFetchApp.fetch(rad[cU], { muteHttpExceptions: true, followRedirects: true, headers: { 'User-Agent': 'Mozilla/5.0 (CI Prospekt)' } });
      if (r.getResponseCode() >= 400) return;
      var ny = kontaktUrText_(htmlTillText_(r.getContentText()));
      if (ny) { f.sh.getRange(i + 2, cK + 1).setValue(ny); antal++; }
    } catch (e) {}
  });
  console.log(antal + ' prospekt fick nya kontaktuppgifter.');
}

function sajtFor_(text) {
  var ho = (text.match(new RegExp(PROSPEKT_HO.source, 'gi')) || []).length;
  var dm = (text.match(new RegExp(PROSPEKT_DM.source, 'gi')) || []).length;
  if (!ho && !dm) return 'Övrigt';
  return ho >= dm ? 'HO' : 'DM';
}

// Antal pressmeddelanden senaste 90 dagarna. Via TT: bolagets eget flöde. Annars: det vi själva samlat in.
function pmAntal_(url, egnaAntal) {
  var m = String(url).match(/via\.tt\.se\/[\s\S]*publisherId=(\d+)/i);
  if (!m) return egnaAntal;
  try {
    var r = UrlFetchApp.fetch('https://via.tt.se/rss/releases/latest?publisherId=' + m[1], { muteHttpExceptions: true });
    if (r.getResponseCode() >= 400) return egnaAntal;
    var grans = Date.now() - 90 * 86400000;
    var items = XmlService.parse(r.getContentText()).getRootElement().getChild('channel').getChildren('item');
    var n = items.filter(function (it) { return new Date(it.getChildText('pubDate')).getTime() >= grans; }).length;
    return Math.max(n, egnaAntal);
  } catch (e) { return egnaAntal; }
}

// Antal nyhetsartiklar om bolaget senaste 30 dagarna (Google Nyheter, utan pressmeddelandetjänster). Ungefärligt.
function nyhetsAntal_(bolag) {
  var namn = String(bolag || '').replace(/\s*\(publ\)\s*/i, '').trim();
  if (!namn || namn.length < 3) return null;
  try {
    var q = encodeURIComponent('"' + namn + '" when:30d');
    var r = UrlFetchApp.fetch('https://news.google.com/rss/search?q=' + q + '&hl=sv&gl=SE&ceid=SE:sv', { muteHttpExceptions: true });
    if (r.getResponseCode() >= 400) return null;
    var items = XmlService.parse(r.getContentText()).getRootElement().getChild('channel').getChildren('item');
    return items.filter(function (it) {
      var kalla = it.getChildText('source') || '';
      return !/cision|via tt|mynewsdesk|mfn|globenewswire|pressmeddelande|newsroom|prnewswire|accesswire|business wire/i.test(kalla);
    }).length;
  } catch (e) { return null; }
}

function synlighet_(pm, nyheter) {
  if (nyheter !== null && nyheter >= 10) return 'Syns mycket';
  if (pm >= 3) return 'Aktiv men syns lite';
  if (nyheter === null) return '';
  return nyheter <= 2 ? 'Tyst' : 'Syns lite';
}

// Tar bort prospekt äldre än 60 dagar som inte gått vidare, så att fliken inte växer för mycket
function rensaGamlaProspekt_() {
  var f = flik_('prospekt');
  var n = f.sh.getLastRow() - 1;
  if (n < 400) return;
  var grans = Utilities.formatDate(new Date(Date.now() - 60 * 86400000), 'Europe/Stockholm', 'yyyy-MM-dd');
  var cD = f.kol.indexOf('datum'), cL = f.kol.indexOf('tillLeads');
  var varden = f.sh.getRange(2, 1, n, f.kol.length).getValues();
  for (var i = varden.length - 1; i >= 0; i--) {
    var d = varden[i][cD] instanceof Date ? Utilities.formatDate(varden[i][cD], 'Europe/Stockholm', 'yyyy-MM-dd') : String(varden[i][cD]);
    if (d && d < grans && varden[i][cL] !== true) f.sh.deleteRow(i + 2);
  }
}
