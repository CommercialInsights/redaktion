// Inställningar för Redaktion + leads.
// Här kan du ändra namn, format och mejlmallar utan att röra resten av koden.

// Mailutkast: utgår från sajten där artikeln publicerades, övriga sajter nämns i förbifarten.
function mallText(sajtStycke) {
  return '{halsning}\n\n' +
    'Vill bara berätta att vi har publicerat en kort summering av nyheten ni släppte {nar}: {url}\n\n' +
    'Jag och min kollega {kollegaFullt} hjälper företag att synas genom både förtjänt och köpt media. ' +
    'Via vår PR-modell Publicerat (publicerat.se) pitchar vi nyhetsvinklar till över 130 redaktioner, och ni betalar bara för det som faktiskt publiceras.\n\n' +
    sajtStycke + '\n\n' +
    'Låter det intressant? Vi berättar gärna mer under ett kort möte.\n\n' +
    'Vänliga hälsningar' +
    '{signatur}';
}

var MALLTEXT_HO = mallText(
  'På Hallbaromstallning.se, där vi skrev om er, når ni beslutsfattare inom industri, transport och logistik, bland annat med annonser, native-artiklar och partnerskap. ' +
  'Vi driver också DagensMedarbetare.se, DagensRapport.se och Lokalpolitiker.se.');

var MALLTEXT_DM = mallText(
  'På DagensMedarbetare.se, där vi skrev om er, når ni HR-chefer och andra som arbetar med HR, men också medarbetare i alla typer av roller. Där kan ni synas bland annat med annonser, native-artiklar och partnerskap. ' +
  'Vi driver också Hallbaromstallning.se, DagensRapport.se och Lokalpolitiker.se.');

var MALLTEXT_DR = mallText(
  'På DagensRapport.se, där vi skrev om er, gör vi om rapporterna som produceras i Sverige till snabba insikter, och där kan ni synas med annonser, native-artiklar och partnerskap. ' +
  'Vi driver också Hallbaromstallning.se, DagensMedarbetare.se och Lokalpolitiker.se.');

// Säljmejl när du kontaktar potentiella kunder (knappen "Säljmejl" i Leads).
// {halsning} blir "Hej Anna," eller bara "Hej," om förnamn saknas.
// {artikelrad} blir en mening om artikeln vi skrev (tom om leaden saknar artikellänk).
// {koptmedia} blir stycket om köpt media, anpassat efter sajten leadens artikel låg på (se SALJMEJL.koptmedia).
// {tid1} och {tid2} kan användas för två konkreta mötestider nästa vecka, se MOTESTIDER nedan.
var SALJTEXT =
  '{halsning}\n\n' +
  '{artikelrad}' +
  'Jag heter {avsandareFullt} och driver Commercial Insights tillsammans med min kollega {kollegaFullt}. ' +
  'Vi hjälper företag att synas på två sätt:\n\n' +
  'Förtjänt media: Via vår PR-modell Publicerat (publicerat.se) tar vi fram nyhetsvinklar och pitchar dem till över 130 redaktioner. ' +
  'Efter en fast uppstartsavgift betalar ni bara för artiklar som faktiskt publiceras.\n\n' +
  '{koptmedia}\n\n' +
  'Via LinkedIn når vi dessutom specifika yrkesmålgrupper, så att innehållet hamnar hos rätt läsare.\n\n' +
  'Låter något av det intressant tar jag gärna ett kort möte nästa vecka och berättar hur vi jobbar.\n\n' +
  'Vänliga hälsningar' +
  '{signatur}';

// Mejl till befintliga kunder (knappen "Mejl" på Kunder-fliken). Skriv om fritt.
var KUNDTEXT =
  '{halsning}\n\n' +
  'Hoppas allt är bra! Jag ville höra av mig och stämma av hur ni upplevt samarbetet med oss på {kanal}, ' +
  'och om det finns något nytt på gång hos {foretag} som vi kan hjälpa till att lyfta – redaktionellt, med annonser eller via Publicerat.\n\n' +
  'Har du tid för en kort avstämning de närmaste veckorna?\n\n' +
  'Vänliga hälsningar' +
  '{signatur}';

