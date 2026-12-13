// Pancing Senja — spots, species and shop data. All names original.
(function () {
  'use strict';

  var SPOTS = [
    {
      id: 'senja', name: 'Danau Senja', sub: 'Golden-hour lake',
      sky: ['#2b1b4d', '#7a2d63', '#d95d43', '#f7b733'],
      sun: '#ffd97a', sunY: 0.38, water: ['#e2703a', '#8c3a5b', '#2e2a5e'],
      far: '#4a2b5c', mid: '#38204d', near: '#241538', glow: '#ffb347'
    },
    {
      id: 'pagi', name: 'Sungai Pagi', sub: 'Mist river at dawn',
      sky: ['#123a5c', '#1d6f77', '#5fb8a6', '#f2e3a1'],
      sun: '#fff3c4', sunY: 0.34, water: ['#7fd1b9', '#2a7f8f', '#14425e'],
      far: '#1d4e5f', mid: '#173f4d', near: '#0f2c38', glow: '#a7e8c9'
    },
    {
      id: 'malam', name: 'Rawa Malam', sub: 'Moonlit marsh',
      sky: ['#050914', '#101b3d', '#24356e', '#4a5fa5'],
      sun: '#f4f1de', sunY: 0.22, water: ['#3d5a99', '#1d2f5e', '#0a1230'],
      far: '#16224d', mid: '#101a3d', near: '#0a1029', glow: '#bcd3ff'
    }
  ];

  // rarity: 0 common, 1 uncommon, 2 rare, 3 legendary
  var FISH = [
    { id: 'wader',   name: 'Wader Perak',     en: 'Silver Rasbora',  spot: 0, rarity: 0, min: 0.1, max: 0.6,  value: 6,   body: '#cfd8dc', fin: '#90a4ae', belly: '#ffffff', len: 0.55, fight: 0.5 },
    { id: 'nila',    name: 'Nila Jingga',     en: 'Ember Tilapia',   spot: 0, rarity: 0, min: 0.4, max: 1.8,  value: 14,  body: '#e08a4c', fin: '#b85c2e', belly: '#ffd9a8', len: 0.8,  fight: 0.8 },
    { id: 'mas',     name: 'Mas Kencana',     en: 'Gilded Carp',     spot: 0, rarity: 1, min: 1.0, max: 4.5,  value: 38,  body: '#f2b134', fin: '#d98e1f', belly: '#ffe9b0', len: 1.05, fight: 1.1 },
    { id: 'gabus',   name: 'Gabus Senja',     en: 'Dusk Snakehead',  spot: 0, rarity: 2, min: 2.0, max: 7.0,  value: 95,  body: '#5b4a8a', fin: '#3d2f63', belly: '#b8a9e0', len: 1.35, fight: 1.6 },
    { id: 'baung',   name: 'Baung Kabut',     en: 'Mist Catfish',    spot: 1, rarity: 0, min: 0.5, max: 2.5,  value: 18,  body: '#6b8f9e', fin: '#47636f', belly: '#d7e8ec', len: 0.95, fight: 0.9 },
    { id: 'hampala', name: 'Hampala Arus',    en: 'Rapid Hampala',   spot: 1, rarity: 1, min: 0.8, max: 3.5,  value: 44,  body: '#4fb286', fin: '#2e7d5b', belly: '#e6f7d9', len: 1.0,  fight: 1.3 },
    { id: 'toman',   name: 'Toman Zamrud',    en: 'Emerald Toman',   spot: 1, rarity: 2, min: 3.0, max: 9.0,  value: 130, body: '#1f9d74', fin: '#0f6b4c', belly: '#baf0d2', len: 1.5,  fight: 1.9 },
    { id: 'lele',    name: 'Lele Bulan',      en: 'Moon Catfish',    spot: 2, rarity: 0, min: 0.6, max: 3.0,  value: 22,  body: '#7d8fc9', fin: '#55639c', belly: '#e3e9ff', len: 1.0,  fight: 1.0 },
    { id: 'belida',  name: 'Belida Perak',    en: 'Silver Featherback', spot: 2, rarity: 1, min: 1.5, max: 5.0, value: 66, body: '#aebfe8', fin: '#7d90c4', belly: '#ffffff', len: 1.25, fight: 1.4 },
    { id: 'arwana',  name: 'Arwana Mahkota',  en: 'Crown Arowana',   spot: 2, rarity: 3, min: 4.0, max: 12.0, value: 420, body: '#e84a6f', fin: '#b81f45', belly: '#ffd3de', len: 1.7,  fight: 2.4 },
    { id: 'koi',     name: 'Koi Pelangi',     en: 'Rainbow Koi',     spot: -1, rarity: 2, min: 0.8, max: 3.0, value: 150, body: '#f6f0e6', fin: '#e84a6f', belly: '#ffffff', len: 0.9,  fight: 1.2 },
    { id: 'naga',    name: 'Ikan Naga Danau', en: 'Lake Dragonfish', spot: -1, rarity: 3, min: 6.0, max: 18.0, value: 900, body: '#ffd23f', fin: '#e2703a', belly: '#fff3c4', len: 2.0,  fight: 3.0 }
  ];

  var RARITY = [
    { name: 'COMMON',    color: '#cfd8dc', stars: 1 },
    { name: 'UNCOMMON',  color: '#7fe0a8', stars: 2 },
    { name: 'RARE',      color: '#6fc3ff', stars: 3 },
    { name: 'LEGENDARY', color: '#ffd23f', stars: 5 }
  ];

  var SHOP = [
    { id: 'rod',  name: 'Joran Bambu Kuat', en: 'Sturdy bamboo rod',   desc: 'Reel 25% faster',        base: 60,  max: 3 },
    { id: 'line', name: 'Senar Sutra',      en: 'Silk line',           desc: 'Tension zone +30% wider', base: 50,  max: 3 },
    { id: 'lure', name: 'Umpan Kunang',     en: 'Firefly lure',        desc: 'Bites come sooner, rarer fish', base: 80, max: 3 },
    { id: 'net',  name: 'Jaring Tangan',    en: 'Landing net',         desc: 'Catch fish 15% heavier', base: 45,  max: 3 }
  ];

  window.PS_DATA = { SPOTS: SPOTS, FISH: FISH, RARITY: RARITY, SHOP: SHOP };
})();
