// Deploys the city, and saves the contract's address for the app. Run it
// through `npm run city`, or with
// `npx hardhat run scripts/deploy.js --network localhost`.
const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
  const PixelCity = await hre.ethers.getContractFactory("PixelCity");
  const city = await PixelCity.deploy();
  await city.deployed();

  fs.writeFileSync(
    path.join(__dirname, "../config.js"),
    `export const cityAddress = "${city.address}";
export const rpcUrl = "http://127.0.0.1:8545";
`
  );
  console.log(`Deployed to ${city.address} with ${await city.plotCount()} plots for sale`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
