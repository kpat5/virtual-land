// Deploys the land contract, puts every plot in data.json up for sale, and
// saves the contract's address for the app. Run it through `npm run city`, or
// with `npx hardhat run scripts/deploy.js --network localhost`.
const hre = require("hardhat");
const fs = require("fs");
const path = require("path");
const plots = require("../data.json");

async function main() {
  const BuyLand = await hre.ethers.getContractFactory("BuyLand");
  const buyLand = await BuyLand.deploy();
  await buyLand.deployed();

  for (const plot of plots) {
    // The contract stores whole numbers, so half positions are rounded.
    const tx = await buyLand.addPlot(
      plot.id,
      plot.dimension.map(Math.round),
      plot.position.map(Math.round),
      hre.ethers.utils.parseEther(plot.price),
      `plot-${plot.id}`
    );
    await tx.wait();
  }

  fs.writeFileSync(
    path.join(__dirname, "../config.js"),
    `export const landAddress = "${buyLand.address}";
export const rpcUrl = "http://127.0.0.1:8545";
`
  );
  console.log(`Deployed to ${buyLand.address} with ${plots.length} plots for sale`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
