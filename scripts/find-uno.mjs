import fs from "fs";

const files = fs.readdirSync("public/images/products");
const unoMatches = files.filter(f => f.toLowerCase().includes("uno"));
console.log("Uno matches:", unoMatches);

const nodemcuMatches = files.filter(f => f.toLowerCase().includes("node") || f.toLowerCase().includes("esp8266") || f.toLowerCase().includes("esp-32") || f.toLowerCase().includes("esp32"));
console.log("Node/ESP matches:", nodemcuMatches);

