// Samudra Neon — species, spots, shop data (all original)
var SPOTS = [
  { name:"Laut Neon", sub:"Neon Abyss · night", key:"1",
    sky:["#0b0630","#1b0f4e","#3a1160","#7a1e6e"], horizon:"#ff7a3c",
    sea:["#0a2a5e","#06204a","#04122e"], deep:["#063a6e","#04264e","#020d24"],
    glow:"#00e5ff", accent:"#ff2e9a", aurora:true, volcano:true, lighthouse:true },
  { name:"Karang Tropis", sub:"Tropical Reef · day", key:"2",
    sky:["#1e9be0","#4fc3f7","#a8e6ff","#fff3c4"], horizon:"#ffe082",
    sea:["#00b8c9","#0097b8","#006a96"], deep:["#00c2d1","#0086b0","#004e7a"],
    glow:"#7CFFCB", accent:"#ff7043", aurora:false, volcano:false, lighthouse:true },
  { name:"Palung Vulkanik", sub:"Volcano Trench · dusk", key:"3",
    sky:["#1a0520","#3d0a2e","#6e1230","#c93a1e"], horizon:"#ffb300",
    sea:["#2a0f3a","#1c0a2e","#0d0418"], deep:["#3a1040","#22082e","#0d0218"],
    glow:"#ffb300", accent:"#ff5722", aurora:false, volcano:true, lighthouse:false }
];
// rarity: 0 common 1 uncommon 2 rare 3 epic 4 legendary
var SPECIES = [
  { id:"sarden", name:"Sarden Perak", en:"Silver Sardine", rarity:0, spots:[0,1,2], w:[0.2,1.2], coins:14, body:"#cfd8dc", fin:"#90a4ae", glow:"#e0f7fa", shape:0 },
  { id:"kakap", name:"Kakap Neon", en:"Neon Snapper", rarity:0, spots:[0,1], w:[0.8,3.5], coins:26, body:"#ff5252", fin:"#ff1744", glow:"#ff8a80", shape:1 },
  { id:"kerapu", name:"Kerapu Karang", en:"Reef Grouper", rarity:1, spots:[1,2], w:[2,8], coins:48, body:"#8d6e63", fin:"#5d4037", glow:"#ffcc80", shape:2 },
  { id:"tuna", name:"Tuna Biru", en:"Bluefin Runner", rarity:1, spots:[0,2], w:[4,14], coins:64, body:"#1565c0", fin:"#0d47a1", glow:"#82b1ff", shape:3 },
  { id:"ubur", name:"Ubur Lentera", en:"Lantern Jellyfish", rarity:1, spots:[0], w:[0.5,2.5], coins:58, body:"#ea80fc", fin:"#d500f9", glow:"#f8bbd0", shape:4 },
  { id:"pari", name:"Pari Bintang", en:"Star Ray", rarity:2, spots:[0,1], w:[6,20], coins:120, body:"#5e35b1", fin:"#311b92", glow:"#b39ddb", shape:5 },
  { id:"marlin", name:"Marlin Emas", en:"Golden Marlin", rarity:2, spots:[1,2], w:[15,45], coins:170, body:"#ffb300", fin:"#ff8f00", glow:"#ffe082", shape:6 },
  { id:"hiu", name:"Hiu Lentera", en:"Lantern Shark", rarity:3, spots:[0,2], w:[25,80], coins:300, body:"#546e7a", fin:"#102027", glow:"#00e5ff", shape:3 },
  { id:"gurita", name:"Gurita Aurora", en:"Aurora Octopus", rarity:3, spots:[0], w:[8,30], coins:340, body:"#00bfa5", fin:"#00897b", glow:"#a7ffeb", shape:7 },
  { id:"naga", name:"Naga Samudra", en:"Ocean Dragon", rarity:4, spots:[0,2], w:[40,120], coins:700, body:"#00c853", fin:"#1b5e20", glow:"#ccff90", shape:8 },
  { id:"kraken", name:"Kraken Kecil", en:"Young Kraken", rarity:4, spots:[2], w:[60,180], coins:900, body:"#ad1457", fin:"#560027", glow:"#ff80ab", shape:7 },
  { id:"paus", name:"Paus Bintang", en:"Star Whale", rarity:4, spots:[0,1,2], w:[100,300], coins:1200, body:"#283593", fin:"#12005e", glow:"#8c9eff", shape:9 }
];
var RARITY = [
  { label:"COMMON", color:"#b0bec5", stars:1 },
  { label:"UNCOMMON", color:"#69f0ae", stars:2 },
  { label:"RARE", color:"#40c4ff", stars:3 },
  { label:"EPIC", color:"#e040fb", stars:4 },
  { label:"LEGENDARY", color:"#ffd740", stars:5 }
];
var SHOP = [
  { id:"rod", name:"Joran Karbon", en:"Carbon Rod", desc:"+cast power, +reel speed", prices:[80,180,360] },
  { id:"line", name:"Senar Baja", en:"Steel Line", desc:"tension rises slower", prices:[70,160,320] },
  { id:"lure", name:"Umpan Neon", en:"Neon Lure", desc:"rare fish bite more", prices:[90,200,400] },
  { id:"net", name:"Jaring Raksasa", en:"Giant Net", desc:"+coins every catch", prices:[60,140,280] }
];
