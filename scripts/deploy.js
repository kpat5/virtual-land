// We require the Hardhat Runtime Environment explicitly here. This is optional
// but useful for running the script in a standalone fashion through `node <script>`.
//
// You can also run a script with `npx hardhat run <script>`. If you do that, Hardhat
// will compile your contracts, add the Hardhat Runtime Environment's members to the
// global scope, and execute the script.
const hre = require("hardhat");
const fs = require("fs");

async function main() {
  const BuyLand = await hre.ethers.getContractFactory("BuyLand");
  const buyLand = await BuyLand.deploy();

  await buyLand.deployed();

  console.log(`Deployed to ${buyLand.address}`);
  fs.writeFileSync(
    "./config.js",
    `
  export const landAddress = "${buyLand.address}"
  export const rpcUrl = "http://127.0.0.1:8545"
  `
  );
}

// We recommend this pattern to be able to use async/await everywhere
// and properly handle errors.
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
