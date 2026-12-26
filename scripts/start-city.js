// `npm run city`: starts the local blockchain, deploys the contract and opens
// the app's dev server. Anything that is already running is reused.
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const hardhat = path.join(root, "node_modules/hardhat/internal/cli/cli.js");
const next = path.join(root, "node_modules/next/dist/bin/next");
const RPC = "http://127.0.0.1:8545";
const APP = "http://localhost:3000";
const children = [];

const run = (args, stdio) =>
  spawn(process.execPath, args, { cwd: root, stdio });

async function rpc(method, params = []) {
  try {
    const res = await fetch(RPC, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    });
    return (await res.json()).result;
  } catch {
    return undefined;
  }
}

// True when config.js points at this version of the contract on this chain.
async function isDeployed() {
  const address = /cityAddress = "(0x\w+)"/.exec(
    fs.readFileSync(path.join(root, "config.js"), "utf8")
  )?.[1];
  const artifact = path.join(root, "artifacts/contracts/PixelCity.sol/PixelCity.json");
  if (!address || !fs.existsSync(artifact)) return false;
  const code = await rpc("eth_getCode", [address, "latest"]);
  return code === JSON.parse(fs.readFileSync(artifact, "utf8")).deployedBytecode;
}

const finished = (child) =>
  new Promise((resolve) => child.on("exit", (code) => resolve(code)));

function stop(code = 0) {
  children.forEach((child) => child.kill());
  process.exit(code);
}

async function main() {
  if (await rpc("eth_chainId")) {
    console.log("Local blockchain: already running");
  } else {
    console.log("Local blockchain: starting");
    const node = run([hardhat, "node"], ["ignore", "ignore", "inherit"]);
    children.push(node);
    node.on("exit", () => {
      console.error("The local blockchain stopped.");
      stop(1);
    });
    for (let i = 0; !(await rpc("eth_chainId")); i++) {
      if (i > 120) throw new Error("The local blockchain did not start.");
      await new Promise((r) => setTimeout(r, 500));
    }
  }

  // Compile first, so that a changed contract is deployed again.
  if (await finished(run([hardhat, "compile"], "inherit"))) {
    throw new Error("The contracts did not compile.");
  }
  if (await isDeployed()) {
    console.log("Contract: already deployed, keeping its owners");
  } else if (
    await finished(run([hardhat, "run", "scripts/deploy.js", "--network", "localhost"], "inherit"))
  ) {
    throw new Error("The contract was not deployed.");
  }

  const appIsUp = await fetch(APP).then(() => true, () => false);
  if (appIsUp) {
    console.log(`App: already running at ${APP}`);
  } else {
    const app = run([next, "dev"], "inherit");
    children.push(app);
    app.on("exit", (code) => stop(code ?? 0));
  }
  if (children.length) console.log("Press Ctrl+C to stop.");
}

process.on("SIGINT", () => stop());
process.on("SIGTERM", () => stop());
main().catch((error) => {
  console.error(error.message);
  stop(1);
});
