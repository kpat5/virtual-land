// `npm run city:online`: puts the contract on the public test network that
// online.json names. It opens a page on this computer where MetaMask signs the
// deployment, so no private key is typed, stored or read here.
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const hre = require("hardhat");
const saveAbi = require("./save-abi");

const FILE = path.join(__dirname, "../online.json");
const PORT = 3001;
const HOST = `localhost:${PORT}`;
const { ethers } = hre;

async function main() {
  const online = JSON.parse(fs.readFileSync(FILE, "utf8"));
  if (online.cityAddress && !process.argv.includes("--again")) {
    throw new Error(
      `The city is already online at ${online.cityAddress}.\n` +
        "To start a new, empty city instead, run: npm run city:online -- --again"
    );
  }
  await hre.run("compile");
  const { bytecode, abi } = await hre.artifacts.readArtifact("PixelCity");
  const provider = new ethers.providers.StaticJsonRpcProvider(online.rpcUrls[0], {
    chainId: online.chainId,
    name: "online",
  });

  // Hardhat's own accounts have public keys, so anyone could run their city.
  const phrase = "test test test test test test test test test test test junk";
  const publicAccounts = Array.from({ length: 20 }, (_, i) =>
    ethers.Wallet.fromMnemonic(phrase, `m/44'/60'/0'/0/${i}`).address.toLowerCase()
  );
  const token = crypto.randomBytes(16).toString("hex");
  const { rpcUrls, name, chainId, explorerUrl, faucetUrl } = online;
  const settings = { bytecode, publicAccounts, token, rpcUrls, name, chainId, explorerUrl, faucetUrl };
  const page = fs
    .readFileSync(path.join(__dirname, "deploy-online.html"), "utf8")
    .replace("/*SETTINGS*/", () => `const settings = ${JSON.stringify(settings)};`);

  /** Checks on the network itself that the transaction made this contract. */
  async function finish(hash) {
    const receipt = await provider.waitForTransaction(hash, 1, 120000);
    const tx = await provider.getTransaction(hash);
    if (!receipt.status || !receipt.contractAddress || tx?.data !== bytecode) {
      throw new Error("That transaction didn't create the city.");
    }
    const city = new ethers.Contract(receipt.contractAddress, abi, provider);
    let owner;
    // Public addresses can take a moment to know a new contract.
    for (let i = 0; !owner; i++) {
      owner = await city.city().catch((err) => {
        if (i > 10) throw err;
      });
      if (!owner) await new Promise((r) => setTimeout(r, 2000));
    }
    fs.writeFileSync(FILE, JSON.stringify({ ...online, cityAddress: city.address }, null, 2) + "\n");
    await saveAbi();
    return { address: city.address, owner };
  }

  const server = http.createServer((req, res) => {
    const send = (status, type, body) => {
      res.writeHead(status, { "content-type": type, "cache-control": "no-store" });
      res.end(body);
    };
    if (req.headers.host !== HOST) return send(403, "text/plain", "Forbidden");
    if (req.method === "GET" && req.url === "/") return send(200, "text/html; charset=utf-8", page);
    if (req.method !== "POST" || req.url !== "/done" || req.headers["x-token"] !== token) {
      return send(404, "text/plain", "Not found");
    }
    let body = "";
    req.on("data", (part) => (body += part).length > 200 && req.destroy());
    req.on("end", async () => {
      try {
        if (!/^0x[0-9a-f]{64}$/i.test(body)) throw new Error("That isn't a transaction.");
        const result = await finish(body);
        send(200, "application/json", JSON.stringify(result));
        console.log(`The city is online at ${result.address}`);
        console.log(`Its owner is ${result.owner}`);
        console.log("Saved to online.json. Commit and push it, so that the website finds the city.");
        server.close();
        setTimeout(() => process.exit(), 1000);
      } catch (err) {
        console.error(err.message);
        send(400, "application/json", JSON.stringify({ error: err.message }));
      }
    });
  });
  server.listen(PORT, "127.0.0.1", () => {
    console.log(`Open http://${HOST} in the browser that has MetaMask. Press Ctrl+C to stop.`);
  });
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
