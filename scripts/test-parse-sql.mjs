import fs from "fs";

const ordersFile = "C:/Users/mshre/.gemini/antigravity/brain/e7e408c8-7cc4-4375-b7fe-541d46af62c1/.user_uploaded/media_1794112314667_b81cb5ec.sql";
const walletFile = "C:/Users/mshre/.gemini/antigravity/brain/e7e408c8-7cc4-4375-b7fe-541d46af62c1/.user_uploaded/media_1794112314667_e41e047e.sql";

function parseSqlTuples(sqlContent) {
  const match = sqlContent.match(/VALUES\s*(.*);?$/is);
  if (!match) return [];
  const valuesStr = match[1].trim().replace(/;$/, "");
  
  // Custom lexer to parse SQL tuples: (val1, val2, ...), (val3, val4, ...)
  const tuples = [];
  let inTuple = false;
  let inString = false;
  let currentTuple = [];
  let currentVal = "";

  for (let i = 0; i < valuesStr.length; i++) {
    const ch = valuesStr[i];
    const nextCh = valuesStr[i + 1];

    if (!inTuple) {
      if (ch === "(") {
        inTuple = true;
        currentTuple = [];
        currentVal = "";
      }
      continue;
    }

    if (inString) {
      if (ch === "'" && nextCh === "'") {
        currentVal += "'";
        i++; // skip escaped quote
      } else if (ch === "'") {
        inString = false;
      } else {
        currentVal += ch;
      }
      continue;
    }

    if (ch === "'") {
      inString = true;
      continue;
    }

    if (ch === ",") {
      currentTuple.push(cleanVal(currentVal));
      currentVal = "";
      continue;
    }

    if (ch === ")") {
      currentTuple.push(cleanVal(currentVal));
      tuples.push(currentTuple);
      inTuple = false;
      currentVal = "";
      continue;
    }

    currentVal += ch;
  }

  return tuples;
}

function cleanVal(v) {
  const t = v.trim();
  if (t === "null" || t === "NULL") return null;
  return t;
}

const ordersRaw = fs.readFileSync(ordersFile, "utf8");
const orderTuples = parseSqlTuples(ordersRaw);
console.log(`Parsed ${orderTuples.length} order tuples.`);
console.log("Sample order:", orderTuples[0]);

const walletRaw = fs.readFileSync(walletFile, "utf8");
const walletTuples = parseSqlTuples(walletRaw);
console.log(`Parsed ${walletTuples.length} wallet tuples.`);
console.log("Sample wallet entry:", walletTuples[0]);

