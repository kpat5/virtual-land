// The app reads the contract's ABI from lib, because the compiler's own output
// isn't kept in git and the published site is built without it.
const hre = require("hardhat");
const fs = require("fs");
const path = require("path");

module.exports = async function saveAbi() {
  const { abi } = await hre.artifacts.readArtifact("PixelCity");
  fs.writeFileSync(path.join(__dirname, "../lib/PixelCity.json"), JSON.stringify(abi, null, 2) + "\n");
};
