/* Redaktion + leads – Commercial Insights
 * Frontend. Data ligger i Google Sheets och hämtas via Apps Script (se apps-script/Code.gs).
 */
(function () {
  'use strict';

  var C = window.CONFIG;
  var LS_KOD = 'redaktion.kod', LS_NAMN = 'redaktion.namn', LS_FILTER = 'redaktion.filter', LS_MEJL = 'redaktion.mejl';

  var state = {
    kod: lasLokalt(LS_KOD),
    namn: lasLokalt(LS_NAMN),
    data: { artiklar: [], leads: [], varma: [], kunder: [] },
    flik: 'plan',
    filter: { pub: 'alla', doljKlara: false, ejMeddelade: false, tackatNej: false, mina: false, status: 'alla', sortering: 'status', bearbetas: false, ejRapport: false, aktiva: false, ingetSvar: false, underlag: 'alla', kundSok: '', psajt: 'alla', doljMejlade: false, psort: 'datum' },
    laddar: false
  };
  try { Object.assign(state.filter, JSON.parse(lasLokalt(LS_FILTER) || '{}')); } catch (e) {}
  state.filter.kundSok = '';

  /* ---------------- Hjälpfunktioner ---------------- */

  function lasLokalt(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }
  function sparaLokalt(k, v) { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch (e) {} }
  function $(sel, rot) { return (rot || document).querySelector(sel); }
  function $$(sel, rot) { return Array.prototype.slice.call((rot || document).querySelectorAll(sel)); }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function saker_url(u) { return /^https?:\/\//i.test(String(u || '')) ? String(u) : ''; }

  function toast(text, fel) {
    var t = $('#toast');
    t.textContent = text;
    t.className = 'toast' + (fel ? ' fel' : '');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.className = 'toast dold'; }, fel ? 6000 : 2600);
  }

  function pubBadge(p) {
    var info = C.PUBLIKATIONER[p];
    if (!info) return '<span class="underrad">–</span>';
    return '<span class="pub" style="background:' + info.farg + '" title="' + esc(info.namn) + '">' + esc(p) + '</span>';
  }

  function isoVecka(datum) {
    if (!datum) return '';
    var d = new Date(datum + 'T12:00:00');
    if (isNaN(d)) return '';
    var t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    var dag = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - dag);
    var ar = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
    return Math.ceil((((t - ar) / 86400000) + 1) / 7);
  }

  var VECKODAGAR = ['sön', 'mån', 'tis', 'ons', 'tor', 'fre', 'lör'];
  var MANADER = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
  function kortDatum(datum) {
    if (!datum) return '';
    var d = new Date(datum + 'T12:00:00');
    if (isNaN(d)) return esc(datum);
    return VECKODAGAR[d.getDay()] + ' ' + d.getDate() + ' ' + MANADER[d.getMonth()];
  }
  function idag() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function kronor(n) {
    n = Number(n) || 0;
    return n.toLocaleString('sv-SE') + ' kr';
  }
  function kontakterAv(a) {
    if (Array.isArray(a.kontakter)) return a.kontakter;
    try { var k = JSON.parse(a.kontakter || '[]'); return Array.isArray(k) ? k : []; } catch (e) { return []; }
  }
  /* Gissar avsändande bolag ur rubriken. Kända bolag (som redan finns i systemet) prioriteras. */
  var STARTORD = ('nästan fler färre kraftigt kraftig ny nya nytt så här därför hon han de det den vi allt alla mer mindre stor stora stort ' +
    'ökat ökad ökade ökar minskat minskad minskar rekord rekordmånga över under efter inför när varför hur vad svenska svensk svenskt ' +
    'sverige sveriges kina kinas eu eu:s regeringen forskare forskning ett en var varannan varje många få nu i på med för till från om ' +
    'bara hela första andra tredje unik unika ledare chefer medarbetare anställda jobb kvinnor män unga äldre studenter företag företagen ' +
    'hållbar grön gröna digital digitala dags se läs krönika debatt intervju podd nyhet tre snabba').split(' ');
  var BESKRIVNING = /(jätten|bolaget|företaget|koncernen|kedjan|tillverkaren|gruppen|startupen|konsulten|byrån|aktören|leverantören|operatören)$/i;
  var SUFFIX = /(forskare|forskarna|anställda|medarbetare|chefen)$/;

  function kandaBolag() {
    var namn = {};
    state.data.artiklar.forEach(function (a) { String(a.bolag || '').split(',').forEach(function (b) { b = b.trim(); if (b.length > 1) namn[b] = 1; }); });
    state.data.leads.forEach(function (l) { if (l.foretag && String(l.foretag).length > 1) namn[String(l.foretag).trim()] = 1; });
    state.data.varma.forEach(function (v) { if (v.foretag && String(v.foretag).length > 1) namn[String(v.foretag).trim()] = 1; });
    return Object.keys(namn);
  }

  function gissaBolag(rubrik) {
    rubrik = String(rubrik || '').trim();
    if (!rubrik) return '';
    // 1. Kända bolag i rubriken (längsta träffen vinner)
    var kanda = kandaBolag().filter(function (b) {
      var re = new RegExp('(^|[^\\wåäöÅÄÖ])' + b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + 's?([^\\wåäöÅÄÖ]|$)');
      return re.test(rubrik);
    }).sort(function (a, b) { return b.length - a.length; });
    if (kanda.length) return kanda[0];

    // 2. Inledande namn i rubriken
    var ord = rubrik.split(/\s+/).map(function (o) { return o.replace(/^[«"“'(]+|[»"”'),:;!?]+$/g, ''); });
    var i = 0;
    if (ord[0] && BESKRIVNING.test(ord[0]) && ord[1] && /^[A-ZÅÄÖ0-9]/.test(ord[1])) i = 1;
    var forsta = ord[i] || '';
    if (!forsta || /^\d/.test(forsta) || STARTORD.indexOf(forsta.toLowerCase()) >= 0) return '';
    var run = [];
    for (var j = i; j < ord.length && run.length < 4; j++) {
      var o = ord[j];
      if (!o || o === '–' || o === '-' || o === '—') break;
      var stor = /^[A-ZÅÄÖ0-9]/.test(o) || /[a-zåäö][A-ZÅÄÖ]/.test(o);
      if (run.length && !(stor || o === '&')) break;
      if (!run.length && !stor) return '';
      run.push(o);
      if (run.length === 1 && SUFFIX.test(o)) { run[0] = o.replace(SUFFIX, ''); break; }
    }
    if (run[run.length - 1] === '&') run.pop();
    var namn = run.join(' ').replace(/s$/, function (m) { return run.length === 1 && /[^s]s$/.test(run[0]) && run[0].length > 4 && /^[A-ZÅÄÖ][a-zåäö]+s$/.test(run[0]) ? '' : m; });
    if (namn.length < 2 || STARTORD.indexOf(namn.toLowerCase()) >= 0) return '';
    return namn;
  }

  function toastAngra(text, angra) {
    var t = $('#toast');
    t.innerHTML = esc(text) + ' <button type="button" style="margin-left:10px;background:none;border:1px solid rgba(255,255,255,.6);color:#fff;border-radius:6px;padding:4px 10px;cursor:pointer;font-weight:600">Ångra</button>';
    t.className = 'toast';
    t.querySelector('button').onclick = function () { t.className = 'toast dold'; angra(); };
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.className = 'toast dold'; }, 7000);
  }

  // Tar bort direkt och erbjuder Ångra (lägger tillbaka samma rad)
  function taBortMedAngra(tabell, id, text) {
    var rad = hitta(tabell, id);
    if (!rad) return;
    var kopia = Object.assign({}, rad);
    state.data[tabell] = state.data[tabell].filter(function (r) { return String(r.id) !== String(id); });
    rita();
    api('delete', { tabell: tabell, id: id }).then(function () {
      toastAngra(text, function () {
        api('add', { tabell: tabell, rad: kopia }).then(function () { state.data[tabell].push(kopia); rita(); toast('Återställd'); })
          .catch(function (e) { toast('Kunde inte återställa: ' + e.message, true); });
      });
    }).catch(function (e) { state.data[tabell].push(kopia); rita(); toast('Kunde inte ta bort: ' + e.message, true); });
  }

  function kontaktText(k) {
    if (!k) return '';
    return [k.namn, k.roll].filter(Boolean).join(', ');
  }

  function options(lista, valt) {
    return lista.map(function (v) { return '<option' + (v === valt ? ' selected' : '') + '>' + esc(v) + '</option>'; }).join('');
  }

  /* ---------------- API ---------------- */

  function api(action, payload) {
    var body = Object.assign({ action: action, kod: state.kod }, payload || {});
    return fetch(C.WEBAPP_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body),
      redirect: 'follow'
    }).then(function (r) { return r.json(); }).then(function (svar) {
      if (!svar.ok) {
        if (svar.fel === 'fel_kod') { loggaUt('Teamkoden stämmer inte.'); }
        throw new Error(svar.fel || 'Något gick fel');
      }
      return svar;
    });
  }

  function synk(status, text) {
    $('#synk-prick').className = 'prick' + (status === 'ok' ? '' : ' ' + status);
    $('#synk-text').textContent = text;
  }

  function hamtaAllt(tyst) {
    if (state.laddar) return Promise.resolve();
    state.laddar = true;
    if (!tyst) synk('laddar', 'Hämtar…');
    return api('list').then(function (svar) {
      state.data = svar.data;
      if (!state.data.kunder) state.data.kunder = [];
      if (!state.data.prospekt) state.data.prospekt = [];
      if (!state.data.sparr) state.data.sparr = [];
      synk('ok', 'Synkat ' + new Date().toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' }));
      rita();
    }).catch(function (e) {
      synk('fel', 'Kunde inte hämta');
      if (!tyst) toast(e.message, true);
    }).then(function () { state.laddar = false; });
  }

  function andra(tabell, id, andringar) {
    var rad = state.data[tabell].filter(function (r) { return String(r.id) === String(id); })[0];
    var gammal = rad ? Object.assign({}, rad) : null;
    if (rad) Object.assign(rad, andringar);
    rita();
    return api('update', { tabell: tabell, id: id, andringar: andringar }).catch(function (e) {
      if (rad && gammal) Object.assign(rad, gammal);
      rita();
      toast('Kunde inte spara: ' + e.message, true);
      throw e;
    });
  }

  /* ---------------- Inloggning ---------------- */

  function visaInlogg(fel) {
    $('#app').classList.add('dold');
    $('#inlogg').classList.remove('dold');
    $('#inlogg-namn').innerHTML = options(C.TEAM, state.namn || C.TEAM[0]);
    $('#inlogg-fel').textContent = fel || '';
    $('#inlogg-kod').value = '';
    $('#inlogg-kod').focus();
  }

  function loggaUt(fel) {
    state.kod = '';
    sparaLokalt(LS_KOD, '');
    visaInlogg(fel);
  }

  $('#inlogg-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var namn = $('#inlogg-namn').value;
    var kod = $('#inlogg-kod').value.trim();
    var knapp = e.target.querySelector('button[type=submit]');
    knapp.disabled = true;
    $('#inlogg-fel').textContent = '';
    state.kod = kod;
    api('ping').then(function () {
      state.namn = namn;
      sparaLokalt(LS_KOD, kod);
      sparaLokalt(LS_NAMN, namn);
      starta();
    }).catch(function (err) {
      $('#inlogg-fel').textContent = err.message === 'fel_kod' ? 'Fel teamkod.' : 'Kunde inte nå servern: ' + err.message;
    }).then(function () { knapp.disabled = false; });
  });

  $('#logga-ut').addEventListener('click', function () { loggaUt(''); });
  $('#mejlval').value = lasLokalt(LS_MEJL) || 'gmail';
  $('#mejlval').addEventListener('change', function () { sparaLokalt(LS_MEJL, this.value); toast('Mejlutkast öppnas nu i ' + this.options[this.selectedIndex].text); });

  function starta() {
    $('#inlogg').classList.add('dold');
    $('#app').classList.remove('dold');
    $('#vem').textContent = state.namn;
    lasFlikFranHash();
    rita();
    hamtaAllt();
  }

  /* ---------------- Flikar & filter ---------------- */

  function lasFlikFranHash() {
    var h = (location.hash || '#plan').slice(1);
    state.flik = ['plan', 'leads', 'dr', 'prospekt', 'varma', 'kunder'].indexOf(h) >= 0 ? h : 'plan';
  }
  window.addEventListener('hashchange', function () { lasFlikFranHash(); rita(); });

  function sparaFilter() { sparaLokalt(LS_FILTER, JSON.stringify(state.filter)); }

  function ritaFilter() {
    var f = state.filter;
    var html = '';
    if (state.flik === 'prospekt') {
      ['alla', 'HO', 'DM', 'Övrigt'].forEach(function (s) {
        var info = C.PUBLIKATIONER[s];
        html += '<button type="button" class="chip" data-psajt="' + s + '" aria-pressed="' + (f.psajt === s) + '">' +
          (info ? '<span class="ruta" style="background:' + info.farg + '"></span>' : '') + (s === 'alla' ? 'Alla' : s) + '</button>';
      });
      html += '<span class="skiljare" aria-hidden="true"></span>' +
        '<button type="button" class="chip" data-vaxla="doljMejlade" aria-pressed="' + f.doljMejlade + '">Dölj mejlade</button>' +
        '<select class="chip" data-valj="psort" aria-label="Sortera"><option value="datum"' + (f.psort === 'datum' ? ' selected' : '') + '>Sortera: senaste</option>' +
        '<option value="synlighet"' + (f.psort === 'synlighet' ? ' selected' : '') + '>Sortera: synlighet</option></select>';
      $('#filter').innerHTML = html;
      $('#handlingar').innerHTML = '<button type="button" class="knapp" id="knapp-uppdatera">Uppdatera</button>' +
        '<button type="button" class="knapp primar" id="knapp-hamtaprospekt">Hämta nya nu</button>';
      return;
    }
    if (state.flik !== 'dr') {
      html += '<button type="button" class="chip" data-pub="alla" aria-pressed="' + (f.pub === 'alla') + '">Alla</button>';
      Object.keys(C.PUBLIKATIONER).forEach(function (p) {
        if (state.flik === 'leads' && p === 'DR') return;
        html += '<button type="button" class="chip" data-pub="' + p + '" aria-pressed="' + (f.pub === p) + '"><span class="ruta" style="background:' + C.PUBLIKATIONER[p].farg + '"></span>' + p + '</button>';
      });
      html += '<span class="skiljare" aria-hidden="true"></span>';
    }
    if (state.flik === 'leads' || state.flik === 'dr') html += '<button type="button" class="chip" data-vaxla="ejMeddelade" aria-pressed="' + f.ejMeddelade + '">Ej meddelade</button>' +
      '<button type="button" class="chip" data-vaxla="tackatNej" aria-pressed="' + f.tackatNej + '">Tackat nej</button>';
    if (state.flik === 'kunder') {
      html += '<button type="button" class="chip" data-vaxla="aktiva" aria-pressed="' + f.aktiva + '">Aktiva</button>' +
        '<button type="button" class="chip" data-vaxla="ingetSvar" aria-pressed="' + f.ingetSvar + '">Inget svar</button>' +
        '<button type="button" class="chip" data-vaxla="bearbetas" aria-pressed="' + f.bearbetas + '">Bearbetas nu</button>' +
        '<button type="button" class="chip" data-vaxla="ejRapport" aria-pressed="' + f.ejRapport + '">Rapport ej skickad</button>' +
        '<select class="chip" data-valj="underlag" aria-label="Underlag"><option value="alla">Allt underlag</option>' +
        C.UNDERLAG.map(function (u) { return '<option' + (f.underlag === u ? ' selected' : '') + '>' + esc(u) + '</option>'; }).join('') + '</select>' +
        '<input type="search" class="sok" id="kund-sok" placeholder="Sök kund eller kontakt" aria-label="Sök kund" value="' + esc(f.kundSok) + '">';
    }
    html += '<button type="button" class="chip" data-vaxla="mina" aria-pressed="' + f.mina + '">Mina</button>';
    $('#filter').innerHTML = html;

    var h = '';
    if (state.flik === 'plan') {
      h = '<button type="button" class="knapp" id="knapp-import">Klistra in flera</button>' +
          '<button type="button" class="knapp primar" id="knapp-ny">+ Ny artikel</button>';
    } else if (state.flik === 'kunder') {
      h = '<button type="button" class="knapp" id="knapp-kundimport">Importera från Excel</button>' +
          '<button type="button" class="knapp primar" id="knapp-nykund">+ Ny kund</button>';
    } else if (state.flik === 'leads' || state.flik === 'dr') {
      h = '<button type="button" class="knapp" id="knapp-uppdatera">Uppdatera</button>';
    } else {
      h = '<button type="button" class="knapp" id="knapp-uppdatera">Uppdatera</button>';
    }
    $('#handlingar').innerHTML = h;
  }

  $('#filter').addEventListener('change', function (e) {
    var s = e.target.closest('select[data-valj]');
    if (!s) return;
    state.filter[s.dataset.valj] = s.value;
    sparaFilter();
    rita();
  });

  $('#filter').addEventListener('click', function (e) {
    if (e.target.closest('select')) return;
    var b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.pub) state.filter.pub = b.dataset.pub;
    if (b.dataset.psajt) state.filter.psajt = b.dataset.psajt;
    if (b.dataset.vaxla) state.filter[b.dataset.vaxla] = !state.filter[b.dataset.vaxla];
    sparaFilter();
    rita();
  });

  $('#handlingar').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'knapp-ny') oppnaArtikel(null);
    if (b.id === 'knapp-import') oppnaImport();
    if (b.id === 'knapp-uppdatera') hamtaAllt();
    if (b.id === 'knapp-nykund') oppnaKund(null);
    if (b.id === 'knapp-kundimport') oppnaKundImport();
    if (b.id === 'knapp-hamtaprospekt') {
      b.disabled = true; b.textContent = 'Hämtar… (upp till en minut)';
      api('hamtaProspekt').then(function (svar) {
        toast(svar.nya ? svar.nya + ' nya pressmeddelanden' : 'Inga nya pressmeddelanden just nu');
        return hamtaAllt(true);
      }).catch(function (err) { toast(err.message, true); }).then(function () { ritaFilter(); });
    }
  });

  // Sök på Kunder-fliken: ritar bara om tabellen så att fokus stannar i fältet
  $('#filter').addEventListener('input', function (e) {
    if (e.target.id !== 'kund-sok') return;
    state.filter.kundSok = e.target.value;
    ritaKunder();
  });

  function filtrera(lista, ansvarigFalt) {
    var f = state.filter;
    return lista.filter(function (r) {
      var pubVal = state.flik === 'dr' || (state.flik === 'leads' && f.pub === 'DR') ? 'alla' : f.pub;
      if (pubVal !== 'alla' && r.publikation !== pubVal) return false;
      if (f.mina && r[ansvarigFalt || 'ansvarig'] !== state.namn) return false;
      return true;
    });
  }

  /* ---------------- Rita ---------------- */

  function rita() {
    $$('.flikar a').forEach(function (a) {
      if (a.dataset.flik === state.flik) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    $('#antal-plan').textContent = state.data.artiklar.length ? '· ' + state.data.artiklar.filter(function (a) { return !a.klar; }).length : '';
    var drAntal = state.data.leads.filter(function (l) { return l.publikation === 'DR'; }).length;
    $('#antal-leads').textContent = state.data.leads.length - drAntal ? '· ' + (state.data.leads.length - drAntal) : '';
    $('#antal-dr').textContent = drAntal ? '· ' + drAntal : '';
    var pAntal = (state.data.prospekt || []).filter(function (p) { return !p.mejlat && !p.tillLeads; }).length;
    $('#antal-prospekt').textContent = pAntal ? '· ' + pAntal : '';
    $('#antal-varma').textContent = state.data.varma.length ? '· ' + state.data.varma.length : '';
    $('#antal-kunder').textContent = state.data.kunder.length ? '· ' + state.data.kunder.length : '';
    ritaFilter();
    if (state.flik === 'plan') ritaPlan();
    else if (state.flik === 'leads' || state.flik === 'dr') ritaLeads();
    else if (state.flik === 'prospekt') ritaProspekt();
    else if (state.flik === 'kunder') ritaKunder();
    else ritaVarma();
  }

  /* ----- Redaktionsplan ----- */

  function ritaPlan() {
    var f = state.filter;
    var lista = filtrera(state.data.artiklar);
    // Allt i planen är publicerat. Senaste först.
    var datumAv = function (a) { return a.publiceradDatum || a.planeratDatum || String(a.skapad || '').slice(0, 10); };
    lista.sort(function (a, b) {
      var d = String(datumAv(b)).localeCompare(String(datumAv(a)));
      return d || String(b.skapad || '').localeCompare(String(a.skapad || ''));
    });

    var rader = lista.map(function (a, i) {
      var skiljerad = '';
      var datum = datumAv(a);
      var vecka = isoVecka(datum);
      var rubrik = saker_url(a.url)
        ? '<button type="button" class="radlank" data-redigera="' + esc(a.id) + '">' + esc(a.rubrik || '(utan rubrik)') + '</button> <a href="' + esc(a.url) + '" target="_blank" rel="noopener" aria-label="Öppna artikeln" title="Öppna artikeln">↗</a>'
        : '<button type="button" class="radlank" data-redigera="' + esc(a.id) + '">' + esc(a.rubrik || '(utan rubrik)') + '</button>';
      var kontakter = kontakterAv(a);
      var vidare;
      if (a.typ === 'Betald') vidare = '<span class="underrad">Betald</span>';
      else if (a.tillLeads) vidare = '<span class="klart-markering">I Leads ✓</span>';
      else vidare = '<button type="button" class="knapp liten" data-tillleads="' + esc(a.id) + '">→ Leads</button>';
      var kontaktRad = kontakter.length
        ? '<div class="underrad">' + esc(kontakter[0].namn || '') + (kontakter[0].roll ? ', ' + esc(kontakter[0].roll) : '') + (kontakter.length > 1 ? ' · +' + (kontakter.length - 1) : '') + '</div>'
        : '<button type="button" class="radlank underrad" data-redigera="' + esc(a.id) + '" style="font-weight:400">+ kontakt</button>';
      return skiljerad + '<tr class="' + (a.klar ? 'klar' : '') + '">' +
        '<td class="c"><input type="checkbox" data-klar="' + esc(a.id) + '" aria-label="Markera som klar"' + (a.klar ? ' checked' : '') + '></td>' +
        '<td style="white-space:nowrap"><div class="knapprad" style="gap:6px;flex-wrap:nowrap">' + vidare +
          '<button type="button" class="knapp liten fara" data-taborta="' + esc(a.id) + '" aria-label="Ta bort artikel" title="Ta bort artikel">×</button></div></td>' +
        '<td style="white-space:nowrap"><div class="mono underrad">' + (vecka ? 'v.' + vecka : '') + '</div><div style="font-weight:500">' + kortDatum(datum) + '</div></td>' +
        '<td style="white-space:nowrap">' + pubBadge(a.publikation) + (a.typ === 'Betald' ? ' <span class="typ-betald">Betald</span>' : '') + '</td>' +
        '<td class="rubrik">' + rubrik + '</td>' +
        '<td class="bolag"><div>' + bolagCell(a) + '</div>' + kontaktRad + '</td>' +
        '<td>' + esc(a.format || '') + '</td>' +
        '<td>' + esc(a.ansvarig || '') + '</td>' +
        '</tr>';
    }).join('');

    var html = '<div class="tabellram"><table><thead><tr>' +
      '<th class="c">Klar</th><th>Leads</th><th>Datum</th><th>Pub.</th><th>Rubrik</th><th>Bolag / kontakt</th><th>Format</th><th>Ansvarig</th>' +
      '</tr></thead><tbody>' + (rader || '<tr><td colspan="8" class="tom">Inga artiklar här än. Lägg till med <strong>+ Ny artikel</strong> eller <strong>Klistra in flera</strong>.</td></tr>') + '</tbody></table></div>';
    $('#innehall').innerHTML = html;
  }

  // Bolag: sparat värde, annars en gissning ur rubriken (grå, med frågetecken)
  /* Tackat nej: leads där kontakten gett ett avvisande svar. Matchas mot bolagsnamn och mejldomän. */
  var VANLIGA_DOMANER = /^(gmail|hotmail|outlook|live|icloud|yahoo|me|telia|bredband)\./;
  function domanAv(mejl) {
    var d = String(mejl || '').toLowerCase().split('@')[1] || '';
    return d && !VANLIGA_DOMANER.test(d) ? d : '';
  }
  function tackatNejFor(foretag, mejl, utomId) {
    var n = normNamn(foretag), d = domanAv(mejl);
    if (!n && !d) return null;
    return state.data.leads.filter(function (l) {
      if (!l.avvisad || String(l.id) === String(utomId)) return false;
      return (n && normNamn(l.foretag) === n) || (d && domanAv(l.mejl) === d);
    }).sort(function (a, b) { return String(b.avvisad).localeCompare(String(a.avvisad)); })[0] || null;
  }
  // ↗ till bolagets hemsida: domänen i kontaktens mejl, annars en Google-sökning på namnet
  function hemsidaLank(namn, mejl) {
    var d = domanAv(mejl);
    namn = String(namn || '').replace(/^\(bolag saknas\)\s*/i, '').trim();
    if (!d && !namn) return '';
    var url = d ? 'https://' + d : 'https://www.google.com/search?q=' + encodeURIComponent(namn);
    return '<a class="hemsida" href="' + esc(url) + '" target="_blank" rel="noopener" title="' + esc(d ? 'Öppna ' + d : 'Sök efter ' + namn) + '" aria-label="' + esc(d ? 'Öppna ' + d : 'Sök efter ' + namn) + '">↗</a>';
  }

  function nejEtikett(t) {
    if (!t) return '';
    var datum = String(t.avvisad).slice(0, 10);
    return '<span class="nej-etikett" title="' + esc((t.kontaktNamn || t.foretag || '') + ' tackade nej ' + datum) + '">Tackat nej ' + esc(kortDatum(datum) || datum) + '</span>';
  }

  function bolagCell(a) {
    var nej = String(a.bolag || a.kundAmne || '').split(',').map(function (b) { return tackatNejFor(b.trim()); }).filter(Boolean)[0] ||
      kontakterAv(a).map(function (k) { return tackatNejFor(k.foretag, k.mejl); }).filter(Boolean)[0];
    if (a.bolag || a.kundAmne) {
      var forstaMejl = (kontakterAv(a).filter(function (k) { return domanAv(k.mejl); })[0] || {}).mejl;
      return esc(a.bolag || a.kundAmne) + hemsidaLank(String(a.bolag || a.kundAmne).split(',')[0].trim(), forstaMejl) + nejEtikett(nej);
    }
    var g = gissaBolag(a.rubrik);
    return g ? '<span class="underrad" title="Gissat ur rubriken – spara genom att redigera artikeln">' + esc(g) + '?</span>' : '';
  }

  $('#innehall').addEventListener('change', function (e) {
    var t = e.target;
    if (t.dataset.klar) {
      var andr = { klar: t.checked };
      if (t.checked) {
        var a = hitta('artiklar', t.dataset.klar);
        if (a && a.status !== 'Publicerad') andr.status = 'Publicerad';
        if (a && !a.publiceradDatum) andr.publiceradDatum = idag();
      }
      andra('artiklar', t.dataset.klar, andr);
    }
    if (t.dataset.status) {
      var s = { status: t.value };
      if (t.value === 'Publicerad') { s.klar = true; var a2 = hitta('artiklar', t.dataset.status); if (a2 && !a2.publiceradDatum) s.publiceradDatum = idag(); }
      andra('artiklar', t.dataset.status, s);
    }
    if (t.dataset.leadbock) {
      var o = {}; o[t.dataset.falt] = t.dataset.falt === 'avvisad' ? (t.checked ? idag() : '') : t.checked;
      andra('leads', t.dataset.leadbock, o);
    }
    if (t.dataset.steg) {
      andra('varma', t.dataset.steg, { steg: t.value });
    }
    if (t.dataset.pbock) andra('prospekt', t.dataset.pbock, { mejlat: t.checked });
    if (t.dataset.kundbock) {
      var ko = {}; ko[t.dataset.falt] = t.checked;
      if (t.dataset.falt === 'rapportSkickad' && t.checked) ko.skickaRapport = true;
      andra('kunder', t.dataset.kundbock, ko);
    }
  });

  $('#innehall').addEventListener('click', function (e) {
    var b = e.target.closest('[data-redigera],[data-tillleads],[data-leadred],[data-tillvarm],[data-varmred],[data-mejl],[data-saljmejl],[data-logga],[data-taborta],[data-tabortl],[data-kundred],[data-kundmejl],[data-tabortk],[data-tillkund],[data-notera],[data-lageval],[data-pmejl],[data-pleads],[data-psparr],[data-pdolj]');
    if (!b) return;
    if (b.dataset.redigera) oppnaArtikel(hitta('artiklar', b.dataset.redigera));
    if (b.dataset.logga) oppnaArtikel(hitta('artiklar', b.dataset.logga));
    if (b.dataset.tillleads) tillLeads(b.dataset.tillleads, b);
    if (b.dataset.leadred) oppnaLead(hitta('leads', b.dataset.leadred));
    if (b.dataset.tillvarm) tillVarm(b.dataset.tillvarm, b);
    if (b.dataset.varmred) oppnaVarm(hitta('varma', b.dataset.varmred));
    if (b.dataset.mejl) mejla(hitta('leads', b.dataset.mejl));
    if (b.dataset.saljmejl) mejla(hitta('leads', b.dataset.saljmejl), true);
    if (b.dataset.taborta) { var ta = hitta('artiklar', b.dataset.taborta); taBortMedAngra('artiklar', b.dataset.taborta, 'Artikeln "' + ((ta && ta.rubrik) || '').slice(0, 40) + '" är borttagen'); }
    if (b.dataset.kundred) oppnaKund(hitta('kunder', b.dataset.kundred));
    if (b.dataset.kundmejl) mejlaKund(hitta('kunder', b.dataset.kundmejl));
    if (b.dataset.notera) oppnaNotera(hitta('kunder', b.dataset.notera));
    if (b.dataset.lageval) { e.stopPropagation(); visaLageMeny(b, b.dataset.lageval); }
    if (b.dataset.tabortk) { var tk = hitta('kunder', b.dataset.tabortk); taBortMedAngra('kunder', b.dataset.tabortk, (tk && tk.kund ? tk.kund : 'Kunden') + ' är borttagen'); }
    if (b.dataset.tillkund) tillKund(b.dataset.tillkund, b);
    if (b.dataset.pmejl) mejlaProspekt(hitta('prospekt', b.dataset.pmejl));
    if (b.dataset.pleads) prospektTillLeads(b.dataset.pleads, b);
    if (b.dataset.pdolj) { var pid = b.dataset.pdolj; andra('prospekt', pid, { dold: true }).then(function () {
      state.data.prospekt = state.data.prospekt.filter(function (p) { return String(p.id) !== String(pid); }); rita();
    }); }
    if (b.dataset.psparr) sparraBolag(hitta('prospekt', b.dataset.psparr));
    if (b.dataset.tabortl) { var tl = hitta('leads', b.dataset.tabortl); taBortMedAngra('leads', b.dataset.tabortl, 'Leaden ' + ((tl && tl.foretag) || '') + ' är borttagen'); }
  });

  function hitta(tabell, id) {
    return state.data[tabell].filter(function (r) { return String(r.id) === String(id); })[0];
  }

  function tillLeads(id, knapp) {
    var a = hitta('artiklar', id);
    if (!a) return;
    if (!kontakterAv(a).length && !confirm('Artikeln har ingen kontaktperson än. Skicka vidare ändå? Då skapas en tom rad att fylla i på Leads-fliken.')) return;
    knapp.disabled = true;
    var gissat = !a.bolag && !a.kundAmne ? gissaBolag(a.rubrik) : '';
    var forst = gissat ? api('update', { tabell: 'artiklar', id: id, andringar: { bolag: gissat } }).then(function () { a.bolag = gissat; }) : Promise.resolve();
    forst.then(function () { return api('tillLeads', { id: id }); }).then(function (svar) {
      a.tillLeads = true;
      state.data.leads = state.data.leads.concat(svar.rader);
      rita();
      toast(svar.rader.length === 1 ? '1 lead skapad' : svar.rader.length + ' leads skapade');
    }).catch(function (err) { knapp.disabled = false; toast(err.message, true); });
  }

  /* ----- Leads ----- */

  // Dagens Rapport har en egen flik: Leads visar allt utom DR, DR-fliken bara DR.
  function drUrval(lista) {
    var dr = state.flik === 'dr';
    return lista.filter(function (r) { return (r.publikation === 'DR') === dr; });
  }

  function ritaLeads() {
    var lista = drUrval(filtrera(state.data.leads));
    if (state.filter.ejMeddelade) lista = lista.filter(function (l) { return !l.meddelad; });
    if (state.filter.tackatNej) lista = lista.filter(function (l) { return l.avvisad; });
    lista.sort(function (a, b) {
      if (!!a.avvisad !== !!b.avvisad) return a.avvisad ? 1 : -1;
      if (!!a.meddelad !== !!b.meddelad) return a.meddelad ? 1 : -1;
      return String(b.publiceradDatum || b.skapad).localeCompare(String(a.publiceradDatum || a.skapad));
    });

    var alla = drUrval(filtrera(state.data.leads));
    var rakna = function (f) { return alla.filter(function (l) { return l[f]; }).length; };

    // Redaktionella, publicerade artiklar som inte skickats vidare
    var vantar = drUrval(filtrera(state.data.artiklar)).filter(function (a) {
      return a.typ !== 'Betald' && !a.tillLeads;
    });

    var html = '<div class="siffror">' +
      siffra('Leads', alla.length) + siffra('Meddelade', rakna('meddelad')) + siffra('LinkedIn gjort', rakna('linkedin')) +
      siffra('Ringt', rakna('ringt')) + siffra('Mejlat', rakna('mejlat')) + siffra('Tackat nej', rakna('avvisad')) + '</div>';

    if (false && vantar.length) { // Rutan visas inte längre: artiklar går till Leads bara via → Leads i planen
      html += '<section class="vantar" aria-labelledby="vantar-h" style="margin-top:16px"><h2 id="vantar-h">Publicerade – inte skickade till Leads (' + vantar.length + ')</h2>' +
        vantar.map(function (a) {
          var k = kontakterAv(a);
          return '<div class="vantar-rad"><div>' + pubBadge(a.publikation) + ' <strong>' + esc(a.rubrik) + '</strong>' +
            '<div class="underrad" style="font-size:13px;margin-top:3px"><strong style="color:var(--text2)">' + bolagCell(a) + '</strong>' +
            (bolagCell(a) ? ' · ' : '') + (k.length ? esc(k.map(kontaktText).join(' / ')) : 'Ingen kontaktperson än') + ' · ' + esc(a.ansvarig || '') + '</div></div>' +
            '<div class="knapprad"><button type="button" class="knapp liten fara" data-taborta="' + esc(a.id) + '" title="Ta bort artikeln">Ta bort</button>' +
            '<button type="button" class="knapp liten" data-logga="' + esc(a.id) + '">' + (k.length ? 'Redigera' : 'Lägg till kontakt') + '</button>' +
            '<button type="button" class="knapp liten primar" data-tillleads="' + esc(a.id) + '">→ Leads</button></div></div>';
        }).join('') + '</section>';
    }

    var rader = lista.map(function (l) {
      var bock = function (falt, namn) {
        return '<td class="c"' + (falt === 'meddelad' ? ' style="background:#F7F5FB"' : '') + '><input type="checkbox" data-leadbock="' + esc(l.id) + '" data-falt="' + falt + '" aria-label="' + namn + '"' + (l[falt] ? ' checked' : '') + '></td>';
      };
      var artikel = saker_url(l.url)
        ? '<a href="' + esc(l.url) + '" target="_blank" rel="noopener" style="font-weight:600">' + esc(l.artikelRubrik || l.url) + '</a>'
        : '<span style="font-weight:600">' + esc(l.artikelRubrik || '') + '</span>';
      var varm = l.varm ? '<span class="klart-markering">Varm ✓</span>' : '<button type="button" class="knapp liten" data-tillvarm="' + esc(l.id) + '">→ Varm</button>';
      var kontaktInfo = [l.kontaktNamn, l.kontaktRoll].filter(Boolean).map(esc).join(', ');
      var kontaktTips = [l.mejl, l.telefon].filter(Boolean).join(' · ');
      var tidigareNej = l.avvisad ? null : tackatNejFor(l.foretag, l.mejl, l.id);
      return '<tr class="' + (l.avvisad ? 'avvisad' : (l.meddelad ? '' : 'markerad')) + '">' +
        bock('meddelad', 'Meddelad') + bock('linkedin', 'LinkedIn gjort') + bock('ringt', 'Ringt') + bock('mejlat', 'Mejlat') +
        '<td class="c nej-cell"><input type="checkbox" data-leadbock="' + esc(l.id) + '" data-falt="avvisad" aria-label="Tackat nej"' + (l.avvisad ? ' checked' : '') + '></td>' +
        '<td class="bolag"><button type="button" class="radlank" data-leadred="' + esc(l.id) + '">' + esc(l.foretag || '(företag)') + '</button>' + hemsidaLank(l.foretag, l.mejl) +
          (l.avvisad ? nejEtikett(l) : nejEtikett(tidigareNej)) +
          '<div class="underrad"' + (kontaktTips ? ' title="' + esc(kontaktTips) + '"' : '') + '>' + (kontaktInfo || 'Ingen kontakt') + '</div></td>' +
        '<td class="artikel"><div class="underrad" style="margin-bottom:3px">' + pubBadge(l.publikation) + ' <span class="mono">' + kortDatum(l.publiceradDatum) + '</span></div>' + artikel + '</td>' +
        '<td>' + esc(l.ansvarig || '') + '</td>' +
        '<td style="white-space:nowrap"><div class="knapprad" style="gap:6px;flex-wrap:nowrap"><button type="button" class="knapp liten" data-mejl="' + esc(l.id) + '"' + (l.mejl ? '' : ' title="Mejladress saknas"') + '>Mailutkast</button><button type="button" class="knapp liten" data-saljmejl="' + esc(l.id) + '" title="' + (l.mejl ? 'Presentera Commercial Insights för en potentiell kund' : 'Mejladress saknas') + '">Säljmejl</button>' + varm + '<button type="button" class="knapp liten fara" data-tabortl="' + esc(l.id) + '" aria-label="Ta bort lead" title="Ta bort lead">×</button></div></td>' +
        '</tr>';
    }).join('');

    html += '<div class="tabellram" style="margin-top:16px"><table><thead><tr>' +
      '<th class="c">Meddelad</th><th class="c">LinkedIn</th><th class="c">Ringt</th><th class="c">Mejlat</th><th class="c">Tackat<br>nej</th><th>Företag / kontakt</th><th>Artikel</th><th>Ansvarig</th><th><span class="dold">Åtgärder</span></th>' +
      '</tr></thead><tbody>' + (rader || '<tr><td colspan="9" class="tom">Inga leads här än. Skicka artiklar hit med <strong>→ Leads</strong> i Redaktionsplanen.</td></tr>') + '</tbody></table></div>';
    $('#innehall').innerHTML = html;
  }

  function siffra(etikett, tal, under) {
    return '<div class="siffra"><div class="etikett">' + esc(etikett) + '</div><div class="tal">' + esc(tal) + '</div>' + (under ? '<div class="under">' + esc(under) + '</div>' : '') + '</div>';
  }

  function narText(datum) {
    if (!datum) return 'nyligen';
    var dagar = Math.round((new Date(idag() + 'T12:00:00') - new Date(datum + 'T12:00:00')) / 86400000);
    return dagar === 0 ? 'idag' : dagar === 1 ? 'igår' : 'nyligen';
  }

  // Mötesförslag nästa vecka, t.ex. "tisdag 15 december kl. 10.00"
  function motesTid(i) {
    var t = (C.MOTESTIDER || [])[i];
    if (!t) return '';
    var MAN = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december'];
    var DAG = ['söndag', 'måndag', 'tisdag', 'onsdag', 'torsdag', 'fredag', 'lördag'];
    var d = new Date(); d.setHours(12, 0, 0, 0);
    var tillMandag = ((8 - d.getDay()) % 7) || 7;
    d.setDate(d.getDate() + tillMandag + (t.dag - 1));
    return DAG[d.getDay()] + ' ' + d.getDate() + ' ' + MAN[d.getMonth()] + ' kl. ' + t.tid;
  }

  // Öppna Gmail i avsändarens jobbkonto (PERSONER.<namn>.mejl i config.js)
  // Signatur i mejltexten, om inte Gmail lägger in personens egen
  function signatur() {
    var p = (C.PERSONER || {})[state.namn] || {};
    if (p.signatur) return '\n' + p.signatur;
    return '\n--\n' + (p.namn || state.namn) + '\nCommercial Insights Sweden AB' + (p.telefon ? '\n' + p.telefon : '');
  }

  function gmailKonto() {
    var p = (C.PERSONER || {})[state.namn] || {};
    return p.mejl ? 'authuser=' + encodeURIComponent(p.mejl) + '&' : '';
  }

  // Går länken till någon av våra sajter (HO, DM, DR)?
  function arVarLank(u) {
    return /^https?:\/\/(www\.)?(hallbaromstallning|dagensmedarbetare|dagensrapport)\.se(\/|\?|$)/i.test(String(u || '').trim());
  }
  var EJ_VAR_LANK = 'Länken går inte till Hållbar Omställning, Dagens Medarbetare eller Dagens Rapport. Använd länken till vår artikel, inte till pressmeddelandet.';

  function mejla(l, salj, tabell) {
    if (!l) return;
    var nej = l.avvisad ? l : tackatNejFor(l.foretag, l.mejl, l.id);
    if (nej && !confirm((nej.kontaktNamn || nej.foretag || 'Kontakten') + ' på ' + (nej.foretag || 'bolaget') + ' tackade nej ' + String(nej.avvisad).slice(0, 10) + '. Mejla ändå?')) return;
    var mall = salj ? C.SALJMEJL : (C.MALLAR[l.publikation] || C.MALLAR.HO);
    var namn = String(l.kontaktNamn || '').trim();
    var personer = C.PERSONER || {};
    var kollegaKort = state.namn === 'Mikael' ? 'Kalle' : 'Mikael';
    var jag = personer[state.namn] || {}, kol = personer[kollegaKort] || {};
    var fornamn = namn.split(/\s+/)[0] || '';
    var ers = {
      fornamn: fornamn, namn: namn, foretag: l.foretag || '',
      halsning: fornamn ? 'Hej ' + fornamn + ',' : 'Hej,', inledning: l.inledning || '',
      avsandareFullt: jag.namn || state.namn, kollegaFullt: kol.namn || kollegaKort, telefon: jag.telefon || '',
      rubrik: l.artikelRubrik || '', url: l.url || '', avsandare: state.namn,
      kollega: state.namn === 'Mikael' ? 'Kalle' : 'Mikael',
      publikation: (C.PUBLIKATIONER[l.publikation] || {}).namn || '',
      nar: narText(l.publiceradDatum), signatur: signatur(),
      artikelrad: salj && arVarLank(l.url)
        ? 'Vi driver också ett antal nyhetssajter, bland annat ' + (((C.PUBLIKATIONER[l.publikation] || {}).namn) || 'en av dem') +
          ' där vår redaktion nyligen skrev om er' + (l.artikelRubrik ? ': "' + l.artikelRubrik + '"' : '') + ' (' + l.url + ').\n\n'
        : '',
      amnesrad: l.url && C.PUBLIKATIONER[l.publikation]
        ? 'Vi skrev om er på ' + C.PUBLIKATIONER[l.publikation].namn
        : 'Synas i media – förtjänt och köpt | Commercial Insights',
      tid1: motesTid(0), tid2: motesTid(1)
    };
    var fyll = function (s) { return s.replace(/\{(\w+)\}/g, function (_, k) { return ers[k] != null ? ers[k] : ''; }); };
    var till = encodeURIComponent(l.mejl || ''), amne = encodeURIComponent(fyll(mall.amne)), text = encodeURIComponent(fyll(mall.text));
    var val = lasLokalt(LS_MEJL) || 'gmail';
    if (val === 'gmail') window.open('https://mail.google.com/mail/?' + gmailKonto() + 'view=cm&fs=1&to=' + till + '&su=' + amne + '&body=' + text, '_blank', 'noopener');
    else if (val === 'outlook') window.open('https://outlook.office.com/mail/deeplink/compose?to=' + till + '&subject=' + amne + '&body=' + text, '_blank', 'noopener');
    else window.location.href = 'mailto:' + till + '?subject=' + amne + '&body=' + text;
    if (!l.mejlat) {
      setTimeout(function () {
        if (salj) { if (confirm('Bocka i Mejlat för ' + (l.foretag || 'leaden') + '?')) andra(tabell || 'leads', l.id, { mejlat: true }); }
        else if (confirm('Bocka i Mejlat och Meddelad för ' + (l.foretag || 'leaden') + '?')) andra('leads', l.id, { mejlat: true, meddelad: true });
      }, 800);
    }
  }

  function tillVarm(id, knapp) {
    knapp.disabled = true;
    api('tillVarm', { id: id, steg: C.STEG[0] }).then(function (svar) {
      var l = hitta('leads', id); if (l) l.varm = true;
      state.data.varma.push(svar.rad);
      rita();
      toast('Tillagd på Varma leads');
    }).catch(function (err) { knapp.disabled = false; toast(err.message, true); });
  }

  /* ----- Varma leads ----- */

  function ritaVarma() {
    var lista = filtrera(state.data.varma);
    var html = '<div class="siffror">';
    C.STEG.forEach(function (s) {
      var i = lista.filter(function (v) { return v.steg === s; });
      var summa = i.reduce(function (acc, v) { return acc + (Number(v.belopp) || 0); }, 0);
      html += siffra(s, i.length, summa ? kronor(summa) : '');
    });
    html += '</div><div class="tavla" style="margin-top:16px">';
    C.STEG.forEach(function (s) {
      var kort = lista.filter(function (v) { return (v.steg || C.STEG[0]) === s; });
      kort.sort(function (a, b) { return String(a.nastaDatum || '9999').localeCompare(String(b.nastaDatum || '9999')); });
      html += '<section class="kolumn" aria-label="' + esc(s) + '"><h2><span>' + esc(s) + '</span><span class="mono underrad">' + kort.length + '</span></h2>' +
        kort.map(ritaKort).join('') + '</section>';
    });
    html += '</div>';
    $('#innehall').innerHTML = html;
  }

  function ritaKort(v) {
    var sen = v.nastaDatum && v.nastaDatum < idag();
    return '<article class="kort">' +
      '<div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start"><div>' +
      '<button type="button" class="radlank foretag" data-varmred="' + esc(v.id) + '">' + esc(v.foretag || '(företag)') + '</button>' + hemsidaLank(v.foretag, ((v.leadId && hitta('leads', v.leadId)) || {}).mejl) +
      '<div class="rad">' + esc(v.kontaktNamn || '') + (v.kontaktRoll ? ' · ' + esc(v.kontaktRoll) : '') + '</div></div>' + pubBadge(v.publikation) + '</div>' +
      (v.artikelRubrik ? '<div class="underrad">Via: ' + esc(v.artikelRubrik) + '</div>' : '') +
      (Number(v.belopp) ? '<div style="font-size:14px"><span class="underrad">Belopp</span> <strong>' + kronor(v.belopp) + '</strong></div>' : '') +
      '<div class="nasta"><span class="etikett">Nästa steg</span><span>' + esc(v.nastaSteg || '–') + '</span>' +
      '<div class="fot"><span class="mono' + (sen ? ' forsenad' : '') + '">' + (v.nastaDatum ? kortDatum(v.nastaDatum) : '') + '</span><span>' + esc(v.ansvarig || '') + '</span></div></div>' +
      '<select class="inline-select" data-steg="' + esc(v.id) + '" aria-label="Flytta till">' + options(C.STEG, v.steg || C.STEG[0]) + '</select>' +
      (v.steg === 'Affär' ? (finnsKund(v.foretag) ? '<span class="klart-markering">Kund ✓</span>' : '<button type="button" class="knapp liten primar" data-tillkund="' + esc(v.id) + '">→ Kund</button>') : '') +
      '</article>';
  }

  /* ---------------- Dialoger ---------------- */

  $$('dialog').forEach(function (d) {
    d.addEventListener('click', function (e) {
      if (e.target.closest('[data-stang]')) d.close();
    });
  });

  /* ----- Artikel ----- */

  var artikelRed = null;
  var artikelPub = 'HO';
  var artikelTyp = 'Redaktionell';

  function ritaPubVal() {
    $('#a-pub').innerHTML = Object.keys(C.PUBLIKATIONER).map(function (p) {
      var info = C.PUBLIKATIONER[p];
      return '<button type="button" data-p="' + p + '" aria-pressed="' + (artikelPub === p) + '"><span class="ruta" style="width:10px;height:10px;border-radius:3px;display:inline-block;background:' + info.farg + '"></span>' + esc(info.namn) + '</button>';
    }).join('');
  }
  function ritaTyp() {
    $$('#dlg-artikel .segment button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.typ === artikelTyp)); });
    $('#a-typ-text').textContent = artikelTyp === 'Betald' ? 'Betald – går inte vidare till Leads.' : 'Kan skickas vidare till Leads när den är publicerad.';
  }
  $('#a-pub').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    artikelPub = b.dataset.p; ritaPubVal();
  });
  $$('#dlg-artikel .segment button').forEach(function (b) {
    b.addEventListener('click', function () { artikelTyp = b.dataset.typ; ritaTyp(); });
  });

  function kontaktHtml(k) {
    k = k || {};
    return '<div class="kontakt">' +
      klistraHtml() +
      '<button type="button" class="knapp liten ta-bort" aria-label="Ta bort kontakt" title="Ta bort kontakt">×</button>' +
      '<details class="kontakt-detaljer">' + sammanfattningHtml(k) +
        '<div class="rutnat2">' +
          '<div class="falt"><span>Namn</span><input type="text" data-k="namn" value="' + esc(k.namn) + '"></div>' +
          '<div class="falt"><span>Roll</span><input type="text" data-k="roll" value="' + esc(k.roll) + '" placeholder="T.ex. kommunikationschef"></div>' +
          '<div class="falt"><span>Mejl</span><input type="email" data-k="mejl" value="' + esc(k.mejl) + '"></div>' +
          '<div class="falt"><span>Telefon</span><input type="text" data-k="telefon" value="' + esc(k.telefon) + '"></div>' +
          '<div class="falt" style="grid-column:1 / -1"><span>Företag <span style="font-weight:400;color:var(--dampad)">– om annat än artikelns bolag</span></span><input type="text" data-k="foretag" value="' + esc(k.foretag) + '"></div>' +
        '</div>' +
      '</details>' +
      '</div>';
  }

  // Kort rad som visar det som är ifyllt; klick fäller ut fälten
  function sammanfattningHtml(k) {
    return '<summary><span class="sammanfattning">' + esc(sammanfattningText(k)) + '</span><span class="andra-lank">Ändra</span></summary>';
  }
  function sammanfattningText(k) {
    var delar = [k.namn, k.roll, k.mejl, k.telefon, k.foretag].filter(function (v) { return v && String(v).trim(); });
    return delar.length ? delar.join(' · ') : 'Ingen kontaktperson ifylld – klistra in ovan eller fyll i för hand';
  }
  function uppdateraSammanfattning(rot) {
    var d = rot && $('.kontakt-detaljer', rot);
    if (!d) return;
    var v = function (sel) { var el = $(sel, d); return el ? el.value : ''; };
    var k = {
      namn: v('[data-k=namn],[data-f=kNamn]'), roll: v('[data-k=roll],[data-f=kRoll]'),
      mejl: v('[data-k=mejl],[data-f=kMejl]'), telefon: v('[data-k=telefon],[data-f=kTel]'), foretag: v('[data-k=foretag]')
    };
    $('.sammanfattning', d).textContent = sammanfattningText(k);
  }

  /* ----- Klistra in kontaktuppgifter i ett fält ----- */

  function klistraHtml() {
    return '<div class="falt klistra-falt"><span>Klistra in kontaktuppgifter <span style="font-weight:400;color:var(--dampad)">– signatur eller rad ur pressmeddelande, fälten fylls i själva</span></span>' +
      '<textarea class="klistra" data-klistra rows="2" placeholder="T.ex. Anna Andersson, kommunikationschef, 070-123 45 67, anna@foretag.se"></textarea>' +
      '<span class="hjalp klistra-info" aria-live="polite"></span></div>';
  }

  // Fyller fälten i "rot" utifrån den inklistrade texten. falt = { namn: selector, roll: ..., mejl: ..., telefon: ..., foretag: ... }
  function fyllKontakt(textarea, rot, falt, efter) {
    var tolkat = window.tolkaKontakt(textarea.value);
    var ifyllda = [];
    Object.keys(falt).forEach(function (k) {
      var el = $(falt[k], rot);
      if (el && tolkat[k]) {
        el.value = tolkat[k];
        ifyllda.push({ namn: 'namn', roll: 'roll', mejl: 'mejl', telefon: 'telefon', foretag: 'företag' }[k]);
        if (efter) efter(el, tolkat[k]);
      }
    });
    uppdateraSammanfattning(rot.closest('.kontakt, .kontakt-ruta') || rot);
    var info = $('.klistra-info', textarea.parentNode);
    if (info) info.textContent = textarea.value.trim()
      ? (ifyllda.length ? 'Ifyllt: ' + ifyllda.join(', ') + '. Kontrollera gärna.' : 'Hittade inget att fylla i – skriv in uppgifterna själv.')
      : '';
  }

  document.addEventListener('input', function (e) {
    var t = e.target;
    if (t.closest && t.closest('.kontakt-detaljer')) { uppdateraSammanfattning(t.closest('.kontakt, .kontakt-ruta')); return; }
    if (!t.matches || !t.matches('[data-klistra]')) return;
    clearTimeout(t._tid);
    t._tid = setTimeout(function () {
      var kontakt = t.closest('.kontakt');
      var imp = t.closest('[data-i]');
      if (kontakt) {
        fyllKontakt(t, kontakt, { namn: '[data-k=namn]', roll: '[data-k=roll]', mejl: '[data-k=mejl]', telefon: '[data-k=telefon]', foretag: '[data-k=foretag]' });
      } else if (imp) {
        var rad = importRader[Number(imp.dataset.i)];
        fyllKontakt(t, $('.kontakt-ruta', imp) || imp, { namn: '[data-f=kNamn]', roll: '[data-f=kRoll]', mejl: '[data-f=kMejl]', telefon: '[data-f=kTel]' }, function (el, v) { rad[el.dataset.f] = v; });
      } else if (t.closest('#dlg-lead')) {
        fyllKontakt(t, $('#dlg-lead'), { namn: '#l-namn', roll: '#l-roll', mejl: '#l-mejl', telefon: '#l-tel', foretag: '#l-foretag' });
      }
    }, 250);
  });

  $('#a-ny-kontakt').addEventListener('click', function () {
    $('#a-kontakter').insertAdjacentHTML('beforeend', kontaktHtml({}));
  });
  $('#a-kontakter').addEventListener('click', function (e) {
    if (e.target.closest('.ta-bort')) e.target.closest('.kontakt').remove();
  });

  function oppnaArtikel(a) {
    artikelRed = a || null;
    a = a || {};
    $('#dlg-artikel-h').textContent = artikelRed ? 'Redigera artikel' : 'Ny artikel';
    $('#a-spara').textContent = artikelRed ? 'Spara' : 'Lägg till';
    $('#a-ta-bort').classList.toggle('dold', !artikelRed);
    artikelPub = a.publikation || (state.filter.pub !== 'alla' ? state.filter.pub : 'HO');
    artikelTyp = a.typ || 'Redaktionell';
    $('#a-url').value = a.url || '';
    $('#a-rubrik').value = a.rubrik || '';
    $('#a-format').innerHTML = options(C.FORMAT, a.format || C.FORMAT[0]);
    $('#a-datum').value = a.planeratDatum || '';
    var ansv = a.ansvarig || (C.ANSVARIGA.indexOf(state.namn) >= 0 ? state.namn : C.ANSVARIGA[0]);
    $('#a-ansvarig').innerHTML = options(C.ANSVARIGA, ansv);
    $('#a-status').innerHTML = options(C.STATUS, a.status || 'Idé');
    $('#a-pubdatum').value = a.publiceradDatum || '';
    $('#a-bolag').value = a.bolag || '';
    var k = kontakterAv(a);
    $('#a-kontakter').innerHTML = (k.length ? k : [{}]).map(kontaktHtml).join('');
    $('#a-hamta-info').textContent = 'Är artikeln redan publicerad? Klistra in länken så fylls publikation, rubrik och datum i automatiskt.';
    ritaPubVal(); ritaTyp();
    $('#dlg-artikel').showModal();
  }

  $('#a-hamta').addEventListener('click', function () {
    var url = $('#a-url').value.trim();
    if (!saker_url(url)) { toast('Klistra in en hel länk som börjar med https://', true); return; }
    var knapp = this; knapp.disabled = true;
    $('#a-hamta-info').textContent = 'Hämtar…';
    api('hamta', { urls: [url] }).then(function (svar) {
      var r = svar.artiklar[0] || {};
      if (r.fel) { $('#a-hamta-info').textContent = r.fel + '. Fyll i uppgifterna själv.'; return; }
      if (r.publikation) { artikelPub = r.publikation; ritaPubVal(); }
      if (r.rubrik) $('#a-rubrik').value = r.rubrik;
      if (r.rubrik && !$('#a-bolag').value.trim()) $('#a-bolag').value = gissaBolag(r.rubrik);
      if (r.publiceradDatum) { $('#a-pubdatum').value = r.publiceradDatum; if (!$('#a-datum').value) $('#a-datum').value = r.publiceradDatum; $('#a-status').value = 'Publicerad'; }
      $('#a-hamta-info').textContent = !arVarLank(url) ? 'Obs! ' + EJ_VAR_LANK : r.finnsRedan && !artikelRed ? 'Obs! Den här länken finns redan i planen.' : 'Hämtat. Kontrollera uppgifterna.';
    }).catch(function (e) { $('#a-hamta-info').textContent = 'Kunde inte hämta: ' + e.message; })
      .then(function () { knapp.disabled = false; });
  });

  $('#form-artikel').addEventListener('submit', function (e) {
    e.preventDefault();
    var kontakter = $$('#a-kontakter .kontakt').map(function (div) {
      var o = {};
      $$('[data-k]', div).forEach(function (i) { if (i.value.trim()) o[i.dataset.k] = i.value.trim(); });
      return o;
    }).filter(function (o) { return Object.keys(o).length; });
    var status = $('#a-status').value;
    var rad = {
      publikation: artikelPub,
      rubrik: $('#a-rubrik').value.trim(),
      format: $('#a-format').value,
      planeratDatum: $('#a-datum').value,
      ansvarig: $('#a-ansvarig').value,
      typ: artikelTyp,
      status: status,
      url: $('#a-url').value.trim(),
      publiceradDatum: $('#a-pubdatum').value,
      bolag: $('#a-bolag').value.trim(),
      kontakter: JSON.stringify(kontakter)
    };
    if (!rad.rubrik) { toast('Skriv en rubrik', true); return; }
    if (rad.url && !arVarLank(rad.url) && !confirm(EJ_VAR_LANK + '\n\nSpara ändå?')) return;
    rad.status = 'Publicerad';
    if (!rad.publiceradDatum) rad.publiceradDatum = idag();
    var knapp = $('#a-spara'); knapp.disabled = true;
    var p = artikelRed
      ? andra('artiklar', artikelRed.id, rad)
      : api('add', { tabell: 'artiklar', rad: rad }).then(function (svar) { state.data.artiklar.push(svar.rad); rita(); });
    p.then(function () { $('#dlg-artikel').close(); toast(artikelRed ? 'Sparat' : 'Artikeln är tillagd'); })
      .catch(function (err) { toast(err.message, true); })
      .then(function () { knapp.disabled = false; });
  });

  $('#a-ta-bort').addEventListener('click', function () {
    if (!artikelRed) return;
    $('#dlg-artikel').close();
    taBortMedAngra('artiklar', artikelRed.id, 'Artikeln "' + (artikelRed.rubrik || '').slice(0, 40) + '" är borttagen');
  });

  /* ----- Klistra in flera ----- */

  var importRader = [];

  function oppnaImport() {
    importRader = [];
    $('#i-lankar').value = '';
    $('#i-resultat').innerHTML = '';
    $('#i-spara').disabled = true;
    $('#i-spara').textContent = 'Lägg till i planen';
    $('#dlg-import').showModal();
    $('#i-lankar').focus();
  }

  $('#i-hamta').addEventListener('click', function () {
    var urls = ($('#i-lankar').value.match(/https?:\/\/[^\s<>"',;]+/gi) || []);
    if (!urls.length) { toast('Hittade inga länkar', true); return; }
    var knapp = this; knapp.disabled = true;
    $('#i-resultat').innerHTML = '<div class="hjalp">Hämtar ' + urls.length + ' artiklar…</div>';
    api('hamta', { urls: urls }).then(function (svar) {
      importRader = svar.artiklar.map(function (r) {
        return Object.assign({ typ: 'Redaktionell', ansvarig: C.ANSVARIGA.indexOf(state.namn) >= 0 ? state.namn : C.ANSVARIGA[0], bolag: gissaBolag(r.rubrik) }, r);
      });
      ritaImport();
    }).catch(function (e) { $('#i-resultat').innerHTML = '<div class="felmeddelande">Kunde inte hämta: ' + esc(e.message) + '</div>'; })
      .then(function () { knapp.disabled = false; });
  });

  function ritaImport() {
    var nya = importRader.filter(function (r) { return !r.finnsRedan; });
    var html = '<h3 style="margin:4px 0 0;font-size:16px">' + nya.length + ' nya artiklar' +
      (importRader.length - nya.length ? ' <span style="font-weight:400;color:var(--dampad)">· ' + (importRader.length - nya.length) + ' finns redan</span>' : '') + '</h3>';
    html += importRader.map(function (r, i) {
      if (r.finnsRedan) {
        return '<div class="imp-kort finns"><div><strong>Finns redan:</strong> ' + esc(r.rubrik || r.url) + ' – hoppas över.</div></div>';
      }
      var pubOpts = Object.keys(C.PUBLIKATIONER).map(function (p) { return '<option value="' + p + '"' + (r.publikation === p ? ' selected' : '') + '>' + p + ' – ' + esc(C.PUBLIKATIONER[p].namn) + '</option>'; }).join('');
      return '<div class="imp-kort' + (r.fel ? ' fel' : '') + '" data-i="' + i + '">' +
        (r.fel ? '<div class="felmeddelande">' + esc(r.fel) + ' – fyll i rubriken själv.</div>' : '') +
        (!arVarLank(r.url) ? '<div class="felmeddelande">' + esc(EJ_VAR_LANK) + '</div>' : '') +
        '<div class="imp-topp"><div class="falt"><span>Rubrik</span><input type="text" data-f="rubrik" value="' + esc(r.rubrik) + '"></div></div>' +
        '<div class="underrad mono" style="word-break:break-all">' + esc(r.url) + '</div>' +
        '<div class="rutnat4">' +
          '<div class="falt"><span>Publikation</span><select data-f="publikation"><option value="">–</option>' + pubOpts + '</select></div>' +
          '<div class="falt"><span>Publicerad</span><input type="date" data-f="publiceradDatum" value="' + esc(r.publiceradDatum) + '"></div>' +
          '<div class="falt"><span>Ansvarig hos oss</span><select data-f="ansvarig">' + options(C.ANSVARIGA, r.ansvarig) + '</select></div>' +
          '<div class="falt"><span>Typ</span><select data-f="typ">' + options(['Redaktionell', 'Betald'], r.typ) + '</select></div>' +
        '</div>' +
        '<div class="falt"><span>Bolag som nämns <span style="font-weight:400;color:var(--dampad)">– separera med komma</span></span><input type="text" data-f="bolag" value="' + esc(r.bolag) + '"></div>' +
        '<div class="kontakt-ruta">' + klistraHtml() +
          '<details class="kontakt-detaljer">' + sammanfattningHtml({ namn: r.kNamn, roll: r.kRoll, mejl: r.kMejl, telefon: r.kTel }) +
            '<div class="rutnat4">' +
              '<div class="falt"><span>Kontaktperson</span><input type="text" data-f="kNamn" value="' + esc(r.kNamn) + '"></div>' +
              '<div class="falt"><span>Roll</span><input type="text" data-f="kRoll" value="' + esc(r.kRoll) + '" placeholder="Marknad / kommunikation"></div>' +
              '<div class="falt"><span>Mejl</span><input type="email" data-f="kMejl" value="' + esc(r.kMejl) + '"></div>' +
              '<div class="falt"><span>Telefon</span><input type="text" data-f="kTel" value="' + esc(r.kTel) + '"></div>' +
            '</div>' +
          '</details>' +
        '</div>' +
      '</div>';
    }).join('');
    $('#i-resultat').innerHTML = html;
    $('#i-spara').disabled = !nya.length;
    $('#i-spara').textContent = nya.length ? 'Lägg till ' + nya.length + ' i planen' : 'Lägg till i planen';
  }

  $('#i-resultat').addEventListener('input', function (e) {
    var kort = e.target.closest('[data-i]'); if (!kort || !e.target.dataset.f) return;
    importRader[Number(kort.dataset.i)][e.target.dataset.f] = e.target.value;
  });
  $('#i-resultat').addEventListener('change', function (e) {
    var kort = e.target.closest('[data-i]'); if (!kort || !e.target.dataset.f) return;
    importRader[Number(kort.dataset.i)][e.target.dataset.f] = e.target.value;
  });

  $('#i-spara').addEventListener('click', function () {
    var rader = importRader.filter(function (r) { return !r.finnsRedan; }).map(function (r) {
      var kontakter = [];
      if (r.kNamn || r.kMejl) kontakter.push({ namn: r.kNamn || '', roll: r.kRoll || '', mejl: r.kMejl || '', telefon: r.kTel || '' });
      return {
        publikation: r.publikation || '', rubrik: (r.rubrik || '').trim() || r.url, url: r.url,
        publiceradDatum: r.publiceradDatum || '', planeratDatum: r.publiceradDatum || '',
        ansvarig: r.ansvarig, typ: r.typ, status: 'Publicerad',
        bolag: r.bolag || '', format: 'Nyhet', kontakter: JSON.stringify(kontakter)
      };
    });
    if (!rader.length) return;
    var knapp = this; knapp.disabled = true;
    api('addMany', { tabell: 'artiklar', rader: rader }).then(function (svar) {
      state.data.artiklar = state.data.artiklar.concat(svar.rader);
      $('#dlg-import').close();
      rita();
      toast(svar.rader.length + ' artiklar tillagda');
    }).catch(function (err) { knapp.disabled = false; toast(err.message, true); });
  });

  /* ----- Lead ----- */

  var leadRed = null;
  function oppnaLead(l) {
    if (!l) return;
    leadRed = l;
    $('#l-artikel').innerHTML = (l.artikelRubrik ? 'Från: <strong>' + esc(l.artikelRubrik) + '</strong>' : '');
    $('#l-klistra').innerHTML = klistraHtml();
    $('#l-foretag').value = l.foretag || '';
    $('#l-namn').value = l.kontaktNamn || '';
    $('#l-roll').value = l.kontaktRoll || '';
    $('#l-mejl').value = l.mejl || '';
    $('#l-tel').value = l.telefon || '';
    $('#l-anteckning').value = l.anteckning || '';
    $('#l-ansvarig').innerHTML = options(C.ANSVARIGA, l.ansvarig || C.ANSVARIGA[0]);
    $('#dlg-lead').showModal();
  }
  $('#form-lead').addEventListener('submit', function (e) {
    e.preventDefault();
    andra('leads', leadRed.id, {
      foretag: $('#l-foretag').value.trim(), kontaktNamn: $('#l-namn').value.trim(), kontaktRoll: $('#l-roll').value.trim(),
      mejl: $('#l-mejl').value.trim(), telefon: $('#l-tel').value.trim(), anteckning: $('#l-anteckning').value, ansvarig: $('#l-ansvarig').value
    }).then(function () { toast('Sparat'); }).catch(function () {});
    $('#dlg-lead').close();
  });
  $('#l-ta-bort').addEventListener('click', function () {
    if (!leadRed || !confirm('Ta bort leaden ' + (leadRed.foretag || '') + '?')) return;
    var id = leadRed.id;
    api('delete', { tabell: 'leads', id: id }).then(function () {
      state.data.leads = state.data.leads.filter(function (l) { return String(l.id) !== String(id); });
      $('#dlg-lead').close(); rita(); toast('Borttagen');
    }).catch(function (err) { toast(err.message, true); });
  });

  /* ----- Varm ----- */

  var varmRed = null;
  function oppnaVarm(v) {
    if (!v) return;
    varmRed = v;
    $('#v-artikel').innerHTML = v.artikelRubrik ? 'Via: <strong>' + esc(v.artikelRubrik) + '</strong>' : '';
    $('#v-foretag').value = v.foretag || '';
    $('#v-steg').innerHTML = options(C.STEG, v.steg || C.STEG[0]);
    $('#v-namn').value = v.kontaktNamn || '';
    $('#v-belopp').value = v.belopp || '';
    $('#v-nasta').value = v.nastaSteg || '';
    $('#v-datum').value = v.nastaDatum || '';
    $('#v-ansvarig').innerHTML = options(C.ANSVARIGA, v.ansvarig || C.ANSVARIGA[0]);
    $('#v-anteckning').value = v.anteckning || '';
    $('#dlg-varm').showModal();
  }
  $('#form-varm').addEventListener('submit', function (e) {
    e.preventDefault();
    andra('varma', varmRed.id, {
      foretag: $('#v-foretag').value.trim(), steg: $('#v-steg').value, kontaktNamn: $('#v-namn').value.trim(),
      belopp: $('#v-belopp').value ? Number($('#v-belopp').value) : '', nastaSteg: $('#v-nasta').value.trim(),
      nastaDatum: $('#v-datum').value, ansvarig: $('#v-ansvarig').value, anteckning: $('#v-anteckning').value
    }).then(function () { toast('Sparat'); }).catch(function () {});
    $('#dlg-varm').close();
  });
  $('#v-ta-bort').addEventListener('click', function () {
    if (!varmRed || !confirm('Ta bort ' + (varmRed.foretag || 'kortet') + ' från Varma leads?')) return;
    var id = varmRed.id;
    api('delete', { tabell: 'varma', id: id }).then(function () {
      state.data.varma = state.data.varma.filter(function (v) { return String(v.id) !== String(id); });
      $('#dlg-varm').close(); rita(); toast('Borttagen');
    }).catch(function (err) { toast(err.message, true); });
  });


  /* ----- Prospekt ----- */

  // Delar upp kontaktavsnittet i personer och tolkar var och en
  function kontakterUrText(text) {
    var rader = String(text || '').split('\n').filter(Boolean);
    if (rader.length && /^(kontakt|för |mer info|ytterligare|for |media|press|frågor|vid frågor)/i.test(rader[0]) && !/@/.test(rader[0])) rader.shift();
    var grupper = [], aktuell = [];
    rader.forEach(function (r) {
      var nyPerson = !/@|\d{3}|:/.test(r) && aktuell.some(function (x) { return /@|\d{3}/.test(x); });
      if (nyPerson) { grupper.push(aktuell); aktuell = []; }
      aktuell.push(r);
    });
    if (aktuell.length) grupper.push(aktuell);
    return grupper.map(function (g) { return window.tolkaKontakt(g.join('\n')); })
      .filter(function (k) { return k.namn || k.mejl; });
  }
  function basKontakt(p) {
    var lista = kontakterUrText(p.kontaktText);
    return lista.filter(function (k) { return k.mejl && /press|kommunikat|media|marknad|\bpr\b|information/i.test(k.roll); })[0] ||
      lista.filter(function (k) { return k.mejl; })[0] || lista[0] || {};
  }
  var SYNL_ORDNING = { 'Aktiv men syns lite': 0, 'Syns lite': 1, 'Tyst': 2, '': 3, 'Syns mycket': 4 };

  function ritaProspekt() {
    var f = state.filter;
    var alla = state.data.prospekt || [];
    var lista = alla.filter(function (p) {
      if (f.psajt !== 'alla' && p.sajt !== f.psajt) return false;
      if (f.doljMejlade && (p.mejlat || p.tillLeads)) return false;
      return true;
    });
    lista.sort(function (a, b) {
      if (f.psort === 'synlighet') {
        var s = (SYNL_ORDNING[a.synlighet || ''] || 0) - (SYNL_ORDNING[b.synlighet || ''] || 0);
        if (s) return s;
      }
      return String(b.datum).localeCompare(String(a.datum)) || String(b.skapad).localeCompare(String(a.skapad));
    });
    var html = '<div class="siffror">' +
      siffra('Prospekt', alla.length, 'senaste 30 dagarna') +
      siffra('HO', alla.filter(function (p) { return p.sajt === 'HO'; }).length) +
      siffra('DM', alla.filter(function (p) { return p.sajt === 'DM'; }).length) +
      siffra('Aktiv men syns lite', alla.filter(function (p) { return p.synlighet === 'Aktiv men syns lite'; }).length) +
      siffra('Mejlade', alla.filter(function (p) { return p.mejlat; }).length) +
      '</div>';
    var rader = lista.map(function (p) {
      var k = basKontakt(p);
      var antalK = kontakterUrText(p.kontaktText).length;
      var etikett = finnsKund(p.bolag) ? ' <span class="klart-markering">Kund</span>'
        : finnsLead(p.bolag) ? ' <span class="klart-markering">Lead</span>' : '';
      var sajt = C.PUBLIKATIONER[p.sajt] ? pubBadge(p.sajt) : '<span class="underrad">Övrigt</span>';
      var synl = p.synlighet ? '<strong style="font-size:13px">' + esc(p.synlighet) + '</strong>' : '<span class="underrad">–</span>';
      var nyh = (p.nyhetsAntal === '' || p.nyhetsAntal == null) ? '?' : esc(p.nyhetsAntal);
      return '<tr' + (p.mejlat || p.tillLeads ? ' class="klar"' : '') + '>' +
        '<td class="c"><input type="checkbox" data-pbock="' + esc(p.id) + '"' + (p.mejlat ? ' checked' : '') + ' aria-label="Mejlat"></td>' +
        '<td class="bolag"><strong>' + esc(p.bolag || '(bolag)') + '</strong>' + hemsidaLank(p.bolag, k.mejl) + etikett +
          '<div class="underrad"' + (p.kontaktText ? ' title="' + esc(p.kontaktText) + '"' : '') + '>' +
          (k.namn || k.mejl ? esc([k.namn || k.mejl, k.roll].filter(Boolean).join(', ')) + (antalK > 1 ? ' · +' + (antalK - 1) : '') : 'Ingen kontakt hittad') + '</div></td>' +
        '<td class="artikel"><div class="underrad" style="margin-bottom:3px">' + sajt + ' <span class="mono">' + kortDatum(p.datum) + '</span> · ' + esc(p.kalla || '') + '</div>' +
          '<a href="' + esc(p.url) + '" target="_blank" rel="noopener">' + esc(p.rubrik) + ' ↗</a></td>' +
        '<td>' + synl + '<div class="underrad">' + esc(p.pmAntal || 0) + ' pressmedd. · ' + nyh + ' nyheter</div></td>' +
        '<td style="white-space:nowrap"><div class="knapprad" style="gap:6px;flex-wrap:nowrap">' +
          '<button type="button" class="knapp liten" data-pmejl="' + esc(p.id) + '"' + (k.mejl ? '' : ' title="Mejladress saknas"') + '>Säljmejl</button>' +
          (p.tillLeads ? '<span class="klart-markering">Lead ✓</span>' : '<button type="button" class="knapp liten" data-pleads="' + esc(p.id) + '">→ Leads</button>') +
          '<button type="button" class="knapp liten" data-psparr="' + esc(p.id) + '" title="Dölj alla pressmeddelanden från bolaget, även framöver">Spärra bolag</button>' +
          '<button type="button" class="knapp liten fara" data-pdolj="' + esc(p.id) + '" aria-label="Dölj" title="Dölj">×</button></div></td>' +
        '</tr>';
    }).join('');
    html += '<div class="tabellram" style="margin-top:16px"><table><thead><tr>' +
      '<th class="c">Mejlat</th><th>Bolag / kontakt</th><th>Pressmeddelande</th>' +
      '<th title="Pressmeddelanden senaste 90 dagarna och nyhetsartiklar senaste 30 dagarna (Google Nyheter, ungefärligt)">Synlighet</th><th><span class="dold">Åtgärder</span></th>' +
      '</tr></thead><tbody>' + (rader || '<tr><td colspan="5" class="tom">Inga prospekt än. Insamlingen hämtar nya pressmeddelanden var 30:e minut, eller tryck <strong>Hämta nya nu</strong>.</td></tr>') +
      '</tbody></table></div>';
    $('#innehall').innerHTML = html;
  }

  function finnsLead(namn) {
    var n = normNamn(namn);
    return !!n && state.data.leads.some(function (l) { return normNamn(l.foretag) === n; });
  }

  function mejlaProspekt(p) {
    if (!p) return;
    var k = basKontakt(p);
    mejla({ id: p.id, foretag: p.bolag, kontaktNamn: k.namn || '', mejl: k.mejl || '', url: p.url, mejlat: p.mejlat,
      inledning: 'Såg ert pressmeddelande om "' + p.rubrik + '" (' + p.url + ').\n\n' }, true, 'prospekt');
  }

  function prospektTillLeads(id, knapp) {
    var p = hitta('prospekt', id);
    if (!p) return;
    knapp.disabled = true;
    var k = basKontakt(p);
    api('add', { tabell: 'leads', rad: {
      publikation: '', artikelRubrik: p.rubrik, url: p.url, publiceradDatum: p.datum, foretag: p.bolag,
      kontaktNamn: k.namn || '', kontaktRoll: k.roll || '', mejl: k.mejl || '', telefon: k.telefon || '',
      mejlat: !!p.mejlat, ansvarig: state.namn, anteckning: 'Från Prospekt (' + (p.kalla || '') + ')'
    } }).then(function (svar) {
      state.data.leads.push(svar.rad);
      return andra('prospekt', id, { tillLeads: true });
    }).then(function () { toast(p.bolag + ' är tillagd i Leads'); })
      .catch(function (err) { knapp.disabled = false; toast(err.message, true); });
  }

  function sparraBolag(p) {
    if (!p || !p.bolag) return;
    if (!confirm('Spärra ' + p.bolag + '? Pressmeddelanden från bolaget visas inte längre i Prospekt.')) return;
    var n = normNamn(p.bolag);
    var dolda = state.data.prospekt.filter(function (x) { return normNamn(x.bolag) === n; });
    state.data.prospekt = state.data.prospekt.filter(function (x) { return normNamn(x.bolag) !== n; });
    rita();
    api('add', { tabell: 'sparr', rad: { bolag: p.bolag } }).then(function (svar) {
      state.data.sparr.push(svar.rad);
      return Promise.all(dolda.map(function (x) { return api('update', { tabell: 'prospekt', id: x.id, andringar: { dold: true } }); }));
    }).then(function () { toast(p.bolag + ' är spärrat'); })
      .catch(function (err) { toast(err.message, true); });
  }

  /* ----- Kunder ----- */

  function normNamn(n) { return String(n || '').toLowerCase().replace(/\b(ab|aps|as|oy|gmbh)\b/g, '').replace(/[^a-zåäö0-9]/g, ''); }
  function finnsKund(namn) {
    var n = normNamn(namn);
    return !!n && state.data.kunder.some(function (k) { return normNamn(k.kund) === n; });
  }
  function dagarSedan(datum) {
    if (!datum) return null;
    return Math.round((new Date(idag() + 'T12:00:00') - new Date(String(datum).slice(0, 10) + 'T12:00:00')) / 86400000);
  }

  function ritaKunder() {
    var f = state.filter;
    var alla = state.data.kunder;
    var sok = String(f.kundSok || '').trim().toLowerCase();
    var lista = alla.filter(function (k) {
      if (f.pub !== 'alla' && String(k.kanal || '').indexOf(f.pub) !== 0) return false;
      if (f.mina && String(k.saljare || '').indexOf(state.namn) < 0) return false;
      if (f.bearbetas && !k.bearbetas) return false;
      if (f.aktiva && !(lageAv(k.lage) && !lageAv(k.lage).passiv)) return false;
      if (f.ingetSvar && k.lage !== 'Inget svar') return false;
      if (f.ejRapport && !(k.skickaRapport && !k.rapportSkickad)) return false;
      if (f.underlag !== 'alla' && k.underlag !== f.underlag) return false;
      if (sok && [k.kund, k.kontakt, k.medverkan, k.notering].join(' ').toLowerCase().indexOf(sok) < 0) return false;
      return true;
    });
    lista.sort(function (a, b) {
      var la = lageIndex(a.lage), lb = lageIndex(b.lage);
      if (la !== lb) return la - lb;
      if (!!a.bearbetas !== !!b.bearbetas) return a.bearbetas ? -1 : 1;
      return String(b.senasteAktivitet || '').localeCompare(String(a.senasteAktivitet || '')) || String(a.kund).localeCompare(String(b.kund), 'sv');
    });

    var rakna = function (fn) { return alla.filter(fn).length; };
    var html = '<div class="siffror">' +
      siffra('Kunder', alla.length) +
      C.LAGEN.map(function (l) { return siffra(l.namn, rakna(function (k) { return k.lage === l.namn; })); }).join('') +
      siffra('Ska ha rapport', rakna(function (k) { return k.skickaRapport; })) +
      siffra('Rapport ej skickad', rakna(function (k) { return k.skickaRapport && !k.rapportSkickad; })) +
      siffra('Ingen aktivitet på 6 mån', rakna(function (k) { var d = dagarSedan(k.senasteAktivitet); return d === null || d > 180; })) +
      '</div>';

    var rader = lista.map(function (k) {
      var bock = function (falt, namn) {
        return '<td class="c rapport"' + (lageAv(k.lage) ? ' style="background:' + lageAv(k.lage).bg + '"' : '') + '><input type="checkbox" data-kundbock="' + esc(k.id) + '" data-falt="' + falt + '" aria-label="' + namn + '"' + (k[falt] ? ' checked' : '') + '></td>';
      };
      var d = dagarSedan(k.senasteAktivitet);
      var nasta = k.nastaSteg ? '<div class="underrad">Nästa: ' + esc(k.nastaSteg) + (k.nastaDatum ? ' · <span class="mono' + (k.nastaDatum < idag() ? ' forsenad' : '') + '">' + kortDatum(k.nastaDatum) + '</span>' : '') + '</div>' : '';
      var lg = lageAv(k.lage);
      return '<tr' + (lg ? ' style="--lage-bg:' + lg.bg + '"' : '') + '>' +
        '<td class="lage"><button type="button" class="lage-knapp' + (lg ? ' satt' : '') + '" data-lageval="' + esc(k.id) + '"' +
          (lg ? ' style="background:' + lg.farg + '"' : '') + ' aria-label="Läge: ' + esc(lg ? lg.namn : 'inget') + ' – klicka för att ändra" title="' + esc(lg ? lg.namn : 'Sätt läge') + '"></button></td>' +
        bock('skickaRapport', 'Ska ha rapport') + bock('rapportSkickad', 'Rapport skickad') +
        '<td class="kund"><button type="button" class="radlank" data-kundred="' + esc(k.id) + '">' + esc(k.kund || '(kund)') + '</button>' + hemsidaLank(k.kund, k.mejl) +
          (lg ? '<span class="lage-etikett" style="background:' + lg.farg + '">' + esc(lg.namn) + '</span>' : '') +
          (k.bearbetas ? '<span class="bearbetas">Bearbetas</span>' : '') +
          '<div class="underrad"' + (k.mejl || k.telefon ? ' title="' + esc([k.mejl, k.telefon].filter(Boolean).join(' · ')) + '"' : '') + '>' + esc(k.kontakt || 'Ingen kontakt') + '</div>' + nasta + '</td>' +
        '<td class="kanal">' + esc(k.kanal || '') + '</td>' +
        '<td style="white-space:nowrap"><span class="mono' + (d !== null && d > 180 ? ' gammal' : '') + '">' + (k.senasteAktivitet ? esc(String(k.senasteAktivitet).slice(0, 10)) : '–') + '</span></td>' +
        '<td style="white-space:nowrap;font-size:13px">' + esc(k.underlag || '') + '</td>' +
        '<td style="font-size:13px">' + esc(k.saljare || '') + '</td>' +
        '<td class="medverkan"><div class="kortad" title="' + esc(k.medverkan || '') + '">' + esc(k.medverkan || '') + '</div>' +
          (k.notering ? '<span class="senaste-anteckning" title="' + esc(k.notering) + '">' + esc(String(k.notering).split('\n')[0]) + '</span>' : '') + '</td>' +
        '<td style="white-space:nowrap"><div class="knapprad" style="gap:6px;flex-wrap:nowrap">' +
          '<button type="button" class="knapp liten" data-notera="' + esc(k.id) + '">Notera</button>' +
          '<button type="button" class="knapp liten" data-kundmejl="' + esc(k.id) + '"' + (k.mejl ? '' : ' title="Mejladress saknas"') + '>Mejl</button>' +
          '<button type="button" class="knapp liten fara" data-tabortk="' + esc(k.id) + '" aria-label="Ta bort kund" title="Ta bort kund">×</button></div></td>' +
        '</tr>';
    }).join('');

    html += '<div class="tabellram" style="margin-top:16px"><table><thead><tr>' +
      '<th class="lage"><span class="dold">Läge</span></th><th class="c">Ska ha<br>rapport</th><th class="c">Rapport<br>skickad</th><th>Kund / kontakt</th><th>Kanal</th><th>Senast</th><th>Underlag</th><th>Säljare</th><th>Medverkan</th><th><span class="dold">Åtgärder</span></th>' +
      '</tr></thead><tbody>' + (rader || '<tr><td colspan="10" class="tom">' + (alla.length ? 'Inga kunder matchar filtret.' : 'Inga kunder än. Klistra in kundlistan med <strong>Importera från Excel</strong>.') + '</td></tr>') + '</tbody></table></div>';
    $('#innehall').innerHTML = html;
  }

  var kundRed = null;
  function oppnaKund(k) {
    kundRed = k || null;
    k = k || {};
    $('#dlg-kund-h').textContent = kundRed ? 'Redigera kund' : 'Ny kund';
    $('#k-ta-bort').classList.toggle('dold', !kundRed);
    $('#k-klistra').innerHTML = klistraHtml();
    $('#k-kund').value = k.kund || '';
    $('#k-kontakt').value = k.kontakt || '';
    $('#k-mejl').value = k.mejl || '';
    $('#k-tel').value = k.telefon || '';
    $('#k-kanal').value = k.kanal || (kundRed ? '' : 'HO');
    $('#k-saljare').value = k.saljare || (kundRed ? '' : state.namn);
    $('#k-saljare-lista').innerHTML = C.SALJARE.map(function (n) { return '<option>' + esc(n) + '</option>'; }).join('');
    $('#k-underlag').innerHTML = '<option value="">–</option>' + options(C.UNDERLAG, k.underlag || '');
    $('#k-lage').innerHTML = '<option value="">Inget</option>' + options(C.LAGEN.map(function (l) { return l.namn; }), k.lage || '');
    $('#k-aktivitet').value = k.senasteAktivitet ? String(k.senasteAktivitet).slice(0, 10) : '';
    $('#k-belopp').value = k.belopp || '';
    $('#k-nasta').value = k.nastaSteg || '';
    $('#k-nastadatum').value = k.nastaDatum ? String(k.nastaDatum).slice(0, 10) : '';
    $('#k-bearbetas').checked = !!k.bearbetas;
    $('#k-skicka').checked = !!k.skickaRapport;
    $('#k-skickad').checked = !!k.rapportSkickad;
    $('#k-medverkan').value = k.medverkan || '';
    $('#k-notering').value = k.notering || '';
    $('#k-urler').value = String(k.artikelUrler || '').split(/\s*[\n,]\s*/).filter(Boolean).join('\n');
    $('#k-besok').value = k.sajtbesok || '';
    $('#k-li').value = k.linkedinVisningar || '';
    $('#dlg-kund').showModal();
  }

  // Klistra in signatur i kunddialogen: namn + roll hamnar i Kontakt
  document.addEventListener('input', function (e) {
    var t = e.target;
    if (!t.matches || !t.matches('#dlg-kund [data-klistra]')) return;
    clearTimeout(t._ktid);
    t._ktid = setTimeout(function () {
      var r = window.tolkaKontakt(t.value);
      var ifyllt = [];
      var kontakt = [r.namn, r.roll].filter(Boolean).join(', ');
      if (kontakt) { $('#k-kontakt').value = kontakt; ifyllt.push('kontakt'); }
      if (r.mejl) { $('#k-mejl').value = r.mejl; ifyllt.push('mejl'); }
      if (r.telefon) { $('#k-tel').value = r.telefon; ifyllt.push('telefon'); }
      if (r.foretag && !$('#k-kund').value.trim()) { $('#k-kund').value = r.foretag; ifyllt.push('kund'); }
      var info = $('.klistra-info', t.parentNode);
      if (info) info.textContent = t.value.trim() ? (ifyllt.length ? 'Ifyllt: ' + ifyllt.join(', ') + '. Kontrollera gärna.' : 'Hittade inget att fylla i.') : '';
    }, 250);
  });

  $('#form-kund').addEventListener('submit', function (e) {
    e.preventDefault();
    var rad = {
      kund: $('#k-kund').value.trim(), kontakt: $('#k-kontakt').value.trim(), mejl: $('#k-mejl').value.trim(), telefon: $('#k-tel').value.trim(),
      kanal: $('#k-kanal').value.trim(), saljare: $('#k-saljare').value.trim(), underlag: $('#k-underlag').value, lage: $('#k-lage').value,
      senasteAktivitet: $('#k-aktivitet').value, belopp: $('#k-belopp').value ? Number($('#k-belopp').value) : '',
      nastaSteg: $('#k-nasta').value.trim(), nastaDatum: $('#k-nastadatum').value,
      bearbetas: $('#k-bearbetas').checked, skickaRapport: $('#k-skicka').checked || $('#k-skickad').checked, rapportSkickad: $('#k-skickad').checked,
      medverkan: $('#k-medverkan').value.trim(), notering: $('#k-notering').value.trim(),
      artikelUrler: $('#k-urler').value.split(/\s+/).filter(Boolean).join('\n'),
      sajtbesok: $('#k-besok').value.trim(), linkedinVisningar: $('#k-li').value.trim()
    };
    if (!rad.kund) { toast('Skriv kundens namn', true); return; }
    if (!kundRed && finnsKund(rad.kund) && !confirm(rad.kund + ' finns redan bland kunderna. Lägga till ändå?')) return;
    var knapp = $('#k-spara'); knapp.disabled = true;
    var p = kundRed
      ? andra('kunder', kundRed.id, rad)
      : api('add', { tabell: 'kunder', rad: rad }).then(function (svar) { state.data.kunder.push(svar.rad); rita(); });
    p.then(function () { $('#dlg-kund').close(); toast(kundRed ? 'Sparat' : 'Kunden är tillagd'); })
      .catch(function (err) { toast(err.message, true); })
      .then(function () { knapp.disabled = false; });
  });

  $('#k-ta-bort').addEventListener('click', function () {
    if (!kundRed) return;
    $('#dlg-kund').close();
    taBortMedAngra('kunder', kundRed.id, (kundRed.kund || 'Kunden') + ' är borttagen');
  });

  /* Läge: färgkant längst till vänster */
  function lageAv(namn) { return C.LAGEN.filter(function (l) { return l.namn === namn; })[0] || null; }
  function lageIndex(namn) { var i = C.LAGEN.map(function (l) { return l.namn; }).indexOf(namn); return i < 0 ? 99 : i; }

  function visaLageMeny(knapp, id) {
    var k = hitta('kunder', id); if (!k) return;
    var meny = $('#lage-meny');
    meny.innerHTML = C.LAGEN.map(function (l) {
      return '<button type="button" role="menuitemradio" aria-checked="' + (k.lage === l.namn) + '" data-satt="' + esc(l.namn) + '"><span class="prov" style="background:' + l.farg + ';border-color:' + l.farg + '"></span>' + esc(l.namn) + '</button>';
    }).join('') + '<button type="button" role="menuitemradio" aria-checked="' + !lageAv(k.lage) + '" data-satt=""><span class="prov"></span>Inget läge</button>';
    meny.dataset.id = id;
    var r = knapp.getBoundingClientRect();
    meny.style.left = (r.right + window.scrollX + 6) + 'px';
    meny.style.top = (r.top + window.scrollY) + 'px';
    meny.classList.remove('dold');
    var forsta = meny.querySelector('button'); if (forsta) forsta.focus();
  }
  function stangLageMeny() { $('#lage-meny').classList.add('dold'); }
  $('#lage-meny').addEventListener('click', function (e) {
    var b = e.target.closest('[data-satt]'); if (!b) return;
    var id = this.dataset.id;
    stangLageMeny();
    andra('kunder', id, { lage: b.dataset.satt }).catch(function () {});
  });
  document.addEventListener('click', function (e) { if (!e.target.closest('#lage-meny')) stangLageMeny(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') stangLageMeny(); });

  /* Snabbanteckning: läggs överst med datum och namn */
  var noteraKund = null;
  function oppnaNotera(k) {
    if (!k) return;
    noteraKund = k;
    $('#dlg-notera-h').textContent = 'Anteckning – ' + (k.kund || 'kund');
    $('#n-text').value = '';
    $('#n-aktivitet').checked = true;
    $('#n-historik').innerHTML = String(k.notering || '').split('\n').filter(function (r) { return r.trim(); })
      .map(function (r) { return '<div class="rad">' + esc(r) + '</div>'; }).join('');
    $('#dlg-notera').showModal();
    $('#n-text').focus();
  }
  $('#form-notera').addEventListener('submit', function (e) {
    e.preventDefault();
    var text = $('#n-text').value.trim().replace(/\s*\n\s*/g, ' ');
    if (!text) { toast('Skriv en anteckning', true); return; }
    var k = noteraKund;
    var andr = { notering: idag() + ' ' + state.namn + ': ' + text + (k.notering ? '\n' + k.notering : '') };
    if ($('#n-aktivitet').checked) andr.senasteAktivitet = idag();
    $('#dlg-notera').close();
    andra('kunder', k.id, andr).then(function () { toast('Anteckningen är sparad'); }).catch(function () {});
  });

  function mejlaKund(k) {
    if (!k) return;
    var mall = C.KUNDMEJL;
    var personer = C.PERSONER || {};
    var jag = personer[state.namn] || {};
    var fornamn = String(k.kontakt || '').split(',')[0].trim().split(/\s+/)[0] || '';
    var kanal = String(k.kanal || '').split(' ')[0];
    var ers = {
      halsning: fornamn ? 'Hej ' + fornamn + ',' : 'Hej,', fornamn: fornamn, foretag: k.kund || '',
      kanal: (C.PUBLIKATIONER[kanal] || {}).namn || k.kanal || 'våra sajter',
      avsandareFullt: jag.namn || state.namn, avsandare: state.namn, telefon: jag.telefon || '', signatur: signatur()
    };
    var fyll = function (s) { return s.replace(/\{(\w+)\}/g, function (_, n) { return ers[n] != null ? ers[n] : ''; }); };
    var till = encodeURIComponent(k.mejl || ''), amne = encodeURIComponent(fyll(mall.amne)), text = encodeURIComponent(fyll(mall.text));
    var val = lasLokalt(LS_MEJL) || 'gmail';
    if (val === 'gmail') window.open('https://mail.google.com/mail/?' + gmailKonto() + 'view=cm&fs=1&to=' + till + '&su=' + amne + '&body=' + text, '_blank', 'noopener');
    else if (val === 'outlook') window.open('https://outlook.office.com/mail/deeplink/compose?to=' + till + '&subject=' + amne + '&body=' + text, '_blank', 'noopener');
    else window.location.href = 'mailto:' + till + '?subject=' + amne + '&body=' + text;
    if (k.senasteAktivitet !== idag()) {
      setTimeout(function () {
        if (confirm('Sätta senaste aktivitet för ' + (k.kund || 'kunden') + ' till idag?')) andra('kunder', k.id, { senasteAktivitet: idag() });
      }, 800);
    }
  }

  // "→ Kund" från ett Affär-kort på Varma leads
  function tillKund(varmId, knapp) {
    var v = hitta('varma', varmId);
    if (!v) return;
    var l = v.leadId ? hitta('leads', v.leadId) : null;
    knapp.disabled = true;
    var rad = {
      kund: v.foretag || '', kontakt: [v.kontaktNamn, v.kontaktRoll].filter(Boolean).join(', '),
      mejl: l ? l.mejl || '' : '', telefon: l ? l.telefon || '' : '',
      kanal: v.publikation || '', saljare: v.ansvarig || state.namn, senasteAktivitet: idag(),
      belopp: v.belopp || '', bearbetas: true, lage: 'Pågående jobb',
      medverkan: 'Affär via Varma leads ' + idag() + (v.artikelRubrik ? ' (artikel: ' + v.artikelRubrik + ')' : '') + (Number(v.belopp) ? ', ' + kronor(v.belopp) : '')
    };
    api('add', { tabell: 'kunder', rad: rad }).then(function (svar) {
      state.data.kunder.push(svar.rad);
      rita();
      toast((v.foretag || 'Kunden') + ' är tillagd under Kunder');
    }).catch(function (err) { knapp.disabled = false; toast(err.message, true); });
  }

  /* ----- Importera kunder från Excel ----- */

  var KUND_RUBRIKER = {
    'kund': 'kund', 'skicka rapport': 'skickaRapport', 'rapport skickad': 'rapportSkickad', 'underlag': 'underlag',
    'senaste kända aktivitet': 'senasteAktivitet', 'senaste aktivitet': 'senasteAktivitet', 'kanal': 'kanal', 'säljare': 'saljare',
    'kontakt': 'kontakt', 'medverkan / källor': 'medverkan', 'medverkan': 'medverkan', 'notering': 'notering',
    'artikel-url:er': 'artikelUrler', 'sajtbesök': 'sajtbesok', 'linkedin-visningar': 'linkedinVisningar',
    'bearbetas av mikael': 'bearbetas', 'bearbetas': 'bearbetas', 'mejl': 'mejl', 'telefon': 'telefon', 'belopp': 'belopp'
  };
  var KUND_BOOL = ['skickaRapport', 'rapportSkickad', 'bearbetas'];
  var kundImport = [];

  // Delar upp TSV från Excel, med stöd för celler inom citattecken (radbrytningar i cellen)
  function tolkaTsv(text) {
    var rader = [], rad = [], cell = '', i = 0, iCit = false;
    text = String(text || '').replace(/\r\n?/g, '\n');
    for (; i < text.length; i++) {
      var c = text[i];
      if (iCit) {
        if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') iCit = false;
        else cell += c;
      } else if (c === '"' && cell === '') iCit = true;
      else if (c === '\t') { rad.push(cell); cell = ''; }
      else if (c === '\n') { rad.push(cell); rader.push(rad); rad = []; cell = ''; }
      else cell += c;
    }
    if (cell !== '' || rad.length) { rad.push(cell); rader.push(rad); }
    return rader.filter(function (r) { return r.some(function (x) { return String(x).trim(); }); });
  }

  function tolkaDatum(v) {
    v = String(v || '').trim();
    if (!v) return '';
    var m;
    if ((m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0');
    if ((m = v.match(/^(\d{1,2})[\/.](\d{1,2})[\/.](\d{4})/))) return m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
    if (/^\d{5}$/.test(v)) { var d = new Date(Date.UTC(1899, 11, 30) + Number(v) * 86400000); return d.toISOString().slice(0, 10); }
    return v;
  }

  function oppnaKundImport() {
    kundImport = [];
    $('#ki-text').value = '';
    $('#ki-resultat').textContent = '';
    $('#ki-spara').disabled = true;
    $('#ki-spara').textContent = 'Importera';
    $('#dlg-kundimport').showModal();
    $('#ki-text').focus();
  }

  $('#ki-text').addEventListener('input', function () {
    var rader = tolkaTsv(this.value);
    kundImport = [];
    if (rader.length < 2) { $('#ki-resultat').textContent = rader.length ? 'Ta med rubrikraden och minst en kund.' : ''; $('#ki-spara').disabled = true; return; }
    var rubriker = rader[0].map(function (r) { return KUND_RUBRIKER[String(r).trim().toLowerCase()] || ''; });
    if (rubriker.indexOf('kund') < 0) { $('#ki-resultat').textContent = 'Hittar ingen kolumn som heter "Kund" i första raden. Kopiera med rubrikraden.'; $('#ki-spara').disabled = true; return; }
    var sedda = {}, dubletter = 0;
    rader.slice(1).forEach(function (r) {
      var o = {};
      rubriker.forEach(function (falt, i) {
        if (!falt) return;
        var v = String(r[i] == null ? '' : r[i]).trim();
        if (KUND_BOOL.indexOf(falt) >= 0) o[falt] = /^(true|sant|ja|x|1|☑|✓)$/i.test(v);
        else if (falt === 'senasteAktivitet') o[falt] = tolkaDatum(v);
        else o[falt] = v;
      });
      if (!o.kund) return;
      var n = normNamn(o.kund);
      if (finnsKund(o.kund) || sedda[n]) { dubletter++; return; }
      sedda[n] = 1;
      kundImport.push(o);
    });
    var okanda = rader[0].filter(function (r) { return String(r).trim() && !KUND_RUBRIKER[String(r).trim().toLowerCase()]; });
    $('#ki-resultat').innerHTML = '<strong>' + kundImport.length + ' kunder</strong> att importera' +
      (dubletter ? ' · ' + dubletter + ' finns redan och hoppas över' : '') +
      (okanda.length ? '<br>Kolumner som inte tas med: ' + esc(okanda.join(', ')) : '');
    $('#ki-spara').disabled = !kundImport.length;
    $('#ki-spara').textContent = kundImport.length ? 'Importera ' + kundImport.length + ' kunder' : 'Importera';
  });

  $('#ki-spara').addEventListener('click', function () {
    if (!kundImport.length) return;
    var knapp = this; knapp.disabled = true; knapp.textContent = 'Importerar…';
    api('addMany', { tabell: 'kunder', rader: kundImport }).then(function (svar) {
      state.data.kunder = state.data.kunder.concat(svar.rader);
      $('#dlg-kundimport').close();
      rita();
      toast(svar.rader.length + ' kunder importerade');
    }).catch(function (err) { knapp.disabled = false; knapp.textContent = 'Importera'; toast(err.message, true); });
  });

  /* ---------------- Start ---------------- */

  // Hämta nytt när fliken blir aktiv igen och varje minut, så alla ser varandras ändringar
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && state.kod && !document.querySelector('dialog[open]')) hamtaAllt(true);
  });
  setInterval(function () {
    if (!document.hidden && state.kod && !document.querySelector('dialog[open]')) hamtaAllt(true);
  }, 60000);

  if (state.kod && state.namn) starta(); else visaInlogg('');
})();
