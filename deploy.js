const hre = require("hardhat");
const fs  = require("fs");
const path = require("path");

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  console.log("\nDeploying with:", deployer.address);

  const PropChain = await hre.ethers.getContractFactory("PropChain");
  const contract  = await PropChain.deploy();
  await contract.waitForDeployment();
  const addr = await contract.getAddress();
  console.log("PropChain deployed at:", addr);

  // Save address
  const addresses = { PropChain: addr, deployer: deployer.address, network: hre.network.name };
  const addrFile  = path.join(__dirname, "../frontend/src/utils/contractAddresses.json");
  fs.writeFileSync(addrFile, JSON.stringify(addresses, null, 2));
  console.log("Addresses saved to frontend");

  // Copy ABI
  const abiDir = path.join(__dirname, "../frontend/src/abis");
  if (!fs.existsSync(abiDir)) fs.mkdirSync(abiDir, { recursive: true });
  const artifact = JSON.parse(fs.readFileSync(
    path.join(__dirname, "../artifacts/contracts/PropChain.sol/PropChain.json"), "utf8"
  ));
  fs.writeFileSync(path.join(abiDir, "PropChain.json"), JSON.stringify(artifact.abi, null, 2));
  console.log("ABI saved to frontend/src/abis/PropChain.json");

  console.log("\nDone! Now run: cd frontend && npm run dev\n");
}

main().catch(e => { console.error(e); process.exitCode = 1; });