window.CONFIG = {
  // Webbappens URL från Apps Script (Implementera → Hantera implementeringar)
  WEBAPP_URL: 'https://script.google.com/macros/s/AKfycbxb-eB_XxvdbE8GnFRehNmHhG1yXtFH2XkjwhN3BGgD55DLHwnmLWKKbmvGrMWw-rBwfA/exec',

  // Alla som använder verktyget
  TEAM: ['Mikael', 'Kalle', 'Johan', 'Andreas'],

  // Vilka som kan stå som ansvariga för artiklar och leads
  ANSVARIGA: ['Mikael', 'Kalle', 'Johan'],

  PUBLIKATIONER: {
    HO: { namn: 'Hållbar Omställning', farg: '#1F6F5C' },
    DM: { namn: 'Dagens Medarbetare', farg: '#6B4A9E' },
    DR: { namn: 'Dagens Rapport', farg: '#B4581A' }
  },

  FORMAT: ['Nyhet', 'Tre snabba', 'Medarbetarporträtt', 'Reportage', 'Medlemsnyhet', 'Podd + artikel', 'Annat'],

  STATUS: ['Idé', 'Intervju bokad', 'Skrivs', 'Granskas', 'Publicerad'],

  STEG: ['Möte bokat', 'Offert skickad', 'Affär', 'Annat / vilande'],

  // Kunder-fliken
  UNDERLAG: ['Orderbekräftelse', 'Faktura / mejl', 'Endast bilaga', 'Osäker'],
  // Läge på Kunder-fliken: färgkant längst till vänster. Ordningen styr sorteringen.
  LAGEN: [
    { namn: 'Pågående jobb', farg: '#2F8F5B', bg: '#E6F4EC' },
    { namn: 'Möte bokat', farg: '#2B6CB0', bg: '#E7F0FA' },
    { namn: 'Offert skickad', farg: '#D97A16', bg: '#FCEEDD' },
    // Röd markering: har inte svarat alls (räknas inte som aktiv)
    { namn: 'Inget svar', farg: '#C53030', bg: '#FDECEC', passiv: true }
  ],
  SALJARE: ['Mikael', 'Kalle', 'Andreas', 'Johan'],
  KUNDMEJL: {
    amne: 'Avstämning – {foretag} och Commercial Insights',
    text: KUNDTEXT
  },

  // Mejlmallar per publikation. Platshållare:
  // {fornamn} {namn} {foretag} {rubrik} {url} {avsandare} {kollega} {nar} {publikation}
  //   {nar}     = "igår", "idag" eller "nyligen" beroende på publiceringsdatum
  //   {kollega} = Kalle om Mikael skickar, annars Mikael
  // Fullständigt namn och telefon i säljmejlets signatur
  PERSONER: {
    // mejl = Gmail-kontot som mejlutkasten öppnas i (annars Chromes förvalda konto)
    // signatur = personens egen signatur, läggs sist i alla mejl (annars namn, bolag och telefon)
    Mikael: { namn: 'Mikael Stange', telefon: '0709540850', mejl: 'mikael@commercialinsights.se',
      signatur: '--\n' +
        'Mikael Stange\n' +
        'CEO | Founder\n' +
        'dagensmedarbetare.se | hallbaromstallning.se | publicerat.se | lokalpolitiker.se\n' +
        '+46 709 540 850 | mikael@commercialinsights.se | www.commercialinsights.se' },
    Andreas: { mejl: 'andreas@commercialinsights.se' },
    Kalle: { namn: 'Kalle Dixelius', telefon: '' }
  },

  // Mötesförslag i säljmejlet: veckodag (1 = måndag … 5 = fredag) och klockslag, alltid nästa vecka.
  MOTESTIDER: [
    { dag: 2, tid: '10.00' },
    { dag: 4, tid: '14.00' }
  ],

  SALJMEJL: {
    amne: 'Synas mer i media?',
    text: SALJTEXT,
    // Stycket om köpt media. Utgår från sajten där vi skrev om bolaget, övriga nämns i förbifarten.
    // "alla" används när leaden saknar publikation.
    koptmedia: {
      HO: 'Köpt media: Annonser, native-artiklar och partnerskap på Hallbaromstallning.se, där ni når beslutsfattare inom industri, transport och logistik. ' +
        'Vi driver också DagensMedarbetare.se, DagensRapport.se och Lokalpolitiker.se.',
      DM: 'Köpt media: Annonser, native-artiklar och partnerskap på DagensMedarbetare.se, där ni når HR-chefer och andra som arbetar med HR, men också medarbetare i alla typer av roller. ' +
        'Vi driver också Hallbaromstallning.se, DagensRapport.se och Lokalpolitiker.se.',
      DR: 'Köpt media: Annonser, native-artiklar och partnerskap på DagensRapport.se, där vi gör om rapporterna som produceras i Sverige till snabba insikter. ' +
        'Vi driver också Hallbaromstallning.se, DagensMedarbetare.se och Lokalpolitiker.se.',
      alla: 'Köpt media: Annonser, native-artiklar och partnerskap på våra fyra nyhetssajter:\n\n' +
        '• Hallbaromstallning.se – omställning inom industri, transport och logistik\n' +
        '• DagensMedarbetare.se – arbetsliv, kompetensförsörjning och HR\n' +
        '• Lokalpolitiker.se – för kommun- och regionpolitiker i hela Sverige\n' +
        '• DagensRapport.se – rapporterna som produceras i Sverige, som snabba insikter'
    }
  },

  MALLAR: {
    HO: {
      amne: 'Vi skrev om er nyhet: {rubrik}',
      text: MALLTEXT_HO
    },
    DM: {
      amne: 'Vi skrev om er nyhet: {rubrik}',
      text: MALLTEXT_DM
    },
    DR: {
      amne: 'Vi skrev om er nyhet: {rubrik}',
      text: MALLTEXT_DR
    }
  }
};
