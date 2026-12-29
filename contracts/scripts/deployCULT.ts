import { ethers } from "hardhat";

// Minimal ABI for the functions we call on CultRegistry
const CULT_REGISTRY_WIRE_ABI = [
  "function setCultToken(address _cultToken)",
  "function setSystemWallet(address _systemWallet)",
  "function resetAllCults()",
];

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deploying CULTToken with account:", deployer.address);

  const balance = await ethers.provider.getBalance(deployer.address);
  console.log("Account balance:", ethers.formatEther(balance), "MON");

  // Deploy CULTToken (initial supply goes to deployer)
  console.log("\nDeploying CULTToken...");
  const CULTToken = await ethers.getContractFactory("CULTToken");
  const cultToken = await CULTToken.deploy(deployer.address);
  await cultToken.waitForDeployment();

  const cultTokenAddress = await cultToken.getAddress();
  console.log("✅ CULTToken deployed to:", cultTokenAddress);

  // If FaithStaking address exists in env, set it as staking pool
  const faithStakingAddress = process.env.FAITH_STAKING_ADDRESS;
  if (faithStakingAddress) {
    console.log("\nSetting staking pool to FaithStaking:", faithStakingAddress);
    const tx = await cultToken.setStakingPool(faithStakingAddress);
    await tx.wait();
    console.log("✅ Staking pool configured");
  } else {
    console.log("\n⚠️  FAITH_STAKING_ADDRESS not set - staking pool defaulting to owner");
  }

  // ── Wire CultRegistry: set cultToken + systemWallet ──────────────
  const cultRegistryAddress = process.env.CULT_REGISTRY_ADDRESS;
  if (cultRegistryAddress) {
    console.log("\nWiring CultRegistry at:", cultRegistryAddress);
    const registry = new ethers.Contract(cultRegistryAddress, CULT_REGISTRY_WIRE_ABI, deployer);

    // System wallet = deployer (same as PRIVATE_KEY wallet)
    const systemWallet = process.env.SYSTEM_WALLET_ADDRESS || deployer.address;

    console.log("  → setCultToken:", cultTokenAddress);
    const tx1 = await registry.setCultToken(cultTokenAddress);
    await tx1.wait();
    console.log("  ✅ CultRegistry.cultToken set");

    console.log("  → setSystemWallet:", systemWallet);
    const tx2 = await registry.setSystemWallet(systemWallet);
    await tx2.wait();
    console.log("  ✅ CultRegistry.systemWallet set");

    // Wipe existing cults so the new gate applies cleanly
    console.log("  → resetAllCults() — wiping existing cults...");
    const tx3 = await registry.resetAllCults();
    await tx3.wait();
    console.log("  ✅ All existing cults wiped. nextCultId reset to 0.");
  } else {
    console.log("\n⚠️  CULT_REGISTRY_ADDRESS not set — skipping CultRegistry wiring");
    console.log("    Run setCultToken() and setSystemWallet() manually after setting the address.");
  }

  console.log("\n--- Add this to your .env file ---");
  console.log(`CULT_TOKEN_ADDRESS=${cultTokenAddress}`);
  console.log(`SYSTEM_WALLET_ADDRESS=${process.env.SYSTEM_WALLET_ADDRESS || deployer.address}`);
  console.log("----------------------------------");
  console.log("\n📝 Next steps:");
  console.log("1. Copy CULT_TOKEN_ADDRESS and SYSTEM_WALLET_ADDRESS to your .env file");
  console.log("2. Set NEXT_PUBLIC_CULT_TOKEN_ADDRESS in frontend/.env.local");
  console.log("3. Restart the agent backend and frontend");
  console.log("4. Agents need >= 10,000 CULT to create a cult (9,000 CULT fee charged on-chain)");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
