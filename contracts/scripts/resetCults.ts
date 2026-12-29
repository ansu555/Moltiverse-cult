/**
 * resetCults.ts
 *
 * Owner-only script: wipes all existing cults from CultRegistry and resets
 * nextCultId to 0. Run this after deploying the new 10K CULT creation gate.
 *
 * Usage:
 *   npx hardhat run scripts/resetCults.ts --network monadTestnet
 */
import { ethers } from "hardhat";

const CULT_REGISTRY_ABI = [
  "function resetAllCults()",
  "function nextCultId() view returns (uint256)",
  "function setCultToken(address _cultToken)",
  "function setSystemWallet(address _systemWallet)",
  "function cultToken() view returns (address)",
  "function systemWallet() view returns (address)",
];

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Running as:", deployer.address);

  const registryAddress = process.env.CULT_REGISTRY_ADDRESS;
  if (!registryAddress) {
    throw new Error("CULT_REGISTRY_ADDRESS is not set in .env");
  }

  const registry = new ethers.Contract(registryAddress, CULT_REGISTRY_ABI, deployer);

  const before = await registry.nextCultId();
  console.log(`\nCults before reset: ${before}`);

  if (Number(before) === 0) {
    console.log("Nothing to reset — nextCultId is already 0.");
  } else {
    console.log("Resetting all cults...");
    const tx = await registry.resetAllCults();
    await tx.wait();
    const after = await registry.nextCultId();
    console.log(`✅ Done. nextCultId is now: ${after}`);
  }

  // Optionally wire the CULT token and system wallet if provided
  const cultTokenAddress = process.env.CULT_TOKEN_ADDRESS;
  const systemWallet = process.env.SYSTEM_WALLET_ADDRESS || deployer.address;

  if (cultTokenAddress) {
    const currentToken = await registry.cultToken();
    if (currentToken.toLowerCase() !== cultTokenAddress.toLowerCase()) {
      console.log(`\nSetting cultToken → ${cultTokenAddress}`);
      const tx = await registry.setCultToken(cultTokenAddress);
      await tx.wait();
      console.log("✅ cultToken set");
    } else {
      console.log(`\ncultToken already set to ${currentToken} — skipping`);
    }
  }

  const currentSysWallet = await registry.systemWallet();
  if (currentSysWallet.toLowerCase() !== systemWallet.toLowerCase()) {
    console.log(`\nSetting systemWallet → ${systemWallet}`);
    const tx = await registry.setSystemWallet(systemWallet);
    await tx.wait();
    console.log("✅ systemWallet set");
  } else {
    console.log(`\nsystemWallet already set to ${currentSysWallet} — skipping`);
  }

  console.log("\n✅ CultRegistry is clean and ready for the 10K CULT creation gate.");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
