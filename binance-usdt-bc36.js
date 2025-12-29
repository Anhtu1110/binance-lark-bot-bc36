require("dotenv").config();
const axios = require("axios");
const crypto = require("crypto");
const fs = require("fs");

const API_KEY = process.env.BINANCE_API_KEY;
const API_SECRET = process.env.BINANCE_API_SECRET;
const LARK_WEBHOOK = process.env.LARK_WEBHOOK;

let sent = [];
if (fs.existsSync("./binance_sent.json")) {
  sent = JSON.parse(fs.readFileSync("./binance_sent.json"));
}

const BASE_URL = "https://api.binance.com";
const DB_FILE = "./binance_sent.json";

async function sendLark(text) {
  await axios.post(LARK_WEBHOOK, {
    msg_type: "text",
    content: {
      text
    }
  });
}

function sign(query) {
  return crypto
    .createHmac("sha256", API_SECRET)
    .update(query)
    .digest("hex");
}
async function checkDeposits() {
  const timestamp = Date.now();
  const query = `timestamp=${timestamp}&recvWindow=60000`;
  const signature = sign(query);

  const { data } = await axios.get(
    `${BASE_URL}/sapi/v1/capital/deposit/hisrec?${query}&signature=${signature}`,
    { headers: { "X-MBX-APIKEY": API_KEY } }
  );

  for (const d of data.reverse()) {
    if (d.status !== 1) continue;
    if (d.coin !== "USDT") continue;
    if (d.network !== "APT") continue;

    const uniqueId = d.txId || `${d.coin}-${d.amount}-${d.insertTime}`;
    if (sent.includes(uniqueId)) continue;

    const msg = `📩 Token Received (Binance)
💰 Asset: ${d.coin}
💵 Amount: ${d.amount}
🌐 Network: ${d.network}
⏰ ${new Date(d.insertTime).toLocaleString()}
🔗 TxID: ${d.txId || "Internal"}`;

    await sendLark(msg);

    sent.push(uniqueId);
    fs.writeFileSync(DB_FILE, JSON.stringify(sent, null, 2));
  }
}
console.log("BINANCE DEPOSIT WATCHER STARTED");

setInterval(() => {
  console.log("[Binance] checking deposits...");
  checkDeposits().catch(err => {
    console.error("Check deposit error:", err.message);
  });
}, 30000); // 30s
