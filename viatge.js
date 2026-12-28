// =====================================================================
//  DADES DEL VIATGE: aquest és el fitxer que pots editar.
//  Cada parada té: nom, dies, durada, descripcio i "llocs" (punts petits
//  dins la parada; "ruta": true vol dir que hi vam anar amb l'autocaravana).
//  Els mapes per imprimir NO llegeixen aquest fitxer (usen data/parades_impres.json).
//  "nuvol" és el Cloud name de Cloudinary, on es guarden les fotos. Si és buit,
//  les fotos es queden només al navegador de cadascú.
//  Important: mantén les cometes "..." i les comes; és format JSON.
// =====================================================================
window.VIATGE = {
  "titol": "CANADÀ, ROCKIES",
  "subtitol": "Estiu 2023",
  "nuvol": "wmjhqads",
  "parades": [
    {
      "n": 1, "nom": "Calgary", "regio": "Alberta", "lat": 51.0447, "lon": -114.0719, "lbl": "r",
      "dies": "4 i 5 d'agost", "durada": "2 dies",
      "descripcio": "Arribem el dia 4 amb el vol des de Barcelona. L'endemà al matí visitem la ciutat i a la tarda recollim l'autocaravana per anar a dormir a Banff.",
      "llocs": []
    },
    {
      "n": 2, "nom": "Banff", "regio": "Alberta", "lat": 51.1784, "lon": -115.5708, "lbl": "r",
      "dies": "6 d'agost", "durada": "1 dia",
      "descripcio": "Al matí pugem amb el telefèric Banff Gondola fins al cim de Sulphur Mountain i passegem pel poble. A la tarda fem la caminada del Johnston Canyon fins a les Lower i les Upper Falls, i parem a Morant's Curve, el famós revolt del riu Bow.",
      "llocs": [
        { "nom": "Banff Gondola", "lat": 51.1489, "lon": -115.5594, "ruta": true, "lbl": "l" },
        { "nom": "Johnston Canyon", "lat": 51.2454, "lon": -115.8395, "ruta": true, "lbl": "r" },
        { "nom": "Morant's Curve", "lat": 51.3770, "lon": -116.1160, "ruta": true, "lbl": "r" }
      ]
    },
    {
      "n": 3, "nom": "Lake Louise", "regio": "Alberta", "lat": 51.4254, "lon": -116.1772, "lbl": "l",
      "dies": "7 d'agost", "durada": "1 dia",
      "descripcio": "Al matí, Lake Louise i excursió al Lake Agnes i al Big Beehive, amb vistes sobre el Lake Louise. A la tarda, Moraine Lake.",
      "llocs": [
        { "nom": "Lake Louise", "lat": 51.4166, "lon": -116.2160, "ruta": true, "lbl": "r" },
        { "nom": "Lake Agnes", "lat": 51.4167, "lon": -116.2427, "ruta": false, "lbl": "l" },
        { "nom": "Big Beehive", "lat": 51.4199, "lon": -116.2369, "ruta": false, "lbl": "u" },
        { "nom": "Moraine Lake", "lat": 51.3226, "lon": -116.1830, "ruta": true, "lbl": "r" }
      ]
    },
    {
      "n": 4, "nom": "Icefields Parkway", "regio": "Alberta", "lat": 52.2190, "lon": -117.2270, "lbl": "r",
      "dies": "8 d'agost", "durada": "1 dia",
      "descripcio": "Al matí recorrem la Icefields Parkway fins a la glacera Athabasca. A la tarda parem a les cascades Sunwapta Falls i Athabasca Falls de camí cap a Jasper.",
      "llocs": [
        { "nom": "Athabasca Glacier", "lat": 52.2190, "lon": -117.2270, "ruta": false, "lbl": "l", "amaga": true },
        { "nom": "Sunwapta Falls", "lat": 52.5322, "lon": -117.6448, "ruta": true, "lbl": "l" },
        { "nom": "Athabasca Falls", "lat": 52.6644, "lon": -117.8836, "ruta": true, "lbl": "l" }
      ]
    },
    {
      "n": 5, "nom": "Jasper", "regio": "Alberta", "lat": 52.8770, "lon": -118.0800, "lbl": "l",
      "dies": "9 d'agost", "durada": "1 dia",
      "descripcio": "Al matí fem la ruta dels ponts pel Maligne Canyon. A la tarda, a Maligne Lake, agafem la barca fins a Spirit Island, envoltats de les muntanyes del «Hall of the Gods».",
      "llocs": [
        { "nom": "Maligne Canyon", "lat": 52.9206, "lon": -118.0006, "ruta": true, "lbl": "r" },
        { "nom": "Maligne Lake", "lat": 52.7268, "lon": -117.6373, "ruta": true, "lbl": "r" },
        { "nom": "Spirit Island", "lat": 52.6545, "lon": -117.5226, "ruta": false, "barca": true, "lbl": "r" }
      ]
    },
    {
      "n": 6, "nom": "Mount Robson (ràfting)", "regio": "Colòmbia Britànica", "lat": 53.0335, "lon": -119.2280, "lbl": "r",
      "dies": "10 d'agost", "durada": "1 dia",
      "descripcio": "Creuem a la Colòmbia Britànica i fem ràfting pel riu Fraser amb Mount Robson Whitewater Rafting, als peus del Mount Robson, el cim més alt de les Rocoses canadenques.",
      "llocs": []
    },
    {
      "n": 7, "nom": "Helmcken Falls", "regio": "Colòmbia Britànica", "lat": 51.9545, "lon": -120.1777, "lbl": "r",
      "dies": "11 d'agost", "durada": "1 dia",
      "descripcio": "Al matí, excursió a les Helmcken Falls, una cascada de 141 metres al parc provincial de Wells Gray.",
      "llocs": []
    },
    {
      "n": 8, "nom": "Whistler", "regio": "Colòmbia Britànica", "lat": 50.1163, "lon": -122.9574, "lbl": "r",
      "dies": "12 d'agost", "durada": "1 dia",
      "descripcio": "Visitem el poble de Whistler i aprofitem per fer compres a The North Face.",
      "llocs": []
    },
    {
      "n": 9, "nom": "Costa de l'illa de Vancouver", "regio": "Colòmbia Britànica", "lat": 49.0895, "lon": -125.8245, "lbl": "r",
      "dies": "13 i 14 d'agost", "durada": "2 dies",
      "descripcio": "El dia 13 creuem amb ferri a l'illa de Vancouver. El 14 al matí sortim a veure balenes des de Tofino; a la tarda visitem Ucluelet i acabem el dia amb la posta de sol en una platja del Pacific Rim.",
      "llocs": [
        { "nom": "Tofino (balenes)", "lat": 49.1530, "lon": -125.9066, "ruta": true, "lbl": "r" },
        { "nom": "Ucluelet", "lat": 48.9420, "lon": -125.5463, "ruta": true, "lbl": "r" },
        { "nom": "Pacific Rim · Long Beach", "lat": 49.0420, "lon": -125.7000, "ruta": true, "lbl": "r" }
      ]
    },
    {
      "n": 10, "nom": "Victoria", "regio": "Colòmbia Britànica", "lat": 48.4284, "lon": -123.3656, "lbl": "r",
      "dies": "15 d'agost", "durada": "1 dia",
      "descripcio": "Dia sencer visitant Victoria, la capital de la Colòmbia Britànica.",
      "llocs": []
    },
    {
      "n": 11, "nom": "Vancouver", "regio": "Colòmbia Britànica", "lat": 49.2827, "lon": -123.1207, "lbl": "r",
      "dies": "16 al 19 d'agost", "durada": "4 dies",
      "descripcio": "El 16 tornem amb ferri a Vancouver i retornem l'autocaravana. El 17 visitem la ciutat, el Rogers Arena (l'estadi d'hoquei sobre gel dels Vancouver Canucks) i la torre Vancouver Lookout, i sopem en un italià. El 18, esmorzar americà i passeig per l'Stanley Park. El 19, vol de tornada a Barcelona.",
      "llocs": []
    }
  ]
};
